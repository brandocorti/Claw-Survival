import { describe, it, expect } from 'vitest';
import {
  createMatch, addMatchPlayer, startMatch, stepMatch, drainMatchEvents,
} from '../../../src/shared/sim/match.js';
import { createWorld, addPlayer, stepWorld, drainEvents } from '../../../src/shared/sim/world.js';
import { createBullet } from '../../../src/shared/sim/entities/bullet.js';
import { applyEffect } from '../../../src/shared/sim/systems/effects.js';
import { refreshStats, gainAbility } from '../../../src/shared/sim/systems/abilities.js';
import { damagePlayer, queueExplosion, processExplosions } from '../../../src/shared/sim/systems/damage.js';
import { findTarget } from '../../../src/shared/sim/systems/combat.js';
import { PVP_ARENA } from '../../../src/shared/content/arenas/pvpBeach.js';
import { TEST_CONFIG, OPEN_ROOM, TEST_ENEMY_TYPES, TICK, input } from '../helpers/fixtures.js';

function makePvpWorld(ids = ['p1', 'p2'], overrides = {}) {
  const world = createWorld({
    config: TEST_CONFIG,
    arena: OPEN_ROOM,
    seed: 1,
    spawning: false,
    cards: false,
    pvp: true,
    enemyTypes: TEST_ENEMY_TYPES,
    ...overrides,
  });
  const players = ids.map((id, idx) => addPlayer(world, id, world.map.spawn.x + idx * 24, world.map.spawn.y));
  return { world, players };
}

function makeOnlineMatch(ids = ['p1', 'p2']) {
  const config = {
    ...TEST_CONFIG,
    pvp: { countdownSeconds: 0.1, healBefore: 2 },
    gulag: { ...TEST_CONFIG.gulag, countdownSeconds: 0.05, soloSurvivalSeconds: 0.5 },
  };
  const match = createMatch({
    config,
    arena: OPEN_ROOM,
    seed: 1,
    worldOptions: { spawning: false, cards: false, enemyTypes: TEST_ENEMY_TYPES },
  });
  for (const id of ids) addMatchPlayer(match, id);
  startMatch(match);
  drainMatchEvents(match);
  return { match, config };
}

describe('Final PvP lifecycle', () => {
  it('transitions waves -> pvpCountdown -> pvp -> over on PVP_ARENA when 2+ players beat Crab Emperor', () => {
    const { match } = makeOnlineMatch(['p1', 'p2']);
    const [e1, e2] = match.players;
    const p1 = e1.world.players[0];
    const p2 = e2.world.players[0];

    // Give p1 a distinct build, damage, and a curse to verify cloning, healBefore, and curse clearing
    gainAbility(e1.world, p1, 'damage');
    p1.health = 2;
    p1.kills = 7;
    applyEffect(e1.world, p1, 'slow', { sourceId: 'p2' });
    expect(p1.effects.some((e) => e.id === 'slow')).toBe(true);

    // Mark both islands as having beaten the Crab Emperor
    e1.world.match.phase = 'won';
    e2.world.match.phase = 'won';

    stepMatch(match, {});
    expect(match.phase).toBe('pvpCountdown');
    expect(match.pvpWorld).not.toBeNull();
    expect(match.pvpWorld.pvp).toBe(true);
    expect(match.pvpWorld.map.id).toBe(PVP_ARENA.id);
    expect(match.gulag.closed).toBe(true);

    const startedEvents = drainMatchEvents(match);
    expect(startedEvents).toContainEqual({ type: 'pvpStarted', playerIds: ['p1', 'p2'] });

    const pvpP1 = match.pvpWorld.players.find((p) => p.id === 'p1');
    expect(pvpP1.abilities.damage).toBe(1);
    expect(pvpP1.kills).toBe(7);
    expect(pvpP1.health).toBe(4); // 2 + healBefore(2)
    expect(pvpP1.effects).toHaveLength(0);

    // Step through pvpCountdown -> pvp
    const countdownTicks = Math.ceil(0.15 / TICK);
    for (let i = 0; i < countdownTicks; i++) stepMatch(match, {});
    expect(match.phase).toBe('pvp');

    // Eliminate p2 in Final PvP -> p1 wins
    const pvpP2 = match.pvpWorld.players.find((p) => p.id === 'p2');
    pvpP2.invulnerableTime = 0;
    damagePlayer(match.pvpWorld, pvpP2, 999, { kind: 'pvp', attackerId: 'p1' });
    stepMatch(match, {});

    expect(match.phase).toBe('over');
    expect(match.winnerId).toBe('p1');
    expect(drainMatchEvents(match)).toContainEqual({ type: 'matchOver', winnerId: 'p1' });
  });

  it('awards immediate win without PvP when only 1 player beats Crab Emperor and others are eliminated', () => {
    const { match } = makeOnlineMatch(['p1', 'p2']);
    const [e1, e2] = match.players;
    e1.world.match.phase = 'won';
    e2.eliminated = true;

    stepMatch(match, {});
    expect(match.phase).toBe('over');
    expect(match.winnerId).toBe('p1');
    expect(match.pvpWorld).toBeNull();
    expect(drainMatchEvents(match)).toContainEqual({ type: 'matchOver', winnerId: 'p1' });
  });
});

