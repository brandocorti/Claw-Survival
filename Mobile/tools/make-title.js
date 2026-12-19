// Turns the generated title art (a JPEG on a white background) into the menu's title PNG:
// transparent background, no white JPEG fringe, shrunk to the game's resolution.
//   node tools/make-title.js [source] [out] [width]
// Needs ffmpeg (macOS: brew install ffmpeg). Only needed again when the source art changes.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const [source = 'assets/title/claw-survival-title-source.jpeg', out = 'assets/title/claw-survival-title.png', width = '384'] =
  process.argv.slice(2);

/** A background pixel: very light and nearly grey (the white page around the art). */
const isPaper = (r, g, b) => Math.min(r, g, b) > 222 && Math.max(r, g, b) - Math.min(r, g, b) < 28;
/** JPEG fringe next to the background: still light, removed too so no white halo is left. */
const isFringe = (r, g, b) => Math.min(r, g, b) > 185 && Math.max(r, g, b) - Math.min(r, g, b) < 45;
/** Colour given to transparent pixels, so shrinking blends edges into the dark outline, not white. */
const OUTLINE = [26, 18, 18];

const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
  '-of', 'csv=p=0', source]).toString().trim().split(',').map(Number);
const [w, h] = probe;
const rgb = execFileSync('ffmpeg', ['-v', 'error', '-i', source, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
  { maxBuffer: w * h * 3 + 1024 });

// Flood fill from the border: only paper connected to the outside is background,
// so white details inside the art (coconut flesh, rivets, sparkles) stay.
const background = new Uint8Array(w * h);
const queue = [];
const px = (i) => [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
const seed = (i) => {
  if (!background[i] && isPaper(...px(i))) { background[i] = 1; queue.push(i); }
};
for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
while (queue.length) {
  const i = queue.pop();
  const x = i % w;
  const y = (i - x) / w;
  if (x > 0) seed(i - 1);
  if (x < w - 1) seed(i + 1);
  if (y > 0) seed(i - w);
  if (y < h - 1) seed(i + w);
}
// Paper seen through gaps (between leaves, inside a claw) is enclosed, so the fill misses it.
// Enclosed pure-white areas at least POCKET_MIN pixels big are background too; smaller white
// spots are highlights (rivets, sparkles) and the cream coconut flesh is not paper at all.
const POCKET_MIN = 150;
const isPocketWhite = (r, g, b) => Math.min(r, g, b) > 240;
const visited = new Uint8Array(w * h);
for (let s = 0; s < w * h; s++) {
  if (background[s] || visited[s] || !isPaper(...px(s))) continue;
  const region = [s];
  visited[s] = 1;
  let white = 0;
  for (let k = 0; k < region.length; k++) {
    const i = region[k];
    if (isPocketWhite(...px(i))) white++;
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j >= 0 && j < w * h && !visited[j] && !background[j] && isPaper(...px(j))) { visited[j] = 1; region.push(j); }
    }
  }
  if (region.length >= POCKET_MIN && white / region.length > 0.9) for (const i of region) background[i] = 1;
}

// Two passes eat the light fringe the JPEG left around the outlines.
for (let pass = 0; pass < 2; pass++) {
  const grow = [];
  for (let i = 0; i < w * h; i++) {
    if (background[i] || !isFringe(...px(i))) continue;
    const x = i % w;
    if ((x > 0 && background[i - 1]) || (x < w - 1 && background[i + 1]) || background[i - w] || background[i + w]) grow.push(i);
  }
  for (const i of grow) background[i] = 1;
}

const rgba = Buffer.alloc(w * h * 4);
for (let i = 0; i < w * h; i++) {
  const c = background[i] ? OUTLINE : px(i);
  rgba.set([...c, background[i] ? 0 : 255], i * 4);
}

mkdirSync(path.dirname(out), { recursive: true });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-',
  '-vf', `scale=${width}:-1:flags=area`, '-pix_fmt', 'rgba', out], { input: rgba });
const removed = background.reduce((n, b) => n + b, 0);
console.log(`${out}: ${width} px wide, background removed from ${(100 * removed / (w * h)).toFixed(1)}% of the source`);
