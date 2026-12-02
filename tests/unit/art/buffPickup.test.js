// Animated buff pickup medallion and twinkle formula tests.
import { describe, it, expect } from 'vitest';
import { buffOrbFrame, BUFF_SHIMMER_FRAMES } from '../../../src/client/art/buffPickupArt.js';
import { buffTwinkle } from '../../../src/client/entities/BuffPickupViews.js';
import { CONFIG } from '../../../src/shared/config.js';

const frames = Array.from({ length: BUFF_SHIMMER_FRAMES }, (_, i) => buffOrbFrame(i));

describe('buff pickup shimmer', () => {
  it('every frame is a 15x15 grid so the sprite does not jump', () => {
    for (const rows of frames) {
      expect(rows.length).toBe(15);
      for (const row of rows) expect(row.length).toBe(15);
    }
  });

  it('sweeps a white highlight across the gold bezel over the cycle', () => {
    const first = frames[0].join('');
    const mid = frames[Math.floor(BUFF_SHIMMER_FRAMES / 2)].join('');
    expect(first).toContain('W');
    expect(mid).toContain('W');
    expect(mid).not.toBe(first);
  });
});

describe('buff twinkle', () => {
  const look = CONFIG.display.buffPickup;

  it('shows for twinkleSeconds out of every twinkleEverySeconds', () => {
    const step = 0.01;
    let on = 0;
    let total = 0;
    for (let t = 0; t < look.twinkleEverySeconds * 20; t += step, total++) if (buffTwinkle(t, 5, look)) on++;
    expect(on / total).toBeCloseTo(look.twinkleSeconds / look.twinkleEverySeconds, 1);
  });

  it('stays close to the pickup and above the ground', () => {
    for (let t = 0; t < 30; t += 0.05) {
      const tw = buffTwinkle(t, 3, look);
      if (!tw) continue;
      expect(Math.abs(tw.dx)).toBeLessThanOrEqual(9);
      expect(tw.dy).toBeLessThan(0);
      expect(tw.scale).toBeGreaterThanOrEqual(0);
      expect(tw.scale).toBeLessThanOrEqual(1);
    }
  });
});
