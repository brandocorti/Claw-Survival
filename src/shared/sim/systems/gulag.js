// Gulag comeback system: dead players fight for a one-time return to their island.
// Solo entrants survive timed waves in the Gulag pit; if a second dead player enters
// while survival is active, the pit switches to a 1v1 PvP duel for the return ticket.
import { createWorld, addPlayer, stepWorld } from '../world.js';
import { EPSILON } from '../math.js';
import { refreshStats } from './abilities.js';
import { clearEffects } from './effects.js';
import { findSpawnPoint, spawnEnemy } from './spawner.js';
import { GULAG_ARENA } from '../../content/arenas/gulag.js';

const DEFAULT_GULAG_CONFIG = {
  countdownSeconds: 3,
  soloSurvivalSeconds: 30,
  returnHealthFraction: 0.5,
  returnGraceSeconds: 2,
  spawnInterval: 2.8,
  enemyTypes: ['crab', 'skeleton'],
};

const gulagArenas = new WeakMap();

function getGulagConfig(match) {
  const g = match?.config?.gulag ?? {};
  return {
    countdownSeconds: g.countdownSeconds ?? DEFAULT_GULAG_CONFIG.countdownSeconds,
    soloSurvivalSeconds: g.soloSurvivalSeconds ?? DEFAULT_GULAG_CONFIG.soloSurvivalSeconds,
    returnHealthFraction: g.returnHealthFraction ?? DEFAULT_GULAG_CONFIG.returnHealthFraction,
    returnGraceSeconds: g.returnGraceSeconds ?? DEFAULT_GULAG_CONFIG.returnGraceSeconds,
    spawnInterval: g.spawnInterval ?? DEFAULT_GULAG_CONFIG.spawnInterval,
    enemyTypes: Array.isArray(g.enemyTypes) && g.enemyTypes.length > 0
      ? g.enemyTypes
      : DEFAULT_GULAG_CONFIG.enemyTypes,
  };
}

function getSourcePlayer(entry) {
  return entry?.world?.players?.find((p) => p.id === entry.id) ?? entry?.world?.players?.[0] ?? null;
}

function getSpawnPoint(world, index) {
  return world.map.spawns?.[index] ?? world.map.spawn;
}

function cloneEntrant(world, entry, spawn) {
  const p = addPlayer(world, entry.id, spawn.x, spawn.y);
  const src = getSourcePlayer(entry);
  if (src) {
    p.level = src.level;
    p.xp = src.xp;
    p.abilities = { ...src.abilities };
    p.kills = src.kills;
    p.coins = src.coins;
    p.weapon = src.weapon;
    p.pveImmune = Boolean(src.pveImmune);
    p.maxHealth = src.maxHealth;
    refreshStats(world, p);
    if (src.maxHealth > p.maxHealth) p.maxHealth = src.maxHealth;
  }
  p.health = p.maxHealth;
  return p;
}

function resetPlayerForDuel(world, player, spawn) {
  player.alive = true;
  player.x = spawn.x;
  player.y = spawn.y;
  player.prevX = spawn.x;
  player.prevY = spawn.y;
  player.rolling = false;
  player.rollTime = 0;
  player.rollCooldown = 0;
  player.invulnerableTime = 0;
  player.fireCooldown = 0;
  player.bombCooldown = 0;
  player.targetId = null;
  if (player.inputQueue) player.inputQueue.length = 0;
  clearEffects(world, player);
  refreshStats(world, player);
  player.health = player.maxHealth;
}

function clearGulagField(world) {
  world.enemies.length = 0;
  world.bullets.length = 0;
  world.hazards.length = 0;
  world.gems.length = 0;
  world.pickups.length = 0;
  world.buffPickups.length = 0;
  world.fires.length = 0;
  world.bombs.length = 0;
  world.pendingExplosions.length = 0;
}

function resetGulagArena(gulag) {
  gulag.world = null;
  gulag.mode = null;
  gulag.countdown = 0;
  gulag.survivalLeft = 0;
  gulag.spawnTimer = 0;
  gulag.entrants = [];
}

function spawnGulagEnemy(world, cfg) {
  if (world.enemies.length >= (world.config.spawning?.maxAlive ?? 150)) return null;
  const pool = cfg.enemyTypes.filter((t) => Boolean(world.config.enemies?.[t]));
  if (pool.length === 0) return null;
  const type = pool[world.rng.int(0, pool.length - 1)];
  const stats = world.config.enemies[type];
  const point = findSpawnPoint(world, stats, 0.5) ?? findSpawnPoint(world, stats, 0.25);
  if (!point) return null;
  return spawnEnemy(world, type, point.x, point.y);
}

