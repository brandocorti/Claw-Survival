import { boxBlocked } from '../../../sim/map.js';

const RADIAL_ATTEMPTS = 30;
const FALLBACK_TILE_ATTEMPTS = 40;

export const randomTeleport = {
  name: 'Cursed Blink',
  kind: 'debuff',
  instant: true,
  describe: () => 'Teleports you to a random spot',
  onApply(world, player, _effect, cfg) {
    const fromX = player.x;
    const fromY = player.y;
    const radius = world.config.player.radius;

    world.flowField.update([player]);
    const canStand = (x, y) =>
      !boxBlocked(world.map, x, y, radius, 'walk') && world.flowField.stepsAt(x, y) !== 0xffff;

    let dest = null;
    for (let i = 0; i < RADIAL_ATTEMPTS; i++) {
      const angle = world.rng.range(0, Math.PI * 2);
      const dist = world.rng.range(cfg.minDistance, cfg.maxDistance);
      const x = fromX + Math.cos(angle) * dist;
      const y = fromY + Math.sin(angle) * dist;
      if (canStand(x, y)) {
        dest = { x, y };
        break;
      }
    }

    if (!dest) {
      const ts = world.map.tileSize;
      for (let i = 0; i < FALLBACK_TILE_ATTEMPTS; i++) {
        const x = (world.rng.int(0, world.map.width - 1) + 0.5) * ts;
        const y = (world.rng.int(0, world.map.height - 1) + 0.5) * ts;
        if (canStand(x, y)) {
          dest = { x, y };
          break;
        }
      }
    }

    if (!dest) return;

    player.x = dest.x;
    player.y = dest.y;
    player.prevX = dest.x;
    player.prevY = dest.y;
    player.invulnerableTime = Math.max(player.invulnerableTime, cfg.graceSeconds);
    world.events.push({
      type: 'playerTeleported',
      playerId: player.id,
      fromX,
      fromY,
      x: player.x,
      y: player.y,
    });
  },
};
