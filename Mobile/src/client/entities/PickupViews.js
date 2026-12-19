// Draws coins and hearts lying around, from pooled sprites.
// Hearts are big and showy (art/heartPickupArt.js): they spin, float over a ground
// shadow, sit on a pulsing glow and twinkle now and then. Everything is timed by the
// world clock, so they stop when the game is frozen.
import { HEART_PICKUP_KEY, HEART_GLOW_KEY, HEART_SPARKLE_KEY, HEART_SPIN_FRAMES } from '../art/heartPickupArt.js';

/**
 * Where and how big the twinkle next to a heart is at a given time (null = none now).
 * Each heart twinkles on its own beat and in a new spot each time. Pure, for unit tests.
 * @param {number} time - world seconds
 * @param {number} id - pickup id
 * @param {{ twinkleEverySeconds: number, twinkleSeconds: number }} look
 * @returns {{ dx: number, dy: number, scale: number } | null}
 */
export function heartTwinkle(time, id, { twinkleEverySeconds, twinkleSeconds }) {
  const beat = time / twinkleEverySeconds + id * 0.618;
  const k = Math.floor(beat);
  const since = (beat - k) * twinkleEverySeconds;
  if (since >= twinkleSeconds) return null;
  const hash = Math.abs(Math.sin(k * 12.9898 + id * 78.233) * 43758.5453) % 1;
  const hash2 = Math.abs(Math.sin(k * 39.346 + id * 11.135) * 24634.6345) % 1;
  return {
    dx: Math.round(hash * 16 - 8),
    dy: Math.round(-3 - hash2 * 9),
    scale: Math.sin((since / twinkleSeconds) * Math.PI),
  };
}

export class PickupViews {
  /** @param {Phaser.Scene} scene - its config.display.heartPickup tunes the hearts */
  constructor(scene) {
    this.scene = scene;
    this.look = scene.config.display.heartPickup;
    /** @type {{ sprite: Phaser.GameObjects.Sprite, shadow: Phaser.GameObjects.Image, glow: Phaser.GameObjects.Image, twinkle: Phaser.GameObjects.Image }[]} */
    this.pool = [];
  }

  /** One pooled set: the pickup sprite and the heart's extras (hidden for coins). */
  make() {
    const add = this.scene.add;
    return {
      sprite: add.sprite(0, 0, 'coin', '0'),
      shadow: add.image(0, 0, 'shadow').setAlpha(0.8),
      glow: add.image(0, 0, HEART_GLOW_KEY),
      twinkle: add.image(0, 0, HEART_SPARKLE_KEY),
    };
  }

  /**
   * @param {import('../../shared/sim/entities/pickup.js').Pickup[]} pickups
   * @param {number} alpha
   * @param {number} time
   */
  sync(pickups, alpha, time) {
    pickups.forEach((p, i) => {
      const view = (this.pool[i] ??= this.make());
      const x = Math.round(p.prevX + (p.x - p.prevX) * alpha);
      const y = p.prevY + (p.y - p.prevY) * alpha;
      if (p.kind === 'heart') this.drawHeart(view, p, x, y, time);
      else this.drawCoin(view, p, x, y, time);
    });
    for (let i = pickups.length; i < this.pool.length; i++) {
      for (const part of Object.values(this.pool[i])) part.setVisible(false);
    }
  }

  drawCoin({ sprite, shadow, glow, twinkle }, p, x, y, time) {
    const bob = p.targetId ? 0 : Math.round(Math.sin(time * 4 + p.id) * 1.5);
    sprite.setTexture('coin', String(Math.floor(time * 6 + p.id) % 4));
    sprite.setVisible(true).setPosition(x, Math.round(y) - 4 + bob).setDepth(y);
    shadow.setVisible(false);
    glow.setVisible(false);
    twinkle.setVisible(false);
  }

  drawHeart({ sprite, shadow, glow, twinkle }, p, x, y, time) {
    const look = this.look;
    const flying = Boolean(p.targetId); // pulled to a player: no float, no extras
    const lift = flying ? 0 : (1 + Math.sin((time * look.bobPerSecond + p.id * 0.37) * Math.PI * 2)) / 2; // 0..1
    const frame = Math.floor(time * look.spinFps + p.id * 3) % HEART_SPIN_FRAMES;
    const ground = Math.round(y);
    sprite.setTexture(HEART_PICKUP_KEY, String(frame))
      .setVisible(true).setPosition(x, ground - 9 - Math.round(lift * look.bobPixels)).setDepth(y);

    // The shadow shrinks a little as the heart floats up.
    shadow.setVisible(!flying).setPosition(x, ground).setDepth(y - 0.2).setScale(1 - lift * 0.15, 1);

    const pulse = (1 + Math.sin(time * look.glowPulsePerSecond * Math.PI * 2 + p.id)) / 2;
    glow.setVisible(!flying).setPosition(x, ground - 1).setDepth(y - 0.1)
      .setAlpha(look.glowAlphaMin + (look.glowAlphaMax - look.glowAlphaMin) * pulse);

    const t = flying ? null : heartTwinkle(time, p.id, look);
    twinkle.setVisible(t !== null && t.scale > 0.15);
    if (t) twinkle.setPosition(x + t.dx, ground - 9 + t.dy).setDepth(y + 0.1).setScale(Math.max(0.2, t.scale));
  }
}
