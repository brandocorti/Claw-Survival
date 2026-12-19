// Placeholder sprites drawn from pixel strings: player, weapon, bullets, gems,
// hearts, rocks and effects. Enemies are in enemyArt.js.
import { PALETTE as P } from './palette.js';
import { gridFromStrings, addOutline, createTextureFromGrid, createSpritesheet } from './pixelArt.js';
import { chibiFrame, CHIBI_DIRECTIONS, CHIBI_STEPS } from '../../shared/art/chibi.js';
import { heroFrame } from '../../shared/art/hero.js';
import { GFX } from '../gfx/flags.js';
import { createEnemyTextures } from './enemyArt.js';

/** Slingshot pointing right; the handle (left) sits in the player's hand. */
const SLINGSHOT = [
  '.....WW.',
  '......WB',
  'wwwwWW.B',
  'wwwwWW.B',
  '......WB',
  '.....WW.',
];

/** Player shot: glowing pebble. */
const PEBBLE = [
  '.YY.',
  'YWWY',
  'YWWY',
  '.YY.',
];

/** Enemy shot: bigger, red, so it never looks like your own shots. */
const ENEMY_BULLET = [
  '.EEE.',
  'EEWEE',
  'EWWWE',
  'EEWEE',
  '.EEE.',
];

const MUZZLE_FLASH = [
  '..W..',
  '.WYW.',
  'WYWYW',
  '.WYW.',
  '..W..',
];

/** Corner brackets drawn around the auto-aim target. */
const TARGET_MARK = [
  'WW.......WW',
  'W.........W',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
  'W.........W',
  'WW.......WW',
];

/** Boulder used as cover: light top face, darker front face (3/4 view). */
const ROCK = [
  '....LLLLLL....',
  '..LLLLLLLLLL..',
  '.LLLLLLLLLGLL.',
  'LLLLMLLLLGGGLL',
  'LLLLLLLLLLLLLL',
  'MLLLLLLLLLLLLM',
  'MMMMLLLLLLMMMM',
  'DMMMMMMMMMMMMD',
  'DDDDMMMMMMDDDD',
  'DDDDDDKDDDDDDD',
  'DDDDDDKKDDDDDD',
  '.DDDDDDDDDDDD.',
  '..KKKKKKKKKK..',
];

const SHADOW = [
  '..SSSSSSSS..',
  'SSSSSSSSSSSS',
  'SSSSSSSSSSSS',
  '..SSSSSSSS..',
];

/** Sand swirl marking where an enemy is about to appear. */
const SPAWN_MARK = [
  '...dddddd...',
  '.dd......dd.',
  'd....ll....d',
  '.dd......dd.',
  '...dddddd...',
];

/** Orbiting coconut: green, so it never looks like the brown coconut enemy. */
const ORBIT_COCONUT = [
  '..GGGG..',
  '.GLLGGG.',
  'GLLGGGGD',
  'GLGGGGGD',
  'GGGGGGDD',
  'GGGGGGDD',
  '.GGGDDD.',
  '..DDDD..',
];

/** Orbiting shell shield: 2 frames ('normal' gold/cyan buckler, 'reflect' energized L3+ crest). */
const ORBIT_SHIELD_FRAMES = [
  {
    name: 'normal',
    rows: [
      '..YGGGG...',
      '.YWWCCGO..',
      'YGICCCCBA.',
      'YGCCCCCBA.',
      'GGCCCCBBA.',
      'OGCCCBBBA.',
      '.OGCBBBA..',
      '..OGBBA...',
      '...OBA....',
      '....A.....',
    ],
  },
  {
    name: 'reflect',
    rows: [
      '..WWGGG...',
      '.WWIICCG..',
      'WWIWWCCBA.',
      'WIWWCCCBA.',
      'GICCCWWBA.',
      'OGCCWWBBA.',
      '.OGCBBBA..',
      '..OGBBA...',
      '...OBA....',
      '....A.....',
    ],
  },
];

