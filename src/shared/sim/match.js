// An online match: one world (arena) per player, each on its own clock.
// Pure JavaScript like the rest of the simulation: the Colyseus room only feeds it
// inputs and sends its state, so every rule here is unit tested without a network.
//
//   phase 'lobby' -> 'waves' -> 'pvpCountdown' -> 'pvp' -> 'over'
//
// Each island is a whole solo run: 5 rounds, then the final boss. It freezes while its
// player picks a card or shops, without affecting anyone else, so players can be in
// different rounds at the same time. Rules owned by the match (not by a single world):
//   - a player who dies on their island gets one chance in the Gulag (survival or 1v1 duel)
//   - a player who loses the Gulag (or dies a second time, or leaves) is eliminated
//   - once every player has either beaten their final boss or been eliminated:
//     - 2+ boss survivors enter Final PvP on PVP_ARENA with their island builds
//     - 1 boss survivor wins directly; 0 survivors -> longest island survival wins
import { createWorld, addPlayer, stepWorld, allPlayersDead } from './world.js';
import { EPSILON } from './math.js';
import { applyEffect, clearEffects } from './systems/effects.js';
import { refreshStats } from './systems/abilities.js';
import { grantXp } from './systems/xp.js';
import {
  createGulagState, canEnterGulag, enterGulag, stepGulag, closeGulag,
} from './systems/gulag.js';
import { PVP_ARENA } from '../content/arenas/pvpBeach.js';

const matchSeenEvents = new WeakMap();

function getSeenEvents(match) {
  let seen = matchSeenEvents.get(match);
  if (!seen) {
    seen = new WeakSet();
    matchSeenEvents.set(match, seen);
  }
  return seen;
}

/**
 * @typedef {object} MatchPlayer
 * @property {string} id
 * @property {object|null} world - this player's own arena while the waves run
 * @property {{ curseId: string, senderId: string }[]} pendingCurses - curses queued for delivery
 * @property {boolean} inGulag
 * @property {boolean} gulagUsed
 * @property {boolean} eliminated
 */

/**
 * Creates a match in the lobby phase.
 * @param {object} options
 * @param {typeof import('../config.js').CONFIG} options.config
 * @param {{ id: string, rows: string[] }} options.arena - arena every player gets a copy of
 * @param {number} [options.seed] - world i gets seed + i, so the islands differ
 * @param {object} [options.worldOptions] - extra createWorld options (tests inject enemy types, spawning: false...)
 */
export function createMatch({ config, arena, seed = 1, worldOptions = {} }) {
  return {
    config,
    arena,
    seed,
    worldOptions,
    phase: 'lobby',
    tick: 0,
    /** @type {MatchPlayer[]} in join order */
    players: [],
    /** @type {string|null} null = nobody won (everyone died on the same tick) */
    winnerId: null,
    gulag: createGulagState(),
    pvpWorld: null,
    /** Match-level events (matchStarted, matchOver...), read and cleared by drainMatchEvents(). */
    events: [],
  };
}

/**
 * Adds a player while the match is in the lobby.
 * @returns {MatchPlayer|null} null if the match has started or the id is taken
 */
export function addMatchPlayer(match, id) {
  if (match.phase !== 'lobby' || match.players.some((p) => p.id === id)) return null;
  const entry = {
    id,
    world: null,
    pendingCurses: [],
    inGulag: false,
    gulagUsed: false,
    eliminated: false,
    /** Lost the connection and may still come back (online grace period): island frozen. */
    away: false,
  };
  match.players.push(entry);
  return entry;
}

/**
 * Online: a player lost the connection (away = true) or came back (false). While away, their
 * own island is frozen like during a card choice, so they cannot die while gone, and curses
 * sent to them wait until they are back. Shared arenas (Gulag duel, Final PvP) do not freeze.
 * If they never come back, the room calls removeMatchPlayer(), as for any player who leaves.
 * @param {object} match
 * @param {string} id
 * @param {boolean} away
 */
