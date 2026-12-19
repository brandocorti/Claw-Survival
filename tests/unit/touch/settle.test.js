import { describe, it, expect } from 'vitest';
import { isPortrait, usableSize, makeSettler, SETTLE_DELAYS_MS } from '../../../src/client/touch/settle.js';

describe('isPortrait', () => {
  it('trusts the orientation media query over a stale size (iPhone right after rotating)', () => {
    // Turned to landscape, but innerWidth/innerHeight still report the old portrait size.
    expect(isPortrait({ mediaPortrait: false, width: 390, height: 844 })).toBe(false);
    // Turned to portrait, old landscape size still reported.
    expect(isPortrait({ mediaPortrait: true, width: 844, height: 390 })).toBe(true);
  });
  it('falls back to the size when the browser has no orientation answer', () => {
    expect(isPortrait({ mediaPortrait: null, width: 390, height: 844 })).toBe(true);
    expect(isPortrait({ width: 844, height: 390 })).toBe(false);
  });
});

describe('usableSize', () => {
  it('rejects mid-rotation readings', () => {
    expect(usableSize(0, 390)).toBe(false);
    expect(usableSize(844, NaN)).toBe(false);
    expect(usableSize(844, 390)).toBe(true);
  });
});

describe('makeSettler', () => {
  const fakeTimers = () => {
    const pending = new Map();
    let next = 1;
    return {
      set: (fn, ms) => { const id = next++; pending.set(id, { fn, ms }); return id; },
      clear: (id) => pending.delete(id),
      runAll: () => { const list = [...pending.values()].sort((a, b) => a.ms - b.ms); pending.clear(); list.forEach((t) => t.fn()); return list.length; },
      count: () => pending.size,
    };
  };
  it('checks again several times, up to 2 s after a rotation', () => {
    const t = fakeTimers();
    const settle = makeSettler(t.set, t.clear);
    let calls = 0;
    settle(() => calls++);
    expect(t.count()).toBe(SETTLE_DELAYS_MS.length);
    expect(Math.max(...SETTLE_DELAYS_MS)).toBeGreaterThanOrEqual(2000);
    t.runAll();
    expect(calls).toBe(SETTLE_DELAYS_MS.length);
  });
  it('rotating again quickly restarts the schedule instead of piling up checks', () => {
    const t = fakeTimers();
    const settle = makeSettler(t.set, t.clear);
    settle(() => {});
    settle(() => {});
    expect(t.count()).toBe(SETTLE_DELAYS_MS.length);
  });
});
