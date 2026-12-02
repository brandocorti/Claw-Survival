// Auto-aim, player shooting, and projectiles (player and enemy bullets).
import { createBullet } from '../entities/bullet.js';
import { isActive, MAX_ENEMY_RADIUS } from '../entities/enemy.js';
import { pointBlocksBullet, lineBlocked } from '../map.js';
import { EPSILON } from '../math.js';
import { damageEnemy, damagePlayer } from './damage.js';

/**
 * The nearest active enemy (or living rival player when world.pvp is enabled) within
 * autoAim.range that a shot could reach (no wall or rock in between).
 * Checks line of sight for the closest few only.
 * @param {object} world
 * @param {import('../entities/player.js').Player} player
 * @returns {import('../entities/enemy.js').Enemy | import('../entities/player.js').Player | null}
 */
export function findTarget(world, player) {
  const { range, lineOfSightChecks } = world.config.autoAim;
  const effectiveRange = range * (player.stats?.autoAimRangeScale ?? 1);
  const range2 = effectiveRange * effectiveRange;
  const candidates = [];
  for (const e of world.enemies) {
    if (!isActive(e)) continue;
    const d2 = (e.x - player.x) ** 2 + (e.y - player.y) ** 2;
    if (d2 <= range2) candidates.push({ target: e, d2 });
  }
  if (world.pvp) {
    for (const p of world.players) {
      if (p.id === player.id || !p.alive) continue;
      const d2 = (p.x - player.x) ** 2 + (p.y - player.y) ** 2;
      if (d2 <= range2) candidates.push({ target: p, d2 });
    }
  }
  candidates.sort((a, b) => a.d2 - b.d2);
  const checks = Math.min(candidates.length, lineOfSightChecks);
  for (let i = 0; i < checks; i++) {
    const { target } = candidates[i];
    if (!lineBlocked(world.map, player.x, player.y, target.x, target.y)) return target;
  }
  return null;
}

/**
 * Aims at the auto-aim target and fires at the weapon's fire rate while there is one.
 * No shooting during a roll. Without a target the player faces where they walk.
 * @param {object} world
 * @param {import('../entities/player.js').Player} player
 * @param {number} dt - seconds
 */
export function updatePlayerWeapon(world, player, dt) {
  if (!player.alive) return;
  const weapon = world.config.weapons[player.weapon];
  const { damage, fireRate, shots, shotSpread, pierce } = player.stats;
  const target = findTarget(world, player);
  player.targetId = target ? target.id : null;
  if (target) player.aim = Math.atan2(target.y - player.y, target.x - player.x);
  else if (player.moving) player.aim = player.moveAngle;

  if (!target || player.rolling) {
    // Do not bank shots: the next target is shot right away, but no faster than the fire rate.
    player.fireCooldown = Math.max(0, player.fireCooldown - dt);
    return;
  }

  // Only count down while reloading. Leftover time carries into the next shot,
  // so the fire rate stays exact even when 1/fireRate is not a whole number of ticks.
  if (player.fireCooldown > 0) player.fireCooldown -= dt;

  const stats = {
    speed: weapon.bulletSpeed,
    range: weapon.range,
    damage,
    radius: weapon.bulletRadius,
    pierce,
    homingRange: player.stats.homingRange,
    homingTurnRate: player.stats.homingTurnRate,
  };
  const spread = weapon.spread + (player.stats?.spreadBonus ?? 0);
  const jamChance = player.stats?.jamChance ?? 0;
  const dirs = player.stats.fireDirections ?? 1;
  while (player.fireCooldown <= EPSILON) {
    if (jamChance > 0 && world.rng.next() < jamChance) {
      world.events.push({ type: 'weaponJammed', playerId: player.id, x: player.x, y: player.y });
      player.fireCooldown += 1 / fireRate;
      continue;
    }
    const center = player.aim + world.rng.range(-spread, spread);
    for (let d = 0; d < dirs; d++) {
      const dirCenter = center + (d * Math.PI * 2) / dirs;
      for (let i = 0; i < shots; i++) {
        const angle = dirCenter + (i - (shots - 1) / 2) * shotSpread;
        const x = player.x + Math.cos(angle) * weapon.muzzleDistance;
        const y = player.y + Math.sin(angle) * weapon.muzzleDistance;
        world.bullets.push(createBullet(world.nextId++, player.id, 'player', x, y, angle, stats));
      }
    }
    // One event per volley: one flash (and later one sound), however many pebbles.
    world.events.push({
      type: 'shot',
      playerId: player.id,
      x: player.x + Math.cos(center) * weapon.muzzleDistance,
      y: player.y + Math.sin(center) * weapon.muzzleDistance,
      angle: center,
    });
    player.fireCooldown += 1 / fireRate;
  }
}

