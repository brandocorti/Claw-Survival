// The heart lying on the ground (a healing pickup): a big shaded heart that spins
// around its vertical axis like the coins, plus a soft glow and a twinkle drawn
// under and over it (entities/PickupViews.js). The small HUD heart is in sprites.js.
// The spin frames are built by squeezing the heart's columns, so the art is drawn once.
import { PALETTE as P } from './palette.js';
import { gridFromStrings, addOutline, createSpritesheet, createTextureFromGrid } from './pixelArt.js';

export const HEART_PICKUP_KEY = 'heartPickup';
export const HEART_GLOW_KEY = 'heartGlow';
export const HEART_SPARKLE_KEY = 'heartSparkle';

/** Frames in one full turn: front, turning, edge, back, edge, turning. */
export const HEART_SPIN_FRAMES = 8;

/**
 * Front of the heart, 13 x 11: H highlight, R red, D shade, W shine.
 * Lit from the top left like the rest of the game's sprites.
 */
const HEART = [
  '..RRR...RRR..',
  '.RHHRR.RRRRR.',
  'RHWHRRRRRRRRD',
  'RHWRRRRRRRRRD',
  'RHRRRRRRRRRDD',
  '.RRRRRRRRRRD.',
  '..RRRRRRRRD..',
  '...RRRRRDD...',
  '....RRRDD....',
  '.....RDD.....',
  '......D......',
];

/** Front: bright with a white shine. Back: darker and without the shine, so the turn reads. */
const FRONT = { H: '#ff8a8a', R: P.heart, D: '#a01c2c', W: P.white, E: '#a01c2c' };
const BACK = { H: P.heart, R: '#c42a34', D: '#7c1422', W: P.heart, E: '#7c1422' };

/**
 * One spin frame as pixel rows ('.' transparent), always 13 x 11, centred.
 * Pure (no canvas), so it can be unit-tested.
 * @param {number} i - 0 .. HEART_SPIN_FRAMES - 1 (0 = facing the camera)
 * @returns {{ rows: string[], back: boolean }}
 */
export function heartSpinFrame(i) {
  const fullWidth = HEART[0].length;
  const angle = (i / HEART_SPIN_FRAMES) * Math.PI * 2;
  const cos = Math.cos(angle);
  const back = cos < -1e-9;
  const width = Math.round(fullWidth * Math.abs(cos));
  const left = Math.floor((fullWidth - Math.max(width, 3)) / 2);

  const rows = HEART.map((row, y) => {
    const out = Array(fullWidth).fill('.');
    if (width <= 3) {
      // Seen edge-on: a thin bar as tall as the heart, darker at its sides.
      const filled = row.includes('R') || row.includes('D') || row.includes('H');
      const tip = y === 0 || y === HEART.length - 1;
      if (filled) {
        if (tip) out[left + 1] = 'E';
        else ['E', 'R', 'E'].forEach((c, k) => { out[left + k] = c; });
      }
      return out.join('');
    }
    for (let x = 0; x < width; x++) {
      // The heart is symmetric, so the back has the same outline. Its shading is not mirrored:
      // the light stays at the top left while it turns, as for every sprite in the game.
      out[left + x] = row[Math.floor(((x + 0.5) / width) * fullWidth)];
    }
    return out.join('');
  });
  return { rows, back };
}

/** A soft round glow, two rings of transparency, 2r + 1 pixels wide. */
function glowGrid(r, color) {
  const rows = [];
  for (let y = -r; y <= r; y++) {
    let row = '';
    for (let x = -r; x <= r; x++) {
      const d = Math.sqrt(x * x + (y * 1.6) * (y * 1.6)); // flattened: it lies on the ground
      row += d <= r * 0.55 ? 'I' : d <= r ? 'O' : '.';
    }
    rows.push(row);
  }
  return gridFromStrings(rows, { I: `${color}99`, O: `${color}4d` });
}

/** A 4-point twinkle. */
const SPARKLE = ['..W..', '..W..', 'WWYWW', '..W..', '..W..'];

/**
 * Creates the heart pickup textures. Call once, in BootScene (after createSprites).
 * @param {Phaser.Scene} scene
 */
export function createHeartPickupTextures(scene) {
  createSpritesheet(scene, HEART_PICKUP_KEY, Array.from({ length: HEART_SPIN_FRAMES }, (_, i) => {
    const { rows, back } = heartSpinFrame(i);
    return { name: String(i), grid: addOutline(gridFromStrings(rows, back ? BACK : FRONT), P.outline) };
  }));
  createTextureFromGrid(scene, HEART_GLOW_KEY, glowGrid(14, '#ff3a50'));
  createTextureFromGrid(scene, HEART_SPARKLE_KEY, gridFromStrings(SPARKLE, { W: P.white, Y: '#ffd6dc' }));
}