function promoteFromQueue(match, arena) {
  const gulag = match.gulag;
  if (!gulag || gulag.closed) return;
  while (gulag.entrants.length < 2 && gulag.queue.length > 0) {
    const next = gulag.queue.shift();
    if (!next || next.eliminated) continue;
    enterGulag(match, next, arena);
  }
}

/**
 * Creates the match-level Gulag state.
 */
export function createGulagState() {
  return {
    world: null,
    mode: null,
    countdown: 0,
    survivalLeft: 0,
    spawnTimer: 0,
    entrants: [],
    queue: [],
    closed: false,
  };
}

/**
 * True when an eliminated-on-island player is eligible to enter the Gulag.
 * @param {object} match
 * @param {import('../match.js').MatchPlayer} entry
 * @returns {boolean}
 */
export function canEnterGulag(match, entry) {
  return Boolean(
    entry &&
    match?.phase === 'waves' &&
    !match.gulag?.closed &&
    !entry.gulagUsed &&
    !entry.eliminated
  );
}

/**
 * Sends a newly fallen player into the Gulag (or queues them if a 1v1 duel is already full).
 * @param {object} match
 * @param {import('../match.js').MatchPlayer} entry
 * @param {{ id: string, rows: string[] }} [arena]
 * @returns {'survival'|'duel'|'queued'|null}
 */
export function enterGulag(match, entry, arena) {
  if (!match.gulag) match.gulag = createGulagState();
  const gulag = match.gulag;
  if (gulag.closed) return null;

  const resolvedArena = arena ?? match.gulagArena ?? gulagArenas.get(gulag) ?? GULAG_ARENA;
  if (arena) gulagArenas.set(gulag, arena);

  const cfg = getGulagConfig(match);
  entry.inGulag = true;
  entry.gulagUsed = true;

  if (gulag.entrants.length >= 2) {
    gulag.queue.push(entry);
    return 'queued';
  }

  gulag.entrants.push(entry);
  if (!match.events) match.events = [];

  if (gulag.entrants.length === 1) {
    const world = createWorld({
      config: match.config,
      arena: resolvedArena,
      seed: (match.seed ?? 1) + 5000 + (match.tick ?? 0),
      ...match.worldOptions,
      spawning: false,
      cards: false,
      pvp: true,
    });
    world.pvp = true;
    gulag.world = world;

    cloneEntrant(world, entry, getSpawnPoint(world, 0));
    gulag.mode = 'survival';
    gulag.countdown = cfg.countdownSeconds;
    gulag.survivalLeft = cfg.soloSurvivalSeconds;
    gulag.spawnTimer = 0.5;
    world.cutsceneLeft = cfg.countdownSeconds;

    match.events.push({ type: 'gulagStarted', mode: 'survival', playerIds: [entry.id] });
    return 'survival';
  }

  if (!gulag.world) {
    const world = createWorld({
      config: match.config,
      arena: resolvedArena,
      seed: (match.seed ?? 1) + 5000 + (match.tick ?? 0),
      ...match.worldOptions,
      spawning: false,
      cards: false,
      pvp: true,
    });
    world.pvp = true;
    gulag.world = world;
    cloneEntrant(world, gulag.entrants[0], getSpawnPoint(world, 0));
  } else {
    clearGulagField(gulag.world);
    const firstEntry = gulag.entrants[0];
    const firstPlayer = gulag.world.players.find((p) => p.id === firstEntry.id) ?? gulag.world.players[0];
    if (firstPlayer) {
      resetPlayerForDuel(gulag.world, firstPlayer, getSpawnPoint(gulag.world, 0));
    } else {
      cloneEntrant(gulag.world, firstEntry, getSpawnPoint(gulag.world, 0));
    }
  }

  cloneEntrant(gulag.world, entry, getSpawnPoint(gulag.world, 1));
  gulag.mode = 'duel';
  gulag.countdown = cfg.countdownSeconds;
  gulag.survivalLeft = 0;
  gulag.world.cutsceneLeft = cfg.countdownSeconds;

  match.events.push({
    type: 'gulagStarted',
    mode: 'duel',
    playerIds: gulag.entrants.map((e) => e.id),
  });
  return 'duel';
}

/**
 * Advances the active Gulag fight by one tick, handling survival waves, duels, and queue promotion.
 * @param {object} match
 * @param {Record<string, import('../../protocol.js').PlayerInput>} inputs
 * @param {number} [dt]
 * @param {{ id: string, rows: string[] }} [arena]
 */
