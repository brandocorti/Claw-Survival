// The full-resolution title must land exactly where the in-game title would be.
import { describe, it, expect } from 'vitest';
import { placeOverCanvas } from '../../../src/client/ui/TitleOverlay.js';

const GAME = { width: 480, height: 270 };
const BOX = { x: 240, y: 56, width: 384, height: 95 };

describe('title overlay placement', () => {
  it('at zoom 1 it matches the game pixels, offset by the canvas position', () => {
    expect(placeOverCanvas({ left: 10, top: 20, width: 480, height: 270 }, GAME, BOX))
      .toEqual({ left: 10 + 48, top: 20 + 8.5, width: 384, height: 95 });
  });

  it('at zoom 3 everything is three times bigger and still centred on the canvas', () => {
    const at = placeOverCanvas({ left: 0, top: 0, width: 1440, height: 810 }, GAME, BOX);
    expect(at).toEqual({ left: 144, top: 25.5, width: 1152, height: 285 });
    expect(at.left + at.width / 2).toBe(720);
  });
});
