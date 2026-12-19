import { describe, it, expect } from 'vitest';
import { RECONNECT, retryPlan, configureReconnection, isStale } from '../../../src/client/network/reconnect.js';

describe('retryPlan', () => {
  it('keeps retrying for longer than the server grace period', () => {
    for (const grace of [10, 30, 60]) {
      const { totalMs } = retryPlan(grace);
      expect(totalMs).toBeGreaterThanOrEqual((grace + RECONNECT.extraSeconds) * 1000);
    }
  });
  it('never waits more than 2 s between tries (back in the app = back in the game quickly)', () => {
    const delays = [];
    retryPlan(30, RECONNECT, (a, d) => { const x = Math.floor(2 ** a * d); delays.push(x); return x; });
    const clamped = delays.map((x) => Math.min(RECONNECT.maxDelayMs, Math.max(RECONNECT.minDelayMs, x)));
    expect(Math.max(...clamped)).toBeLessThanOrEqual(2000);
  });
});

describe('configureReconnection', () => {
  it('tunes the SDK room for phones', () => {
    const room = { reconnection: { enabled: false, minUptime: 5000, maxRetries: 15, maxDelay: 5000, backoff: (a, d) => 2 ** a * d } };
    configureReconnection(room, 30);
    expect(room.reconnection.enabled).toBe(true);
    expect(room.reconnection.minUptime).toBe(1000);
    expect(room.reconnection.maxDelay).toBe(2000);
    expect(room.reconnection.maxRetries).toBe(retryPlan(30).maxRetries);
  });
  it('does nothing without a room', () => {
    expect(() => configureReconnection(null, 30)).not.toThrow();
  });
});

describe('isStale', () => {
  const base = { reconnecting: false, phase: 'waves', lastSnapshotAt: 10, now: 14 };
  it('no snapshot for more than 3 s during play: stale', () => {
    expect(isStale(base)).toBe(true);
  });
  it('recent snapshot: fine', () => {
    expect(isStale({ ...base, now: 12 })).toBe(false);
  });
  it('not while already reconnecting, hidden, or before the first snapshot', () => {
    expect(isStale({ ...base, reconnecting: true })).toBe(false);
    expect(isStale({ ...base, hidden: true })).toBe(false);
    expect(isStale({ ...base, lastSnapshotAt: null })).toBe(false);
  });
  it('not in the lobby or after the match (the server sends no snapshots then)', () => {
    expect(isStale({ ...base, phase: 'lobby' })).toBe(false);
    expect(isStale({ ...base, phase: 'over' })).toBe(false);
    expect(isStale({ ...base, phase: 'pvp' })).toBe(true);
  });
});