export function stepGulag(match, inputs, dt = 1 / (match?.config?.sim?.tickRate ?? 60), arena) {
  const gulag = match?.gulag;
  if (!gulag || gulag.closed) return;

  const resolvedArena = arena ?? match.gulagArena ?? gulagArenas.get(gulag) ?? GULAG_ARENA;
  if (!gulag.world || gulag.entrants.length === 0) {
    if (gulag.queue.length > 0) promoteFromQueue(match, resolvedArena);
    return;
  }

  const cfg = getGulagConfig(match);
  const gulagInputs = {};
  for (const e of gulag.entrants) {
    if (inputs?.[e.id]) gulagInputs[e.id] = inputs[e.id];
  }

  stepWorld(gulag.world, gulagInputs, dt);
  if (gulag.world.cutsceneLeft > EPSILON) {
    gulag.countdown = gulag.world.cutsceneLeft;
    return;
  }
  gulag.countdown = 0;

  if (!match.events) match.events = [];

  if (gulag.mode === 'survival') {
    const entry = gulag.entrants[0];
    const gulagPlayer = gulag.world.players.find((p) => p.id === entry.id);
    if (!gulagPlayer || !gulagPlayer.alive) {
      entry.inGulag = false;
      entry.eliminated = true;
      match.events.push({ type: 'gulagLost', playerId: entry.id });
      resetGulagArena(gulag);
      promoteFromQueue(match, resolvedArena);
      return;
    }

    gulag.survivalLeft -= dt;
    if (gulag.survivalLeft <= EPSILON) {
      gulag.survivalLeft = 0;
      returnToIsland(match, entry, gulagPlayer);
      resetGulagArena(gulag);
      promoteFromQueue(match, resolvedArena);
      return;
    }

    gulag.spawnTimer -= dt;
    if (gulag.spawnTimer <= EPSILON) {
      gulag.spawnTimer = cfg.spawnInterval;
      spawnGulagEnemy(gulag.world, cfg);
    }
    return;
  }

  if (gulag.mode === 'duel') {
    const pairs = gulag.entrants.map((entry) => ({
      entry,
      player: gulag.world.players.find((p) => p.id === entry.id) ?? null,
    }));
    const living = pairs.filter(({ player }) => Boolean(player?.alive));

    if (living.length <= 1) {
      for (const { entry, player } of pairs) {
        if (!player?.alive) {
          entry.inGulag = false;
          entry.eliminated = true;
          match.events.push({ type: 'gulagLost', playerId: entry.id });
        }
      }
      if (living.length === 1) {
        returnToIsland(match, living[0].entry, living[0].player);
      }
      resetGulagArena(gulag);
      promoteFromQueue(match, resolvedArena);
    }
  }
}

/**
 * Restores a Gulag winner onto their home island with partial health and return grace.
 * @param {object} match
 * @param {import('../match.js').MatchPlayer} entry
 * @param {import('../entities/player.js').Player | null} [gulagPlayer]
 */
export function returnToIsland(match, entry, gulagPlayer = null) {
  const cfg = getGulagConfig(match);
  const p = getSourcePlayer(entry);
  if (p) {
    p.alive = true;
    clearEffects(entry.world, p);
    refreshStats(entry.world, p);
    p.health = Math.min(p.maxHealth, Math.max(2, Math.round(p.maxHealth * cfg.returnHealthFraction)));
    p.invulnerableTime = cfg.returnGraceSeconds;
    p.x = entry.world.map.spawn.x;
    p.y = entry.world.map.spawn.y;
    p.prevX = p.x;
    p.prevY = p.y;
    p.rolling = false;
    p.rollTime = 0;
    p.rollCooldown = 0;
    p.fireCooldown = 0;
    p.bombCooldown = 0;
    p.targetId = null;
    p.cardChoice = null;
    p.shopOpen = false;
    if (p.inputQueue) p.inputQueue.length = 0;
    if (gulagPlayer) {
      p.kills = gulagPlayer.kills;
      p.coins = gulagPlayer.coins;
    }
  }
  entry.inGulag = false;
  entry.eliminated = false;
  if (!match.events) match.events = [];
  match.events.push({ type: 'gulagWon', playerId: entry.id });
}

/**
 * Permanently closes the Gulag (e.g. when waves end) and eliminates anyone still inside or queued.
 * @param {object} match
 */
export function closeGulag(match) {
  const gulag = match?.gulag;
  if (!gulag) return;
  gulag.closed = true;
  for (const entry of gulag.entrants) {
    entry.inGulag = false;
    entry.eliminated = true;
  }
  for (const entry of gulag.queue) {
    entry.inGulag = false;
    entry.eliminated = true;
  }
  resetGulagArena(gulag);
  gulag.queue = [];
}