/**
 * Moves all bullets. Player bullets hit enemies, enemy bullets hit players
 * (a rolling player is invulnerable and the bullet passes through).
 * Bullets stop at walls and rocks and drop at the end of their range.
 * @param {object} world
 * @param {number} dt
 */
export function updateBullets(world, dt) {
  const bullets = world.bullets;
  let kept = 0;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.life <= 0) continue;

    if (b.team === 'player' && b.homingRange > 0 && b.homingTurnRate > 0) {
      let nearest = null;
      let minD2 = b.homingRange * b.homingRange;
      world.grid.forEachNear(b.x, b.y, b.homingRange + MAX_ENEMY_RADIUS, (e) => {
        if (!isActive(e) || b.hitIds.includes(e.id)) return;
        const d2 = (e.x - b.x) ** 2 + (e.y - b.y) ** 2;
        if (d2 <= minD2) {
          minD2 = d2;
          nearest = e;
        }
      });
      if (world.pvp) {
        for (const other of world.players) {
          if (other.id === b.ownerId || !other.alive || b.hitIds.includes(other.id)) continue;
          const d2 = (other.x - b.x) ** 2 + (other.y - b.y) ** 2;
          if (d2 <= minD2) {
            minD2 = d2;
            nearest = other;
          }
        }
      }
      if (nearest) {
        const speed = Math.hypot(b.vx, b.vy);
        if (speed > EPSILON) {
          const currentAngle = Math.atan2(b.vy, b.vx);
          const targetAngle = Math.atan2(nearest.y - b.y, nearest.x - b.x);
          const diff = Math.atan2(Math.sin(targetAngle - currentAngle), Math.cos(targetAngle - currentAngle));
          const maxTurn = b.homingTurnRate * dt;
          const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
          const newAngle = currentAngle + turn;
          b.vx = Math.cos(newAngle) * speed;
          b.vy = Math.sin(newAngle) * speed;
        }
      }
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;

    if (pointBlocksBullet(world.map, b.x, b.y)) {
      world.events.push({ type: 'bulletHit', x: b.x, y: b.y, team: b.team });
      continue;
    }
    if (b.team === 'player') {
      if (hitEnemy(world, b)) continue;
      if (world.pvp && hitRivalPlayer(world, b)) continue;
    } else if (hitPlayer(world, b)) {
      continue;
    }
    if (b.life <= 0) {
      world.events.push({ type: 'bulletExpired', x: b.x, y: b.y, team: b.team });
      continue;
    }
    bullets[kept++] = b;
  }
  bullets.length = kept;
}

/** @returns {boolean} true if the bullet hit and has no piercing left (remove it) */
function hitEnemy(world, b) {
  let hit = null;
  world.grid.forEachNear(b.x, b.y, b.radius + MAX_ENEMY_RADIUS, (e) => {
    if (hit || !isActive(e) || b.hitIds.includes(e.id)) return;
    const r = e.radius + b.radius;
    if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 <= r * r) hit = e;
  });
  if (!hit) return false;
  damageEnemy(world, hit, b.damage, b.ownerId);
  b.hitIds.push(hit.id);
  if (b.pierce <= 0) return true;
  b.pierce--;
  return false;
}

/** @returns {boolean} true if the bullet hit a rival player in PvP and has no piercing left */
function hitRivalPlayer(world, b) {
  const hurtRadius = world.config.player.hurtRadius;
  for (const p of world.players) {
    if (!p.alive || p.id === b.ownerId || b.hitIds.includes(p.id)) continue;
    const r = hurtRadius + b.radius;
    if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 > r * r) continue;
    if (!damagePlayer(world, p, b.damage, { kind: 'pvp', attackerId: b.ownerId })) continue;
    b.hitIds.push(p.id);
    if (b.pierce <= 0) return true;
    b.pierce--;
  }
  return false;
}

/** @returns {boolean} true if the bullet hit (and should be removed) */
function hitPlayer(world, b) {
  const hurtRadius = world.config.player.hurtRadius;
  for (const p of world.players) {
    if (!p.alive) continue;
    const r = hurtRadius + b.radius;
    if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 > r * r) continue;
    if (damagePlayer(world, p, b.damage, { kind: 'bullet', attackerId: b.ownerId })) return true;
  }
  return false;
}
