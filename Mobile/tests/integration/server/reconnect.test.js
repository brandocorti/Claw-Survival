// Reconnection over real WebSockets: a player whose connection drops keeps their seat for a
// grace period (config.net.reconnectGraceSeconds), their island frozen, and comes back as the
// same player. A drop is made with the SDK's own non-consented close: room.leave(false).
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { createGameServer, ROOM_NAME } from '../../../src/server/createServer.js';
import { getMatchPlayer } from '../../../src/shared/sim/match.js';
import { damagePlayer } from '../../../src/shared/sim/systems/damage.js';
import { grantXp } from '../../../src/shared/sim/systems/xp.js';

let server;
let endpoint;
const rooms = [];

beforeAll(async () => {
  server = createGameServer();
  await server.listen(0);
  endpoint = `ws://localhost:${server.transport.server.address().port}`;
});
afterEach(async () => {
  await Promise.all(rooms.splice(0).map((r) => r.leave().catch(() => {})));
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const serverRoom = (code) => matchMaker.getLocalRoomById(code);
async function connect(fn) {
  const room = await fn(new Client(endpoint));
  room.reconnection.enabled = false; // the tests decide when a client comes back
  rooms.push(room);
  return room;
}
async function until(check, ms = 4000, what = 'condition') {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error(`timed out waiting for ${what}`);
    await sleep(20);
  }
}
/** Drops the connection without consent (like a locked phone); the server calls onDrop. */
async function drop(room) {
  rooms.splice(rooms.indexOf(room), 1);
  await room.leave(false).catch(() => {});
}
/** Comes back with the reconnection token, as the client does on its own. */
async function comeBack(room) {
  const again = await new Client(endpoint).reconnect(room.reconnectionToken);
  again.reconnection.enabled = false;
  rooms.push(again);
  return again;
}
/** Host + guest in a started match; the grace period shortened for the test. */
async function startedMatch(graceSeconds = 2, options = {}) {
  const host = await connect((c) => c.create(ROOM_NAME, { name: 'Ana', ...options }));
  const guest = await connect((c) => c.joinById(host.roomId, { name: 'Bea' }));
  const sr = serverRoom(host.roomId);
  sr.config.net.reconnectGraceSeconds = graceSeconds;
  await until(() => host.state?.players?.size === 2, 4000, 'both in the lobby');
  host.send('start');
  await until(() => sr.match.phase === 'waves', 4000, 'match start');
  for (const e of sr.match.players) getMatchPlayer(sr.match, e.id).pveImmune = true;
  return { host, guest, sr };
}
const entry = (sr, id) => sr.match.players.find((e) => e.id === id);
const kill = (sr, id) => {
  const p = getMatchPlayer(sr.match, id);
  p.pveImmune = false;
  p.invulnerableTime = 0;
  damagePlayer(entry(sr, id).world, p, 999);
};

describe('reconnection', () => {
  it('a dropped player is shown as away, their island frozen, and comes back as the same player', async () => {
    const { host, guest, sr } = await startedMatch(3);
    await sleep(400);
    const id = guest.sessionId;
    const world = entry(sr, id).world;
    const before = { time: world.time, level: getMatchPlayer(sr.match, id).level, health: getMatchPlayer(sr.match, id).health };
    await drop(guest);
    await until(() => host.state.players.get(id)?.away === true, 3000, 'away on the host');
    expect(host.state.players.get(id).connected).toBe(true);
    expect(host.state.players.get(id).alive).toBe(true);
    const frozenAt = world.time;
    await sleep(600);
    expect(world.time).toBe(frozenAt); // frozen while away
    const back = await comeBack(guest);
    expect(back.sessionId).toBe(id);
    await until(() => host.state.players.get(id)?.away === false, 3000, 'back on the host');
    expect(entry(sr, id).world).toBe(world); // same island
    expect(getMatchPlayer(sr.match, id).level).toBe(before.level);
    expect(getMatchPlayer(sr.match, id).health).toBe(before.health);
    await until(() => world.time > frozenAt + 0.2, 3000, 'island running again');
    expect(sr.match.phase).toBe('waves');
  });

  it('after the grace period a dropped player is out; the other keeps playing', async () => {
    const { host, guest, sr } = await startedMatch(1);
    const id = guest.sessionId;
    await drop(guest);
    await until(() => host.state.players.get(id)?.away === true, 3000, 'away');
    await until(() => host.state.players.get(id)?.connected === false, 4000, 'out after grace');
    expect(host.state.players.get(id).alive).toBe(false);
    expect(host.state.players.get(id).away).toBe(false);
    const hostWorld = entry(sr, host.sessionId).world;
    const t = hostWorld.time;
    await sleep(300);
    expect(hostWorld.time).toBeGreaterThan(t);
    expect(sr.match.phase).toBe('waves');
  });

  it('leaving on purpose is immediate, with no grace period', async () => {
    const { host, guest } = await startedMatch(30);
    const id = guest.sessionId;
    rooms.splice(rooms.indexOf(guest), 1);
    await guest.leave(); // consented (MENU / Leave the match)
    await until(() => host.state.players.get(id)?.connected === false, 2000, 'out at once');
    expect(host.state.players.get(id).away).toBe(false);
  });

  it('a drop during a level-up card choice: the choice is still there and works after reconnecting', async () => {
    const { guest, sr } = await startedMatch(3);
    const id = guest.sessionId;
    const w = entry(sr, id).world;
    grantXp(w, getMatchPlayer(sr.match, id), 50);
    await until(() => Boolean(getMatchPlayer(sr.match, id).cardChoice), 3000, 'card offer');
    await drop(guest);
    await sleep(300);
    const back = await comeBack(guest);
    expect(getMatchPlayer(sr.match, id).cardChoice).toBeTruthy();
    // 50 XP is several level-ups: picking one card opens the next choice, so count what is left.
    const waiting = getMatchPlayer(sr.match, id).pendingLevelUps;
    back.send('pickCard', { index: 0 });
    await until(() => getMatchPlayer(sr.match, id).pendingLevelUps < waiting, 3000, 'card picked');
  });

  it('a drop during the Gulag duel that never comes back: the other player wins the duel (no stuck match)', async () => {
    const { host, guest, sr } = await startedMatch(1);
    kill(sr, host.sessionId);
    await until(() => entry(sr, host.sessionId).inGulag, 3000, 'host in the Gulag');
    kill(sr, guest.sessionId);
    await until(() => sr.match.gulag?.mode === 'duel', 4000, 'duel');
    await drop(guest);
    await until(() => sr.match.gulag?.mode !== 'duel' || sr.match.phase === 'over', 6000, 'duel decided');
    const hostEntry = entry(sr, host.sessionId);
    expect(entry(sr, guest.sessionId).eliminated).toBe(true);
    expect(hostEntry.eliminated).toBe(false);
  });

  it('a spectator who drops and comes back still watches the same player', { timeout: 20000 }, async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Ana', bots: 2, botsTough: true }));
    const sr = serverRoom(host.roomId);
    sr.config.net.reconnectGraceSeconds = 3;
    await until(() => host.state?.players?.size === 3, 4000, 'bots');
    host.send('start');
    await until(() => sr.match.phase === 'waves', 4000, 'start');
    const me = entry(sr, host.sessionId);
    me.gulagUsed = true;
    kill(sr, host.sessionId);
    await until(() => entry(sr, host.sessionId).eliminated, 4000, 'out');
    // The game asks to watch someone once the player is out (GameScene does this after a delay).
    host.send('spectate', { step: 1 });
    await until(() => sr.watching.has(host.sessionId), 6000, 'spectating');
    await sleep(200);
    const watched = sr.watching.get(host.sessionId);
    await drop(host);
    await sleep(300);
    expect(sr.watching.get(host.sessionId)).toBe(watched);
    const back = await comeBack(host);
    expect(back.sessionId).toBe(host.sessionId);
    expect(sr.watching.get(host.sessionId)).toBe(watched);
  });

  it('the only human drops (with bots): the room stays open during the grace period', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Ana', bots: 1 }));
    const sr = serverRoom(host.roomId);
    sr.config.net.reconnectGraceSeconds = 3;
    await until(() => host.state?.players?.size === 2, 4000, 'bot');
    host.send('start');
    await until(() => sr.match.phase === 'waves', 4000, 'start');
    await drop(host);
    await sleep(500);
    expect(serverRoom(host.roomId)).toBeTruthy();
    const back = await comeBack(host);
    expect(back.sessionId).toBe(host.sessionId);
  });

  it('one player is away and the other leaves on purpose: the room stays open for the one coming back', async () => {
    const { host, guest, sr } = await startedMatch(3);
    const code = host.roomId;
    await drop(guest);
    await until(() => entry(sr, guest.sessionId).away === true, 3000, 'guest away');
    rooms.splice(rooms.indexOf(host), 1);
    await host.leave();
    await sleep(300);
    expect(serverRoom(code)).toBeTruthy();
    const back = await comeBack(guest);
    expect(back.sessionId).toBe(guest.sessionId);
  });

  it('the host drops in the lobby (e.g. to send the code) and comes back still the host; the room works', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Ana' }));
    const sr = serverRoom(host.roomId);
    sr.config.net.reconnectGraceSeconds = 3;
    const guest = await connect((c) => c.joinById(host.roomId, { name: 'Bea' }));
    await until(() => guest.state?.players?.size === 2, 4000, 'lobby');
    await drop(host);
    await until(() => guest.state.players.get(host.sessionId)?.away === true, 3000, 'host away');
    expect(guest.state.players.size).toBe(2);
    expect(guest.state.hostId).toBe(host.sessionId);
    const back = await comeBack(host);
    await until(() => guest.state.players.get(host.sessionId)?.away === false, 3000, 'host back');
    back.send('start');
    await until(() => sr.match.phase === 'waves', 3000, 'host can still start');
  });

  it('a curse sent to an away player waits and lands when they are back', async () => {
    const { host, guest, sr } = await startedMatch(3);
    const id = guest.sessionId;
    await drop(guest);
    await until(() => entry(sr, id).away === true, 3000, 'away');
    entry(sr, id).pendingCurses.push({ curseId: 'slow', senderId: host.sessionId });
    await sleep(300);
    expect(entry(sr, id).pendingCurses).toHaveLength(1);
    await comeBack(guest);
    await until(() => getMatchPlayer(sr.match, id).effects.some((e) => e.id === 'slow'), 3000, 'curse delivered');
  });
});