export function setMatchPlayerAway(match, id, away) {
  const entry = match.players.find((p) => p.id === id);
  if (entry) entry.away = Boolean(away);
}

/**
 * Removes a player. In the lobby they simply leave; during the match they
 * count as dead (their arena stops), which can end the match.
 */
export function removeMatchPlayer(match, id) {
  const entry = match.players.find((p) => p.id === id);
  if (!entry) return;
  if (match.phase === 'lobby') {
    match.players.splice(match.players.indexOf(entry), 1);
    return;
  }
  forfeit(match, entry);
}

function getIslandPlayer(entry) {
  return entry?.world?.players.find((p) => p.id === entry.id);
}

/** Kills a player for good during the match (left the game). */
export function forfeit(match, entry) {
  const islandPlayer = getIslandPlayer(entry);
  if (islandPlayer && islandPlayer.alive) {
    islandPlayer.alive = false;
    islandPlayer.health = 0;
    islandPlayer.cardChoice = null;
    entry.world.events.push({ type: 'playerDied', playerId: islandPlayer.id, x: islandPlayer.x, y: islandPlayer.y });
  }
  if (match.gulag?.world) {
    const gulagPlayer = match.gulag.world.players.find((p) => p.id === entry.id);
    if (gulagPlayer && gulagPlayer.alive) {
      gulagPlayer.alive = false;
      gulagPlayer.health = 0;
      gulagPlayer.cardChoice = null;
      match.gulag.world.events.push({ type: 'playerDied', playerId: gulagPlayer.id, x: gulagPlayer.x, y: gulagPlayer.y });
    }
  }
  if (match.gulag?.queue?.length) {
    match.gulag.queue = match.gulag.queue.filter((e) => e.id !== entry.id);
  }
  if (match.gulag?.entrants?.includes(entry) && match.gulag.mode === 'survival') {
    match.events.push({ type: 'gulagLost', playerId: entry.id });
    match.gulag.world = null;
    match.gulag.mode = null;
    match.gulag.countdown = 0;
    match.gulag.survivalLeft = 0;
    match.gulag.spawnTimer = 0;
    match.gulag.entrants = [];
  }
  if (match.pvpWorld) {
    const pvpPlayer = match.pvpWorld.players.find((p) => p.id === entry.id);
    if (pvpPlayer && pvpPlayer.alive) {
      pvpPlayer.alive = false;
      pvpPlayer.health = 0;
      pvpPlayer.cardChoice = null;
      match.pvpWorld.events.push({ type: 'playerDied', playerId: pvpPlayer.id, x: pvpPlayer.x, y: pvpPlayer.y });
    }
  }
  entry.inGulag = false;
  entry.eliminated = true;
  entry.pendingCurses.length = 0;
  syncCursesEnabled(match);
  checkFinished(match);
}

/**
 * Starts the match: one world per player, each with its own clock, all on tick 0.
 * Every world ends like a solo run, with the final boss.
 * @returns {boolean} false if it could not start (not in the lobby, or no players)
 */
export function startMatch(match) {
  if (match.phase !== 'lobby' || match.players.length === 0) return false;
  const { config } = match;
  match.tick = 0;
  match.winnerId = null;
  match.gulag = createGulagState();
  match.pvpWorld = null;
  match.players.forEach((entry, i) => {
    entry.pendingCurses = [];
    entry.inGulag = false;
    entry.gulagUsed = false;
    entry.eliminated = false;
    entry.world = createWorld({
      config,
      arena: match.arena,
      seed: match.seed + i,
      ...match.worldOptions,
    });
    addPlayer(entry.world, entry.id);
  });
  syncCursesEnabled(match);
  match.phase = 'waves';
  match.events.push({ type: 'matchStarted' });
  return true;
}

