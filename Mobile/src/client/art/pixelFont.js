// Pixel fonts with a dark outline, generated in code so text stays crisp at 480x270:
// a tiny 3x5 one (HUD, small labels) and a larger 5x7 one (menu buttons), with the same
// characters. Uppercase only: addPixelText() converts text for you.
import * as Phaser from 'phaser';
import { PALETTE as P } from './palette.js';
import { GLYPHS, GLYPHS_LARGE } from './fontGlyphs.js';

export const PIXEL_FONT = 'pixelfont';
export const PIXEL_FONT_LARGE = 'pixelfontLarge';

const PER_ROW = 16;

/**
 * Draws a glyph table (white glyphs, 1 px dark outline) and registers it as a bitmap font.
 * Each cell is the glyph plus 1 px of outline on every side.
 * @param {Phaser.Scene} scene
 * @param {string} key
 * @param {Record<string, string[]>} glyphs - rows of '#' and '.'
 */
function buildFont(scene, key, glyphs) {
  const chars = Object.keys(glyphs).join('');
  const glyphW = glyphs.A[0].length;
  const glyphH = glyphs.A.length;
  const cellW = glyphW + 2;
  const cellH = glyphH + 2;
  const rows = Math.ceil(chars.length / PER_ROW);
  const tex = scene.textures.createCanvas(key, cellW * PER_ROW, cellH * rows);
  const ctx = tex.getContext();

  [...chars].forEach((ch, i) => {
    const ox = (i % PER_ROW) * cellW;
    const oy = Math.floor(i / PER_ROW) * cellH;
    const glyph = glyphs[ch];
    // outline pass, then the white glyph on top
    ctx.fillStyle = P.outline;
    glyph.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '#') ctx.fillRect(ox + x, oy + y, 3, 3);
    }));
    ctx.fillStyle = P.white;
    glyph.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '#') ctx.fillRect(ox + x + 1, oy + y + 1, 1, 1);
    }));
  });
  tex.refresh();

  const fontData = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: key,
    width: cellW,
    height: cellH,
    chars,
    charsPerRow: PER_ROW,
    spacing: { x: 0, y: 0 },
    offset: { x: 0, y: 0 },
    lineSpacing: 1,
  });
  scene.cache.bitmapFont.add(key, fontData);
}

/**
 * Builds both fonts' textures and registers them as bitmap fonts. Call once, in BootScene.
 * @param {Phaser.Scene} scene
 */
export function createPixelFont(scene) {
  buildFont(scene, PIXEL_FONT, GLYPHS);
  buildFont(scene, PIXEL_FONT_LARGE, GLYPHS_LARGE);
}

/**
 * Adds outlined pixel text.
 * @param {Phaser.Scene} scene
 * @param {number} x
 * @param {number} y
 * @param {string} text
 * @param {{ large?: boolean }} [options] - large: the 5x7 font (menu buttons) instead of the 3x5 one
 */
export function addPixelText(scene, x, y, text, { large = false } = {}) {
  return scene.add.bitmapText(x, y, large ? PIXEL_FONT_LARGE : PIXEL_FONT, toPixelText(text)).setLetterSpacing(-1);
}

/**
 * Text the pixel font can draw: uppercase, accents removed ("María" -> "MARIA").
 * Use it for any text that did not come from us (player names) before setText().
 * @param {unknown} text
 */
export function toPixelText(text) {
  return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}
