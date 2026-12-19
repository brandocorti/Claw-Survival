// The real room over real WebSockets: a Colyseus server on a free port and SDK
// clients in Node. Checks the parts unit tests cannot: room codes, joining by code,
// the host, bots, the server clock, and that bad messages cannot break the room.
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { createGameServer, ROOM_NAME } from '../../../src/server/createServer.js';
import { getMatchPlayer } from '../../../src/shared/sim/match.js';
import { damagePlayer } from '../../../src/shared/sim/systems/damage.js';
import { grantXp } from '../../../src/shared/sim/systems/xp.js';
import { EFFECT_TYPES } from '../../../src/shared/content/effects/index.js';
import { decodeSnapshot } from '../../../src/shared/net/snapshot.js';
import { CONFIG } from '../../../src/shared/config.js';

let server;
let endpoint;
const rooms = [];

beforeAll(async () => {
  server = createGameServer();
  await server.listen(0);
  const { port } = server.transport.server.address();
  endpoint = `ws://localhost:${port}`;
});

afterEach(async () => {
  await Promise.all(rooms.splice(0).map((r) => r.leave().catch(() => {})));
});

afterAll(async () => {
  await server.gracefullyShutdown(false);
});

/** Creates or joins and remembers the room so it is left after the test. */
async function connect(fn) {
  const room = await fn(new Client(endpoint));
  rooms.push(room);
  return room;
}
/** Waits until `check(state)` is true (state patches arrive a few times per second). */
async function waitFor(room, check, ms = 3000) {
  const start = Date.now();
  // The first full state arrives a moment after joining.
  while (!(room.state?.players && check(room.state))) {
    if (Date.now() - start > ms) throw new Error('timed out waiting for the room state');
    await new Promise((r) => setTimeout(r, 20));
  }
}
const serverRoom = (code) => matchMaker.getLocalRoomById(code);

