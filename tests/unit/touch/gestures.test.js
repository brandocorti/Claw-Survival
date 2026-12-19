import { describe, it, expect } from 'vitest';
import {
  TOUCH_TUNING, snapDirection, followBase, createSwipeTracker, addSwipeSample, directionAt, TouchModel,
} from '../../../src/client/touch/gestures.js';

const W = 844; // iPhone 14 landscape width (CSS px); a roll swipe needs 22% = ~186 px

/** Moves finger `id` from (x0,y0) to (x1,y1) in `steps` events over `ms`, starting at time t0. */
function drag(model, id, x0, y0, x1, y1, t0, ms, steps = 10) {
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    model.move(id, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, t0 + ms * f);
  }
  return t0 + ms;
}

describe('snapDirection', () => {
  it('stands still inside the dead zone', () => {
    expect(snapDirection(5, 5)).toEqual({ x: 0, y: 0 });
  });
  it.each([
    ['right', 30, 0, 1, 0],
    ['left', -30, 0, -1, 0],
    ['down', 0, 30, 0, 1],
    ['up', 0, -30, 0, -1],
  ])('%s is an exact unit direction', (_name, dx, dy, x, y) => {
    expect(snapDirection(dx, dy)).toEqual({ x, y });
  });
  it('snaps to 16 directions at full speed', () => {
    const a = (deg) => { const r = (deg * Math.PI) / 180; return snapDirection(40 * Math.cos(r), 40 * Math.sin(r)); };
    expect(a(10)).toEqual(snapDirection(40, 0)); // 10° -> 0°
    expect(a(12)).toEqual(a(22.5)); // 12° -> 22.5°
    const d = a(33);
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1, 6);
  });
  it('gives the same direction for small finger wobbles (no network spam)', () => {
    expect(snapDirection(40, 1)).toEqual(snapDirection(41, -2));
  });
});

describe('followBase (floating joystick)', () => {
  it('stays put while the finger is inside the ring', () => {
    expect(followBase({ x: 0, y: 0 }, { x: 30, y: 0 }, 48)).toEqual({ x: 0, y: 0 });
  });
  it('is pulled along, exactly one radius behind, when the finger goes further', () => {
    expect(followBase({ x: 0, y: 0 }, { x: 100, y: 0 }, 48)).toEqual({ x: 52, y: 0 });
  });
});

describe('roll swipe detection', () => {
  const swipe = (dx, dy, ms) => {
    const tr = createSwipeTracker();
    let hits = 0;
    for (let i = 0; i <= 10; i++) {
      if (addSwipeSample(tr, 100 + (dx * i) / 10, 200 + (dy * i) / 10, (ms * i) / 10, W)) hits++;
    }
    return hits;
  };
  it('a fast long left-to-right swipe rolls exactly once', () => {
    expect(swipe(400, 0, 200)).toBe(1);
  });
  it('walking right (a slow drag) never rolls', () => {
    expect(swipe(250, 0, 1200)).toBe(0);
  });
  it('a quick short flick right (joystick move) does not roll', () => {
    expect(swipe(60, 0, 80)).toBe(0);
  });
  it('right to left does not roll', () => {
    expect(swipe(-400, 0, 200)).toBe(0);
  });
  it('a steep diagonal does not roll', () => {
    expect(swipe(250, 250, 200)).toBe(0);
  });
  it('two separate swipes roll twice', () => {
    const tr = createSwipeTracker();
    let hits = 0;
    for (const start of [0, 600]) {
      for (let i = 0; i <= 10; i++) if (addSwipeSample(tr, 100 + 30 * i, 200, start + 20 * i, W)) hits++;
    }
    expect(hits).toBe(2);
  });
  it('uses the tuning numbers', () => {
    expect(TOUCH_TUNING.swipeMinFraction * W).toBeCloseTo(185.68, 2);
  });
});

describe('directionAt', () => {
  it('finds the direction in use at a time', () => {
    const h = [{ t: 0, x: 0, y: 0 }, { t: 100, x: 0, y: -1 }, { t: 200, x: 1, y: 0 }];
    expect(directionAt(h, 150)).toEqual({ x: 0, y: -1 });
    expect(directionAt(h, -5)).toEqual({ x: 0, y: 0 });
  });
});

describe('TouchModel', () => {
  const setup = () => { const m = new TouchModel(); m.setScreenWidth(W); return m; };

  it('walks while the finger is dragged and stops when it lifts', () => {
    const m = setup();
    m.down(1, 200, 200, 0);
    m.move(1, 200, 160, 16);
    expect(m.read(16)).toEqual({ moveX: 0, moveY: -1, roll: false });
    m.up(1);
    expect(m.read(32)).toEqual({ moveX: 0, moveY: 0, roll: false });
  });

  it('a cancelled finger (call, notification) stops the hero too', () => {
    const m = setup();
    m.down(1, 200, 200, 0);
    m.move(1, 240, 200, 16);
    m.up(1); // pointercancel is handled the same as pointerup
    expect(m.read(32).moveX).toBe(0);
  });

  it('walking right does not roll', () => {
    const m = setup();
    m.down(1, 200, 200, 0);
    let t = 0;
    for (let i = 0; i < 60; i++) { t += 16; m.move(1, 200 + i * 3, 200, t); expect(m.read(t).roll).toBe(false); }
  });

  it('two fingers: walk up with one, swipe with the other -> one roll, in the walking direction', () => {
    const m = setup();
    m.down(1, 150, 250, 0);
    m.move(1, 150, 200, 16);
    for (let t = 16; t <= 200; t += 16) m.read(t); // walking up for a while
    m.down(2, 400, 200, 210);
    drag(m, 2, 400, 200, 700, 205, 210, 150);
    const frame = m.read(380);
    expect(frame).toEqual({ moveX: 0, moveY: -1, roll: true });
    expect(m.read(396)).toEqual({ moveX: 0, moveY: -1, roll: false }); // still walking, no second roll
  });

  it('a same-finger swipe rolls the way the hero walked BEFORE the swipe, then the joystick restarts', () => {
    const m = setup();
    m.down(1, 300, 200, 0);
    m.move(1, 300, 250, 16); // walk down
    for (let t = 16; t <= 300; t += 16) m.read(t);
    drag(m, 1, 300, 250, 620, 250, 300, 160);
    expect(m.read(470)).toEqual({ moveX: 0, moveY: 1, roll: true });
    expect(m.read(486)).toEqual({ moveX: 0, moveY: 0, roll: false }); // re-anchored: stand still
  });

  it('a swipe from standing still rolls with no direction (the sim uses the auto-aim)', () => {
    const m = setup();
    m.down(1, 200, 200, 0);
    drag(m, 1, 200, 200, 500, 200, 0, 150);
    expect(m.read(160)).toEqual({ moveX: 0, moveY: 0, roll: true });
  });

  it('while a menu is open, touches are ignored and fingers are released', () => {
    const m = setup();
    m.down(1, 200, 200, 0);
    m.move(1, 260, 200, 16);
    m.setBlocked(true);
    expect(m.read(32)).toEqual({ moveX: 0, moveY: 0, roll: false });
    m.down(2, 200, 200, 40);
    m.move(2, 260, 200, 56);
    expect(m.read(56).moveX).toBe(0);
    m.setBlocked(false);
    m.down(3, 200, 200, 70);
    m.move(3, 260, 200, 86);
    expect(m.read(86).moveX).toBe(1);
  });
});
