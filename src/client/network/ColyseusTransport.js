// Online play: the server runs the simulation, this class only sends what the
// player pressed and draws what the server says. It offers the same members as
// LocalTransport (update, world, alpha, renderTime, localPlayerId, getLocalPlayer,
// drainEvents), so GameScene does not care which one it gets.
//
// Snapshots arrive config.net.snapshotRate times a second; SnapshotBuffer draws the
// arena slightly in the past, between two of them, so movement stays smooth.
import { parseArena } from '../../shared/sim/map.js';
import { decodeSnapshot } from '../../shared/net/snapshot.js';
import { MSG } from '../../shared/net/messages.js';
import { ABILITY_TYPES } from '../../shared/content/abilities/index.js';
import { SnapshotBuffer } from './SnapshotBuffer.js';
import { Predictor } from './Predictor.js';
import { TILE } from '../../shared/content/tiles.js';

/** Snapshot intervals of delay: enough to ride out one late snapshot. */
const DELAY_INTERVALS = 2;
/** Most input messages per second (the server drops clients that flood it). */
const MAX_INPUTS_PER_SECOND = 30;
/** Resend the held keys this often even when nothing changes (a lost message heals itself). */
const KEEPALIVE_SECONDS = 0.25;

export class ColyseusTransport {
  /**
   * @param {{ room: import('@colyseus/sdk').Room, config: object, arena: { id: string, rows: string[] },
   *   now?: () => number }} options - now: local seconds (injectable for tests)
   */
  constructor({ room, config, arena, now = () => performance.now() / 1000 }) {
    this.room = room;
    this.config = config;
    this.now = now;
    this.localPlayerId = room.sessionId;
    this.buffer = new SnapshotBuffer({ delay: DELAY_INTERVALS / config.net.snapshotRate });
    this.events = [];
    this.alpha = 1;
    this.renderTimeValue = 0;
    this.seq = 0;
    this.lastSent = null;
    this.lastSentAt = -Infinity;
    this.pendingRoll = false;
    this.pendingInteract = false;
    this.pendingShop = null;
    /** Snapshots received, for the dev overlay. */
    this.stats = { snapshots: 0 };

    /** Looks like a simulation world to the views; refilled from the snapshots. */
    this.world = {
      config,
      // The shop panel reads the ability registry to tell whether anything is left to buy.
      abilityTypes: ABILITY_TYPES,
      map: parseArena(arena, config.display.tileSize),
      time: 0,
      tick: 0,
      paused: false,
      match: { phase: 'waves', round: 1, elapsed: 0 },
      players: [],
      enemies: [],
      bullets: [],
      gems: [],
      fires: [],
      pickups: [],
      /** The other players' rows for the salesman's table, from the room state. */
      remotePlayers: [],
    };
    this.shownPair = null;
    this.lastCardChoice = null;

    /** Our own player's movement, predicted ahead of the server (null when turned off). */
    this.predictor = config.net.prediction.enabled ? new Predictor({ config, map: this.world.map }) : null;
    /** Predicting now: our island is running and we are alive (not frozen, not watching). */
    this.predicting = false;
    /** Real time not yet turned into predicted ticks (seconds). */
    this.predictAccumulator = 0;
    this.lastUpdateAt = null;
    /** A roll press sent but not yet used by a predicted tick (the server uses it once too). */
    this.predictRoll = false;
    /** Send a new input message (new seq) next frame, so prediction can line up with the server. */
    this.forceSend = false;
    /** Island tick of the last own snapshot: unchanged means the island is frozen. */
    this.lastOwnTick = null;
    /** The server acks our inputs, so the prediction can be drawn (see predictFromSnapshot). */
    this.predictionLive = false;

    /** Whose island the snapshots show: our own, or (once out) the player we watch. */
    this.islandId = null;

    this.unsubscribe = room.onMessage(MSG.arena, (data) => {
      this.stats.snapshots++;
      const snapshot = decodeSnapshot(data, config);
      this.acceptSnapshot(snapshot, this.now());
    });
  }

  /**
   * Adds a snapshot. Every island holds exactly one player; when that player changes
   * (we started watching someone else), the buffer starts over, so nothing slides from
   * one island to the other.
   * @param {object} snapshot - decoded
   * @param {number} now - local seconds
   */
  acceptSnapshot(snapshot, now) {
    const owner = snapshot.players[0]?.id ?? this.islandId;
    if (owner !== this.islandId) {
      if (this.islandId !== null) this.resetBuffer();
      this.islandId = owner;
    }
    this.buffer.push(snapshot, now);
    this.removeCrushedRocks(snapshot.events);
    if (owner === this.localPlayerId) this.predictFromSnapshot(snapshot);
  }

  resetBuffer() {
    this.buffer = new SnapshotBuffer({ delay: this.buffer.delay });
    this.predicting = false;
    this.shownPair = null;
    this.lastCardChoice = null;
    this.events = [];
  }

