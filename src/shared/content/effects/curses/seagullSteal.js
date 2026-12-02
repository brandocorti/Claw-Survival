export const seagullSteal = {
  name: 'Thief Gull',
  kind: 'debuff',
  describe: (cfg) => `A gull steals gems or XP every ${cfg.stealInterval}s`,
  onTick(world, player, effect, cfg, dt) {
    effect.timer = (effect.timer ?? 0) + dt;
    if (effect.timer < cfg.stealInterval) return;
    effect.timer -= cfg.stealInterval;

    if (world.gems.length > 0) {
      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let i = 0; i < world.gems.length; i++) {
        const g = world.gems[i];
        const dx = g.x - player.x;
        const dy = g.y - player.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestIdx = i;
        }
      }
      const [gem] = world.gems.splice(bestIdx, 1);
      world.events.push({
        type: 'seagullStole',
        playerId: player.id,
        x: gem.x,
        y: gem.y,
        value: gem.value,
      });
      return;
    }

    if (player.xp > 0) {
      const value = Math.min(player.xp, cfg.xpSteal ?? 1);
      player.xp -= value;
      world.events.push({
        type: 'seagullStole',
        playerId: player.id,
        x: player.x,
        y: player.y,
        value,
      });
    }
  },
};
