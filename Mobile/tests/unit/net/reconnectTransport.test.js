// The online transport around a dropped connection: no input while reconnecting, a fresh
// start afterwards, a dead connection noticed after a few seconds without snapshots.
// A fake room stands in for the Colyseus SDK (onDrop / onReconnect signals, leave(consented)).
import { describe, it, expect } from 'vitest';
import { ColyseusTransport } from '../../../src/client/network/ColyseusTransport.js';
import { RECONNECT } from '../../../src/client/network/reconnect.js';
import { OPEN_ROOM, TEST_CONFIG } from '../helpers/fixtures.js';

const RIGHT = { moveX: 1, moveY: 0, roll: false, pick: null, interact: false, shop: null };

function signal() {
  const fns = new Set();
  const s = (fn) => fns.add(fn);
  s.remove = (fn) => fns.delete(fn);
  s.fire = (...a) => fns.forEach((fn) => fn(...a));
  s.size = () => fns.size;
  return s;
}
function fakeRoom() {
  const sent = [];
  const leaves = [];
  return {
    sessionId: 'me', sent, leaves,
    state: { phase: 'waves', players: new Map() },
    reconnection: { enabled: true, minUptime: 5000, maxRetries: 15, maxDelay: 5000, backoff: (a, d) => 2 ** a * d },
    onDrop: signal(),
    onReconnect: signal(),
    send: (type, msg) => sent.push({ type, msg }),
    onMessage: () => () => {},
    leave: (consented = true) => { leaves.push(consented); return Promise.resolve(); },
  };
}
function make() {
  let now = 0;
  const room = fakeRoom();
  const transport = new ColyseusTransport({ room, config: TEST_CONFIG, arena: OPEN_ROOM, now: () => now });
  return { room, transport, setNow: (t) => { now = t; } };
}
const inputs = (room) => room.sent.filter((m) => m.type === 'input');

describe('online transport: reconnection', () => {
  it('tunes the SDK reconnection for phones', () => {
    const { room } = make();
    expect(room.reconnection.minUptime).toBe(RECONNECT.minUptimeMs);
    expect(room.reconnection.maxDelay).toBe(RECONNECT.maxDelayMs);
  });

  it('sends no input while reconnecting, and the held keys at once when back', () => {
    const { room, transport, setNow } = make();
    setNow(1); transport.sendInput(RIGHT);
    expect(inputs(room)).toHaveLength(1);
    room.onDrop.fire(1006, 'gone');
    expect(transport.reconnecting).toBe(true);
    for (let t = 1.1; t < 3; t += 0.1) { setNow(t); transport.sendInput(RIGHT); }
    expect(inputs(room)).toHaveLength(1); // nothing queued for a dead connection
    room.onReconnect.fire();
    expect(transport.reconnecting).toBe(false);
    setNow(3.01); transport.sendInput(RIGHT);
    expect(inputs(room)).toHaveLength(2);
    const [first, second] = inputs(room);
    expect(second.msg.seq).toBeGreaterThan(first.msg.seq); // sequence keeps counting up
  });

  it('starts the snapshot buffer over after reconnecting (no interpolation across the gap)', () => {
    const { room, transport } = make();
    const old = transport.buffer;
    room.onReconnect.fire();
    expect(transport.buffer).not.toBe(old);
    expect(transport.lastSnapshotAt).toBe(null);
  });

  it('a connection silent for more than 3 s during play is closed WITHOUT consent (so the SDK reconnects)', () => {
    const { room, transport, setNow } = make();
    transport.lastSnapshotAt = 10;
    setNow(12); expect(transport.checkConnection()).toBe(false);
    setNow(13.5); expect(transport.checkConnection()).toBe(true);
    expect(room.leaves).toEqual([false]);
    expect(transport.reconnecting).toBe(true);
    setNow(20); expect(transport.checkConnection()).toBe(false); // only once
  });

  it('leaving on purpose is a consented leave and removes the reconnect listeners', async () => {
    const { room, transport } = make();
    await transport.leave();
    expect(room.leaves).toEqual([true]);
    expect(room.onDrop.size()).toBe(0);
    expect(room.onReconnect.size()).toBe(0);
  });
});
