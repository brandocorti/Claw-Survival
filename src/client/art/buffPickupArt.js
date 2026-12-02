// Animated buff pickup medallion (modeled on heartPickupArt.js):
// an 8-frame shimmering golden relic bezel with a dark recessed center so every
// 11x11 `effect-<id>` icon pops on top, plus a soft ground glow and twinkle.
import { PALETTE as P } from './palette.js';
import { gridFromStrings, addOutline, createSpritesheet, createTextureFromGrid } from './pixelArt.js';

export const BUFF_PICKUP_KEY = 'pickupBuff';
export const BUFF_GLOW_KEY = 'buffGlow';
export const BUFF_SPARKLE_KEY = 'buffSparkle';
export const BUFF_SHIMMER_FRAMES = 8;

/** Ground glow tints per timed buff (never purple — reserved for curses). */
export const BUFF_GLOW_TINTS = Object.freeze({
  doubleXp: 0xffd23a,
  totalShield: 0x4de1ff,
  multiDirFire: 0xff9f43,
  lifesteal: 0xff4d6d,
  thorns: 0x5dff8a,
  homing: 0xffb52e,
});

/** 15x15 medallion base: Y bright gold, G gold, O amber, A dark rim, R/D dark recess. */
const MEDALLION = [
  '....YYYYGGG....',
  '..YYGGGGGGGOO..',
  '.YGGGRRRRRGGOA.',
  '.YGGRDDDDDRGOA.',
  'YGGRDDDDDDDRGOA',
  'YGGRDDDDDDDRGOA',
  'GGGRDDDDDDDRGOA',
  'GGGRDDDDDDDRGOA',
  'GGGRDDDDDDDRGOA',
  'GGGRDDDDDDDRGAA',
  'OGGRDDDDDDDRGAA',
  '.OGRDDDDDDRGAA.',
  '.OOGGRRRRRGGAA.',
  '..OOOAAAAAGAA..',
  '....AAAAAAA....',
];

const COLORS = {
  W: P.white,
  Y: '#fff7c2',
  G: '#ffd23a',
  O: '#f09a24',
  A: '#a85c12',
  R: '#382820',
  D: '#241a16',
};

/**
 * One shimmer frame of the 15x15 buff medallion ('.' transparent).
 * A diagonal specular glint sweeps across the gold bezel over BUFF_SHIMMER_FRAMES.
 * Pure (no canvas), so it can be unit-tested.
 * @param {number} i - 0 .. BUFF_SHIMMER_FRAMES - 1
 * @returns {string[]}
 */
export function buffOrbFrame(i) {
  const sweep = 4 + ((i % BUFF_SHIMMER_FRAMES) / BUFF_SHIMMER_FRAMES) * 20;
  return MEDALLION.map((row, y) =>
    [...row]
      .map((ch, x) => {
        if (ch === '.' || ch === 'R' || ch === 'D') return ch;
        const diag = x + y;
        if (Math.abs(diag - sweep) < 1.35) return 'W';
        if (Math.abs(diag - sweep) < 2.6 && (ch === 'G' || ch === 'O')) return 'Y';
        return ch;
      })
      .join(''),
  );
}

/** A soft round glow, two rings of transparency, 2r + 1 pixels wide (white base, tinted per buff). */
function glowGrid(r) {
  const rows = [];
  for (let y = -r; y <= r; y++) {
    let row = '';
    for (let x = -r; x <= r; x++) {
      const d = Math.sqrt(x * x + (y * 1.6) * (y * 1.6));
      row += d <= r * 0.55 ? 'I' : d <= r ? 'O' : '.';
    }
    rows.push(row);
  }
  return gridFromStrings(rows, { I: 'rgba(255,255,255,0.55)', O: 'rgba(255,255,255,0.26)' });
}

const SPARKLE = ['..W..', '..W..', 'WWYWW', '..W..', '..W..'];

/**
 * Creates the buff pickup spritesheet, ground glow, and twinkle textures. Call once in BootScene.
 * @param {Phaser.Scene} scene
 */
export function createBuffPickupTextures(scene) {
  createSpritesheet(
    scene,
    BUFF_PICKUP_KEY,
    Array.from({ length: BUFF_SHIMMER_FRAMES }, (_, i) => ({
      name: String(i),
      grid: addOutline(gridFromStrings(buffOrbFrame(i), COLORS), P.outline),
    })),
  );
  createTextureFromGrid(scene, BUFF_GLOW_KEY, glowGrid(14));
  createTextureFromGrid(scene, BUFF_SPARKLE_KEY, gridFromStrings(SPARKLE, { W: P.white, Y: '#fff7c2' }));
}
