// Generates all placeholder textures, then opens the start menu (or, for a shared
// room link or dev options in the URL, the online lobby or a solo run straight away).
import * as Phaser from 'phaser';
import { CONFIG } from '../../shared/config.js';
import { createSprites } from '../art/sprites.js';
import { createCardTextures } from '../art/cardArt.js';
import { createEffectTextures } from '../art/effectArt.js';
import { createTileset } from '../art/tileArt.js';
import { createPixelFont } from '../art/pixelFont.js';
import { createHitTextTexture } from '../art/hitText.js';
import { createHeartPickupTextures } from '../art/heartPickupArt.js';
import { createBuffPickupTextures } from '../art/buffPickupArt.js';
import { preloadBossIntro, bossComesFirst, queueBossIntroBatch, BOSS_INTRO_FRAME_COUNT } from '../ui/BossIntroCutscene.js';
import { backgroundLoadAllowed, whenBackgroundLoadAllowed } from '../systems/backgroundLoad.js';
// Title art for the main menu (assets/title/README.md: how it was made).
import menuTitleUrl from '../../../assets/title/claw-survival-title.png?url';

/** Texture key of the main menu's title image. */
export const MENU_TITLE_KEY = 'menuTitle';

export const TILESET_KEY = 'tiles';

/** URL options that are about the look only: they never skip the menu. */
const LOOK_OPTIONS = new Set(['classic', 'gfx']);
/** URL options for online play (devOptions.js readOnlineOptions): they open the lobby. */
const ONLINE_OPTIONS = ['online', 'room', 'bots', 'botsTough'];

/**
 * Which scene opens first: a shared room link or online dev options open the lobby,
 * other dev options (?fast, ?boss...) start a solo run, and none opens the start menu.
 * @param {string} search - window.location.search
 * @returns {'Menu'|'Lobby'|'Game'}
 */
export function firstScene(search) {
  const keys = [...new URLSearchParams(search).keys()];
  if (keys.some((key) => ONLINE_OPTIONS.includes(key))) return 'Lobby';
  return keys.some((key) => !LOOK_OPTIONS.has(key)) ? 'Game' : 'Menu';
}

/** Frames per background batch: small, so a held batch never blocks the line for long. */
const ASSET_BATCH = 4;

/**
 * Loads the big, late assets in the background while the menu or a solo run is on screen,
 * a few at a time, and pauses between batches while an online room is in use
 * (systems/backgroundLoad.js).
 */
export class AssetsScene extends Phaser.Scene {
  constructor() {
    super('Assets');
  }

  create() {
    this.load.maxParallelDownloads = ASSET_BATCH;
    this.next = 0;
    this.pump();
  }

  pump() {
    if (this.next >= BOSS_INTRO_FRAME_COUNT || this.load.isLoading()) return;
    if (!backgroundLoadAllowed()) {
      whenBackgroundLoadAllowed(() => this.pump());
      return;
    }
    this.next = queueBossIntroBatch(this, this.next, ASSET_BATCH);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.pump());
    this.load.start();
  }
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    // Only what the first screen needs. The Crab Emperor's 90 entrance frames (~5 MB) are needed
    // at the end of a run, so they load in the background (AssetsScene) once the menu shows;
    // waiting for them here kept phones on a dark screen for about a minute on a slow link.
    // The dev shortcut ?boss jumps straight to the boss, so it still loads them first.
    if (bossComesFirst(window.location.search)) preloadBossIntro(this);
    this.load.image(MENU_TITLE_KEY, menuTitleUrl);
  }

  create() {
    createSprites(this);
    createCardTextures(this);
    createEffectTextures(this);
    createTileset(this, TILESET_KEY, CONFIG.display.tileSize);
    createPixelFont(this);
    createHitTextTexture(this);
    createHeartPickupTextures(this);
    createBuffPickupTextures(this);
    document.getElementById('boot-loading')?.remove(); // the HTML "Loading..." screen
    if (!bossComesFirst(window.location.search)) this.scene.launch('Assets');
    this.scene.start(firstScene(window.location.search));
  }
}
