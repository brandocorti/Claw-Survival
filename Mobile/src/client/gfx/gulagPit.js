// Gulag Pit environment: dark volcanic basalt flagstones, 3/4 hewn dungeon walls,
// central iron floor grate, flickering north-wall torches, and pit-floor scatter.
import { TILE } from '../../shared/content/tiles.js';
import { tileAt } from '../../shared/sim/map.js';
import { addOutline, createSpritesheet, createTextureFromGrid } from '../art/pixelArt.js';
import { DEPTH } from '../systems/depth.js';
import { valueNoise, bayer, hexRgb, hash2 } from './noise.js';
import { addGlow } from './lighting.js';

const C = Object.fromEntries(Object.entries({
  stone0: '#3a3f4d',
  stone1: '#313642',
  stone2: '#292d38',
  stoneHi: '#4a5061',
  grout: '#1c1f28',
  crack: '#161820',
  grate: '#15171f',
  grateHi: '#484e5e',
  ember0: '#7a2c14',
  ember1: '#c8501c',
  ember2: '#ff8a2a',
  wallTop0: '#252936',
  wallTop1: '#1d202b',
  wallTop2: '#151720',
  wallEdge: '#0f1017',
  faceHi: '#5a6073',
  face0: '#454a59',
  face1: '#353a47',
  face2: '#272b36',
  mortar: '#1b1e26',
  base: '#12141a',
}).map(([k, v]) => [k, hexRgb(v)]));

const FACE = 26;
const TORCH_XS = [72, 168, 264, 328]; // north wall sconce x positions (24*16 = 384 px wide)

/**
 * Bakes the Gulag stone-pit floor and 3/4 dungeon walls into `frames` textures.
 * @param {Phaser.Scene} scene
 * @param {import('../../shared/sim/map.js').ArenaMap} map
 * @param {string} [keyPrefix='terrain-gulag-pit-']
 * @param {number} [frames=3]
 * @returns {string[]}
 */