describe('online room', () => {
  it('a new room gets a 4-character code and the creator is the host, in the lobby', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria' }));
    await waitFor(host, (s) => s.players.size === 1);
    expect(host.roomId).toMatch(/^[A-Z2-9]{4}$/);
    expect(host.state.code).toBe(host.roomId);
    expect(host.state.phase).toBe('lobby');
    expect(host.state.hostId).toBe(host.sessionId);
    expect(host.state.players.get(host.sessionId).name).toBe('Maria');
    expect(host.state.duration).toBe(300);
  });

  it('the server decides the match length, and every client is told it', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria', fast: true }));
    const guest = await connect((c) => c.joinById(host.roomId, { name: 'Leo' }));
    await waitFor(guest, (s) => s.players.size === 2);
    expect(guest.state.duration).toBe(100);
    expect(serverRoom(host.roomId).config.match.durationSeconds).toBe(100);
  });

  it('a second player joins with the code; only the host can start', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria' }));
    const guest = await connect((c) => c.joinById(host.roomId, { name: 'Leo' }));
    await waitFor(host, (s) => s.players.size === 2);

    guest.send('start');
    await new Promise((r) => setTimeout(r, 300));
    expect(host.state.phase).toBe('lobby');

    host.send('start');
    await waitFor(guest, (s) => s.phase === 'waves');
    // One arena per player on the server, each with its own clock, and both running.
    const match = serverRoom(host.roomId).match;
    const [a, b] = match.players.map((e) => e.world);
    const start = Date.now();
    while (a.time < 0.5 || b.time < 0.5) {
      if (Date.now() - start > 3000) throw new Error('the arenas did not run');
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(match.players.map((e) => e.id).sort()).toEqual([host.sessionId, guest.sessionId].sort());
    expect(a).not.toBe(b);
    expect(a.match).not.toBe(b.match);
  });

  it('cannot start alone, but can with bots from the create options', async () => {
    const alone = await connect((c) => c.create(ROOM_NAME, { name: 'Solo' }));
    await waitFor(alone, (s) => s.players.size === 1);
    alone.send('start');
    await new Promise((r) => setTimeout(r, 300));
    expect(alone.state.phase).toBe('lobby');

    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria', bots: 3 }));
    await waitFor(host, (s) => s.players.size === 4);
    const bots = [...host.state.players.values()].filter((p) => p.isBot);
    expect(bots.map((b) => b.name)).toEqual(['Bot 1', 'Bot 2', 'Bot 3']);
    host.send('start');
    await waitFor(host, (s) => s.phase === 'waves');
  });

  it('the host can add and remove bots in the lobby; a guest cannot', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria' }));
    const guest = await connect((c) => c.joinById(host.roomId, { name: 'Leo' }));
    await waitFor(host, (s) => s.players.size === 2);
    guest.send('addBot');
    host.send('addBot');
    host.send('addBot');
    await waitFor(host, (s) => s.players.size === 4);
    host.send('removeBot');
    await waitFor(host, (s) => s.players.size === 3);
    await new Promise((r) => setTimeout(r, 300));
    expect(host.state.players.size).toBe(3);
  });

  it('when the host leaves the lobby the next player becomes host', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria' }));
    const guest = await connect((c) => c.joinById(host.roomId, { name: 'Leo' }));
    await waitFor(guest, (s) => s.players.size === 2);
    await host.leave();
    await waitFor(guest, (s) => s.hostId === guest.sessionId && s.players.size === 1);
  });

  it('bad payloads are ignored: a client cannot move faster or pick a card that is not on offer', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Cheater', bots: 1 }));
    await waitFor(host, (s) => s.players.size === 2);
    host.send('start');
    await waitFor(host, (s) => s.phase === 'waves');
    const match = serverRoom(host.roomId).match;
    const me = getMatchPlayer(match, host.sessionId);
    const startX = me.x;

    for (const bad of ['garbage', null, [1, 2], { moveX: 'fast' }]) host.send('input', bad);
    host.send('pickCard', { index: 7 });
    host.send('pickCard', { index: -1 });
    host.send('pickCard', 'zero');
    host.send('input', { seq: 1, moveX: 50, moveY: 0, roll: false });
    const myWorld = match.players.find((e) => e.id === host.sessionId).world;
    const t0 = myWorld.time;
    await new Promise((r) => setTimeout(r, 500));
    const seconds = myWorld.time - t0;
    const maxSpeed = me.stats.moveSpeed; // the clamp keeps it at normal speed
    expect(me.x - startX).toBeGreaterThan(0);
    expect(me.x - startX).toBeLessThanOrEqual(maxSpeed * (seconds + 0.05));
    expect(me.abilities).toEqual({});
    expect(host.state.phase).toBe('waves'); // still connected, the room is still running
  });

  it('E at the salesman opens the shop on the server and freezes only that island', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria', bots: 1 }));
    await waitFor(host, (s) => s.players.size === 2);
    host.send('start');
    await waitFor(host, (s) => s.phase === 'waves');
    const match = serverRoom(host.roomId).match;
    const [mine, theirs] = [host.sessionId, `bot-1`].map((id) => match.players.find((e) => e.id === id).world);
    const me = getMatchPlayer(match, host.sessionId);
    me.x = mine.map.vendor.x - 16;
    me.y = mine.map.vendor.y;

    host.send('input', { seq: 1, moveX: 0, moveY: 0, roll: false, interact: true });
    const start = Date.now();
    while (!me.shopOpen) {
      if (Date.now() - start > 2000) throw new Error('the shop did not open');
      await new Promise((r) => setTimeout(r, 20));
    }
    const [t1, t2] = [mine.time, theirs.time];
    await new Promise((r) => setTimeout(r, 300));

    expect(mine.paused).toBe(true);
    expect(mine.time).toBe(t1);
    expect(theirs.time).toBeGreaterThan(t2);
    host.send('input', { seq: 2, moveX: 0, moveY: 0, roll: false, shop: 'close' });
    await new Promise((r) => setTimeout(r, 200));
    expect(me.shopOpen).toBe(false);
    expect(mine.time).toBeGreaterThan(t1);
  });

  it('a message type our client never sends disconnects the sender; the others play on', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria' }));
    const cheater = await connect((c) => c.joinById(host.roomId, { name: 'Cheater' }));
    await waitFor(host, (s) => s.players.size === 2);
    const left = new Promise((resolve) => cheater.onLeave(resolve));
    cheater.send('giveMeXp', { amount: 9999 });
    expect(await left).toBe(4002); // CloseCode.WITH_ERROR
    await waitFor(host, (s) => s.players.size === 1);
    expect(host.state.hostId).toBe(host.sessionId);
  });

  it('after a match ends, a client sending at a normal rate is not dropped', async () => {
    // Regression: Colyseus's per-second message limit reads the room clock. Stopping the
    // simulation loop with setSimulationInterval() leaves a stale handle behind, so nothing
    // advanced the clock any more: the one-second window never reset and every client was
    // dropped after maxMessagesPerSecond messages in total (seen in the browser: both
    // players disconnected a few seconds after the winner was shown).
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria', bots: 1 }));
    await waitFor(host, (s) => s.players.size === 2);
    host.send('start');
    await waitFor(host, (s) => s.phase === 'waves');
    // The bot dies in its arena, the host a little later: every run is over, so the match
    // ends and the host, who lasted longer, wins.
    const match = serverRoom(host.roomId).match;
    const eliminateNow = (id) => {
      const entry = match.players.find((e) => e.id === id);
      entry.gulagUsed = true;
      const p = getMatchPlayer(match, id);
      p.invulnerableTime = 0;
      p.pveImmune = false;
      damagePlayer(entry.world, p, 999);
    };
    eliminateNow('bot-1');
    await new Promise((r) => setTimeout(r, 200));
    expect(host.state.phase).toBe('waves'); // a death alone does not end the match
    eliminateNow(host.sessionId);
    await waitFor(host, (s) => s.phase === 'over' && s.winnerId === host.sessionId);

    let dropped = null;
    host.onLeave((code) => { dropped = code; });
    const perSecond = 20; // half the limit
    for (let i = 0; i < perSecond * 3; i++) {
      host.send('input', { seq: i, moveX: 0, moveY: 0, roll: false });
      await new Promise((r) => setTimeout(r, 1000 / perSecond));
    }
    await new Promise((r) => setTimeout(r, 200));
    expect(dropped).toBe(null);
  });

  it('once out, a player watches the others: next / previous, and on to the next when the watched one is out', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria', bots: 2, botsTough: true }));
    await waitFor(host, (s) => s.players.size === 3);
    /** Whose island the latest snapshot showed. */
    let island = null;
    host.onMessage('arena', (data) => { island = decodeSnapshot(data, CONFIG).players[0]?.id ?? island; });
    host.send('start');
    await waitFor(host, (s) => s.phase === 'waves');
    const match = serverRoom(host.roomId).match;
    const eliminateNow = (id) => {
      const entry = match.players.find((e) => e.id === id);
      entry.gulagUsed = true;
      const p = getMatchPlayer(match, id);
      p.invulnerableTime = 0;
      p.pveImmune = false;
      damagePlayer(entry.world, p, 999);
    };
    const islandBecomes = async (id, ms = 3000) => {
      const start = Date.now();
      while (island !== id) {
        if (Date.now() - start > ms) throw new Error(`still on ${island}, expected ${id}`);
        await new Promise((r) => setTimeout(r, 20));
      }
    };
    await islandBecomes(host.sessionId);

    host.send('spectate', { step: 1 }); // still playing: ignored
    await new Promise((r) => setTimeout(r, 200));
    expect(island).toBe(host.sessionId);

    eliminateNow(host.sessionId);
    host.send('spectate', { step: 1 });
    await islandBecomes('bot-1');
    host.send('spectate', { step: 1 });
    await islandBecomes('bot-2');
    host.send('spectate', { step: -1 });
    await islandBecomes('bot-1');

    // The watched bot is out: its end shows for a moment, then the next player still playing.
    eliminateNow('bot-1');
    await new Promise((r) => setTimeout(r, CONFIG.net.spectateSwitchSeconds * 1000 * 0.5));
    expect(island).toBe('bot-1');
    await islandBecomes('bot-2', CONFIG.net.spectateSwitchSeconds * 1000 + 2000);
    expect(host.state.phase).toBe('waves');
  });

  it('a room code cannot be joined once the match has started', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria', bots: 1 }));
    await waitFor(host, (s) => s.players.size === 2);
    host.send('start');
    await waitFor(host, (s) => s.phase === 'waves');
    await expect(new Client(endpoint).joinById(host.roomId, { name: 'Late' })).rejects.toThrow();
  });

  it('a client can pick a curse card with targetId over WebSocket; bad or self targetIds are safely ignored', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria', bots: 1, botsTough: true }));
    await waitFor(host, (s) => s.players.size === 2);
    host.send('start');
    await waitFor(host, (s) => s.phase === 'waves');

    const match = serverRoom(host.roomId).match;
    const hostEntry = match.players.find((e) => e.id === host.sessionId);
    const me = getMatchPlayer(match, host.sessionId);
    const bot = getMatchPlayer(match, 'bot-1');

    // Grant XP for exactly 1 level-up so host opens a card choice containing a curse
    grantXp(hostEntry.world, me, 5);
    const start = Date.now();
    while (!me.cardChoice) {
      if (Date.now() - start > 2000) throw new Error('card choice did not open');
      await new Promise((r) => setTimeout(r, 20));
    }

    const curseIdx = me.cardChoice.findIndex((id) => EFFECT_TYPES[id]?.kind === 'debuff');
    expect(curseIdx).toBeGreaterThanOrEqual(0);
    const curseId = me.cardChoice[curseIdx];

    // Bad / self targetIds should be safely ignored without closing cardChoice or disconnecting
    for (const badTarget of [null, host.sessionId, 123, '']) {
      host.send('pickCard', { index: curseIdx, targetId: badTarget });
    }
    await new Promise((r) => setTimeout(r, 200));
    expect(me.cardChoice).not.toBe(null);
    expect(host.state.phase).toBe('waves');

    // Valid rival targetId delivers the curse to bot-1. Checked on the bot itself, not by
    // patching botEntry.world.events.push: every snapshot drains the events into a new array
    // (drainEvents), so a patched push stopped seeing events after 50 ms and the test only
    // passed on machines fast enough to deliver the curse before the next snapshot.
    // recentCurses records every delivered curse with its sender, instant ones included.
    const hasCurse = () => (bot.recentCurses ?? []).some((c) => c.curseId === curseId && c.sourceId === host.sessionId);
    host.send('pickCard', { index: curseIdx, targetId: 'bot-1' });
    const deliverStart = Date.now();
    while (me.cardChoice !== null || !hasCurse()) {
      if (Date.now() - deliverStart > 2000) throw new Error('curse was not delivered to bot-1');
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(me.cardChoice).toBe(null);
    expect(hasCurse()).toBe(true);
    expect(bot.alive).toBe(true);
  });

  it('streams Gulag and Final PvP snapshots when players enter Gulag and when 2+ beat the Crab Emperor', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria', bots: 1, botsTough: true }));
    await waitFor(host, (s) => s.players.size === 2);
    const snapshots = [];
    host.onMessage('arena', (data) => snapshots.push(decodeSnapshot(data, CONFIG)));

    host.send('start');
    await waitFor(host, (s) => s.phase === 'waves');

    const match = serverRoom(host.roomId).match;
    const hostEntry = match.players.find((e) => e.id === host.sessionId);
    const botEntry = match.players.find((e) => e.id === 'bot-1');

    // First island death sends host to Gulag and streams arenaId='gulag'
    const hostPlayer = getMatchPlayer(match, host.sessionId);
    hostPlayer.invulnerableTime = 0;
    damagePlayer(hostEntry.world, hostPlayer, 999);

    await waitFor(host, (s) => s.players.get(host.sessionId)?.inGulag === true && s.players.get(host.sessionId)?.gulagUsed === true);
    const gulagSnapStart = Date.now();
    while (!snapshots.some((s) => s.arenaId === 'gulag' && s.mapId === 'gulag-pit')) {
      if (Date.now() - gulagSnapStart > 3000) throw new Error('no gulag snapshot received');
      await new Promise((r) => setTimeout(r, 20));
    }

    // Both players beat Crab Emperor -> Final PvP transitions and streams arenaId='pvp'
    hostEntry.inGulag = false;
    hostEntry.world.match.phase = 'won';
    botEntry.world.match.phase = 'won';

    await waitFor(host, (s) => s.phase === 'pvpCountdown' || s.phase === 'pvp');
    const pvpSnapStart = Date.now();
    while (!snapshots.some((s) => s.arenaId === 'pvp' && s.mapId === 'pvp-beach')) {
      if (Date.now() - pvpSnapStart > 3000) throw new Error('no pvp snapshot received');
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(snapshots.some((s) => s.arenaId === 'pvp' && s.players.length === 2)).toBe(true);
  });

  it('acks each player own input, per client and only for the world it was made in (island, then PvP)', async () => {
    const host = await connect((c) => c.create(ROOM_NAME, { name: 'Maria' }));
    const guest = await connect((c) => c.joinById(host.roomId, { name: 'Leo' }));
    await waitFor(host, (s) => s.players.size === 2);
    const got = { host: [], guest: [] };
    host.onMessage('arena', (data) => got.host.push(decodeSnapshot(data, CONFIG)));
    guest.onMessage('arena', (data) => got.guest.push(decodeSnapshot(data, CONFIG)));
    const until = async (check) => {
      const start = Date.now();
      while (!check()) {
        if (Date.now() - start > 3000) throw new Error('timed out waiting for snapshots');
        await new Promise((r) => setTimeout(r, 20));
      }
    };
    const move = { moveX: 1, moveY: 0, roll: false, interact: false, shop: null };
    host.send('start');
    await waitFor(host, (s) => s.phase === 'waves');

    // On the islands: each client gets the ack of its own last message, about its own island.
    host.send('input', { ...move, seq: 7 });
    guest.send('input', { ...move, seq: 3 });
    await until(() => got.host.some((s) => s.ack?.seq === 7) && got.guest.some((s) => s.ack?.seq === 3));
    const islandAck = got.host.find((s) => s.ack?.seq === 7);
    expect(islandAck.arenaId).toBe(`island:${host.sessionId}`);
    expect(islandAck.ack.tick).toBeLessThanOrEqual(islandAck.tick);

    // Both reach the final PvP: one shared world. The island acks must not be reused there.
    const match = serverRoom(host.roomId).match;
    for (const e of match.players) e.world.match.phase = 'won';
    await until(() => got.host.some((s) => s.arenaId === 'pvp'));
    const firstPvp = got.host.find((s) => s.arenaId === 'pvp');
    expect(firstPvp.ack).toBe(null);

    // A new message in PvP is acked to its sender only, against the PvP world's tick.
    host.send('input', { ...move, seq: 8 });
    guest.send('input', { ...move, seq: 4 });
    await until(() => got.host.some((s) => s.arenaId === 'pvp' && s.ack?.seq === 8)
      && got.guest.some((s) => s.arenaId === 'pvp' && s.ack?.seq === 4));
    expect(got.host.some((s) => s.arenaId === 'pvp' && s.ack?.seq === 4)).toBe(false);
    const pvpAck = got.host.find((s) => s.arenaId === 'pvp' && s.ack?.seq === 8);
    expect(pvpAck.ack.tick).toBeLessThanOrEqual(pvpAck.tick);
  });
});
