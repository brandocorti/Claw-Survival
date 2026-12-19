// The two pixel fonts are hand-written tables: check their shape and that they match.
import { describe, it, expect } from 'vitest';
import { GLYPHS, GLYPHS_LARGE } from '../../../src/client/art/fontGlyphs.js';

describe('pixel fonts', () => {
  it('the large font can draw every character the small one can, and no others', () => {
    expect(Object.keys(GLYPHS_LARGE).sort()).toEqual(Object.keys(GLYPHS).sort());
  });

  it('every large glyph is 5 x 7, drawn only with # and .', () => {
    for (const [ch, rows] of Object.entries(GLYPHS_LARGE)) {
      expect(rows.length, ch).toBe(7);
      for (const row of rows) expect(row, ch).toMatch(/^[#.]{5}$/);
    }
  });

  it('every small glyph is 3 x 5', () => {
    for (const [ch, rows] of Object.entries(GLYPHS)) {
      expect(rows.length, ch).toBe(5);
      for (const row of rows) expect(row, ch).toMatch(/^[#.]{3}$/);
    }
  });

  it('no two large letters or digits look the same', () => {
    const seen = new Map();
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
      const key = GLYPHS_LARGE[ch].join('/');
      expect(seen.get(key), `${ch} looks like ${seen.get(key)}`).toBeUndefined();
      seen.set(key, ch);
    }
  });
});