export function bakeGulagTerrain(scene, map, keyPrefix = 'terrain-gulag-pit-', frames = 3) {
  const ts = map.tileSize;
  const W = map.width * ts;
  const H = map.height * ts;
  const tileOf = (x, y) => tileAt(map, Math.floor(x / ts), Math.floor(y / ts));

  const cliff = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (tileOf(x, y) === TILE.CLIFF) cliff[y * W + x] = 1;
    }
  }

  const dDown = new Int16Array(W * H).fill(999);
  const dUp = new Int16Array(W * H).fill(999);
  for (let x = 0; x < W; x++) {
    let d = 999;
    for (let y = H - 1; y >= 0; y--) {
      const i = y * W + x;
      d = cliff[i] ? d + 1 : 0;
      dDown[i] = cliff[i] ? d : 0;
    }
    d = 999;
    for (let y = 0; y < H; y++) {
      const i = y * W + x;
      d = cliff[i] ? 0 : d + 1;
      dUp[i] = d;
    }
  }

  const base = new Uint8ClampedArray(W * H * 4);
  const put = (i, c) => {
    base[i * 4] = c[0];
    base[i * 4 + 1] = c[1];
    base[i * 4 + 2] = c[2];
    base[i * 4 + 3] = 255;
  };
  const mul = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
  const cx = W / 2;
  const cy = H / 2;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const b = bayer(x, y);

      if (cliff[i]) {
        const dd = dDown[i];
        const openBelow = dd < 999;
        const sideOpen = (x > 0 && !cliff[i - 1]) || (x < W - 1 && !cliff[i + 1]);
        if (openBelow && dd <= FACE) {
          const fy = FACE - dd;
          let c;
          if (fy === 0) c = C.faceHi;
          else if (dd <= 2) c = dd === 1 ? C.base : C.mortar;
          else {
            const row = Math.floor(fy / 6);
            const stagger = (row % 2) * 8;
            const inMortarY = fy % 6 === 0;
            const inMortarX = (x + stagger) % 16 === 0;
            const bevelTop = fy % 6 === 1;
            const crack = hash2(x >> 1, row, 71) < 0.08 && (fy % 6 === 3 || fy % 6 === 4);
            if (inMortarY || inMortarX) c = C.mortar;
            else if (crack) c = C.crack;
            else if (bevelTop && hash2(x, fy, 72) < 0.65) c = C.faceHi;
            else {
              const t = fy / FACE + (b - 0.5) * 0.3;
              c = t < 0.42 ? C.face0 : t < 0.78 ? C.face1 : C.face2;
            }
          }
          if (sideOpen) c = C.mortar;
          put(i, c);
        } else {
          // Dark basalt cliff top
          const n = valueNoise(x, y, 12, 19) * 0.7 + valueNoise(x, y, 5, 23) * 0.3 + (b - 0.5) * 0.15;
          let c = n > 0.68 ? C.wallTop0 : n > 0.35 ? C.wallTop1 : C.wallTop2;
          const edge = (x > 0 && !cliff[i - 1]) || (x < W - 1 && !cliff[i + 1]) || (y > 0 && !cliff[i - W]);
          if (edge) c = C.wallEdge;
          put(i, c);
        }
        continue;
      }

      // Basalt flagstone floor (16x8 staggered blocks)
      const row = Math.floor(y / 8);
      const bx = x + (row % 2) * 8;
      const col = Math.floor(bx / 16);
      const lx = bx % 16;
      const ly = y % 8;
      const tileSeed = hash2(col, row, 44);

      let c = tileSeed < 0.33 ? C.stone0 : tileSeed < 0.7 ? C.stone1 : C.stone2;
      if (lx === 0 || ly === 0) c = C.grout;
      else if (ly === 1 && lx > 1 && lx < 15 && hash2(x, y, 45) < 0.5) c = C.stoneHi;
      else if (hash2(x, y, 46) < 0.018) c = C.crack;
      else if (valueNoise(x, y, 22, 47) < 0.25 && b < 0.4) c = C.stone2;

      // Subtle carved duel ring around center
      const dist = Math.hypot(x - cx, (y - cy) * 1.15);
      if (Math.abs(dist - 58) < 1.5 && lx !== 0 && ly !== 0) c = C.grout;
      else if (Math.abs(dist - 56) < 1.1 && lx !== 0 && ly !== 0) c = C.stoneHi;

      // Central iron floor grate (32x24)
      if (Math.abs(x - cx) <= 16 && Math.abs(y - cy) <= 12) {
        const gx = Math.round(x - (cx - 16));
        const gy = Math.round(y - (cy - 12));
        if (gx === 0 || gx === 32 || gy === 0 || gy === 24) c = C.grateHi;
        else if (gx % 4 === 0 || gy === 12) c = C.grateHi;
        else c = C.grate;
      }

      // Cast shadows from pit walls
      const up = dUp[i];
      let shade = 1;
      if (up <= 4) shade = 0.62;
      else if (up <= 10 && b < (11 - up) / 7) shade = 0.78;
      for (let k = 1; k <= 5 && shade > 0.65; k++) {
        if (x - k >= 0 && cliff[i - k]) {
          shade = Math.min(shade, k <= 2 ? 0.68 : b < 0.5 ? 0.82 : shade);
          break;
        }
      }
      put(i, shade < 1 ? mul(c, shade) : c);
    }
  }

  const keys = [];
  for (let f = 0; f < frames; f++) {
    const img = new Uint8ClampedArray(base);
    const flicker = f === 0 ? 1.0 : f === 1 ? 1.12 : 0.92;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (cliff[i]) continue;
        // Faint warm ember pulse under the central grate
        if (Math.abs(x - cx) < 15 && Math.abs(y - cy) < 11) {
          const gx = Math.round(x - (cx - 16));
          const gy = Math.round(y - (cy - 12));
          if (gx % 4 !== 0 && gy !== 12) {
            const eDist = Math.hypot((x - cx) * 0.7, y - cy);
            const glow = Math.max(0, 1 - eDist / 14) * flicker;
            const b = bayer(x, y);
            const ec = glow > 0.65 ? C.ember2 : glow > 0.35 + b * 0.25 ? C.ember1 : glow > 0.12 ? C.ember0 : null;
            if (ec) {
              img[i * 4] = ec[0];
              img[i * 4 + 1] = ec[1];
              img[i * 4 + 2] = ec[2];
            }
          }
        }
        // Subtle warm torchlight bounce on the north floor
        for (const tx of TORCH_XS) {
          const td = Math.hypot((x - tx) * 0.7, y - 24);
          if (td < 26) {
            const k = (1 - td / 26) * 0.22 * flicker;
            img[i * 4] = Math.min(255, Math.round(img[i * 4] + 180 * k));
            img[i * 4 + 1] = Math.min(255, Math.round(img[i * 4 + 1] + 95 * k));
            img[i * 4 + 2] = Math.min(255, Math.round(img[i * 4 + 2] + 30 * k));
          }
        }
      }
    }
    const key = `${keyPrefix}${f}`;
    const tex = scene.textures.createCanvas(key, W, H);
    tex.getContext().putImageData(new ImageData(img, W, H), 0, 0);
    tex.refresh();
    keys.push(key);
  }
  return keys;
}