/**
 * Advances the whole match by one tick: every active island + Gulag during 'waves',
 * or the shared Final PvP arena during 'pvpCountdown' / 'pvp'.
 * @param {object} match
 * @param {Record<string, import('../protocol.js').PlayerInput>} inputs - by player id
 * @param {number} [dt] - seconds, defaults to 1 / config.sim.tickRate
 */
export function stepMatch(match, inputs, dt = 1 / match.config.sim.tickRate) {
  if (match.phase === 'pvpCountdown' || match.phase === 'pvp') {
    match.tick++;
    const pvpWorld = match.pvpWorld;
    const pvpInputs = {};
    for (const p of pvpWorld.players) {
      if (p.alive && inputs?.[p.id]) pvpInputs[p.id] = inputs[p.id];
    }
    stepWorld(pvpWorld, pvpInputs, dt);
    if (match.phase === 'pvpCountdown' && pvpWorld.cutsceneLeft <= EPSILON) {
      pvpWorld.cutsceneLeft = 0;
      pvpWorld.paused = false;
      match.phase = 'pvp';
    }
    checkFinished(match);
    return;
  }

  if (match.phase !== 'waves') return;
  match.tick++;
  syncCursesEnabled(match);

  for (const entry of match.players) {
    if (!isIslandActive(entry)) {
      entry.pendingCurses.length = 0;
      continue;
    }
    if (entry.away) continue; // frozen while reconnecting: curses wait in the queue
    if (!entry.world.paused && entry.world.cutsceneLeft <= 0 && entry.pendingCurses.length > 0) {
      const targetPlayer = getIslandPlayer(entry);
      if (targetPlayer?.alive) {
        const queued = entry.pendingCurses.splice(0);
        for (const { curseId, senderId } of queued) {
          const applied = applyEffect(entry.world, targetPlayer, curseId, { sourceId: senderId });
          if (applied) {
            entry.world.events.push({
              type: 'curseReceived',
              playerId: targetPlayer.id,
              curseId,
              senderId,
            });
          }
        }
      }
    }
  }

  for (const entry of match.players) {
    if (!isIslandActive(entry) || entry.away) continue; // away: frozen until they reconnect
    stepWorld(entry.world, { [entry.id]: inputs?.[entry.id] }, dt);
  }

  processMatchWorldEvents(match);
  handleIslandDeaths(match);
  stepGulag(match, inputs, dt);
  syncCursesEnabled(match);
  // Players who finish first wait (the client shows "waiting") until every run is over.
  checkFinished(match);
}

function isIslandActive(entry) {
  if (!entry.world || entry.inGulag || entry.eliminated || entry.world.match.phase === 'won') return false;
  return !allPlayersDead(entry.world);
}

function handleIslandDeaths(match) {
  for (const entry of match.players) {
    if (!entry.world || entry.inGulag || entry.eliminated || entry.world.match.phase === 'won') continue;
    if (!allPlayersDead(entry.world)) continue;
    entry.pendingCurses.length = 0;
    if (canEnterGulag(match, entry)) {
      enterGulag(match, entry);
    } else {
      entry.eliminated = true;
    }
  }
}

function syncCursesEnabled(match) {
  const activeIds = new Set();
  for (const entry of match.players) {
    if (isIslandActive(entry) && getIslandPlayer(entry)?.alive) {
      activeIds.add(entry.id);
    }
  }
  for (const entry of match.players) {
    if (!entry.world) continue;
    const selfActive = activeIds.has(entry.id) ? 1 : 0;
    entry.world.cursesEnabled = activeIds.size - selfActive > 0;
  }
}

