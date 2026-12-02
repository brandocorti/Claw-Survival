export const fogOfWar = {
  name: 'Cursed Mist',
  kind: 'debuff',
  describe: (cfg) =>
    `Limits vision to ${cfg.visionRadius}px and -${Math.round((1 - cfg.aimRangeScale) * 100)}% aim range`,
  modify(stats, _effect, cfg) {
    stats.fogRadius = cfg.visionRadius;
    stats.autoAimRangeScale = (stats.autoAimRangeScale ?? 1) * cfg.aimRangeScale;
  },
};
