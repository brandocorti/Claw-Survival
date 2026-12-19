// Client-side prediction of the local player's movement, for online play.
//
// Without it, a key press travels to the server and back (plus the snapshot buffer's
// delay) before your own player moves: about 200 ms on a free cloud server. With it,
// the client runs the same movement code as the server (shared/sim/systems/movement.js)
// on its own copy of the player, right away, and keeps every predicted tick with the
// input it used. When a snapshot says "I applied your input N for K ticks", the
// predictor takes the server's state at that point and replays the ticks the server
// has not seen yet. Where the two disagree (a missed roll, a crushed rock), the
// difference is blended in over a few frames instead of jumping.
//
// No Phaser here, so it is unit tested (tests/unit/net/predictor.test.js).
import { updatePlayerMovement } from '../../shared/sim/systems/movement.js';

/** Player fields that movement reads or writes, copied from a decoded snapshot. */
const MOVEMENT_FIELDS = ['x', 'y', 'aim', 'alive', 'rolling', 'rollTime', 'rollDirX', 'rollDirY', 'rollCooldown', 'invulnerableTime'];

export class Predictor {
  /**
   * @param {{ config: object, map: object }} options - map: the arena's tile map (shared with
   *   the views; crushed rocks are removed from it as their events arrive)
   */
  constructor({ config, map }) {
    this.config = config;
    this.settings = config.net.prediction;
    /** A minimal world: all updatePlayerMovement() needs. */
    this.world = { config, map, events: [] };
    /** The predicted player; null until reset() with a server state. */
    this.player = null;
    /** Position before the last predicted tick, for drawing between ticks. */
    this.prevX = 0;
    this.prevY = 0;
    /** Ticks not yet confirmed by the server: { seq, input } in order. */
    this.history = [];
    /** Visual correction still to blend in (pixels), so a fix never looks like a jump. */
    this.offsetX = 0;
    this.offsetY = 0;
    /** Highest input seq predicted with so far, and how many ticks used it. */
    this.lastSeq = 0;
    this.ticksOfSeq = 0;
    /**
     * Ticks of input messages up to this seq are not recorded: after a reset the server has
     * already counted earlier ticks of that message, so they could never be lined up. The
     * caller sends a new message right after a reset (ColyseusTransport.forceSend).
     */
    this.staleSeq = 0;
  }

  /**
   * Switches to another arena's map (Gulag, final PvP). Call reset() after it.
   * @param {object} map - parsed arena
   */
  setMap(map) {
    this.world.map = map;
  }

  /** True once there is a predicted player to draw. */
  get ready() {
    return this.player !== null;
  }

  /**
   * Starts over from the server's state (match start, after a freeze, after a lost track).
   * @param {object} serverPlayer - decoded snapshot player
   */
  reset(serverPlayer) {
    const before = this.player ? { x: this.player.x, y: this.player.y } : null;
    this.player = fromServer(serverPlayer);
    this.prevX = this.player.x;
    this.prevY = this.player.y;
    this.history = [];
    this.staleSeq = this.lastSeq;
    if (before) this.addCorrection(before.x - this.player.x, before.y - this.player.y);
  }

  /**
   * Runs one tick with the input the server will also use for this tick.
   * @param {{ moveX: number, moveY: number, roll: boolean }} input
   * @param {number} seq - the input message that carries this input
   */
  step(input, seq) {
    if (!this.player) return;
    this.prevX = this.player.x;
    this.prevY = this.player.y;
    this.runTick(input);
    // n: this tick's place among the ticks of its message (the server counts the same way).
    this.ticksOfSeq = seq === this.lastSeq ? this.ticksOfSeq + 1 : 1;
    this.lastSeq = Math.max(this.lastSeq, seq);
    if (seq > this.staleSeq) this.history.push({ seq, n: this.ticksOfSeq - 1, input });
  }

