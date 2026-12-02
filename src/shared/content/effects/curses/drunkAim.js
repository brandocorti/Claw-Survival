export const drunkAim = {
  name: 'Rum Sway',
  kind: 'debuff',
  describe: (cfg) => `Adds +${Math.round((cfg.spreadBonus * 180) / Math.PI)} deg shot spread`,
  modify(stats, _effect, cfg) {
    stats.spreadBonus = (stats.spreadBonus ?? 0) + cfg.spreadBonus;
  },
};
