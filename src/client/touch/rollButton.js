// The round ROLL button on phones (same as Space on desktop): where it goes, how full its
// cooldown ring is, and when it shows. Pure (no DOM), so every rule is unit tested.
//
// Position: bottom centre, raised just above the boss health bar (Hud.drawBossBar draws its
// plate from game y 246 to 268), at a FIXED place so it never moves during a fight. It is placed
// relative to the game picture, not the screen, so it also stays clear of the phone's home bar.

export const ROLL_BUTTON = Object.freeze({
  /** Diameter in CSS pixels: a thumb hits it first time on a small phone. */
  sizeCss: 64,
  /** Top of the boss bar plate, in game pixels (480x270). */
  bossBarTopGame: 246,
  /** Gap between the button and the boss bar, in game pixels. */
  gapGame: 6,
});

/**
 * Where the button goes, in CSS pixels.
 * @param {{ left: number, top: number, width: number, height: number }} canvas - the game canvas on screen
 * @param {number} gameWidth - 480
 * @returns {{ left: number, top: number, size: number, centerX: number, bottom: number }}
 */
export function rollButtonRect(canvas, gameWidth, options = ROLL_BUTTON) {
  const zoom = canvas.width / gameWidth;
  const size = options.sizeCss;
  const centerX = canvas.left + canvas.width / 2;
  const bottom = canvas.top + (options.bossBarTopGame - options.gapGame) * zoom;
  return { left: centerX - size / 2, top: bottom - size, size, centerX, bottom };
}

/**
 * How much of the cooldown is left: 1 = just rolled (still rolling), 0 = ready.
 * @param {{ rolling?: boolean, rollCooldown?: number } | null} player - the local player (online: predicted)
 * @param {number} cooldownSeconds - config.player.roll.cooldown
 */
export function cooldownLeft(player, cooldownSeconds) {
  if (!player || !player.alive) return 0;
  if (player.rolling) return 1;
  if (!(cooldownSeconds > 0)) return 0;
  return Math.min(1, Math.max(0, (player.rollCooldown ?? 0) / cooldownSeconds));
}

/**
 * Shown only on touch devices while the hero can be controlled.
 * @param {{ touch: boolean, blocked: boolean, spectating?: boolean, rotate?: boolean }} s
 */
export function rollButtonVisible({ touch, blocked, spectating = false, rotate = false }) {
  return Boolean(touch) && !blocked && !spectating && !rotate;
}
