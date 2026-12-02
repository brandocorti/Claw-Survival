// Damage, deaths and explosions. Every hit in the game goes through here, so
// later systems (curses, compensation credit, Gulag) have one place to hook in.
import { isActive } from '../entities/enemy.js';
import { clearEffects } from './effects.js';
import { dropGems } from './xp.js';
import { dropLoot } from './pickups.js';

/**
 * @typedef {object} DamageSource
 * @property {'contact'|'bullet'|'explosion'|'hazard'|'pvp'} kind
 * @property {string|number|null} [attackerId]
 * @property {import('../entities/enemy.js').Enemy} [enemy]
 */

/**
 * Damages a player unless they are dead or invulnerable (rolling or recently hit).
 * @param {object} world
 * @param {import('../entities/player.js').Player} player
 * @param {number} amount - half hearts
 * @param {DamageSource | string | null} [source] - DamageSource or PvP attacker id string
 * @returns {boolean} true if the damage was applied
 */
export function damagePlayer(world, player, amount, source = null) {
  const normalizedSource = typeof source === 'string' ? { kind: 'pvp', attackerId: source } : source;
  const isPvp = normalizedSource?.kind === 'pvp';

  if (!player.alive || amount <= 0) return false;
  if (player.pveImmune && !isPvp) return false; // dev option for test bots
  if (player.stats?.invulnerable) {
    world.events.push({ type: 'totalShieldBlocked', playerId: player.id, x: player.x, y: player.y, source: normalizedSource });
    return false;
  }
  if (player.invulnerableTime > 0) return false;
  player.health = Math.max(0, player.health - amount);
  player.lastHitTime = world.time;

  for (const effect of [...(player.effects ?? [])]) {
    world.effectTypes?.[effect.id]?.onPlayerDamaged?.(
      world,
      player,
      effect,
      world.config.effects?.[effect.id],
      { amount, source: normalizedSource },
    );
  }

  if (player.health === 0) {
    const { curseSources, lastCurseId } = collectCurseAttribution(world, player);
    player.alive = false;
    player.rolling = false;
    player.targetId = null;
    player.cardChoice = null; // online a dead player's arena stops, so close the choice now
    clearEffects(world, player);
    world.events.push({
      type: 'playerDied',
      playerId: player.id,
      x: player.x,
      y: player.y,
      source: normalizedSource,
      curseSources,
      lastCurseId,
    });
  } else {
    player.invulnerableTime = world.config.player.hitInvulnerability;
    world.events.push({ type: 'playerHit', playerId: player.id, x: player.x, y: player.y, health: player.health, source: normalizedSource });
  }

  if (isPvp && normalizedSource?.attackerId != null && normalizedSource.attackerId !== player.id) {
    const attacker = world.players.find((p) => p.id === normalizedSource.attackerId);
    if (attacker) {
      if (!player.alive) attacker.kills++;
      if (attacker.alive) {
        for (const effect of [...(attacker.effects ?? [])]) {
          world.effectTypes?.[effect.id]?.onRivalDamaged?.(
            world,
            attacker,
            effect,
            world.config.effects?.[effect.id],
            { target: player, amount, killed: !player.alive },
          );
        }
      }
    }
  }
  return true;
}

/**
 * Damages an active enemy; kills it at 0 hp.
 * @param {object} world
 * @param {import('../entities/enemy.js').Enemy} enemy
 * @param {number} amount
 * @param {string|null} attackerId - player credited with the kill (null = environment)
 * @returns {boolean} true if the damage was applied
 */
export function damageEnemy(world, enemy, amount, attackerId) {
  if (!isActive(enemy) || amount <= 0) return false;
  enemy.hp -= amount;
  enemy.lastHitTime = world.time;
  world.events.push({ type: 'enemyHit', id: enemy.id, x: enemy.x, y: enemy.y });
  if (enemy.hp <= 0) killEnemy(world, enemy, attackerId);

  if (attackerId != null) {
    const attacker = world.players.find((p) => p.id === attackerId && p.alive);
    if (attacker) {
      for (const effect of [...(attacker.effects ?? [])]) {
        world.effectTypes?.[effect.id]?.onEnemyDamaged?.(
          world,
          attacker,
          effect,
          world.config.effects?.[effect.id],
          { enemy, amount, killed: enemy.dead },
        );
      }
    }
  }
  return true;
}