/** Bomb: shaded iron sphere with brass collar and 2-frame sizzling spark fuse. */
const BOMB_FRAMES = [
  {
    name: '0',
    rows: [
      '......WYW.',
      '.....FYO..',
      '....G.....',
      '...KKM....',
      '..IIMMMN..',
      '.IWWMMMNN.',
      '.IWMMMMNN.',
      '.IMMMMMNN.',
      '..MMMMNNN.',
      '...NNNNN..',
      '..........',
    ],
  },
  {
    name: '1',
    rows: [
      '.....Y.F..',
      '......WYF.',
      '....O.....',
      '...KKM....',
      '..IIMMMN..',
      '.IWWMMMNN.',
      '.IWMMMMNN.',
      '.IMMMMMNN.',
      '..MMMMNNN.',
      '...NNNNN..',
      '..........',
    ],
  },
];

/** Reflected enemy bullet: luminous cyan-white star-rimmed energy shell. */
const REFLECTED_BULLET = [
  '..II..',
  '.IWWC.',
  'IWWWWC',
  'CWWWWB',
  '.CWWB.',
  '..BB..',
];

/** Volcanic boulder for volcano hazards: dark basalt with glowing magma cracks. */
const LAVA_ROCK = [
  '...KKKKKK...',
  '.KKMMMMMMKK.',
  'KKMFYMMKKFMK',
  'KMFYMMKMMYFK',
  'KMMKKKKMMFFK',
  'KMKFYFKKKKMK',
  'KMKFFMMKKMMK',
  'KKMKKMFYMMKK',
  '.KKMKFYFMKK.',
  '..KKKKKKKK..',
  '...KKKKKK...',
  '....KKKK....',
];

/** Dark basalt monolith pillar for Gulag Pit cover tiles. */
const GULAG_ROCK = [
  '....LLLLLL....',
  '..LLLLMMMMMM..',
  '.LLMMMMDDMMMM.',
  'LLMMDDDDDDDDMM',
  'LMMDDKKKKKKDDM',
  'MMDDKKDDDDKKDM',
  'MDDDKKKKKKDDDM',
  'DDDDKKKKKKKKDD',
  'DDKKKKKKKKKKDD',
  'KKKKKKKKKKKKKK',
  '.KKKKKKKKKKKK.',
  '..KKKKKKKKKK..',
  '...KKKKKKKK...',
];

/** Coin, spinning: 4 frames. */
const COIN = [
  ['.GGG.', 'GWGGg', 'GGdGg', 'GGGgg', '.ggg.'],
  ['..G..', '.WGg.', '.Gdg.', '.Ggg.', '..g..'],
  ['..G..', '..W..', '..G..', '..g..', '..g..'],
  ['..G..', '.GWg.', '.Gdg.', '.Ggg.', '..g..'],
];

/** The salesman's goods, laid out on a rug. */
const VENDOR_RUG = [
  'RRRRRRRRRRRRRRRRRRRRRRRRRR',
  'RyyyyyyyyyyyyyyyyyyyyyyyyR',
  'RyttttBBtttWWWttttGGtttyyR',
  'RytttBbbBttWwWtttGGGGttyyR',
  'RyttttBBtttWWWttttGGtttyyR',
  'RyyyyyyyyyyyyyyyyyyyyyyyyR',
  'rrrrrrrrrrrrrrrrrrrrrrrrrr',
  'r.r.r.r.r.r.r.r.r.r.r.r.r.',
];

/** XP gems: small (1 XP), medium (5), large (20). */
const GEMS = {
  1: { rows: ['.C.', 'CWc', '.c.'], colors: { C: '#4de1ff', c: '#1f9fd0', W: P.white } },
  5: {
    rows: ['..G..', '.GWG.', 'GGWGg', '.Ggg.', '..g..'],
    colors: { G: '#5dff8a', g: '#22b05a', W: P.white },
  },
  20: {
    rows: ['...Y...', '..YWY..', '.YYWYy.', 'YYYWYyy', '.YYYyy.', '..Yyy..', '...y...'],
    colors: { Y: '#ffd23a', y: '#d08a10', W: P.white },
  },
};

