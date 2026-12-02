export const invertControls = {
  name: 'Dizzy Compass',
  kind: 'debuff',
  describe: () => 'Movement directions are inverted',
  modify(stats) {
    stats.invertControls = true;
  },
};
