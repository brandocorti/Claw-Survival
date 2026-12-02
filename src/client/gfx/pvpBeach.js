// Final PvP Sunset Beach environment: warm sunset sand & dusk cliffs,
// open northern sunset horizon bay with shimmering sun reflection, and an
// animated Rescue Ship bobbing on the horizon with a sweeping searchlight.
// Strict palette rule: ZERO purple anywhere (purple is reserved for curses).
import { TILE } from '../../shared/content/tiles.js';
import { tileAt } from '../../shared/sim/map.js';
import { addOutline, createSpritesheet } from '../art/pixelArt.js';
import { DEPTH } from '../systems/depth.js';
import { valueNoise, bayer, hexRgb, hash2 } from './noise.js';

const C = Object.fromEntries(Object.entries({
  // Sunset sand & wet shoreline
  sand: '#e0a472',
  sandMid: '#d49160',
  sandDark: '#c07a4c',
  sandLight: '#f5c994',
  ripple: '#c88556',
  wet1: '#a86a42',
  wet2: '#8c5434',
  bank1: '#7a4a30',
  bank2: '#5c3624',
  // Sunset ocean & ponds (zero purple!)
  foam: '#ffe4b5',
  waterLight: '#f09a52',
  shallow: '#cf6e44',
  water: '#234d6e',
  waterDark: '#1b3a54',
  deep: '#142a40',
  // Dusk jungle & sunset-lit cliffs
  j0: '#1d3622',
  j1: '#27472a',
  j2: '#355c32',
  j3: '#54783a',
  j4: '#889444',
  jEdge: '#142618',
  faceHi: '#b07b5c',
  face0: '#8a6354',
  face1: '#6e4e44',
  face2: '#523a35',
  strata: '#45302d',
  crack: '#2e201f',
  base: '#201616',
  // Sunset sky & sun disc
  sky0: '#b83d2a',
  sky1: '#d96030',
  sky2: '#f08a38',
  sky3: '#ffb84d',
  sky4: '#ffe08a',
  sunCore: '#fff7d6',
  sunRim: '#ffd25a',
}).map(([k, v]) => [k, hexRgb(v)]));

const FACE = 26;
const HORIZON_ROWS = 2; // rows 0..1 (y = 0..32) form the open sunset sky + ocean horizon

/**
 * Bakes the Final PvP sunset beach & north-horizon bay into `frames` textures.
 * @param {Phaser.Scene} scene
 * @param {import('../../shared/sim/map.js').ArenaMap} map
 * @param {string} [keyPrefix='terrain-pvp-beach-']
 * @param {number} [frames=3]
 * @returns {string[]}
 */