/** Heart, drawn full / half / empty. */
const HEART = [
  '.AA.BB.',
  'AWAABBB',
  'AAAABBB',
  '.AAABB.',
  '..AAB..',
  '...A...',
];

/** Swooping purple-tinted seagull for the seagullSteal curse (3 wing-flap frames). */
const SEAGULL_FRAMES = [
  {
    name: '0',
    rows: [
      '.UU.........UU.',
      'UQPP.......PPQU',
      '.QPPV.....VPPQ.',
      '..QPPPUQUPPPQ..',
      '...VQPPWPPQV...',
      '....VPPPPPV....',
      '.....VVPVV.....',
      '......V.V......',
      '...............',
      '...............',
    ],
  },
  {
    name: '1',
    rows: [
      '...............',
      '...............',
      '.UU.........UU.',
      'UQPPP.UQUPPPQQU',
      '.QPPPPPWPQPPPV.',
      '...VVPPPPPVV...',
      '.....VVPVV.....',
      '......V.V......',
      '...............',
      '...............',
    ],
  },
  {
    name: '2',
    rows: [
      '...............',
      '...............',
      '.....UQUPP.....',
      '....QPPWPPQ....',
      '...VQPPPPPQV...',
      '.UQPPVVPVVPPQU.',
      'QPPPV.....VPPPQ',
      'VVV.........VVV',
      '...............',
      '...............',
    ],
  },
];

/** 3-frame animated purple arcane fizzle spark for the weaponJam curse. */
const JAM_SPARK_FRAMES = [
  {
    name: '0',
    rows: [
      '...........',
      '...........',
      '..Q.....Q..',
      '...W...W...',
      '....QWQ....',
      '...QWWWQ...',
      '....QWQ....',
      '...W...W...',
      '..P.....P..',
      '...........',
      '...........',
    ],
  },
  {
    name: '1',
    rows: [
      '.U.......U.',
      '..Q.....Q..',
      '...W...W...',
      '..Q.P.P.Q..',
      '...PWWWP...',
      '.WWPWWWPWW.',
      '...PWWWP...',
      '..P.P.P.P..',
      '...W...W...',
      '..V.....V..',
      '.Z.......Z.',
    ],
  },
  {
    name: '2',
    rows: [
      'U.........U',
      '.P.......P.',
      '....U.U....',
      '..V.....V..',
      '....P.P....',
      '..U.....U..',
      '....P.P....',
      '..V.....V..',
      '....V.V....',
      '.Z.......Z.',
      'Z.........Z',
    ],
  },
];

/**
 * Generates every placeholder texture. Call once, in BootScene.
 * @param {Phaser.Scene} scene
 */
