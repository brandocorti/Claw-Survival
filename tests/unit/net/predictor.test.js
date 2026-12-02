// Client-side prediction (client/network/Predictor.js): the local player moves at once,
// and when the server's answer comes back the predictor lines its own ticks up with the
// server's, so a server that agrees causes no visible correction and one that disagrees
// is blended in. The "server" here is a real world stepped with the same inputs, late.
import { describe, it, expect } from 'vitest';
import { Predictor } from '../../../src/client/network/Predictor.js';
import { encodeSnapshot, decodeSnapshot } from '../../../src/shared/net/snapshot.js';
import { createWorld, addPlayer, drainEvents } from '../../../src/shared/sim/world.js';
import { updatePlayerMovement } from '../../../src/shared/sim/systems/movement.js';
import { OPEN_ROOM, TEST_CONFIG, TEST_ENEMY_TYPES } from '../helpers/fixtures.js';

const DT = 1 / TEST_CONFIG.sim.tickRate;
const RIGHT = { moveX: 1, moveY: 0, roll: false };
const UP = { moveX: 0, moveY: -1, roll: false };

/** A server-side island with one player, and a way to step only its movement. */
function serverIsland() {
  const world = createWorld({ config: TEST_CONFIG, arena: OPEN_ROOM, spawning: false, enemyTypes: TEST_ENEMY_TYPES });
  const player = addPlayer(world, 'me');
  return {
    world,
    player,
    step(input) {
      world.tick++;
      updatePlayerMovement(world, player, input, DT);
    },
    /** Our player as the client decodes it from a snapshot. */
    snapshotPlayer() {
      const data = JSON.parse(JSON.stringify(encodeSnapshot(world, drainEvents(world), world.tick)));
      return decodeSnapshot(data, TEST_CONFIG).players[0];
    },
  };
}

function makePredictor(server) {
  const predictor = new Predictor({ config: TEST_CONFIG, map: server.world.map });
  predictor.reset(server.snapshotPlayer());
  return predictor;
}