  /** Id of the player whose island is drawn (ours until we watch someone). */
  get viewedPlayerId() {
    return this.islandId ?? this.localPlayerId;
  }

  /** True while we are out and watching another player's island. */
  get spectating() {
    return this.viewedPlayerId !== this.localPlayerId;
  }

  /** @returns {object | undefined} the player whose island is drawn, as last drawn */
  getViewedPlayer() {
    return this.world.players.find((p) => p.id === this.viewedPlayerId);
  }

  /**
   * Once out: asks the server for the next (1) or previous (-1) player still playing.
   * The server decides; the snapshots that follow show who we got.
   * @param {1|-1} step
   */
  spectate(step) {
    this.room.send(MSG.spectate, { step });
  }

  /** True once the first snapshot has arrived (GameScene waits for it). */
  get ready() {
    return this.buffer.ready;
  }

  /**
   * Sends input (when it changes, plus a keep-alive) and moves the drawn world forward.
   * @param {number} _deltaMs - unused: the server keeps the time
   * @param {import('../../shared/protocol.js').PlayerInput} input
   */
  update(_deltaMs, input) {
    // Watching someone else: our own player is out, so there is nothing to send.
    if (!this.spectating) {
      this.sendInput(input);
      if (input.pick != null) this.room.send(MSG.pickCard, { index: input.pick });
    }
    this.advancePrediction();

    const sample = this.buffer.sample(this.now());
    if (!sample) return;
    if (this.shownPair?.from !== sample.from || this.shownPair?.to !== sample.to) {
      this.shownPair = sample;
      this.fillWorld(sample.from, sample.to);
      this.events.push(...this.buffer.takeEvents(sample.to.time));
    }
    this.alpha = sample.alpha;
    // The buffer runs on the server's clock; the views animate in the arena's own time.
    const { from, to, alpha } = sample;
    this.renderTimeValue = from.worldTime + (to.worldTime - from.worldTime) * alpha;
    this.drawPredicted();
  }

  /** World time matching `alpha`, for smooth animation between snapshots. */
  get renderTime() {
    return this.renderTimeValue;
  }

  /** @returns {object | undefined} the local player as last drawn */
  getLocalPlayer() {
    return this.world.players.find((p) => p.id === this.localPlayerId);
  }

