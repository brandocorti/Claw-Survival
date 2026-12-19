// Touch gestures for phones, as pure logic (no DOM), so every rule can be unit tested.
//
//  - The FIRST finger down is the joystick: drag it to walk. The joystick base appears where
//    the finger lands and follows it when dragged past the ring (a "floating" joystick).
//  - ANY finger making a fast, long swipe from left to right rolls once (replaces Space).
//    The roll goes the way the hero was walking just BEFORE the swipe began (a swipe with
//    the joystick finger would otherwise steer the roll to the right); standing still, the
//    simulation rolls toward the auto-aim direction, as Space does.
//  - Lifting or cancelling a finger (call, notification, finger off the screen) stops it.
//
// Directions are snapped to 16 at full speed: the online client sends a message every time
// the direction changes, so a raw analog stick would send one nearly every frame.

/** Every number that decides how the controls feel, in one place (CSS pixels, ms). */
export const TOUCH_TUNING = Object.freeze({
  /** The finger must move this far from the base before the hero walks. */
  deadZone: 8,
  /** Joystick ring radius; dragging further drags the base along. */
  radius: 48,
  /** How many directions the stick snaps to. */
  directions: 16,
  /** A roll swipe covers at least this share of the screen width, to the right... */
  swipeMinFraction: 0.22,
  /** ...within this many milliseconds... */
  swipeMaxMs: 250,
  /** ...and mostly sideways: vertical travel at most this times the horizontal travel. */
  swipeMaxSlope: 0.5,
  /** How long the movement history is kept (to find the direction before a swipe). */
  historyMs: 1000,
});

/** Rounds away float noise (cos(90°) = 6e-17) so equal directions compare equal; -0 -> 0. */
const clean = (v) => Math.round(v * 1e6) / 1e6 + 0;

/**
 * Finger offset from the joystick base -> walking direction, snapped to `directions`
 * at full speed, or (0, 0) inside the dead zone.
 * @returns {{ x: number, y: number }}
 */
export function snapDirection(dx, dy, deadZone = TOUCH_TUNING.deadZone, directions = TOUCH_TUNING.directions) {
  if (!(Math.hypot(dx, dy) > deadZone)) return { x: 0, y: 0 };
  const step = (Math.PI * 2) / directions;
  const angle = Math.round(Math.atan2(dy, dx) / step) * step;
  return { x: clean(Math.cos(angle)), y: clean(Math.sin(angle)) };
}

/**
 * Floating joystick: if the finger is further than `radius` from the base, the base is
 * pulled along so it stays exactly `radius` behind the finger.
 * @param {{ x: number, y: number }} base
 * @param {{ x: number, y: number }} finger
 * @param {number} radius
 */
export function followBase(base, finger, radius = TOUCH_TUNING.radius) {
  const dx = finger.x - base.x;
  const dy = finger.y - base.y;
  const d = Math.hypot(dx, dy);
  if (d <= radius) return base;
  return { x: finger.x - (dx / d) * radius, y: finger.y - (dy / d) * radius };
}

/** @returns {{ samples: {x:number,y:number,t:number}[], cooldownUntil: number }} */
export function createSwipeTracker() {
  return { samples: [], cooldownUntil: -Infinity };
}

/**
 * Feeds one finger position. Returns the swipe (once) when the finger has just covered
 * the roll distance to the right, fast and mostly sideways; otherwise null. After a swipe
 * the tracker rests for `swipeMaxMs`, so one long swipe can never roll twice.
 * @param {ReturnType<typeof createSwipeTracker>} tracker
 * @param {number} screenWidth - CSS px
 * @returns {null | { startX: number, startY: number, startTime: number, endX: number, endY: number, endTime: number }}
 */
export function addSwipeSample(tracker, x, y, t, screenWidth, tuning = TOUCH_TUNING) {
  if (t < tracker.cooldownUntil) return null;
  const { samples } = tracker;
  samples.push({ x, y, t });
  while (samples.length > 0 && t - samples[0].t > tuning.swipeMaxMs) samples.shift();
  const minDistance = tuning.swipeMinFraction * screenWidth;
  for (const s of samples) {
    const dx = x - s.x;
    if (dx >= minDistance && Math.abs(y - s.y) <= tuning.swipeMaxSlope * dx) {
      tracker.samples = [];
      tracker.cooldownUntil = t + tuning.swipeMaxMs;
      return { startX: s.x, startY: s.y, startTime: s.t, endX: x, endY: y, endTime: t };
    }
  }
  return null;
}

