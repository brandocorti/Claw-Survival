export const weaponJam = {
  name: 'Soggy Sling',
  kind: 'debuff',
  describe: (cfg) => `${Math.round(cfg.jamChance * 100)}% chance for shots to jam`,
  modify(stats, _effect, cfg) {
    stats.jamChance = Math.min(0.9, (stats.jamChance ?? 0) + cfg.jamChance);
  },
};
