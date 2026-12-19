// The online transport with client-side prediction: your own player is drawn where you
// are going now, not where the last snapshot (one round trip old) put it; a frozen island
// (card choice, shop, boss entrance) stops the prediction. A fake room stands in for Colyseus.
import { describe, it, expect } from 'vitest';
import { ColyseusTransport } from '../../../src/client/network/ColyseusTransport.js';
import { encodeSnapshot, decodeSnapshot, withAck } from '../../../src/shared/net/snapshot.js';
import { createWorld, addPlayer, drainEvents } from '../../../src/shared/sim/world.js';
import { OPEN_ROOM, TEST_CONFIG, TEST_ENEMY_TYPES } from '../helpers/fixtures.js';

const STILL = { moveX: 0, moveY: 0, roll: false, pick: null, interact: false, shop: null };
const RIGHT = { ...STILL, moveX: 1 };

function fakeRoom(sessionId) {
  const sent = [];
  return {
    sessionId, sent, state: { players: new Map() },
    send: (type, msg) => sent.push({ type, msg }),
    onMessage: () => () => {},
    leave: () => Promise.resolve(),
  };
}

/** A decoded snapshot of our island at server time `time`, island tick `tick`, player at x. */
function ownSnapshot(time, tick, x, ack = { seq: 1, tick: 0 }, stats = {}) {
  const world = createWorld({ config: TEST_CONFIG, arena: OPEN_ROOM, spawning: false, enemyTypes: TEST_ENEMY_TYPES });
  const p = addPlayer(world, 'me');
  p.x = x;
  Object.assign(p.stats, stats);
  world.tick = tick;
  return decodeSnapshot(JSON.parse(JSON.stringify(withAck(encodeSnapshot(world, drainEvents(world), time, 'island:me'), ack))), TEST_CONFIG);
}

function makeTransport(config = TEST_CONFIG) {
  let now = 0;
  const transport = new ColyseusTransport({ room: fakeRoom('me'), config, arena: OPEN_ROOM, now: () => now });
  return { transport, setNow: (t) => { now = t; } };
}

/** Holds `input` for `seconds`, one 60 Hz frame at a time, from `start`. */
function hold(transport, setNow, input, start, seconds) {
  for (let t = start; t <= start + seconds + 1e-9; t += 1 / 60) {
    setNow(t);
    transport.update(16, input);
  }
}

/** Where the views draw our player (same interpolation as PlayerView). */
function drawnX(transport) {
  const p = transport.getLocalPlayer();
  return p.prevX + (p.x - p.prevX) * transport.alpha;
}

describe('online transport: client-side prediction', () => {
  it('draws our own player moving at once while the snapshots still show it standing', () => {
    const { transport, setNow } = makeTransport();
    transport.acceptSnapshot(ownSnapshot(1.0, 60, 50), 1.0);
    hold(transport, setNow, RIGHT, 1.0, 0.2);

    // No snapshot has moved the player, but 0.2 s at moveSpeed has passed on screen.
    expect(drawnX(transport)).toBeGreaterThan(50 + TEST_CONFIG.player.moveSpeed * 0.15);
  });

  it('without prediction our player waits for the server, like before', () => {
    const config = { ...TEST_CONFIG, net: { ...TEST_CONFIG.net, prediction: { ...TEST_CONFIG.net.prediction, enabled: false } } };
    const { transport, setNow } = makeTransport(config);
    transport.acceptSnapshot(ownSnapshot(1.0, 60, 50), 1.0);
    hold(transport, setNow, RIGHT, 1.0, 0.2);
    expect(drawnX(transport)).toBeCloseTo(50, 1);
  });

  it('draws our player from the snapshots when the server sends no acks (a server from before prediction)', () => {
    const { transport, setNow } = makeTransport();
    transport.acceptSnapshot(ownSnapshot(1.0, 60, 50, null), 1.0);
    hold(transport, setNow, RIGHT, 1.0, 0.2);
    expect(drawnX(transport)).toBeCloseTo(50, 1);
  });

  it('does not predict under the input-delay curse: that delay is the point of the curse', () => {
    const { transport, setNow } = makeTransport();
    transport.acceptSnapshot(ownSnapshot(1.0, 60, 50, { seq: 1, tick: 0 }, { inputDelayTicks: 12 }), 1.0);
    hold(transport, setNow, RIGHT, 1.0, 0.2);
    expect(transport.predicting).toBe(false);
    expect(drawnX(transport)).toBeCloseTo(50, 1);
  });

  it('mirrors the inverted-controls curse: pressing right moves the predicted player left', () => {
    const { transport, setNow } = makeTransport();
    transport.acceptSnapshot(ownSnapshot(1.0, 60, 80, { seq: 1, tick: 0 }, { invertControls: true }), 1.0);
    hold(transport, setNow, RIGHT, 1.0, 0.2);
    expect(drawnX(transport)).toBeLessThan(80 - TEST_CONFIG.player.moveSpeed * 0.15);
  });

  it('stops predicting while the island is frozen (its tick does not move)', () => {
    const { transport, setNow } = makeTransport();
    transport.acceptSnapshot(ownSnapshot(1.0, 60, 50), 1.0);
    transport.acceptSnapshot(ownSnapshot(1.05, 60, 50), 1.05); // same island tick: frozen
    hold(transport, setNow, RIGHT, 1.05, 0.2);
    expect(transport.predicting).toBe(false);
    expect(drawnX(transport)).toBeCloseTo(50, 1);
  });
});
