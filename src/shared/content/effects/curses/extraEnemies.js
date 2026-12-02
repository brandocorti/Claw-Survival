import { findSpawnPoint, spawnEnemy } from '../../../sim/systems/spawner.js';

export const extraEnemies = {
  name: 'Ambush Horn',
  kind: 'debuff',
  instant: true,
  describe: (cfg) => `Spawns ${cfg.count} ambush enemies nearby`,
  onApply(world, player, _effect, cfg) {
    if (!cfg.types?.length) return;
    let spawned = 0;
    for (let i = 0; i < cfg.count; i++) {
      const type = cfg.types[world.rng.int(0, cfg.types.length - 1)];
      const stats = world.config.enemies[type];
      if (!stats) continue;
      const pt = findSpawnPoint(world, stats, 0.7);
      if (!pt) continue;
      spawnEnemy(world, type, pt.x, pt.y);
      spawned++;
    }
    world.events.push({
      type: 'ambushSpawned',
      playerId: player.id,
      count: spawned,
    });
  },
};