  /**
   * Takes the server's state for our input `ack.seq` after (snapshotTick - ack.tick) of its
   * ticks, and replays the predicted ticks the server has not run yet.
   * @param {object} serverPlayer - decoded snapshot player (our own)
   * @param {{ seq: number, tick: number } | null} ack
   * @param {number} snapshotTick - the island's tick in that snapshot
   * @returns {'replayed'|'waiting'|'reset'} what happened; after 'reset' the caller should send
   *   a new input message so the next acks can be lined up again
   */
  reconcile(serverPlayer, ack, snapshotTick) {
    if (!this.player) {
      this.reset(serverPlayer);
      return 'reset';
    }
    // The server has not seen any input we predicted with yet: nothing to compare.
    if (!ack || this.history.length === 0 || ack.seq < this.history[0].seq) return 'waiting';
    const applied = snapshotTick - ack.tick; // ticks the server ran with input ack.seq
    // Ticks we predicted with that message (it may be the one still in use).
    const predicted = ack.seq === this.lastSeq
      ? this.ticksOfSeq
      : (this.history.findLast((h) => h.seq === ack.seq)?.n ?? -1) + 1;
    // The server ran clearly more ticks with it than we did (we fell behind, e.g. a hidden
    // tab), or the numbers make no sense: we cannot line the two up, so start over from the
    // server. A tick or two more is normal network jitter: those count as all confirmed.
    if (applied < 0 || applied > predicted + this.settings.maxTickSlip) {
      this.reset(serverPlayer);
      return 'reset';
    }
    const before = { x: this.player.x, y: this.player.y };
    // Unconfirmed: later messages, and the ticks of this one the server has not run yet.
    const start = this.history.findIndex((h) => h.seq > ack.seq || (h.seq === ack.seq && h.n >= applied));
    const pending = start < 0 ? [] : this.history.slice(start);
    this.player = fromServer(serverPlayer);
    this.history = [];
    for (const h of pending) {
      this.prevX = this.player.x;
      this.prevY = this.player.y;
      this.runTick(h.input);
      this.history.push(h);
    }
    if (pending.length === 0) {
      this.prevX = this.player.x;
      this.prevY = this.player.y;
    }
    this.addCorrection(before.x - this.player.x, before.y - this.player.y);
    return 'replayed';
  }

  /**
   * Too many unconfirmed ticks: the server stopped answering for us (or we are far ahead).
   * @returns {boolean}
   */
  get overflowing() {
    return this.history.length > this.settings.maxHistoryTicks;
  }

  /**
   * Fades the visual correction out.
   * @param {number} dt - seconds since the last frame
   */
  decay(dt) {
    const keep = Math.exp(-this.settings.correctionRate * dt);
    this.offsetX *= keep;
    this.offsetY *= keep;
    if (Math.hypot(this.offsetX, this.offsetY) < 0.05) this.offsetX = this.offsetY = 0;
  }

  /**
   * Where to draw the player this frame.
   * @param {number} alpha - 0..1, how far between the last two predicted ticks
   * @returns {{ x: number, y: number, dx: number, dy: number }} dx/dy: last tick's motion
   */
  drawPosition(alpha) {
    const p = this.player;
    return {
      x: this.prevX + (p.x - this.prevX) * alpha + this.offsetX,
      y: this.prevY + (p.y - this.prevY) * alpha + this.offsetY,
      dx: p.x - this.prevX,
      dy: p.y - this.prevY,
    };
  }

  // ------------------------------------------------------------------ internals

  runTick(input) {
    this.world.events.length = 0; // a roll pushes an event; the server's copy is the one drawn
    updatePlayerMovement(this.world, this.player, input, 1 / this.config.sim.tickRate);
  }

  /** Blends a jump of (dx, dy) in over a few frames, unless it is too big to hide. */
  addCorrection(dx, dy) {
    this.offsetX += dx;
    this.offsetY += dy;
    if (Math.hypot(this.offsetX, this.offsetY) > this.settings.snapDistance) this.offsetX = this.offsetY = 0;
  }
}

/** A movable player built from a decoded snapshot player. */
function fromServer(serverPlayer) {
  const stats = serverPlayer.stats ?? {};
  const p = {
    id: serverPlayer.id,
    moving: serverPlayer.moving,
    moveAngle: 0,
    // The input-delay curse is never predicted (ColyseusTransport), so it is left out here.
    stats: { moveSpeed: stats.moveSpeed ?? serverPlayer.moveSpeed, invertControls: Boolean(stats.invertControls) },
  };
  for (const key of MOVEMENT_FIELDS) p[key] = serverPlayer[key];
  return p;
}