describe('client-side prediction', () => {
  it('moves the player on the very first tick, before the server knows about the key', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    const startX = predictor.player.x;
    predictor.step(RIGHT, 1);
    expect(predictor.player.x).toBeCloseTo(startX + TEST_CONFIG.player.moveSpeed * DT, 5);
  });

  it('a server that agrees causes no correction: the replay lands where the prediction was', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    // The client predicts 10 ticks right (message 1) and 10 ticks up (message 2).
    for (let i = 0; i < 10; i++) predictor.step(RIGHT, 1);
    for (let i = 0; i < 10; i++) predictor.step(UP, 2);
    const predicted = { x: predictor.player.x, y: predictor.player.y };

    // The server got message 1 at tick 0 and message 2 at tick 10, and has run 4 ticks of it.
    for (let i = 0; i < 10; i++) server.step(RIGHT);
    for (let i = 0; i < 4; i++) server.step(UP);
    const result = predictor.reconcile(server.snapshotPlayer(), { seq: 2, tick: 10 }, server.world.tick);

    expect(result).toBe('replayed');
    expect(predictor.history).toHaveLength(6); // the 6 ticks of message 2 the server has not run yet
    expect(predictor.player.x).toBeCloseTo(predicted.x, 1); // positions travel in tenths of a pixel
    expect(predictor.player.y).toBeCloseTo(predicted.y, 1);
    expect(Math.hypot(predictor.offsetX, predictor.offsetY)).toBeLessThan(0.1);
  });

  it('a server that disagrees wins, and the difference is blended in instead of jumping', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    for (let i = 0; i < 10; i++) predictor.step(RIGHT, 1);
    // The server ran the same 6 ticks, but from 12 pixels further down (say, it was pushed).
    server.player.y += 12;
    for (let i = 0; i < 6; i++) server.step(RIGHT);
    const drawnBefore = predictor.drawPosition(1);

    predictor.reconcile(server.snapshotPlayer(), { seq: 1, tick: 0 }, server.world.tick);

    expect(predictor.player.y).toBeCloseTo(server.player.y, 1); // the truth is the server's
    const drawnAfter = predictor.drawPosition(1);
    expect(drawnAfter.y).toBeCloseTo(drawnBefore.y, 1); // but on screen nothing jumped yet
    predictor.decay(1); // one second later the correction has faded out
    expect(predictor.drawPosition(1).y).toBeCloseTo(server.player.y, 1);
  });

  it('a correction too big to hide is applied at once', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    for (let i = 0; i < 4; i++) predictor.step(RIGHT, 1);
    server.player.x -= TEST_CONFIG.net.prediction.snapDistance + 10;
    for (let i = 0; i < 4; i++) server.step(RIGHT);
    predictor.reconcile(server.snapshotPlayer(), { seq: 1, tick: 0 }, server.world.tick);
    expect(predictor.offsetX).toBe(0);
    expect(predictor.drawPosition(1).x).toBeCloseTo(server.player.x, 1);
  });

  it('lines up a second answer about the same message after the first one dropped its confirmed ticks', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    for (let i = 0; i < 20; i++) predictor.step(RIGHT, 1);
    const predicted = predictor.player.x;
    for (let i = 0; i < 5; i++) server.step(RIGHT);
    predictor.reconcile(server.snapshotPlayer(), { seq: 1, tick: 0 }, server.world.tick); // drops 5 ticks
    for (let i = 0; i < 5; i++) server.step(RIGHT);

    const result = predictor.reconcile(server.snapshotPlayer(), { seq: 1, tick: 0 }, server.world.tick);

    expect(result).toBe('replayed');
    expect(predictor.history).toHaveLength(10); // 20 predicted, 10 confirmed
    expect(predictor.player.x).toBeCloseTo(predicted, 1);
  });

  it('counts a tick or two the server ran beyond our prediction as jitter, not a reason to start over', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    for (let i = 0; i < 10; i++) predictor.step(RIGHT, 1);
    for (let i = 0; i < 5; i++) predictor.step(UP, 2);
    for (let i = 0; i < 12; i++) server.step(RIGHT); // message 2 reached the server 2 ticks "late"
    expect(predictor.reconcile(server.snapshotPlayer(), { seq: 1, tick: 0 }, server.world.tick)).toBe('replayed');
    expect(predictor.history).toHaveLength(5);
  });

  it('waits while the server has not seen any of the predicted inputs yet', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    for (let i = 0; i < 5; i++) predictor.step(RIGHT, 7);
    const x = predictor.player.x;
    expect(predictor.reconcile(server.snapshotPlayer(), { seq: 6, tick: 0 }, 3)).toBe('waiting');
    expect(predictor.player.x).toBe(x);
  });

  it('starts over from the server when the server ran more ticks than were predicted', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    for (let i = 0; i < 3; i++) predictor.step(RIGHT, 1);
    for (let i = 0; i < 9; i++) server.step(RIGHT);
    expect(predictor.reconcile(server.snapshotPlayer(), { seq: 1, tick: 0 }, server.world.tick)).toBe('reset');
    expect(predictor.history).toHaveLength(0);
    expect(predictor.player.x).toBeCloseTo(server.player.x, 1);
  });

  it('replays a roll the same way the server runs it', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    const roll = { moveX: 1, moveY: 0, roll: true };
    predictor.step(roll, 1);
    for (let i = 0; i < 11; i++) predictor.step(RIGHT, 1);
    const predicted = predictor.player.x;
    server.step(roll);
    for (let i = 0; i < 5; i++) server.step(RIGHT);
    predictor.reconcile(server.snapshotPlayer(), { seq: 1, tick: 0 }, server.world.tick);
    expect(predictor.player.rolling).toBe(true);
    expect(predictor.player.x).toBeCloseTo(predicted, 1);
  });
});

describe('client-side prediction after a reset', () => {
  it('does not record more ticks of the message the server already counted, and waits for a new one', () => {
    const server = serverIsland();
    const predictor = makePredictor(server);
    for (let i = 0; i < 3; i++) predictor.step(RIGHT, 1);
    for (let i = 0; i < 9; i++) server.step(RIGHT);
    predictor.reconcile(server.snapshotPlayer(), { seq: 1, tick: 0 }, server.world.tick); // reset

    for (let i = 0; i < 4; i++) predictor.step(RIGHT, 1); // still message 1: the server's count is off
    expect(predictor.history).toHaveLength(0);
    for (let i = 0; i < 4; i++) server.step(RIGHT);
    expect(predictor.reconcile(server.snapshotPlayer(), { seq: 1, tick: 0 }, server.world.tick)).toBe('waiting');

    predictor.step(RIGHT, 2); // the new message: recorded again
    expect(predictor.history).toEqual([{ seq: 2, n: 0, input: RIGHT }]);
  });
});
