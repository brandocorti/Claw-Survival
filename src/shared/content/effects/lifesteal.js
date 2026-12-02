/**
 * Advance lifesteal hit/kill counters and heal the player when a threshold is met.
 * @param {object} world
 * @param {object} player
 * @param {object} effect
 * @param {object} cfg
 * @param {boolean} killed
 */
export function applyLifestealProgress(world, player, effect, cfg, killed) {
  if (effect.heals >= cfg.maxHeals || player.health >= player.maxHealth) return;
  effect.hits++;
  if (killed) effect.kills++;
  if (effect.hits >= cfg.hitsPerHeal || effect.kills >= cfg.killsPerHeal) {
    effect.hits = 0;
    effect.kills = 0;
    effect.heals++;
    player.health = Math.min(player.maxHealth, player.health + 1);
    world.events.push({
      type: 'lifestealHeal',
      playerId: player.id,
      x: player.x,
      y: player.y,
      health: player.health,
    });
  }
}

export const lifesteal = {
  name: 'Lifesteal',
  kind: 'buff',
  onApply(_w, _p, effect) {
    effect.hits = 0;
    effect.kills = 0;
    effect.heals = 0;
  },
  onEnemyDamaged(world, player, effect, cfg, hit) {
    applyLifestealProgress(world, player, effect, cfg, Boolean(hit?.killed));
  },
  onRivalDamaged(world, player, effect, cfg, hit) {
    applyLifestealProgress(world, player, effect, cfg, Boolean(hit?.killed));
  },
};
