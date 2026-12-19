// The online room: a lobby, then a match where every player has their own arena
// with its own clock. All rules live in src/shared/sim/match.js; this class only
// connects them to the network: it checks messages, collects inputs (from clients
// and bots), steps the match at a fixed rate and publishes the summary.
import { Room, CloseCode } from '@colyseus/core';
import { CONFIG } from '../../shared/config.js';
import { BEACH_ARENA } from '../../shared/content/arenas/beach.js';
import {
  createMatch, addMatchPlayer, removeMatchPlayer, startMatch, stepMatch, drainMatchEvents,
  matchSummary, getMatchPlayer, setMatchPlayerAway,
} from '../../shared/sim/match.js';
import { createEmptyInput } from '../../shared/protocol.js';
import { createBot, botInput } from '../../shared/net/bot.js';
import { MSG, sanitizeInput, sanitizePick, sanitizeName, sanitizeSpectate } from '../../shared/net/messages.js';
import { canSpectate, nextWatchable, updateWatchers } from '../../shared/net/spectate.js';
import { encodeSnapshot, withAck } from '../../shared/net/snapshot.js';
import { drainEvents } from '../../shared/sim/world.js';
import { generateRoomCode } from '../../shared/net/roomCode.js';
import { MatchState, PlayerSummary } from './schema.js';

/** Codes of the rooms open in this process. */
const openCodes = new Set();

/**
 * Dev options a room can be created with (from the host's URL, e.g. ?bots=3&fast):
 *   bots: number of bots to add at once, fast: 100 s match, botsTough: bots take no damage from enemies.
 * @param {object} base - the game config
 * @param {object} options - the create options sent by the client
 */
export function roomConfig(base, options) {
  const config = structuredClone(base);
  if (options?.fast === true) config.match.durationSeconds = 100;
  return config;
}

export class MatchRoom extends Room {
  /**
   * @param {{ name?: string, bots?: number, fast?: boolean, botsTough?: boolean, seed?: number }} options
   */
  onCreate(options = {}) {
    this.config = roomConfig(CONFIG, options);
    const net = this.config.net;
    this.code = generateRoomCode(net.roomCodeLength, openCodes);
    openCodes.add(this.code);
    this.roomId = this.code;
    this.maxClients = net.maxPlayers;
    this.maxMessagesPerSecond = net.maxMessagesPerSecond;
    this.autoDispose = true;

    this.botsTough = options.botsTough === true;
    const seed = Number.isSafeInteger(options.seed) ? options.seed : Math.floor(Math.random() * 1e9);
    this.match = createMatch({ config: this.config, arena: BEACH_ARENA, seed });
    /** @type {Map<string, import('../../shared/protocol.js').PlayerInput>} latest input per client */
    this.inputs = new Map();
    /** @type {Map<string, { seq: number, tick: number, world: object|null }>} last input per player (prediction ack) */
    this.acks = new Map();
    /** @type {Map<string, import('../../shared/net/bot.js').Bot>} */
    this.bots = new Map();
    /** @type {Map<string, string>} spectators: viewer id -> id of the player whose island they get */
    this.watching = new Map();
    /** @type {Map<string, number>} spectators whose player's run just ended: viewer id -> match tick */
    this.watchLostAt = new Map();
    /** @type {Set<string>} players whose connection dropped and who may still reconnect */
    this.awayIds = new Set();
    this.nextBotNumber = 1;
    this.accumulator = 0;
    this.ticksSinceSnapshot = 0;

    this.setState(new MatchState());
    this.state.phase = 'lobby';
    this.state.code = this.code;
    this.state.duration = this.config.match.durationSeconds;
    this.setPatchRate(1000 / net.summaryRate);
    this.pendingBots = clampInt(options.bots, 0, net.maxBots);

    this.onMessage(MSG.input, (client, msg) => this.handleInput(client, msg));
    this.onMessage(MSG.pickCard, (client, msg) => this.handlePick(client, msg));
    this.onMessage(MSG.start, (client) => this.handleStart(client));
    this.onMessage(MSG.addBot, (client) => this.isHost(client) && this.addBot());
    this.onMessage(MSG.removeBot, (client) => this.isHost(client) && this.removeLastBot());
    this.onMessage(MSG.spectate, (client, msg) => this.handleSpectate(client, msg));

    // The loop runs for the room's whole life, also in the lobby and after a match, and is
    // never stopped: Colyseus's message rate limit reads the room clock, and stopping the
    // loop (setSimulationInterval() with no callback) leaves a stale handle that stops the
    // clock for good. Every client was then dropped after maxMessagesPerSecond messages.
    this.setSimulationInterval((deltaMs) => this.update(deltaMs), 1000 / this.config.sim.tickRate);
  }

