import { describe, it, expect } from 'vitest';
import { ROLL_BUTTON, rollButtonRect, cooldownLeft, rollButtonVisible } from '../../../src/client/touch/rollButton.js';
import { TouchModel } from '../../../src/client/touch/gestures.js';

const GAME_W = 480;
const GAME_H = 270;
// The canvas on screen, fit-to-screen (M1): height decides, centred.
const canvasFor = (vw, vh) => {
  const zoom = Math.min(vw / GAME_W, vh / GAME_H);
  const width = GAME_W * zoom;
  const height = GAME_H * zoom;
  return { left: (vw - width) / 2, top: (vh - height) / 2, width, height };
};

describe('rollButtonRect', () => {
  it.each([
    ['iPhone SE', 667, 375],
    ['iPhone 14', 844, 390],
    ['Pixel 7', 915, 412],
    ['iPad landscape', 1024, 768],
  ])('%s: round, 64 px, bottom centre, on the game picture, above the boss bar', (_n, vw, vh) => {
    const c = canvasFor(vw, vh);
    const r = rollButtonRect(c, GAME_W);
    const zoom = c.width / GAME_W;
    expect(r.size).toBeGreaterThanOrEqual(64);
    expect(r.centerX).toBeCloseTo(vw / 2, 6); // bottom centre
    expect(r.top).toBeGreaterThanOrEqual(c.top); // on the picture
    expect(r.top + r.size).toBeLessThanOrEqual(c.top + c.height);
    const bossTop = c.top + ROLL_BUTTON.bossBarTopGame * zoom;
    expect(r.top + r.size).toBeLessThan(bossTop); // never covers the boss bar
    expect(bossTop - (r.top + r.size)).toBeCloseTo(ROLL_BUTTON.gapGame * zoom, 6);
  });

  it('stays clear of the minimap (bottom right) and the hint text (bottom left)', () => {
    const c = canvasFor(844, 390);
    const r = rollButtonRect(c, GAME_W);
    const zoom = c.width / GAME_W;
    expect(r.left + r.size).toBeLessThan(c.left + 419 * zoom); // minimap starts at game x 419
    expect(r.left).toBeGreaterThan(c.left + 170 * zoom); // hint ends around game x 165
  });
});

describe('cooldownLeft', () => {
  it('full while rolling, empties with the cooldown, 0 when ready', () => {
    expect(cooldownLeft({ alive: true, rolling: true, rollCooldown: 0 }, 0.45)).toBe(1);
    expect(cooldownLeft({ alive: true, rolling: false, rollCooldown: 0.45 }, 0.45)).toBe(1);
    expect(cooldownLeft({ alive: true, rolling: false, rollCooldown: 0.225 }, 0.45)).toBeCloseTo(0.5, 6);
    expect(cooldownLeft({ alive: true, rolling: false, rollCooldown: 0 }, 0.45)).toBe(0);
  });
  it('ready (0) when there is no player, a dead one, or no cooldown configured', () => {
    expect(cooldownLeft(null, 0.45)).toBe(0);
    expect(cooldownLeft({ alive: false, rolling: true }, 0.45)).toBe(0);
    expect(cooldownLeft({ alive: true, rollCooldown: 0.3 }, 0)).toBe(0);
  });
});

describe('rollButtonVisible', () => {
  it('only on touch devices while the hero can be controlled', () => {
    expect(rollButtonVisible({ touch: true, blocked: false })).toBe(true);
    expect(rollButtonVisible({ touch: false, blocked: false })).toBe(false); // desktop
    expect(rollButtonVisible({ touch: true, blocked: true })).toBe(false); // cards, shop, pause, cutscene, end
    expect(rollButtonVisible({ touch: true, blocked: false, spectating: true })).toBe(false);
    expect(rollButtonVisible({ touch: true, blocked: false, rotate: true })).toBe(false);
  });
});

describe('TouchModel.queueRoll (the ROLL button)', () => {
  const W = 844;
  it('one press = exactly one roll', () => {
    const m = new TouchModel(); m.setScreenWidth(W);
    m.queueRoll();
    expect(m.read(0).roll).toBe(true);
    expect(m.read(16).roll).toBe(false);
  });
  it('keeps the walking direction (like Space), and the hero keeps walking afterwards', () => {
    const m = new TouchModel(); m.setScreenWidth(W);
    m.down(1, 200, 200, 0);
    m.move(1, 200, 150, 16); // walking up
    m.read(16);
    m.queueRoll();
    expect(m.read(32)).toEqual({ moveX: 0, moveY: -1, roll: true });
    expect(m.read(48)).toEqual({ moveX: 0, moveY: -1, roll: false });
  });
  it('does nothing while a menu has the touches', () => {
    const m = new TouchModel(); m.setScreenWidth(W);
    m.setBlocked(true);
    m.queueRoll();
    expect(m.read(0).roll).toBe(false);
  });
});