export function createSprites(scene) {
  // Player castaway: frames down_0, down_1, up_0, up_1, side_0, side_1
  const frames = [];
  for (const dir of CHIBI_DIRECTIONS) {
    for (let step = 0; step < CHIBI_STEPS; step++) {
      frames.push({ name: `${dir}_${step}`, grid: addOutline(chibiFrame({}, dir, step), P.outline) });
    }
  }
  createSpritesheet(scene, 'castaway', frames);
  createEnemyTextures(scene);

  createSpritesheet(scene, 'vendor', [{ name: '0', grid: addOutline(vendorGrid(), P.outline) }]);
  createSpritesheet(scene, 'coin', COIN.map((rows, i) => ({
    name: String(i), grid: addOutline(gridFromStrings(rows, { G: '#ffd23a', g: '#c98a1e', W: '#fff7c2', d: '#a86a12' }), P.outline),
  })));
  createTextureFromGrid(scene, 'vendorRug', gridFromStrings(VENDOR_RUG, {
    R: '#b5452e', r: '#7d2c1c', y: '#e0b040', t: '#c9583c', B: '#a06a3c', b: '#f2ead8', W: '#9fd8d0', w: '#ffffff', G: '#ffd23a',
  }));

  const outlined = (rows, colors) => addOutline(gridFromStrings(rows, colors), P.outline);
  createTextureFromGrid(scene, 'slingshot', outlined(SLINGSHOT, { W: P.wood, w: P.woodDark, B: P.band }));
  createTextureFromGrid(scene, 'pebble', outlined(PEBBLE, { Y: P.shotRim, W: P.shotCore }));
  createTextureFromGrid(scene, 'enemyBullet', outlined(ENEMY_BULLET, { E: P.enemyShot, W: P.white }));
  createTextureFromGrid(scene, 'muzzle', gridFromStrings(MUZZLE_FLASH, { W: P.white, Y: P.shotRim }));
  createTextureFromGrid(scene, 'targetMark', outlined(TARGET_MARK, { W: P.white }));
  createTextureFromGrid(
    scene,
    'rock',
    outlined(ROCK, { L: P.rockLight, M: P.rock, D: P.rockDark, K: P.rockDeep, G: P.jungleLight }),
  );
  createTextureFromGrid(scene, 'shadow', gridFromStrings(SHADOW, { S: 'rgba(26,18,18,0.35)' }));
  createTextureFromGrid(scene, 'bulletShadow', gridFromStrings(['SS', 'SS'], { S: 'rgba(26,18,18,0.35)' }));
  createTextureFromGrid(scene, 'spawnMark', gridFromStrings(SPAWN_MARK, { d: '#8a6a3a', l: P.sandLight }));
  createTextureFromGrid(
    scene,
    'orbitCoconut',
    outlined(ORBIT_COCONUT, { G: '#8fd14a', L: '#dcf7a0', D: P.jungleLight }),
  );
  createSpritesheet(
    scene,
    'orbitShield',
    ORBIT_SHIELD_FRAMES.map((f) => ({
      name: f.name,
      grid: outlined(f.rows, { Y: '#fff7c2', G: '#ffd23a', O: '#f09a24', A: '#a85c12', W: P.white, I: '#aef6ff', C: P.xpBar, B: '#1f9fd0' }),
    })),
  );
  createSpritesheet(
    scene,
    'bomb',
    BOMB_FRAMES.map((f) => ({
      name: f.name,
      grid: outlined(f.rows, { I: '#a8b2c2', K: '#666e7d', M: '#454c59', N: '#262b36', W: P.white, F: P.explosion, Y: P.shotCore, O: '#f09a24', G: '#ffd23a' }),
    })),
  );
  createSpritesheet(
    scene,
    'shieldAura',
    [0, 1, 2, 3].map((f) => ({ name: String(f), grid: shieldAuraGrid(12, f) })),
  );
  createTextureFromGrid(scene, 'reflectedBullet', outlined(REFLECTED_BULLET, { W: P.white, I: '#aef6ff', C: P.xpBar, B: '#1f9fd0' }));
  createTextureFromGrid(scene, 'lavaRock', outlined(LAVA_ROCK, { K: '#2b2220', M: '#4a3a36', F: '#ff5a1f', Y: '#ffd23a' }));
  createTextureFromGrid(scene, 'gulagRock', outlined(GULAG_ROCK, { L: '#6c748a', M: '#505669', D: '#383d4d', K: '#232733' }));
  createTextureFromGrid(scene, 'px', gridFromStrings(['WW', 'WW'], { W: P.white }));
  createTextureFromGrid(scene, 'ring', ringGrid(16, P.white));
  createSpritesheet(
    scene,
    'seagull',
    SEAGULL_FRAMES.map((f) => ({
      name: f.name,
      grid: outlined(f.rows, { U: '#e6c2ff', Q: '#c278ff', P: P.curse, V: P.curseDark, W: P.white }),
    })),
  );
  createSpritesheet(
    scene,
    'jamSpark',
    JAM_SPARK_FRAMES.map((f) => ({
      name: f.name,
      grid: gridFromStrings(f.rows, { U: '#e6c2ff', Q: '#c278ff', P: P.curse, V: P.curseDark, Z: '#340e5c', W: P.white }),
    })),
  );

  for (const [value, gem] of Object.entries(GEMS)) {
    createTextureFromGrid(scene, `gem${value}`, outlined(gem.rows, gem.colors));
  }

  const red = P.heart;
  const empty = P.heartEmpty;
  const heart = (left, right) => outlined(HEART, { A: left, B: right, W: left === red ? P.white : empty });
  createSpritesheet(scene, 'heart', [
    { name: 'full', grid: heart(red, red) },
    { name: 'half', grid: heart(red, empty) },
    { name: 'empty', grid: heart(empty, empty) },
  ]);
}