  // No onUnhandledMessage on purpose: Colyseus 0.18 disconnects a client that sends a
  // message type with no handler (outside dev mode). Our client never does that, so
  // anyone who does is not running our client. Known types with bad payloads are
  // ignored by the handlers below instead.

  onJoin(client, options = {}) {
    const net = this.config.net;
    const name = sanitizeName(options.name, net.maxNameLength, `Player ${this.state.players.size + 1}`);
    this.addSummary(client.sessionId, name, false);
    addMatchPlayer(this.match, client.sessionId);
    this.inputs.set(client.sessionId, { ...createEmptyInput() });
    if (!this.state.hostId) this.state.hostId = client.sessionId;
    // Bots asked for in the create options join right after the host.
    while (this.pendingBots > 0) {
      this.pendingBots--;
      this.addBot();
    }
  }

  /**
   * The connection dropped without the player choosing to leave (screen locked, app switched,
   * weak signal). Colyseus 0.18 calls onDrop for this; if allowReconnection() is not answered in
   * time it calls onLeave() below, so "out for good" stays in one place. Meanwhile the player
   * keeps their seat: shown as RECONNECTING, their own island frozen (match.js), their held
   * input cleared so the hero stands still in shared arenas (Gulag, Final PvP).
   */
  onDrop(client, code) {
    // Closed by the server for misbehaving (unknown message type, too many messages): no grace,
    // out at once. Returning without allowReconnection() makes Colyseus call onLeave().
    if (code === CloseCode.WITH_ERROR) return;
    const id = client.sessionId;
    this.awayIds.add(id);
    const summary = this.state.players.get(id);
    if (summary) summary.away = true;
    setMatchPlayerAway(this.match, id, true);
    const stored = this.inputs.get(id);
    if (stored) Object.assign(stored, createEmptyInput());
    // A client that never finished joining cannot reconnect: Colyseus rejects and calls onLeave.
    Promise.resolve(this.allowReconnection(client, this.config.net.reconnectGraceSeconds)).catch(() => {});
  }

  /** Back within the grace period: same sessionId, same island, carry on. */
  onReconnect(client) {
    const id = client.sessionId;
    this.awayIds.delete(id);
    const summary = this.state.players.get(id);
    if (summary) summary.away = false;
    setMatchPlayerAway(this.match, id, false);
    this.acks.delete(id); // the client restarts its prediction from the next snapshot
    const stored = this.inputs.get(id);
    if (stored) Object.assign(stored, createEmptyInput());
    if (this.match.phase !== 'lobby') this.sendSnapshots(); // show where they are at once
  }

  onLeave(client) {
    // Left on purpose, or did not come back within the reconnect grace period: out for good.
    const id = client.sessionId;
    this.awayIds.delete(id);
    setMatchPlayerAway(this.match, id, false);
    removeMatchPlayer(this.match, id);
    this.inputs.delete(id);
    this.acks.delete(id);
    this.watching.delete(id);
    this.watchLostAt.delete(id);
    if (this.match.phase === 'lobby') this.state.players.delete(id);
    else {
      const summary = this.state.players.get(id);
      if (summary) {
        summary.connected = false;
        summary.away = false;
        summary.alive = false;
        summary.inGulag = false;
      }
    }
    if (this.state.hostId === id) this.state.hostId = this.nextHost() ?? '';
    // Only bots left and nobody who may still reconnect: nobody is watching, close the room.
    if (this.clients.length === 0 && this.awayIds.size === 0) this.disconnect();
  }

