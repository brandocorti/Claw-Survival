import { describe, it, expect } from 'vitest';
import { introCutsceneSeconds } from '../../../src/shared/sim/systems/spawner.js';
import { createBullet } from '../../../src/shared/sim/entities/bullet.js';
import { makeWorld, run, input, BIG_ROOM, TEST_CONFIG } from '../helpers/fixtures.js';

// A 10-frame animation at 10 fps plus a 0.5 s fade: the arena holds for 1.5 s.
const CUTSCENE = { frames: 10, fps: 10, fadeOutSeconds: 0.5 };
const CONFIG = Object.freeze({ ...TEST_CONFIG, finalBoss: { ...TEST_CONFIG.finalBoss, introCutscene: CUTSCENE } });
const ticks = (s) => Math.round(s * TEST_CONFIG.sim.tickRate);

/** Steps until the final boss has just appeared (its entrance starts on this tick). */
function untilBossAppears(world) {
  for (let i = 0; i < 2000 && world.match.phase !== 'boss'; i++) run(world, 1);
  expect(world.match.phase).toBe('boss');
}

function nearTheEnd() {
  const made = makeWorld({ arena: BIG_ROOM, spawning: true, config: CONFIG });
  made.world.match.elapsed = CONFIG.match.durationSeconds - 0.5;
  made.world.match.round = CONFIG.rounds.count;
  made.world.match.bossSpawned = true;
  return made;
}

describe('final boss entrance hold', () => {
  it('lasts frames / fps + fadeOutSeconds, and 0 without an entrance', () => {
    expect(introCutsceneSeconds(CONFIG)).toBeCloseTo(1.5);
    expect(introCutsceneSeconds(TEST_CONFIG)).toBe(0);
  });

  it('freezes the arena while the entrance plays: the player cannot move or be hurt', () => {
    // Arrange
    const { world, player } = nearTheEnd();
    untilBossAppears(world);
    const time = world.time;
    const { x, y, health } = player;
    player.invulnerableTime = 0;
    world.bullets.push(createBullet(999, 1, 'enemy', player.x, player.y, 0, { speed: 1, range: 99, damage: 1, radius: 3 }));

    // Act: hold right for almost the whole entrance
    run(world, ticks(1.5) - 2, input({ moveX: 1 }));

    // Assert
    expect(world.paused).toBe(true);
    expect(world.time).toBe(time);
    expect([player.x, player.y]).toEqual([x, y]);
    expect(player.health).toBe(health);
  });

  it('lets the game go on once the entrance is over', () => {
    // Arrange
    const { world, player } = nearTheEnd();
    untilBossAppears(world);
    const x = player.x;

    // Act
    run(world, ticks(1.5) + 30, input({ moveX: 1 }));

    // Assert
    expect(world.paused).toBe(false);
    expect(player.x).toBeGreaterThan(x);
  });
});