/** The same salesman at the size of the new hero. */
function bigVendorGrid() {
  const body = heroFrame({
    hair: '#8a5a2a', hairLight: '#a8743c', hairDark: '#5a3a18', bandana: '#8a5a2a', bandanaLight: '#8a5a2a', bandanaDark: '#8a5a2a',
    vest: '#2f8f5a', vestLight: '#55b87c', vestDark: '#1d5c38', shorts: '#6e4a2a', shortsShade: '#4d3219',
  }, 'down');
  const hat = gridFromStrings([
    '......HHHHHHHHHH......', '.....HHHHHHHHHHHH.....', '.....HHHHHHHHHHHH.....', '.....RRRRRRRRRRRR.....',
    'hHHHHHHHHHHHHHHHHHHHHh', '.hhhhhhhhhhhhhhhhhhhh.',
  ], { H: '#e8c872', h: '#b8923e', R: '#b5452e' });
  const grid = [null, null].map(() => Array(22).fill(null)).concat(body.map((row) => [null, null, ...row, null, null]));
  hat.forEach((row, y) => row.forEach((c, x) => { if (c) grid[y][x] = c; }));
  return grid;
}

/** The salesman: a castaway with a wide straw hat and a green vest. */
function vendorGrid() {
  if (GFX.hero) return bigVendorGrid();
  const body = chibiFrame({ hair: '#8a5a2a', shirt: '#2f8f5a', shirtShade: '#206840', shorts: '#6e4a2a', bandana: '#8a5a2a' }, 'down', 0);
  const hat = gridFromStrings(
    ['.....HHHHHH.....', '....HHHHHHHH....', '....RRRRRRRR....', 'hHHHHHHHHHHHHHHh', '.hhhhhhhhhhhhhh.'],
    { H: '#e8c872', h: '#b8923e', R: '#b5452e' },
  );
  // The hat is two pixels wider than the body and covers the top of the head.
  const grid = [null, null].map(() => Array(16).fill(null)).concat(body.map((row) => [null, ...row, null]));
  hat.forEach((row, y) => row.forEach((c, x) => { if (c) grid[y][x] = c; }));
  return grid;
}

/** Circle outline (2 px thick) used for explosion shockwaves. */
function ringGrid(radius, color) {
  const size = radius * 2 + 1;
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => {
      const d = Math.hypot(x - radius, y - radius);
      return d <= radius && d > radius - 2 ? color : null;
    }),
  );
}

/** 4-frame crystalline cyan forcefield bubble for invulnerability / totalShield. */
function shieldAuraGrid(radius, frame) {
  const size = radius * 2 + 1;
  const phase = (frame / 4) * Math.PI * 2;
  const g1x = Math.round(radius + Math.cos(phase) * (radius - 1));
  const g1y = Math.round(radius + Math.sin(phase) * (radius - 1));
  const g2x = Math.round(radius + Math.cos(phase + Math.PI) * (radius - 1));
  const g2y = Math.round(radius + Math.sin(phase + Math.PI) * (radius - 1));

  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => {
      const d = Math.hypot(x - radius, y - radius);
      if ((Math.abs(x - g1x) <= 1 && Math.abs(y - g1y) <= 1 && d <= radius + 0.5)
        || (x === g2x && y === g2y)) {
        return P.white;
      }
      if (d <= radius && d > radius - 1.5) {
        return x < radius && y < radius ? '#aef6ff' : P.xpBar;
      }
      if (d <= radius - 1.5 && d > radius - 3.2) {
        return 'rgba(77,225,255,0.28)';
      }
      if (d <= radius - 3.2) {
        return 'rgba(77,225,255,0.10)';
      }
      return null;
    }),
  );
}