describe('PvP combat symmetry', () => {
  it('auto-aims and hits rival players with player bullets', () => {
    const { world, players: [p1, p2] } = makePvpWorld(['p1', 'p2']);
    p2.x = p1.x + 40;
    p2.y = p1.y;
    const startHp = p2.health;

    expect(findTarget(world, p1)?.id).toBe('p2');

    // Step until p1 shoots and the bullet reaches p2
    for (let i = 0; i < 30; i++) stepWorld(world, { p1: input(), p2: input() }, TICK);

    expect(p2.health).toBeLessThan(startHp);
  });

  it('curves homing player bullets toward rival players', () => {
    const { world, players: [p1, p2] } = makePvpWorld(['p1', 'p2']);
    p2.x = p1.x + 50;
    p2.y = p1.y - 30;
    applyEffect(world, p1, 'homing');
    refreshStats(world, p1);

    // Fire a bullet straight right (angle 0) so homing must steer upward (negative vy) toward p2
    const b = createBullet(world.nextId++, p1.id, 'player', p1.x + 8, p1.y, 0, {
      speed: 120,
      range: 200,
      damage: 1,
      radius: 2,
      homingRange: p1.stats.homingRange,
      homingTurnRate: p1.stats.homingTurnRate,
    });
    world.bullets.push(b);

    stepWorld(world, { p1: input(), p2: input() }, TICK);
    expect(b.vy).toBeLessThan(0);
  });

  it('bombCannon targets rival players and queueExplosion damages rivals while sparing the owner', () => {
    const { world, players: [p1, p2] } = makePvpWorld(['p1', 'p2']);
    gainAbility(world, p1, 'bombCannon');
    p2.x = p1.x + 40;
    p2.y = p1.y;
    p1.bombCooldown = 0;

    stepWorld(world, { p1: input(), p2: input() }, TICK);
    expect(world.bombs.length).toBeGreaterThan(0);
    expect(world.bombs[0].targetX).toBeCloseTo(p2.x, 1);

    // Direct queueExplosion test with ignorePlayerId
    world.bombs.length = 0;
    const p1Hp = p1.health;
    const p2Hp = p2.health;
    queueExplosion(world, p1.x + 5, p1.y, {
      radius: 40,
      playerDamage: 2,
      enemyDamage: 0,
      ignorePlayerId: p1.id,
    }, p1.id);
    processExplosions(world);

    expect(p1.health).toBe(p1Hp);
    expect(p2.health).toBe(p2Hp - 2);
  });

  it('orbitShield L1-L2 blocks rival shots and L3+ reflects them owned by defender', () => {
    const { world, players: [p1, p2] } = makePvpWorld(['p1', 'p2']);
    gainAbility(world, p1, 'orbitShield');
    const shieldRadius = TEST_CONFIG.abilities.orbitShield.orbitRadius;

    // Step once to position shield at angle 0 (to the right of p1)
    p1.shieldAngle = 0;
    const b1 = createBullet(world.nextId++, p2.id, 'player', p1.x + shieldRadius, p1.y, Math.PI, {
      speed: 100, range: 100, damage: 1, radius: 2,
    });
    world.bullets.push(b1);

    stepWorld(world, { p1: input(), p2: input() }, TICK);
    const blockedEvents = drainEvents(world);
    expect(blockedEvents.some((e) => e.type === 'shieldBlocked' && e.playerId === 'p1')).toBe(true);
    expect(b1.life).toBe(0);

    // Upgrade p1's orbitShield to L3 for reflection
    gainAbility(world, p1, 'orbitShield');
    gainAbility(world, p1, 'orbitShield');
    p1.shieldAngle = 0;
    // Place p1 shield at current angle after one step
    const angleAfter = p1.shieldAngle + TEST_CONFIG.abilities.orbitShield.angularSpeed * TICK;
    const sx = p1.x + Math.cos(angleAfter) * shieldRadius;
    const sy = p1.y + Math.sin(angleAfter) * shieldRadius;
    const b2 = createBullet(world.nextId++, p2.id, 'player', sx, sy, Math.PI, {
      speed: 100, range: 100, damage: 1, radius: 2,
    });
    world.bullets.push(b2);

    stepWorld(world, { p1: input(), p2: input() }, TICK);
    const reflectedEvents = drainEvents(world);
    expect(reflectedEvents.some((e) => e.type === 'shieldReflected' && e.playerId === 'p1')).toBe(true);
    expect(b2.ownerId).toBe('p1');
    expect(b2.team).toBe('player');
    expect(b2.vx).toBeGreaterThan(0);
  });

  it('orbitCoconuts and fireTrail damage rival players respecting hitCooldown', () => {
    const { world, players: [p1, p2] } = makePvpWorld(['p1', 'p2']);
    gainAbility(world, p1, 'orbitCoconuts');
    p1.coconutAngle = 0;
    const angleAfter = TEST_CONFIG.abilities.orbitCoconuts.angularSpeed * TICK;
    const cx = p1.x + Math.cos(angleAfter) * TEST_CONFIG.abilities.orbitCoconuts.orbitRadius;
    const cy = p1.y + Math.sin(angleAfter) * TEST_CONFIG.abilities.orbitCoconuts.orbitRadius;
    p2.x = cx;
    p2.y = cy;

    const startHp = p2.health;
    stepWorld(world, { p1: input(), p2: input() }, TICK);
    expect(p2.health).toBe(startHp - TEST_CONFIG.abilities.orbitCoconuts.damage);

    // Immediate second tick should respect hitCooldown (and invulnerability)
    p2.invulnerableTime = 0;
    const hpAfterFirst = p2.health;
    p2.x = p1.x + Math.cos(p1.coconutAngle + TEST_CONFIG.abilities.orbitCoconuts.angularSpeed * TICK) * TEST_CONFIG.abilities.orbitCoconuts.orbitRadius;
    p2.y = p1.y + Math.sin(p1.coconutAngle + TEST_CONFIG.abilities.orbitCoconuts.angularSpeed * TICK) * TEST_CONFIG.abilities.orbitCoconuts.orbitRadius;
    stepWorld(world, { p1: input(), p2: input() }, TICK);
    expect(p2.health).toBe(hpAfterFirst);

    // Fire trail test
    const { world: fw, players: [fp1, fp2] } = makePvpWorld(['p1', 'p2']);
    fp1.fireCooldown = 10;
    fp2.fireCooldown = 10;
    gainAbility(fw, fp1, 'fireTrail');
    fw.fires.push({ x: fp2.x, y: fp2.y, radius: 10, damage: 1, hitCooldown: 0.4, life: 1, ownerId: fp1.id });
    const fStartHp = fp2.health;
    stepWorld(fw, { p1: input(), p2: input() }, TICK);
    expect(fp2.health).toBe(fStartHp - 1);

    fp2.invulnerableTime = 0;
    stepWorld(fw, { p1: input(), p2: input() }, TICK);
    expect(fp2.health).toBe(fStartHp - 1);
  });

  it('thorns reflects pvpDamage back to rival attacker without infinite recursion', () => {
    const { world, players: [p1, p2] } = makePvpWorld(['p1', 'p2']);
    applyEffect(world, p1, 'thorns');
    applyEffect(world, p2, 'thorns');

    const p1Start = p1.health;
    const p2Start = p2.health;
    const applied = damagePlayer(world, p1, 1, { kind: 'pvp', attackerId: p2.id });
    expect(applied).toBe(true);
    expect(p1.health).toBe(p1Start - 1);
    expect(p2.health).toBe(p2Start - TEST_CONFIG.effects.thorns.pvpDamage);

    const events = drainEvents(world);
    const thornsEvents = events.filter((e) => e.type === 'thornsHit');
    expect(thornsEvents).toHaveLength(1);
    expect(thornsEvents[0]).toMatchObject({ playerId: 'p1', targetPlayerId: 'p2', damage: TEST_CONFIG.effects.thorns.pvpDamage });
  });

  it('lifesteal heals attacker via onRivalDamaged on PvP hits and kills', () => {
    const { world, players: [p1, p2] } = makePvpWorld(['p1', 'p2']);
    applyEffect(world, p1, 'lifesteal');
    p1.health = 2; // damaged so lifesteal can heal

    // 2 killsPerHeal in TEST_CONFIG -> 1 kill shouldn't heal yet, 2nd kill heals +1
    p2.health = 1;
    damagePlayer(world, p2, 1, { kind: 'pvp', attackerId: p1.id });
    expect(p1.health).toBe(2);

    const p3 = addPlayer(world, 'p3', p1.x + 40, p1.y);
    p3.health = 1;
    damagePlayer(world, p3, 1, { kind: 'pvp', attackerId: p1.id });
    expect(p1.health).toBe(3);
  });
});
