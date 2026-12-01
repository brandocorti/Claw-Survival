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
      buffPickups: [],
      bombs: [],
      hazards: [],
      /** The other players' rows for the salesman's table, from the room state. */
      remotePlayers: [],
    };
    this.shownPair = null;
    this.lastCardChoice = null;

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
  }

  resetBuffer() {
    this.buffer = new SnapshotBuffer({ delay: this.buffer.delay });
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
    const due = changed || pressed || now - this.lastSentAt >= KEEPALIVE_SECONDS;
    if (!due || now - this.lastSentAt < 1 / MAX_INPUTS_PER_SECOND) return; // try again next frame
    const msg = {
      seq: ++this.seq, moveX: input.moveX, moveY: input.moveY,
      roll: this.pendingRoll, interact: this.pendingInteract, shop: this.pendingShop,
    };
    this.room.send(MSG.input, msg);
    this.lastSent = msg;
    this.lastSentAt = now;
    this.pendingRoll = false;
    this.pendingInteract = false;
    this.pendingShop = null;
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