function makeGulagTextures(scene) {
  if (scene.textures.exists('gulagTorch')) return;

  const torchFrames = [
    [
      '...Y...',
      '..WYW..',
      '..OYO..',
      '..FOF..',
      '..III..',
      '...K...',
      '...K...',
      '..KKK..',
    ],
    [
      '..W....',
      '..YYW..',
      '..OYO..',
      '..FOF..',
      '..III..',
      '...K...',
      '...K...',
      '..KKK..',
    ],
    [
      '....Y..',
      '..WYY..',
      '..FOY..',
      '..FOF..',
      '..III..',
      '...K...',
      '...K...',
      '..KKK..',
    ],
  ];
  createSpritesheet(
    scene,
    'gulagTorch',
    torchFrames.map((rows, i) => ({
      name: String(i),
      grid: addOutline(
        rows.map((r) => [...r].map((ch) => ({
          W: '#ffffff', Y: '#fff7c2', O: '#ffb52e', F: '#ff5a1f', I: '#7f8799', K: '#3a3f4d',
        }[ch] ?? null))),
        '#12141a',
      ),
    })),
  );

  const chainRows = [
    '.II..II..',
    'I..II..I.',
    '.II..II..',
  ];
  createTextureFromGrid(
    scene,
    'gulagChain',
    addOutline(
      chainRows.map((r) => [...r].map((ch) => (ch === 'I' ? '#6c748a' : null))),
      '#12141a',
    ),
  );

  const pebbleRows = [
    '.LL.',
    'LDD.',
  ];
  createTextureFromGrid(
    scene,
    'gulagPebble',
    pebbleRows.map((r) => [...r].map((ch) => ({ L: '#5a6073', D: '#272b36' }[ch] ?? null))),
  );
}

/**
 * Flickering north-wall torches and non-colliding stone-pit floor details.
 */
export class GulagProps {
  /**
   * @param {Phaser.Scene} scene
   * @param {import('../../shared/sim/map.js').ArenaMap} map
   */
  constructor(scene, map) {
    makeGulagTextures(scene);
    this.scene = scene;
    this.torches = [];
    this.objects = [];

    for (let i = 0; i < TORCH_XS.length; i++) {
      const tx = TORCH_XS[i];
      const ty = 13;
      const sprite = scene.add.sprite(tx, ty, 'gulagTorch', String(i % 3)).setDepth(DEPTH.SHADOW + 5);
      const glow = addGlow(scene, 0xff8a2a, 1.8, 0.45).setPosition(tx, ty - 2).setDepth(DEPTH.FX - 5);
      this.torches.push({ sprite, glow, phase: i * 1.3 });
      this.objects.push(sprite, glow);
    }

    const ts = map.tileSize;
    for (let y = 1; y < map.height - 1; y++) {
      for (let x = 1; x < map.width - 1; x++) {
        if (tileAt(map, x, y) !== TILE.SAND) continue;
        const h = hash2(x, y, 610);
        const px = x * ts + Math.floor(hash2(x, y, 611) * 10) + 3;
        const py = y * ts + Math.floor(hash2(x, y, 612) * 10) + 3;
        if (h < 0.045) {
          this.objects.push(scene.add.image(px, py, 'gulagChain').setDepth(DEPTH.SHADOW + 2).setAlpha(0.85));
        } else if (h > 0.92) {
          this.objects.push(scene.add.image(px, py, 'gulagPebble').setDepth(DEPTH.SHADOW + 2));
        }
      }
    }
  }

  /** @param {number} time */
  update(time) {
    for (const t of this.torches) {
      const frame = Math.floor(time * 9 + t.phase) % 3;
      t.sprite.setFrame(String(frame));
      t.glow.setAlpha(0.38 + 0.12 * Math.sin(time * 11 + t.phase));
    }
  }

  destroy() {
    for (const obj of this.objects) {
      if (obj?.scene) obj.destroy();
    }
    this.objects = [];
    this.torches = [];
  }
}