function processMatchWorldEvents(match) {
  const seen = getSeenEvents(match);
  const comp = match.config.curses?.compensation ?? { bonusXp: 15, freeCardPicks: 1 };

  for (const entry of match.players) {
    if (!entry.world) continue;
    for (const e of entry.world.events) {
      if (seen.has(e)) continue;
      seen.add(e);

      if (e.type === 'curseSent') {
        const targetEntry = match.players.find((p) => p.id === e.targetId);
        const targetPlayer = targetEntry ? getIslandPlayer(targetEntry) : null;
        if (
          targetEntry &&
          targetEntry.id !== e.senderId &&
          isIslandActive(targetEntry) &&
          targetPlayer?.alive
        ) {
          targetEntry.pendingCurses.push({ curseId: e.curseId, senderId: e.senderId });
        }
      } else if (e.type === 'playerDied' && e.curseSources?.length) {
        const killerId = e.curseSources.find((senderId) => {
          if (senderId === e.playerId) return false;
          const senderEntry = match.players.find((p) => p.id === senderId);
          const senderPlayer = senderEntry ? getIslandPlayer(senderEntry) : null;
          return Boolean(senderEntry && isIslandActive(senderEntry) && senderPlayer?.alive);
        });
        if (killerId) {
          const senderEntry = match.players.find((p) => p.id === killerId);
          const senderPlayer = getIslandPlayer(senderEntry);
          if (comp.bonusXp > 0) grantXp(senderEntry.world, senderPlayer, comp.bonusXp);
          if (comp.freeCardPicks > 0) senderPlayer.pendingLevelUps += comp.freeCardPicks;
          match.events.push({
            type: 'curseKillCredited',
            killerId,
            victimId: e.playerId,
            curseId: e.lastCurseId ?? null,
          });
        }
      }
    }
  }
}

/** True once this player's island + Gulag phase has concluded. */
function isEntryDone(entry) {
  if (!entry.world) return true;
  if (entry.world.match.phase === 'won') return true;
  return Boolean(entry.eliminated);
}

/**
 * Transitions the boss survivors into the shared Final PvP arena.
 */
function startFinalPvp(match, bossWinners) {
  closeGulag(match);
  const { config } = match;
  const pvpWorld = createWorld({
    config,
    arena: match.pvpArena ?? PVP_ARENA,
    seed: (match.seed ?? 1) + 9000,
    ...match.worldOptions,
    spawning: false,
    cards: false,
    pvp: true,
  });
  const spawns = pvpWorld.map.spawns?.length ? pvpWorld.map.spawns : [pvpWorld.map.spawn];
  bossWinners.forEach((entry, i) => {
    const spawn = spawns[i % spawns.length];
    const p = addPlayer(pvpWorld, entry.id, spawn.x, spawn.y);
    const src = getIslandPlayer(entry);
    if (src) {
      p.level = src.level;
      p.xp = src.xp;
      p.abilities = { ...src.abilities };
      p.kills = src.kills;
      p.coins = src.coins;
      p.weapon = src.weapon;
      p.pveImmune = Boolean(src.pveImmune);
      clearEffects(pvpWorld, p);
      refreshStats(pvpWorld, p);
      if (src.maxHealth > p.maxHealth) p.maxHealth = src.maxHealth;
      p.health = Math.min(p.maxHealth, src.health + (config.pvp?.healBefore ?? 2));
    }
  });
  pvpWorld.cutsceneLeft = config.pvp?.countdownSeconds ?? 3;
  match.pvpWorld = pvpWorld;
  match.phase = 'pvpCountdown';
  match.events.push({ type: 'pvpStarted', playerIds: bossWinners.map((e) => e.id) });
}

/**
 * Ends the match (or advances into Final PvP) once every player's island/Gulag run is over.
 * @returns {boolean} true if the match is over
 */