/**
 * The walking direction that was in use at time `t` (the last entry at or before it).
 * @param {{ t: number, x: number, y: number }[]} history - oldest first
 */
export function directionAt(history, t) {
  let found = { x: 0, y: 0 };
  for (const h of history) {
    if (h.t > t) break;
    found = { x: h.x, y: h.y };
  }
  return found;
}

/**
 * All fingers on the screen -> one PlayerInput-like { moveX, moveY, roll } per frame.
 * Times are milliseconds on one clock (event.timeStamp and performance.now() share it).
 */
export class TouchModel {
  constructor(tuning = TOUCH_TUNING) {
    this.tuning = tuning;
    /** @type {Map<number, { tracker: ReturnType<typeof createSwipeTracker> }>} */
    this.fingers = new Map();
    /** The joystick finger, or null. */
    this.mover = null;
    /** Directions given to the game, newest last, to know which way the hero walked before a swipe. */
    this.history = [];
    this.rollQueued = false;
    this.rollDir = null;
    this.blocked = false;
    this.screenWidth = 800;
    /** The last swipe, for the trail flash; the view clears it. */
    this.lastSwipe = null;
  }

  setScreenWidth(width) {
    if (width > 0) this.screenWidth = width;
  }

  /** While a menu, card choice or cutscene is up, touches belong to it: drop every finger. */
  setBlocked(blocked) {
    this.blocked = Boolean(blocked);
    if (this.blocked) {
      this.releaseAll();
      this.rollQueued = false;
      this.rollDir = null;
    }
  }

  down(id, x, y, t) {
    if (this.blocked || this.fingers.has(id)) return;
    const finger = { tracker: createSwipeTracker() };
    addSwipeSample(finger.tracker, x, y, t, this.screenWidth, this.tuning);
    this.fingers.set(id, finger);
    if (!this.mover) this.mover = { id, base: { x, y }, pos: { x, y } };
  }

  move(id, x, y, t) {
    const finger = this.fingers.get(id);
    if (!finger) return;
    const isMover = this.mover?.id === id;
    if (isMover) {
      this.mover.pos = { x, y };
      // Just after a swipe with this finger, the rest of the same fast stroke is not a walk:
      // the base rides along with the finger, so the hero stands still until a real drag.
      this.mover.base = t < finger.tracker.cooldownUntil
        ? { x, y }
        : followBase(this.mover.base, this.mover.pos, this.tuning.radius);
    }
    const swipe = addSwipeSample(finger.tracker, x, y, t, this.screenWidth, this.tuning);
    if (!swipe) return;
    this.rollQueued = true;
    // The way the hero walked just before this swipe started (not the swipe's own pull).
    this.rollDir = directionAt(this.history, swipe.startTime - 1);
    this.lastSwipe = swipe;
    // A swipe with the joystick finger: restart the joystick where the finger is now.
    if (isMover) this.mover.base = { x, y };
  }

  /**
   * The ROLL button was pressed: one roll, exactly like pressing Space once. Unlike a swipe it
   * keeps the current walking direction (no direction override), so the roll goes where the
   * hero walks, or toward the auto-aim when standing still. Ignored while a menu has the touches.
   */
  queueRoll() {
    if (this.blocked) return;
    this.rollQueued = true;
    this.rollDir = null;
  }

  /** Finger lifted, or cancelled by the browser: it stops counting at once. */
  up(id) {
    this.fingers.delete(id);
    if (this.mover?.id === id) this.mover = null;
  }

  releaseAll() {
    this.fingers.clear();
    this.mover = null;
  }

  /** @returns {{ x: number, y: number }} the joystick's current direction */
  direction() {
    if (!this.mover) return { x: 0, y: 0 };
    const { base, pos } = this.mover;
    return snapDirection(pos.x - base.x, pos.y - base.y, this.tuning.deadZone, this.tuning.directions);
  }

  /**
   * Call once per frame.
   * @param {number} t - now (ms)
   * @returns {{ moveX: number, moveY: number, roll: boolean }}
   */
  read(t) {
    const dir = this.direction();
    this.history.push({ t, x: dir.x, y: dir.y });
    while (this.history.length > 1 && t - this.history[0].t > this.tuning.historyMs) this.history.shift();
    const out = { moveX: dir.x, moveY: dir.y, roll: false };
    if (this.rollQueued) {
      out.roll = true;
      if (this.rollDir) {
        out.moveX = this.rollDir.x;
        out.moveY = this.rollDir.y;
      }
      this.rollQueued = false;
      this.rollDir = null;
    }
    return out;
  }
}