  onDispose() {
    openCodes.delete(this.code);
  }

  // ---------------------------------------------------------------- messages

  handleInput(client, msg) {
    const input = sanitizeInput(msg);
    const stored = this.inputs.get(client.sessionId);
    if (!input || !stored) return;
    stored.moveX = input.moveX;
    stored.moveY = input.moveY;
    // Presses (roll, E, a shop button) are kept until a tick uses them.
    if (input.roll) stored.roll = true;
    if (input.interact) stored.interact = true;
    if (input.shop) stored.shop = input.shop;
    // Ack for client-side prediction: the client replays its own movement from the first tick
    // that uses this message, which is the next tick of the world it moves in now.
    const world = this.movingWorld(client.sessionId);
    this.acks.set(client.sessionId, { seq: input.seq, tick: world?.tick ?? 0, world });
  }

  /**
   * The world a player moves in right now: the final PvP arena, the Gulag, or their island
   * (the same choice sendSnapshots makes).
   * @param {string} id
   * @returns {object | null}
   */
  movingWorld(id) {
    const { match } = this;
    if ((match.phase === 'pvpCountdown' || match.phase === 'pvp' || match.phase === 'over') && match.pvpWorld) {
      return match.pvpWorld;
    }
    const entry = match.players.find((e) => e.id === id);
    if (entry?.inGulag && match.gulag?.world) return match.gulag.world;
    return entry?.world ?? null;
  }

  /**
   * A client's input ack, only if it belongs to `world` (the world in the snapshot it gets).
   * After a move to the Gulag or the PvP arena, an ack about the old world means nothing.
   * @returns {{ seq: number, tick: number } | null}
   */
  ackFor(id, world) {
    const ack = this.acks.get(id);
    return ack && ack.world === world ? ack : null;
  }

  handlePick(client, msg) {
    const pick = sanitizePick(msg);
    const stored = this.inputs.get(client.sessionId);
    if (!pick || !stored) return;
    // Whether this index is a card on offer is checked by the simulation.
    stored.pick = pick.index;
    stored.targetId = pick.targetId;
  }

  /** A player who is out asks to watch the next (step 1) or previous (step -1) player still playing. */
  handleSpectate(client, msg) {
    const request = sanitizeSpectate(msg);
    const viewerId = client.sessionId;
    if (!request || !canSpectate(this.match, viewerId)) return;
    const from = this.watching.get(viewerId) ?? viewerId;
    const target = nextWatchable(this.match, viewerId, from, request.step);
    if (!target) return;
    this.watching.set(viewerId, target);
    this.watchLostAt.delete(viewerId);
  }

  handleStart(client) {
    const net = this.config.net;
    if (!this.isHost(client) || this.match.phase !== 'lobby') return;
    if (this.match.players.length < net.minPlayers) return;
    if (!startMatch(this.match)) return;
    this.acks.clear(); // they point at the previous match's worlds
    for (const id of this.bots.keys()) {
      const player = getMatchPlayer(this.match, id);
      if (player) player.pveImmune = this.botsTough;
    }
    this.lock();
    this.watching.clear();
    this.watchLostAt.clear();
    this.accumulator = 0;
    this.ticksSinceSnapshot = 0;
    this.syncSummary();
  }

  // ---------------------------------------------------------------- bots

  /** Adds a bot in the lobby, if there is room. */
  addBot() {
    const net = this.config.net;
    if (this.match.phase !== 'lobby') return;
    if (this.bots.size >= net.maxBots || this.match.players.length >= net.maxPlayers) return;
    const n = this.nextBotNumber++;
    const id = `bot-${n}`;
    this.bots.set(id, createBot(id, this.match.seed + 1000 + n));
    addMatchPlayer(this.match, id);
    this.addSummary(id, `Bot ${n}`, true);
  }

  removeLastBot() {
    if (this.match.phase !== 'lobby') return;
    const id = [...this.bots.keys()].pop();
    if (!id) return;
    this.bots.delete(id);
    removeMatchPlayer(this.match, id);
    this.state.players.delete(id);
  }

  // ---------------------------------------------------------------- simulation

