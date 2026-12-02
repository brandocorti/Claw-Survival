export const inputDelay = {
  name: 'Lag Hex',
  kind: 'debuff',
  describe: (cfg) => `Delays movement input by ${cfg.delayTicks} ticks`,
  modify(stats, _effect, cfg) {
    stats.inputDelayTicks = Math.max(stats.inputDelayTicks ?? 0, cfg.delayTicks);
  },
};
