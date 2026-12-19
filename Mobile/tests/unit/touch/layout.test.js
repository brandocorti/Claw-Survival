import { describe, it, expect } from 'vitest';
import { pickZoom, needsRotate, fitZoom, zoomFor } from '../../../src/client/touch/layout.js';

describe('fitZoom (phones fill the screen)', () => {
  it.each([
    // [what, width, height, expected CSS zoom]
    ['wide phone: height decides', 844, 390, 390 / 270],
    ['iPhone Pro Max landscape minus notch', 932 - 118, 430 - 21, (430 - 21) / 270],
    ['tablet 4:3: width decides', 1024, 768, 1024 / 480],
    ['exact 16:9', 960, 540, 2],
  ])('%s', (_what, w, h, expected) => {
    expect(fitZoom(w, h, 480, 270)).toBeCloseTo(expected, 10);
  });

  it('fills the height of a wide phone completely', () => {
    expect(270 * fitZoom(844, 390, 480, 270)).toBeCloseTo(390, 10);
  });

  it('never returns 0 or a broken number for an empty box', () => {
    expect(fitZoom(0, 0, 480, 270)).toBe(1);
  });
});

describe('zoomFor', () => {
  it('keeps whole-number zoom on desktop', () => {
    expect(zoomFor(false, 1280, 720, 1, 480, 270)).toBe(2);
  });
  it('fills the screen on touch devices', () => {
    expect(zoomFor(true, 844, 390, 3, 480, 270)).toBeCloseTo(390 / 270, 10);
  });
});

describe('pickZoom (whole device pixels per game pixel)', () => {
  it.each([
    // [what, width, height, dpr, expected CSS zoom]
    ['1080p desktop', 1920, 1080, 1, 4],
    ['laptop at 150% Windows scaling', 1280, 720, 1.5, 4 / 1.5],
    ['iPhone 14 landscape, notch padding removed', 844 - 94, 390, 3, 4 / 3],
    ['iPhone SE landscape', 667, 375, 2, 1],
    ['Pixel 7 landscape', 915, 412, 2.625, 4 / 2.625],
    ['tiny window never goes below one device pixel', 100, 50, 1, 1],
  ])('%s', (_what, w, h, dpr, expected) => {
    expect(pickZoom(w, h, dpr, 480, 270)).toBeCloseTo(expected, 10);
  });

  it('matches the old desktop formula exactly', () => {
    const old = (w, h, dpr) => Math.max(1, Math.floor(Math.min((w * dpr) / 480, (h * dpr) / 270))) / dpr;
    for (const [w, h, dpr] of [[1366, 768, 1], [2560, 1440, 1], [1440, 900, 2], [1536, 864, 1.25]]) {
      expect(pickZoom(w, h, dpr, 480, 270)).toBe(old(w, h, dpr));
    }
  });

  it('treats a missing devicePixelRatio as 1', () => {
    expect(pickZoom(960, 540, 0, 480, 270)).toBe(2);
  });
});

describe('needsRotate', () => {
  it('asks a phone held upright to rotate', () => {
    expect(needsRotate(390, 844, true)).toBe(true);
  });
  it('does not ask in landscape', () => {
    expect(needsRotate(844, 390, true)).toBe(false);
  });
  it('never asks on a desktop, even with a tall window', () => {
    expect(needsRotate(600, 1000, false)).toBe(false);
  });
});