  isActivePhase() {
    return this.match.phase === 'waves' || this.match.phase === 'pvpCountdown' || this.match.phase === 'pvp';
  }

  /**
   * Runs as many fixed ticks as the real time allows (the interval timer is not exact).
   * @param {number} deltaMs
   */
  update(deltaMs) {
    if (!this.isActivePhase()) {
      this.accumulator = 0;
      const shouldSend = this.processMatchEvents(); // e.g. a match ended by a player leaving, outside a tick
      this.syncSummary();
      if (shouldSend && this.clients.length > 0) this.sendSnapshots();
      return;
    }
    const dt = 1 / this.config.sim.tickRate;
    this.accumulator += deltaMs / 1000;
    let ticks = 0;
    while (this.accumulator >= dt && ticks < this.config.sim.maxTicksPerFrame) {
      this.tick(dt);
      this.accumulator -= dt;
      ticks++;
    }
    if (ticks === this.config.sim.maxTicksPerFrame) this.accumulator = 0; // drop time after a stall
    this.syncSummary();
  }

  /** One fixed tick of the whole match. */
  tick(dt) {
    if (!this.isActivePhase()) return;
    const inputs = {};
    for (const [id, stored] of this.inputs) {
      inputs[id] = { ...stored };
      stored.roll = false;
      stored.pick = null;
      stored.targetId = null;
      stored.interact = false;
      stored.shop = null;
    }
    const alivePlayerIds = this.match.players
      .filter((e) => getMatchPlayer(this.match, e.id)?.alive)
      .map((e) => e.id);
    for (const [id, bot] of this.bots) {
      const activePlayer = getMatchPlayer(this.match, id);
      const aliveRivalIds = alivePlayerIds.filter((otherId) => otherId !== id);
      inputs[id] = botInput(bot, activePlayer, this.config, dt, aliveRivalIds);
    }
    stepMatch(this.match, inputs, dt);
    updateWatchers(this.match, this.watching, this.watchLostAt, this.config.net.spectateSwitchSeconds * this.config.sim.tickRate);
    // When the match transitions or ends, send a snapshot right away so every client sees it.
    const immediate = this.processMatchEvents();
    this.ticksSinceSnapshot++;
    if (immediate || this.ticksSinceSnapshot >= this.config.sim.tickRate / this.config.net.snapshotRate) {
      this.sendSnapshots();
    }
  }

  /**
   * Drains match-level events, broadcasts feed/banner events via MSG.feed,
   * and returns whether an immediate snapshot should be sent.
   */
  processMatchEvents() {
    let immediate = false;
    for (const e of drainMatchEvents(this.match)) {
      if (e.type === 'curseKillCredited') {
        const killerName = this.state.players.get(e.killerId)?.name ?? e.killerId;
        const victimName = this.state.players.get(e.victimId)?.name ?? e.victimId;
        this.broadcast(MSG.feed, {
          type: 'curseKillCredited',
          killerId: e.killerId,
          victimId: e.victimId,
          killerName,
          victimName,
          curseId: e.curseId,
        });
      } else if (e.type === 'gulagStarted') {
        const playerIds = e.playerIds ?? [];
        const playerNames = playerIds.map((id) => this.state.players.get(id)?.name ?? id);
        for (const id of playerIds) {
          this.watching.delete(id);
          this.watchLostAt.delete(id);
        }
        this.broadcast(MSG.feed, {
          type: 'gulagStarted',
          mode: e.mode,
          playerIds,
          playerNames,
        });
        immediate = true;
      } else if (e.type === 'gulagWon') {
        const playerName = this.state.players.get(e.playerId)?.name ?? e.playerId;
        this.broadcast(MSG.feed, {
          type: 'gulagWon',
          playerId: e.playerId,
          playerName,
        });
        immediate = true;
      } else if (e.type === 'gulagLost') {
        const playerName = this.state.players.get(e.playerId)?.name ?? e.playerId;
        this.broadcast(MSG.feed, {
          type: 'gulagLost',
          playerId: e.playerId,
          playerName,
        });
      } else if (e.type === 'pvpStarted') {
        const playerIds = e.playerIds ?? [];
        const playerNames = playerIds.map((id) => this.state.players.get(id)?.name ?? id);
        this.watching.clear();
        this.watchLostAt.clear();
        this.broadcast(MSG.feed, {
          type: 'pvpStarted',
          playerIds,
          playerNames,
        });
        immediate = true;
      } else if (e.type === 'matchOver' || e.type === 'wavesOver') {
        immediate = true;
      }
    }
    return immediate;
  }