export function checkFinished(match) {
  if (match.phase === 'over') return true;
  if (match.phase === 'lobby') return false;

  if (match.phase === 'pvpCountdown' || match.phase === 'pvp') {
    const living = match.pvpWorld?.players.filter((p) => p.alive) ?? [];
    if (living.length <= 1) {
      endMatch(match, living[0]?.id ?? null);
      return true;
    }
    return false;
  }

  if (!match.players.every((e) => isEntryDone(e))) return false;
  const bossWinners = match.players.filter((e) => e.world?.match.phase === 'won');
  if (bossWinners.length >= 2) {
    startFinalPvp(match, bossWinners);
    return false;
  }
  if (bossWinners.length === 1) {
    endMatch(match, bossWinners[0].id);
    return true;
  }
  endMatch(match, pickWinner(match));
  return true;
}

/**
 * Whoever beat the final boss (most kills breaks a tie); if nobody did, whoever lasted
 * longest (their island's time; it stops when they die). Alone, only beating the boss wins.
 * @returns {string|null} null on a draw
 */
export function pickWinner(match) {
  const runs = match.players.map((e) => ({
    id: e.id,
    won: e.world.match.phase === 'won',
    score: e.world.match.phase === 'won' ? (getIslandPlayer(e)?.kills ?? 0) : e.world.time,
  }));
  const winners = runs.filter((r) => r.won);
  const pool = winners.length > 0 ? winners : match.players.length >= 2 ? runs : [];
  if (pool.length === 0) return null;
  const best = Math.max(...pool.map((r) => r.score));
  const top = pool.filter((r) => r.score === best);
  return top.length === 1 ? top[0].id : null;
}

function endMatch(match, winnerId) {
  match.phase = 'over';
  match.winnerId = winnerId;
  match.events.push({ type: 'matchOver', winnerId });
}

/**
 * Puts the match back in the lobby with the same players, ready for a rematch.
 */
export function resetMatch(match) {
  match.phase = 'lobby';
  match.tick = 0;
  match.winnerId = null;
  match.gulag = createGulagState();
  match.pvpWorld = null;
  for (const entry of match.players) {
    entry.world = null;
    entry.pendingCurses = [];
    entry.inGulag = false;
    entry.gulagUsed = false;
    entry.eliminated = false;
  }
}

/** @returns {import('./entities/player.js').Player | undefined} the player's sim object, in their current world */
export function getMatchPlayer(match, id) {
  if (match.pvpWorld) {
    const pvpPlayer = match.pvpWorld.players.find((p) => p.id === id);
    if (pvpPlayer) return pvpPlayer;
  }
  const entry = match.players.find((p) => p.id === id);
  if (entry?.inGulag && match.gulag?.world) {
    const gulagPlayer = match.gulag.world.players.find((p) => p.id === id);
    if (gulagPlayer) return gulagPlayer;
  }
  return entry?.world?.players.find((p) => p.id === id);
}

/**
 * The small summary every client gets about every player. Each player is in their own
 * round (their island has its own clock); the salesman shows these rows.
 * @returns {{ phase: string, winnerId: string|null, players: { id: string, level: number, alive: boolean,
 *   round: number, health: number, maxHealth: number, kills: number, bossBeaten: boolean,
 *   inGulag: boolean, gulagUsed: boolean }[] }}
 */
export function matchSummary(match) {
  return {
    phase: match.phase,
    winnerId: match.winnerId,
    players: match.players.map((e) => {
      const p = getMatchPlayer(match, e.id);
      const m = e.world?.match;
      return {
        id: e.id,
        level: p?.level ?? 1,
        alive: p ? p.alive : true,
        round: m?.round ?? 1,
        health: p?.health ?? match.config.player.maxHealth,
        maxHealth: p?.maxHealth ?? match.config.player.maxHealth,
        kills: p?.kills ?? 0,
        bossBeaten: m?.phase === 'won',
        inGulag: Boolean(e.inGulag),
        gulagUsed: Boolean(e.gulagUsed),
      };
    }),
  };
}

/**
 * Returns and clears the match-level events.
 * @returns {{ type: string, winnerId?: string|null }[]}
 */
export function drainMatchEvents(match) {
  const events = match.events;
  match.events = [];
  return events;
}