export function bakePvpTerrain(scene, map, keyPrefix = 'terrain-pvp-beach-', frames = 3) {
  const ts = map.tileSize;
  const W = map.width * ts;
  const H = map.height * ts;
  const tileOf = (x, y) => tileAt(map, Math.floor(x / ts), Math.floor(y / ts));

  const horizonY = HORIZON_ROWS * ts;
  const waterMask = new Float32Array(W * H);
  const cliff = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y < horizonY) continue;
      const t = tileOf(x, y);
      if (t === TILE.WATER) waterMask[y * W + x] = 1;
      if (t === TILE.CLIFF) cliff[y * W + x] = 1;
    }
  }
  const wf = boxBlurWater(waterMask, W, H);
  const wv = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      wv[i] = cliff[i] || y < horizonY ? 0 : wf[i] + (valueNoise(x, y, 7, 3) - 0.5) * 0.14;
    }
  }
  const isWater = (x, y) => x >= 0 && y >= horizonY && x < W && y < H && wv[y * W + x] > 0.5;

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
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const sunX = Math.round(W * 0.5);
  const sunY = 17;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const b = bayer(x, y);

      // North horizon vista: sunset sky (y < 18) + open horizon ocean (18 <= y < 32)
      if (y < horizonY) {
        if (y < 18) {
          const sy = y + (b - 0.5) * 2.2;
          let c = sy < 4 ? C.sky0 : sy < 8 ? C.sky1 : sy < 12 ? C.sky2 : sy < 15 ? C.sky3 : C.sky4;
          const sd = Math.hypot((x - sunX) * 0.85, y - sunY);
          if (sd < 10) c = C.sunCore;
          else if (sd < 14 + (b - 0.5) * 2) c = C.sunRim;
          put(i, c);
        } else {
          put(i, C.deep);
        }
        continue;
      }

      if (cliff[i]) {
        const dd = dDown[i];
        const openBelow = dd < 999;
        const sideOpen = (x > 0 && !cliff[i - 1]) || (x < W - 1 && !cliff[i + 1]);
        if (openBelow && dd <= FACE) {
          const fy = FACE - dd;
          let c;
          if (fy <= 1) c = fy === 0 ? C.j4 : C.j3;
          else if (dd <= 2) c = dd === 1 ? C.base : C.crack;
          else {
            const t = fy / FACE;
            const wob = Math.round(valueNoise(x, 0, 9, 4) * 4);
            const strata = (fy + wob) % 7 === 0;
            const aboveStrata = (fy + wob + 1) % 7 === 0;
            const crack = hash2(x, 99) < 0.06 && ((fy + Math.floor(hash2(x, 98) * 20)) % 20) < 7;
            if (strata || crack) c = crack ? C.crack : C.strata;
            else if (aboveStrata && hash2(x, fy, 5) < 0.5) c = C.faceHi;
            else c = t + (b - 0.5) * 0.35 < 0.45 ? C.face0 : t + (b - 0.5) * 0.35 < 0.8 ? C.face1 : C.face2;
          }
          if (sideOpen) c = C.crack;
          put(i, c);
        } else {
          const cell = 10;
          const gx = Math.floor(x / cell);
          const gy = Math.floor(y / cell);
          let best = 1e9;
          let bdx = 0;
          let bdy = 0;
          let rad = 7;
          for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              const cx = (gx + ox) * cell + hash2(gx + ox, gy + oy, 31) * cell;
              const cy = (gy + oy) * cell + hash2(gx + ox, gy + oy, 32) * cell;
              const r = 6 + hash2(gx + ox, gy + oy, 33) * 4;
              const d = Math.hypot(x - cx, y - cy) / r - cy * 0.002;
              if (d < best) { best = d; bdx = x - cx; bdy = y - cy; rad = r; }
            }
          }
          const rel = (bdx + bdy * 1.1) / rad + (b - 0.5) * 0.35;
          let c;
          if (best > 0.95) c = C.j0;
          else if (best > 0.8) c = bdy > 0 ? C.j0 : C.j1;
          else if (rel < -0.55) c = C.j4;
          else if (rel < -0.1) c = C.j3;
          else if (rel < 0.45) c = C.j2;
          else c = C.j1;
          const edge = (x > 0 && !cliff[i - 1]) || (x < W - 1 && !cliff[i + 1]) || (y > horizonY && !cliff[i - W]);
          if (edge) c = C.jEdge;
          put(i, c);
        }
        continue;
      }

      // Sunset Sand
      const n = valueNoise(x, y, 56, 11) * 0.7 + valueNoise(x, y, 18, 12) * 0.3 + (b - 0.5) * 0.08;
      let c = n < 0.34 ? C.sandMid : n > 0.7 ? C.sandLight : C.sand;
      const rip = Math.sin(x * 0.11 + y * 0.55 + valueNoise(x, y, 30, 9) * 9);
      if (rip > 0.94 && valueNoise(x, y, 60, 3) > 0.52) c = C.ripple;
      const h = hash2(x, y, 21);
      if (h < 0.006) c = C.sandDark;
      else if (h > 0.996) c = C.sandLight;

      const w = wv[i];
      if (w > 0.33) c = w + (b - 0.5) * 0.06 > 0.44 ? C.wet2 : w + (b - 0.5) * 0.08 > 0.38 ? C.wet1 : c;

      const up = dUp[i];
      let shade = 1;
      if (up <= 3) shade = 0.7;
      else if (up <= 8 && b < (9 - up) / 6) shade = 0.82;
      for (let k = 1; k <= 5 && shade > 0.7; k++) {
        if (x - k >= 0 && cliff[i - k]) { shade = Math.min(shade, k <= 2 ? 0.74 : b < 0.5 ? 0.84 : shade); break; }
      }
      put(i, shade < 1 ? mul(c, shade) : c);
    }
  }

  const keys = [];
  for (let f = 0; f < frames; f++) {
    const img = new Uint8ClampedArray(base);
    const ph = (f / frames) * Math.PI * 2;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const b = bayer(x, y);

        // Animated horizon ocean (rows 18..31)
        if (y >= 18 && y < horizonY) {
          const t = (y - 18) / (horizonY - 18);
          let c = t < 0.25 ? C.waterDark : t < 0.75 ? C.water : C.shallow;
          const shimmerWidth = 10 + t * 28;
          const waveOffset = Math.sin(y * 0.9 + ph) * 3;
          const dxSun = Math.abs(x - (sunX + waveOffset));
          if (dxSun < shimmerWidth && ((x + y + f) % 3 === 0 || dxSun < shimmerWidth * 0.35)) {
            c = dxSun < shimmerWidth * 0.3 ? C.foam : C.waterLight;
          } else if (Math.sin(x * 0.22 + y * 0.7 + ph) > 0.92) {
            c = C.waterLight;
          }
          if (y === horizonY - 1) c = C.foam;
          img[i * 4] = c[0];
          img[i * 4 + 1] = c[1];
          img[i * 4 + 2] = c[2];
          continue;
        }

        const w = wv[i];
        if (w <= 0.5) continue;
        let c;
        const land1 = !isWater(x, y - 1);
        const land2 = !isWater(x, y - 2);
        const land3 = !isWater(x, y - 3);
        if (land1) c = C.bank1;
        else if (land2) c = C.bank2;
        else if (land3) c = C.deep;
        else {
          const foamEdge = 0.535 + 0.02 * Math.sin(ph + valueNoise(x, y, 10, 5) * 6);
          if (w < foamEdge) c = C.foam;
          else if (w < foamEdge + 0.012 && b < 0.5) c = C.waterLight;
          else if (w + (b - 0.5) * 0.08 < 0.66) c = C.shallow;
          else if (w + (b - 0.5) * 0.1 < 0.86) c = C.water;
          else c = w + (b - 0.5) * 0.06 < 0.97 ? C.waterDark : C.deep;
          const wave = Math.sin(x * 0.3 + y * 0.8 + ph + valueNoise(x, y, 11, 6) * 7);
          if (wave > 0.97 && w > 0.62) c = C.waterLight;
          if (hash2(x, y, 40 + f) < 0.0016 && w > 0.6) c = C.foam;
        }
        if (dUp[i] <= 4) c = mul(c, 0.75);
        img[i * 4] = c[0];
        img[i * 4 + 1] = c[1];
        img[i * 4 + 2] = c[2];
        img[i * 4 + 3] = 255;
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

function boxBlurWater(src, w, h) {
  const pass = (input, r) => {
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    const n = r * 2 + 1;
    for (let y = 0; y < h; y++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += input[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = acc / n;
        acc += input[y * w + Math.min(w - 1, x + r + 1)] - input[y * w + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = acc / n;
        acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
    return out;
  };
  return pass(pass(src, 5), 4);
}

function makeShipTextures(scene) {
  if (scene.textures.exists('rescueShip')) return;

  const palette = {
    R: '#c8322a', // crimson rescue stripe & flag
    H: '#274a6e', // navy cutter hull
    D: '#19314a', // deep hull shadow
    W: '#f4efe6', // white superstructure
    S: '#c4bfb6', // cabin shade
    G: '#ffd23a', // golden cabin portholes & beacon
    Y: '#fff7c2', // bright lantern core
    M: '#6e3d1a', // mast / funnel
    K: '#383d4d', // funnel rim
  };

  const makeFrame = (beaconBright) => {
    const rows = [
      '..................RR................',
      '..................M.................',
      '................KKM.................',
      '................MKM.......' + (beaconBright ? 'Y' : 'G') + '.........',
      '............WWWWMMMWW.....M.........',
      '...........WGGWWMMMWGW....M.........',
      '..........WWWWWWWWWWWWW...M.........',
      '.....RRRRRSSSSSSSSSSSSSRRRR.........',
      '..HHHHHHHHHHHHHHHHHHHHHHHHHHHHHH....',
      '.HHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHH...',
      'HHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHH..',
      '.RRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRR...',
      '..DDDDDDDDDDDDDDDDDDDDDDDDDDDDDD....',
    ];
    return addOutline(
      rows.map((r) => [...r].map((ch) => (ch === '.' ? null : palette[ch] ?? null))),
      '#1a1212',
    );
  };

  createSpritesheet(scene, 'rescueShip', [
    { name: '0', grid: makeFrame(true) },
    { name: '1', grid: makeFrame(false) },
  ]);
}

/**
 * Draws the animated Rescue Ship on the northern sunset horizon of pvp-beach.
 */
export class PvpHorizon {
  /**
   * @param {Phaser.Scene} scene
   * @param {import('../../shared/sim/map.js').ArenaMap} map
   */
  constructor(scene, map) {
    makeShipTextures(scene);
    this.scene = scene;
    const W = map.width * map.tileSize;
    this.baseX = Math.round(W * 0.58);
    this.baseY = 22;

    this.wake = scene.add.rectangle(this.baseX, this.baseY + 7, 36, 2, 0xffe4b5, 0.55).setDepth(DEPTH.FLOOR + 2);
    this.ship = scene.add.sprite(this.baseX, this.baseY, 'rescueShip', '0').setDepth(DEPTH.FLOOR + 3);
    this.beam = scene.add.triangle(this.baseX + 8, this.baseY - 4, 0, 0, -26, 26, 26, 26, 0xffe08a, 0.14)
      .setOrigin(0, 0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTH.FLOOR + 4);
    this.smokeTimer = 0;
    this.smoke = [];
  }

  /**
   * @param {number} dt
   * @param {number} time
   */
  update(dt, time) {
    const bob = Math.round(Math.sin(time * 2.1) * 1.2);
    const drift = Math.round(Math.sin(time * 0.25) * 14);
    const sx = this.baseX + drift;
    const sy = this.baseY + bob;

    this.ship.setPosition(sx, sy).setFrame(Math.floor(time * 3) % 2 === 0 ? '0' : '1');
    this.wake.setPosition(sx, this.baseY + 7).setScale(0.92 + 0.08 * Math.sin(time * 3.5), 1);
    this.beam.setPosition(sx + 8, sy - 4).setRotation(Math.sin(time * 1.1) * 0.35);

    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.55;
      const puff = this.smoke.find((p) => !p.visible) ?? this.scene.add.image(0, 0, 'px').setDepth(DEPTH.FLOOR + 2);
      if (!this.smoke.includes(puff)) this.smoke.push(puff);
      puff.setPosition(sx - 1, sy - 7).setTint(0xd99b82).setAlpha(0.5).setScale(1).setVisible(true);
      this.scene.tweens.killTweensOf(puff);
      this.scene.tweens.add({
        targets: puff,
        x: sx - 10,
        y: sy - 16,
        scale: 2.2,
        alpha: 0,
        duration: 1300,
        onComplete: () => puff.setVisible(false),
      });
    }
  }

  destroy() {
    this.wake.destroy();
    this.ship.destroy();
    this.beam.destroy();
    for (const p of this.smoke) {
      this.scene.tweens.killTweensOf(p);
      if (p?.scene) p.destroy();
    }
    this.smoke = [];
  }
}