  /** @returns {object[]} events from the snapshots drawn since the last call */
  drainEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }

  /** Leaves the room (back to the menu). */
  leave() {
    this.unsubscribe?.();
    return this.room.leave().catch(() => {});
  }

  // ------------------------------------------------------------------ internals

  sendInput(input) {
    // Presses are kept until a message carries them (the rate limit can delay one a frame).
    if (input.roll) this.pendingRoll = true;
    if (input.interact) this.pendingInteract = true;
    if (input.shop) this.pendingShop = input.shop;
    const now = this.now();
    const changed = !this.lastSent || input.moveX !== this.lastSent.moveX || input.moveY !== this.lastSent.moveY;
    const pressed = this.pendingRoll || this.pendingInteract || this.pendingShop;
    const due = changed || pressed || this.forceSend || now - this.lastSentAt >= KEEPALIVE_SECONDS;
    if (!due || now - this.lastSentAt < 1 / MAX_INPUTS_PER_SECOND) return; // try again next frame
    const msg = {
      seq: ++this.seq, moveX: input.moveX, moveY: input.moveY,
      roll: this.pendingRoll, interact: this.pendingInteract, shop: this.pendingShop,
    };
    this.room.send(MSG.input, msg);
    this.lastSent = msg;
    this.lastSentAt = now;
    this.forceSend = false;
    if (msg.roll) this.predictRoll = true;
    this.pendingRoll = false;
    this.pendingInteract = false;
    this.pendingShop = null;
  }

  /**
   * Our own island's snapshot: start, stop or correct the prediction.
   * The island is frozen (card choice, shop, boss entrance, run over) when its tick did not
   * move since the last snapshot; then the server's position is exact, so we take it.
   */
  predictFromSnapshot(snapshot) {
    if (!this.predictor) return;
    // No ack: a server from before prediction (or no input of ours has arrived yet). Without
    // acks a prediction could never be corrected, so draw our player from the snapshots.
    if (!snapshot.ack) {
      this.predicting = false;
      this.predictionLive = false;
      return;
    }
    this.predictionLive = true;
    const me = snapshot.players.find((p) => p.id === this.localPlayerId);
    const frozen = !me || !me.alive || snapshot.tick === this.lastOwnTick;
    this.lastOwnTick = snapshot.tick;
    if (frozen) {
      if (me?.alive) this.predictor.reset(me);
      this.predicting = false;
      return;
    }
    if (!this.predicting) {
      // (Re)start from the server, with a fresh message so the acks line up with our ticks.
      this.predictor.reset(me);
      this.predicting = true;
      this.predictAccumulator = 0;
      this.forceSend = true;
      return;
    }
    if (this.predictor.reconcile(me, snapshot.ack, snapshot.tick) === 'reset') this.forceSend = true;
  }

  /** Runs the predicted ticks that real time asks for, with the input the server got. */
  advancePrediction() {
    const now = this.now();
    const elapsed = this.lastUpdateAt === null ? 0 : Math.min(now - this.lastUpdateAt, 0.25);
    this.lastUpdateAt = now;
    if (!this.predictor) return;
    this.predictor.decay(elapsed);
    if (!this.predicting || this.spectating || !this.lastSent) return;
    const dt = 1 / this.config.sim.tickRate;
    this.predictAccumulator += elapsed;
    while (this.predictAccumulator >= dt) {
      this.predictAccumulator -= dt;
      const { moveX, moveY, seq } = this.lastSent;
      this.predictor.step({ moveX, moveY, roll: this.predictRoll }, seq);
      this.predictRoll = false;
    }
    if (this.predictor.overflowing) this.predicting = false; // restarts at the next snapshot
  }

  /**
   * Draws our own player where the prediction says, instead of in the past with the others.
   * x / prevX are chosen so the views' interpolation (prevX + (x - prevX) * alpha) lands on
   * the predicted position and x - prevX still points the way we move.
   */
  drawPredicted() {
    if (!this.predictor?.ready || !this.predictionLive || this.spectating) return;
    const index = this.world.players.findIndex((p) => p.id === this.localPlayerId);
    const shown = this.world.players[index];
    if (index < 0 || !shown.alive) return;
    const pred = this.predictor.player;
    const tickAlpha = this.predicting ? this.predictAccumulator * this.config.sim.tickRate : 1;
    const { x, y, dx, dy } = this.predictor.drawPosition(Math.min(1, tickAlpha));
    const a = this.alpha;
    this.world.players = this.world.players.slice();
    this.world.players[index] = {
      ...shown,
      x: x + dx * (1 - a), y: y + dy * (1 - a), prevX: x - dx * a, prevY: y - dy * a,
      moving: this.predicting && pred.moving, rolling: pred.rolling, rollTime: pred.rollTime,
      rollDirX: pred.rollDirX, rollDirY: pred.rollDirY,
    };
  }

  /** Boss-crushed rocks stop blocking the predicted player as soon as the news arrives. */
  removeCrushedRocks(events) {
    if (!events) return;
    const { map } = this.world;
    for (const e of events) {
      if (e.type === 'rockCrushed') map.tiles[e.ty * map.width + e.tx] = TILE.SAND;
    }
  }

  /**
   * The salesman's table (shared/sim/systems/shop.js playerStatuses) online: the local
   * player's name, and one row per other player from the room state.
   */
  fillRemotePlayers() {
    const players = this.room.state?.players;
    if (!players) return;
    const me = this.getLocalPlayer();
    if (me) me.name = players.get(this.localPlayerId)?.name ?? me.id;
    this.world.remotePlayers = [...players.entries()]
      .filter(([id]) => id !== this.localPlayerId)
      .map(([id, p]) => ({
        id, name: p.name, alive: p.alive, level: p.level, round: p.round, health: p.health, maxHealth: p.maxHealth, kills: p.kills,
      }));
  }

  /** Fills this.world with `to`, taking prevX / prevY from `from` for each entity. */
  fillWorld(from, to) {
    const w = this.world;
    w.time = to.worldTime;
    w.match = to.match;
    w.players = withPrevious(from.players, to.players);
    w.enemies = withPrevious(from.enemies, to.enemies);
    w.bullets = withPrevious(from.bullets, to.bullets);
    w.gems = withPrevious(from.gems, to.gems);
    w.pickups = withPrevious(from.pickups, to.pickups);
    w.fires = to.fires;
    // Same rule as the simulation (world.js): the island is frozen while its player picks or shops.
    w.paused = w.players.some((p) => p.cardChoice || p.shopOpen);
    this.fillRemotePlayers();

    // The card screen reopens when cardChoice is a different array; keep the same one
    // while the choice on the server is the same.
    const me = this.getLocalPlayer();
    if (me) {
      const prev = this.lastCardChoice;
      // A frozen island opens the next choice of a double level-up at the same world time,
      // so the level-ups left tell two choices apart too.
      const same = prev && prev.openedAt === me.cardOpenedAt && prev.pending === me.pendingLevelUps;
      if (me.cardChoice && same && sameIds(prev.cards, me.cardChoice)) me.cardChoice = prev.cards;
      this.lastCardChoice = me.cardChoice
        ? { cards: me.cardChoice, openedAt: me.cardOpenedAt, pending: me.pendingLevelUps }
        : null;
    }
  }
}

/**
 * Copies each entity of `to` with prevX / prevY from the same id in `from`.
 * New entities start where they are (no slide in from 0,0).
 */
export function withPrevious(fromList, toList) {
  if (fromList === toList) return toList;
  const before = new Map(fromList.map((e) => [e.id, e]));
  return toList.map((e) => {
    const old = before.get(e.id);
    return old ? { ...e, prevX: old.x, prevY: old.y } : e;
  });
}

function sameIds(a, b) {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}
