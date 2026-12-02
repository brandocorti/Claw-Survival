export const slow = {
  name: 'Heavy Sand',
  kind: 'debuff',
  describe: (cfg) =>
    `-${Math.round((1 - cfg.moveScale) * 100)}% move speed, -${Math.round((1 - cfg.fireRateScale) * 100)}% fire rate`,
  modify(stats, _effect, cfg) {
    stats.moveSpeed *= cfg.moveScale;
    stats.fireRate *= cfg.fireRateScale;
  },
};