/**
 * Kills an enemy: XP gems, loot and a kill for the attacker (if any), then the
 * enemy type's onDeath hook (e.g. the coconut explodes).
 * @param {object} world
 * @param {import('../entities/enemy.js').Enemy} enemy
 * @param {string|null} killerId
 */
export function killEnemy(world, enemy, killerId) {
  if (enemy.dead) return;
  enemy.dead = true;
  enemy.hp = 0;
  enemy.killedByPlayer = killerId != null;
  world.events.push({ type: 'enemyDied', id: enemy.id, enemyType: enemy.type, x: enemy.x, y: enemy.y, boss: enemy.boss });

  if (killerId != null) {
    const killer = world.players.find((p) => p.id === killerId);
    if (killer) killer.kills++;
    dropGems(world, enemy.x, enemy.y, world.config.enemies[enemy.type].xp);
    dropLoot(world, enemy, killer);
  }
  const def = world.enemyTypes[enemy.type];
  if (def.onDeath) def.onDeath(world, enemy, killerId);
}

/**
 * Queues an explosion; processExplosions() resolves it at the end of the tick,
 * so chain reactions (coconut blows up coconut) run in a simple loop.
 * @param {object} world
 * @param {number} x
 * @param {number} y
 * @param {{ radius: number, playerDamage: number, enemyDamage: number }} stats
 * @param {string|null} creditId - player credited with enemies it kills
 */
export function queueExplosion(world, x, y, stats, creditId) {
  world.pendingExplosions.push({ x, y, stats, creditId });
}

/** Resolves all queued explosions, including ones they trigger. */
export function processExplosions(world) {
  let guard = 0;
  while (world.pendingExplosions.length > 0 && guard++ < 1000) {
    const { x, y, stats, creditId } = world.pendingExplosions.shift();
    world.events.push({ type: 'explosion', x, y, radius: stats.radius });

    for (const p of world.players) {
      if (stats.ignorePlayerId != null && p.id === stats.ignorePlayerId) continue;
      if (Math.hypot(p.x - x, p.y - y) <= stats.radius + world.config.player.radius) {
        const source =
          world.pvp && creditId != null && p.id !== creditId
            ? { kind: 'pvp', attackerId: creditId }
            : { kind: 'explosion', attackerId: creditId };
        damagePlayer(world, p, stats.playerDamage, source);
      }
    }
    for (const e of world.enemies) {
      if (!isActive(e)) continue;
      if (Math.hypot(e.x - x, e.y - y) <= stats.radius + e.radius) {
        damageEnemy(world, e, stats.enemyDamage, creditId);
      }
    }
  }
}

/**
 * Collects unique curse sender ids (newest first) from recent curses within grace and active debuffs.
 * @returns {{ curseSources: string[], lastCurseId: string|null }}
 */
function collectCurseAttribution(world, player) {
  const seen = new Set();
  const curseSources = [];
  let lastCurseId = null;

  const recent = player.recentCurses ?? [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const entry = recent[i];
    if (!entry || entry.sourceId == null || entry.expiresAt < world.time) continue;
    if (!lastCurseId) lastCurseId = entry.curseId ?? null;
    if (!seen.has(entry.sourceId)) {
      seen.add(entry.sourceId);
      curseSources.push(entry.sourceId);
    }
  }

  const effects = player.effects ?? [];
  for (let i = effects.length - 1; i >= 0; i--) {
    const ef = effects[i];
    if (!ef || ef.kind !== 'debuff' || ef.sourceId == null) continue;
    if (!lastCurseId) lastCurseId = ef.id ?? null;
    if (!seen.has(ef.sourceId)) {
      seen.add(ef.sourceId);
      curseSources.push(ef.sourceId);
    }
  }

  return { curseSources, lastCurseId };
}
