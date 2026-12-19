// The spinning heart pickup is pixel data plus a twinkle formula: check both behave.
import { describe, it, expect } from 'vitest';
import { heartSpinFrame, HEART_SPIN_FRAMES } from '../../../src/client/art/heartPickupArt.js';
import { heartTwinkle } from '../../../src/client/entities/PickupViews.js';
import { CONFIG } from '../../../src/shared/config.js';

const width = (rows) => {
  const cols = rows.flatMap((r) => [...r].map((c, x) => (c === '.' ? -1 : x))).filter((x) => x >= 0);
  return Math.max(...cols) - Math.min(...cols) + 1;
};
const frames = Array.from({ length: HEART_SPIN_FRAMES }, (_, i) => heartSpinFrame(i));

describe('heart pickup spin', () => {
  it('every frame has the same size, so the sprite does not jump', () => {
    for (const { rows } of frames) {
      expect(rows.length).toBe(frames[0].rows.length);
      for (const row of rows) expect(row.length).toBe(frames[0].rows[0].length);
    }
  });

  it('is twice as wide as the HUD heart when facing the camera', () => {
    expect(width(frames[0].rows)).toBeGreaterThanOrEqual(13);
  });

  it('narrows to an edge a quarter turn in, and widens again on the back', () => {
    const q = HEART_SPIN_FRAMES / 4;
    expect(width(frames[q].rows)).toBeLessThanOrEqual(3);
    expect(width(frames[1].rows)).toBeLessThan(width(frames[0].rows));
    expect(width(frames[1].rows)).toBeGreaterThan(width(frames[q].rows));
    expect(width(frames[2 * q].rows)).toBe(width(frames[0].rows));
  });

  it('only the front shows the white shine; the back is the other face', () => {
    expect(frames[0].back).toBe(false);
    expect(frames[0].rows.join('')).toContain('W');
    expect(frames[HEART_SPIN_FRAMES / 2].back).toBe(true);
  });

  it('the back has the same outline and keeps the light at the top left', () => {
    const front = frames[0].rows;
    const back = frames[HEART_SPIN_FRAMES / 2].rows;
    const shape = (row) => row.replace(/[^.]/g, '#');
    front.forEach((row, y) => expect(shape(back[y])).toBe(shape(row)));
    expect(back[2].indexOf('H')).toBeLessThan(back[2].length / 2); // highlight still on the left
  });
});

describe('heart twinkle', () => {
  const look = CONFIG.display.heartPickup;

  it('shows for twinkleSeconds out of every twinkleEverySeconds', () => {
    const step = 0.01;
    let on = 0;
    let total = 0;
    for (let t = 0; t < look.twinkleEverySeconds * 20; t += step, total++) if (heartTwinkle(t, 7, look)) on++;
    expect(on / total).toBeCloseTo(look.twinkleSeconds / look.twinkleEverySeconds, 1);
  });

  it('stays close to the heart and above the ground', () => {
    for (let t = 0; t < 30; t += 0.05) {
      const tw = heartTwinkle(t, 3, look);
      if (!tw) continue;
      expect(Math.abs(tw.dx)).toBeLessThanOrEqual(8);
      expect(tw.dy).toBeLessThan(0);
      expect(tw.scale).toBeGreaterThanOrEqual(0);
      expect(tw.scale).toBeLessThanOrEqual(1);
    }
  });
});
