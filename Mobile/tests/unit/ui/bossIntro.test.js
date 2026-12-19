// Timeline of the Crab Emperor entrance animation: plays once, holds, fades, ends.
import { describe, it, expect } from 'vitest';
import { introFrameAt } from '../../../src/client/ui/BossIntroCutscene.js';

const TIMING = { fps: 30, fadeOutSeconds: 0.3 };
const FRAMES = 90;

describe('boss intro timeline', () => {
  it('starts on the first frame, fully visible', () => {
    expect(introFrameAt(0, TIMING, FRAMES)).toEqual({ frame: 0, alpha: 1, done: false });
  });

  it('shows the frame for the time at the given fps', () => {
    expect(introFrameAt(1, TIMING, FRAMES).frame).toBe(30);
    expect(introFrameAt(2.99, TIMING, FRAMES).frame).toBe(89);
  });

  it('holds the last frame while it fades out', () => {
    const mid = introFrameAt(3.15, TIMING, FRAMES);
    expect(mid.frame).toBe(FRAMES - 1);
    expect(mid.alpha).toBeCloseTo(0.5);
    expect(mid.done).toBe(false);
  });

  it('is done after playing and fading', () => {
    expect(introFrameAt(3.3, TIMING, FRAMES).done).toBe(true);
  });

  it('ends right after the last frame when there is no fade', () => {
    expect(introFrameAt(3, { fps: 30, fadeOutSeconds: 0 }, FRAMES).done).toBe(true);
  });
});

// Loading: the 90 frames (~5 MB) are no longer needed before the first screen.
import { BossIntroCutscene, bossComesFirst } from '../../../src/client/ui/BossIntroCutscene.js';

describe('boss intro loading', () => {
  it('only the ?boss dev shortcut loads the frames before the first screen', () => {
    expect(bossComesFirst('?boss')).toBe(true);
    expect(bossComesFirst('?boss&bosshp=0.05')).toBe(true);
    expect(bossComesFirst('')).toBe(false);
    expect(bossComesFirst('?online&room=ABCD')).toBe(false);
    expect(bossComesFirst('?fast&round=3')).toBe(false);
  });

  const fakeScene = (loaded) => {
    const image = { setOrigin() { return this; }, setScrollFactor() { return this; }, setDepth() { return this; }, setTexture() { return this; }, setAlpha() { return this; }, destroy() {} };
    return { textures: { exists: (key) => loaded(key) }, add: { image: () => image } };
  };

  it('frames still loading in the background: the entrance is skipped, never half-shown', () => {
    const intro = new BossIntroCutscene(fakeScene((key) => key !== 'crabIntro45'), TIMING);
    intro.play();
    expect(intro.isPlaying).toBe(false);
  });

  it('all frames ready (they loaded after the scene was created): the entrance plays', () => {
    let ready = false;
    const intro = new BossIntroCutscene(fakeScene(() => ready), TIMING);
    ready = true; // finished loading while the run was going on
    intro.play();
    expect(intro.isPlaying).toBe(true);
    expect(intro.frameCount).toBe(FRAMES);
  });
});

// Background loading: small batches, held while an online room is in use.
import { queueBossIntroBatch, BOSS_INTRO_FRAME_COUNT } from '../../../src/client/ui/BossIntroCutscene.js';
import { backgroundLoadAllowed, setBackgroundLoadAllowed, whenBackgroundLoadAllowed } from '../../../src/client/systems/backgroundLoad.js';

describe('boss intro background batches', () => {
  const loaderScene = (loaded = () => false) => {
    const queued = [];
    return { queued, textures: { exists: (key) => loaded(key) }, load: { image: (key) => queued.push(key) } };
  };

  it('queues one small batch at a time and says where the next one starts', () => {
    const scene = loaderScene();
    expect(queueBossIntroBatch(scene, 0, 4)).toBe(4);
    expect(scene.queued).toEqual(['crabIntro0', 'crabIntro1', 'crabIntro2', 'crabIntro3']);
  });

  it('the last batch stops at the last frame, and frames already loaded are skipped', () => {
    const scene = loaderScene((key) => key === 'crabIntro88');
    expect(queueBossIntroBatch(scene, 86, 4)).toBe(BOSS_INTRO_FRAME_COUNT);
    expect(scene.queued).toEqual(['crabIntro86', 'crabIntro87', 'crabIntro89']);
  });
});

describe('background loading switch', () => {
  it('held (online lobby or match): waits, and continues once allowed again (menu or solo)', () => {
    setBackgroundLoadAllowed(false);
    expect(backgroundLoadAllowed()).toBe(false);
    let resumed = 0;
    whenBackgroundLoadAllowed(() => resumed++);
    expect(resumed).toBe(0);
    setBackgroundLoadAllowed(true);
    expect(resumed).toBe(1);
    setBackgroundLoadAllowed(true); // a waiting batch is resumed only once
    expect(resumed).toBe(1);
  });

  it('allowed: runs straight away', () => {
    setBackgroundLoadAllowed(true);
    let ran = false;
    whenBackgroundLoadAllowed(() => { ran = true; });
    expect(ran).toBe(true);
  });
});
