// Online play: the server runs the simulation, this class only sends what the
// player pressed and draws what the server says. It offers the same members as
// LocalTransport (update, world, alpha, renderTime, localPlayerId, getLocalPlayer,
// drainEvents), so GameScene does not care which one it gets.
//
// Snapshots arrive config.net.snapshotRate times a second; SnapshotBuffer draws the
// arena slightly in the past, between two of them, so movement stays smooth.
import { parseArena } from '../../shared/sim/map.js';
import { ARENAS } from '../../shared/content/arenas/index.js';
import { decodeSnapshot } from '../../shared/net/snapshot.js';
import { MSG } from '../../shared/net/messages.js';
import { ABILITY_TYPES } from '../../shared/content/abilities/index.js';
import { SnapshotBuffer } from './SnapshotBuffer.js';
import { Predictor } from './Predictor.js';
import { TILE } from '../../shared/content/tiles.js';
import { configureReconnection, isStale } from './reconnect.js';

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
    this.feedEvents = [];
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
    this.allowProps = Boolean(arena.props);
    this.arenaId = null;
    this.mapId = arena.id ?? 'beach-clearing';

    /** Looks like a simulation world to the views; refilled from the snapshots. */
    this.world = {
      config,
      // The shop panel reads the ability registry to tell whether anything is left to buy.
      abilityTypes: ABILITY_TYPES,
      map: parseArena(arena, config.display.tileSize),
      time: 0,
      tick: 0,
      paused: false,
      cutsceneLeft: 0,
      arenaId: 'island',
      pvp: false,
      match: { phase: 'waves', round: 1, elapsed: 0 },
      players: [],
      enemies: [],
      bullets: [],
      gems: [],
      fires: [],
      pickups: [],
      buffPickups: [],
      bombs: [],
      hazards: [],
      /** The other players' rows for the salesman's table, from the room state. */
      remotePlayers: [],
    };
    this.shownPair = null;
    this.lastCardChoice = null;

    /**
     * Our own player's movement, predicted ahead of the server (null when turned off). It has
     * its own copy of the map: the drawn world switches maps later (at render time), and
     * prediction must collide with the arena we are in now.
     */
    this.predictor = config.net.prediction.enabled
      ? new Predictor({ config, map: parseArena(arena, config.display.tileSize) })
      : null;
    this.predictMapId = this.mapId;
    /** Predicting now: our arena is running and we are alive in it (not frozen, not watching). */
    this.predicting = false;
    /** Real time not yet turned into predicted ticks (seconds). */
    this.predictAccumulator = 0;
    this.lastUpdateAt = null;
    /** A roll press sent but not yet used by a predicted tick (the server uses it once too). */
    this.predictRoll = false;
    /** Send a new input message (new seq) next frame, so prediction can line up with the server. */
    this.forceSend = false;
    /** Arena tick of the last snapshot we were in: unchanged means the arena is frozen. */
    this.lastOwnTick = null;
    /** The server acks our inputs in this arena, so the prediction can be drawn. */
    this.predictionLive = false;

    // Reconnection: the SDK reconnects by itself after a drop (phone locked, app switched, weak
    // signal) and the server keeps our seat for config.net.reconnectGraceSeconds. Tuned for
    // phones here; while reconnecting no input is sent, and afterwards prediction starts over.
    /** True from a dropped connection until it is back (the overlay shows RECONNECTING). */
    this.reconnecting = false;
    /** Local time of the last snapshot, to notice a dead connection the browser missed. */
    this.lastSnapshotAt = null;
    configureReconnection(room, config.net.reconnectGraceSeconds);
    this.onDropped = () => { this.reconnecting = true; };
    this.onReconnected = () => {
      this.reconnecting = false;
      this.lastSnapshotAt = null;
      this.resetBuffer();
      this.lastSent = null;
      this.forceSend = true; // tell the server what is held right away
    };
    room.onDrop?.(this.onDropped);
    room.onReconnect?.(this.onReconnected);

    this.unsubscribe = room.onMessage(MSG.arena, (data) => {
      this.stats.snapshots++;
      this.lastSnapshotAt = this.now();
      const snapshot = decodeSnapshot(data, config);
      this.acceptSnapshot(snapshot, this.now());
    });
    this.unsubscribeFeed = room.onMessage(MSG.feed, (data) => {
      this.feedEvents.push({ type: data?.type ?? 'curseKillCredited', ...data });
    });
  }

  /**
   * Adds a snapshot. When the logical arena changes (watching another player, entering
   * Gulag, returning to island, or entering Final PvP), the buffer resets so nothing
   * interpolates across arenas.
   * @param {object} snapshot - decoded
   * @param {number} now - local seconds
   */
  acceptSnapshot(snapshot, now) {
    const nextArena = snapshot.arenaId ?? `island:${snapshot.players[0]?.id ?? this.localPlayerId}`;
    if (this.arenaId !== null && nextArena !== this.arenaId) {
      this.resetBuffer();
    }
    this.arenaId = nextArena;
    this.buffer.push(snapshot, now);
    this.removeCrushedRocks(snapshot.events);
    this.predictFromSnapshot(snapshot);
  }

  resetBuffer() {
    this.buffer = new SnapshotBuffer({ delay: this.buffer.delay });
    this.predicting = false;
    this.predictionLive = false;
    this.lastOwnTick = null;
    this.shownPair = null;
    this.lastCardChoice = null;
    this.events = [];
  }

  /** Id of the player whose perspective is drawn (ours when in the arena, else an active combatant). */
  get viewedPlayerId() {
    if (this.world.players.some((p) => p.id === this.localPlayerId)) return this.localPlayerId;
    return this.world.players.find((p) => p.alive)?.id ?? this.world.players[0]?.id ?? this.localPlayerId;
  }

  /** True while we are watching another player's island or an arena we are not currently fighting in. */
  get spectating() {
    return Boolean(this.arenaId && !this.world.players.some((p) => p.id === this.localPlayerId));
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
      if (input.pick != null) {
        const payload = typeof input.pick === 'object'
          ? { index: input.pick.index, targetId: input.pick.targetId ?? input.targetId ?? null }
          : { index: input.pick, targetId: input.targetId ?? null };
        this.room.send(MSG.pickCard, payload);
      }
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
    const events = this.events.length === 0 ? this.feedEvents : [...this.events, ...this.feedEvents];
    this.events = [];
    this.feedEvents = [];
    return events;
  }

  /** Leaves the room on purpose (back to the menu): consented, so no reconnect grace. */
  leave() {
    this.unsubscribe?.();
    this.unsubscribeFeed?.();
    this.room.onDrop?.remove?.(this.onDropped);
    this.room.onReconnect?.remove?.(this.onReconnected);
    return this.room.leave().catch(() => {});
  }

  /**
   * Call every frame while playing: if snapshots stopped (a phone that woke up with a dead
   * connection the browser has not noticed), close it without consent, which starts the SDK's
   * reconnection at once. Returns true when it did.
   * @param {boolean} [hidden] - document.hidden (a background tab gets no frames anyway)
   */
  checkConnection(hidden = false) {
    const stale = isStale({
      reconnecting: this.reconnecting,
      phase: this.room.state?.phase,
      lastSnapshotAt: this.lastSnapshotAt,
      now: this.now(),
      hidden,
    });
    if (!stale) return false;
    this.reconnecting = true;
    this.room.leave(false).catch(() => {});
    return true;
  }

  // ------------------------------------------------------------------ internals

  sendInput(input) {
    // Presses are kept until a message carries them (the rate limit can delay one a frame).
    // While reconnecting nothing is sent: the SDK would queue it and replay stale inputs.
    if (this.reconnecting) return;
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
   * A snapshot arrived: start, stop or correct the prediction of our own player.
   * The arena is frozen (card choice, shop, boss entrance, PvP countdown, run over) when its
   * tick did not move since the last snapshot; then the server's position is exact, so we take it.
   * @param {object} snapshot - decoded
   */
  predictFromSnapshot(snapshot) {
    if (!this.predictor) return;
    const me = snapshot.players.find((p) => p.id === this.localPlayerId);
    // No ack: a server from before prediction, no input of ours has reached this arena yet,
    // or we are watching someone else. Without acks a prediction could never be corrected.
    // The input-delay curse is meant to feel late, so it is not predicted either.
    if (!me || !snapshot.ack || me.stats?.inputDelayTicks > 0) {
      this.predicting = false;
      this.predictionLive = false;
      this.lastOwnTick = snapshot.tick;
      return;
    }
    this.predictionLive = true;
    if (snapshot.mapId && snapshot.mapId !== this.predictMapId && ARENAS[snapshot.mapId]) {
      const arenaDef = ARENAS[snapshot.mapId];
      this.predictor.setMap(parseArena({ ...arenaDef, props: this.allowProps && arenaDef.props }, this.config.display.tileSize));
      this.predictMapId = snapshot.mapId;
      this.predicting = false; // start over on the new map
    }
    const frozen = !me.alive || snapshot.tick === this.lastOwnTick;
    this.lastOwnTick = snapshot.tick;
    if (frozen) {
      if (me.alive) this.predictor.reset(me);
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
    if (!this.predicting || !this.lastSent) return;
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
    if (!this.predictor?.ready || !this.predictionLive) return;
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
    const map = this.predictor?.world.map;
    if (!events || !map) return;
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
    for (const p of this.world.players) {
      p.name = players.get(p.id)?.name ?? p.name ?? p.id;
    }
    this.world.remotePlayers = [...players.entries()]
      .filter(([id]) => !this.world.players.some((p) => p.id === id))
      .map(([id, p]) => ({
        id, name: p.name, alive: p.alive, level: p.level, round: p.round, health: p.health, maxHealth: p.maxHealth, kills: p.kills,
      }));
  }

  /** Fills this.world with `to`, taking prevX / prevY from `from` for each entity. */
  fillWorld(from, to) {
    const w = this.world;
    if (to.mapId && to.mapId !== this.mapId && ARENAS[to.mapId]) {
      this.mapId = to.mapId;
      const arenaDef = ARENAS[to.mapId];
      w.map = parseArena(
        { ...arenaDef, props: this.allowProps && arenaDef.props },
        this.config.display.tileSize,
      );
    }
    w.time = to.worldTime;
    w.cutsceneLeft = to.cutsceneLeft ?? 0;
    w.arenaId = to.arenaId ?? 'island';
    w.pvp = w.arenaId === 'pvp' || w.arenaId === 'gulag';
    w.match = to.match;
    w.players = withPrevious(from.players, to.players);
    w.enemies = withPrevious(from.enemies, to.enemies);
    w.bullets = withPrevious(from.bullets, to.bullets);
    w.gems = withPrevious(from.gems, to.gems);
    w.pickups = withPrevious(from.pickups, to.pickups);
    w.buffPickups = withPrevious(from.buffPickups ?? [], to.buffPickups ?? []);
    w.bombs = withPrevious(from.bombs ?? [], to.bombs ?? []);
    w.hazards = to.hazards ?? [];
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