  /**
   * Sends every client a snapshot of the arena it is currently playing in or watching
   * (with the events since the last one). Each arena is encoded once, however many
   * clients get it; bots' arenas are drained too, so their events do not pile up.
   */
  sendSnapshots() {
    this.ticksSinceSnapshot = 0;
    const serverTime = this.match.tick / this.config.sim.tickRate;

    if (
      (this.match.phase === 'pvpCountdown' || this.match.phase === 'pvp' || this.match.phase === 'over') &&
      this.match.pvpWorld
    ) {
      const data = encodeSnapshot(this.match.pvpWorld, drainEvents(this.match.pvpWorld), serverTime, 'pvp');
      for (const client of this.clients) {
        client.send(MSG.arena, withAck(data, this.ackFor(client.sessionId, this.match.pvpWorld)));
      }
      return;
    }

    const gulagWorld = this.match.gulag?.world ?? null;
    const gulagSnap = gulagWorld
      ? encodeSnapshot(gulagWorld, drainEvents(gulagWorld), serverTime, 'gulag')
      : null;

    const islands = new Map();
    const entriesById = new Map();
    for (const entry of this.match.players) {
      entriesById.set(entry.id, entry);
      if (!entry.world) continue;
      if (entry.inGulag && gulagSnap) {
        drainEvents(entry.world);
        continue;
      }
      // The match clock keeps running while an arena is frozen (shop, card choice).
      islands.set(entry.id, encodeSnapshot(entry.world, drainEvents(entry.world), serverTime, `island:${entry.id}`));
    }

    for (const client of this.clients) {
      const viewedId = this.watching.get(client.sessionId) ?? client.sessionId;
      const viewedEntry = entriesById.get(viewedId);
      const inGulag = Boolean(viewedEntry?.inGulag && gulagSnap);
      const data = inGulag ? gulagSnap : islands.get(viewedId);
      const world = inGulag ? gulagWorld : viewedEntry?.world;
      if (data) client.send(MSG.arena, withAck(data, this.ackFor(client.sessionId, world)));
    }
  }

  /** Copies the match summary into the synced state. */
  syncSummary() {
    const summary = matchSummary(this.match);
    this.state.phase = summary.phase;
    this.state.winnerId = summary.winnerId ?? '';
    for (const p of summary.players) {
      const s = this.state.players.get(p.id);
      if (!s) continue;
      s.level = p.level;
      s.alive = p.alive;
      s.round = p.round;
      s.health = p.health;
      s.maxHealth = p.maxHealth;
      s.kills = p.kills;
      s.bossBeaten = p.bossBeaten;
      s.inGulag = p.inGulag;
      s.gulagUsed = p.gulagUsed;
    }
  }

  // ---------------------------------------------------------------- helpers

  addSummary(id, name, isBot) {
    const s = new PlayerSummary();
    s.name = name;
    s.level = 1;
    s.alive = true;
    s.round = 1;
    s.health = this.config.player.maxHealth;
    s.maxHealth = this.config.player.maxHealth;
    s.kills = 0;
    s.bossBeaten = false;
    s.inGulag = false;
    s.gulagUsed = false;
    s.connected = true;
    s.away = false;
    s.isBot = isBot;
    this.state.players.set(id, s);
  }

  isHost(client) {
    return client.sessionId === this.state.hostId;
  }

  /** The longest-waiting human still in the room. */
  nextHost() {
    return this.match.players.map((p) => p.id).find((id) => this.clients.some((c) => c.sessionId === id));
  }
}

function clampInt(v, min, max) {
  return Number.isInteger(v) ? Math.max(min, Math.min(max, v)) : min;
}
