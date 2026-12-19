// Draws timed buff pickups from pooled sprites, matching heart pickups' polish:
// shimmering 8-frame medallion bezel, floating ground shadow, pulsing effect-tinted glow,
// deterministic twinkle sparkles, and blink before despawning.
import { DEPTH } from '../systems/depth.js';
import {
  BUFF_PICKUP_KEY,
  BUFF_GLOW_KEY,
  BUFF_SPARKLE_KEY,
  BUFF_SHIMMER_FRAMES,
  BUFF_GLOW_TINTS,
} from '../art/buffPickupArt.js';

const DEFAULT_LOOK = Object.freeze({
  shimmerFps: 8,
  bobPixels: 2,
  bobPerSecond: 0.75,
  glowAlphaMin: 0.5,
  glowAlphaMax: 0.9,
  glowPulsePerSecond: 1.3,
  twinkleEverySeconds: 1.0,
  twinkleSeconds: 0.3,
});

/**
 * Where and how big the twinkle next to a buff pickup is at a given time (null = none now).
 * Pure, for unit tests.
 * @param {number} time - world seconds
 * @param {number} id - pickup id
 * @param {{ twinkleEverySeconds: number, twinkleSeconds: number }} look
 * @returns {{ dx: number, dy: number, scale: number } | null}
 */
export function buffTwinkle(time, id, { twinkleEverySeconds, twinkleSeconds }) {
  const beat = time / twinkleEverySeconds + id * 0.618;
  const k = Math.floor(beat);
  const since = (beat - k) * twinkleEverySeconds;
  if (since >= twinkleSeconds) return null;
  const hash = Math.abs(Math.sin(k * 17.131 + id * 53.719) * 43758.5453) % 1;
  const hash2 = Math.abs(Math.sin(k * 41.917 + id * 19.373) * 24634.6345) % 1;
  return {
    dx: Math.round(hash * 18 - 9),
    dy: Math.round(-3 - hash2 * 10),
    scale: Math.sin((since / twinkleSeconds) * Math.PI),
  };
}

export class BuffPickupViews {
  /** @param {Phaser.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    this.look = scene.config?.display?.buffPickup ?? DEFAULT_LOOK;
    this.active = new Map();
    this.pool = [];
    this.seen = new Set();
  }

  /**
   * @param {import('../../shared/sim/entities/buffPickup.js').BuffPickup[]} pickups
   * @param {number} alpha
   * @param {number} time - world time
   */
  sync(pickups, alpha, time) {
    const look = this.look;
    this.seen.clear();
    for (const p of pickups) {
      this.seen.add(p.id);
      let view = this.active.get(p.id);
      if (!view) {
        view = this.acquire(p.effectId);
        this.active.set(p.id, view);
      }
      const x = Math.round(p.prevX + (p.x - p.prevX) * alpha);
      const ground = Math.round(p.prevY + (p.y - p.prevY) * alpha);
      const lift = (1 + Math.sin((time * look.bobPerSecond + p.id * 0.37) * Math.PI * 2)) / 2;
      const frame = Math.floor(time * look.shimmerFps + p.id * 3) % BUFF_SHIMMER_FRAMES;
      const blink = p.life < 3 && Math.floor(time * 10) % 2 === 0 ? 0.35 : 1;
      const yPos = ground - 8 - Math.round(lift * look.bobPixels);

      view.shadow.setPosition(x, ground).setScale(1 - lift * 0.15, 1).setAlpha(0.8 * blink);
      const pulse = (1 + Math.sin(time * look.glowPulsePerSecond * Math.PI * 2 + p.id)) / 2;
      view.glow
        .setPosition(x, ground - 1)
        .setDepth(ground - 0.1)
        .setAlpha((look.glowAlphaMin + (look.glowAlphaMax - look.glowAlphaMin) * pulse) * blink);

      view.backdrop.setTexture(BUFF_PICKUP_KEY, String(frame)).setPosition(x, yPos).setDepth(ground).setAlpha(blink);
      view.icon.setPosition(x, yPos).setDepth(ground + 0.1).setAlpha(blink);

      const tw = buffTwinkle(time, p.id, look);
      view.twinkle.setVisible(tw !== null && tw.scale > 0.15);
      if (tw) {
        view.twinkle
          .setPosition(x + tw.dx, ground - 8 + tw.dy)
          .setDepth(ground + 0.2)
          .setScale(Math.max(0.2, tw.scale))
          .setAlpha(blink);
      }
    }

    for (const [id, view] of this.active) {
      if (this.seen.has(id)) continue;
      view.shadow.setVisible(false);
      view.glow.setVisible(false);
      view.backdrop.setVisible(false);
      view.icon.setVisible(false);
      view.twinkle.setVisible(false);
      this.pool.push(view);
      this.active.delete(id);
    }
  }

  acquire(effectId) {
    const view = this.pool.pop() ?? {
      shadow: this.scene.add.image(0, 0, 'shadow').setDepth(DEPTH.SHADOW),
      glow: this.scene.add.image(0, 0, BUFF_GLOW_KEY),
      backdrop: this.scene.add.sprite(0, 0, BUFF_PICKUP_KEY, '0'),
      icon: this.scene.add.image(0, 0, `effect-${effectId}`),
      twinkle: this.scene.add.image(0, 0, BUFF_SPARKLE_KEY),
    };
    view.glow.setTint(BUFF_GLOW_TINTS[effectId] ?? 0xffd23a).setVisible(true);
    view.icon.setTexture(`effect-${effectId}`).setVisible(true);
    view.shadow.setVisible(true);
    view.backdrop.setVisible(true);
    view.twinkle.setVisible(false);
    return view;
  }
}
