// Curse visual overlay: fog-of-war vignette mask, control-alteration badge
// ('HEXED' / 'INVERTED'), curse toast banner, and stacked purple killfeed.
import { addPixelText, toPixelText } from '../art/pixelFont.js';
import { PALETTE as P, hexToInt } from '../art/palette.js';
import { DEPTH } from '../systems/depth.js';

const FOG_RADIUS = 68;
const FOG_FEATHER = 14;
const FOG_BRUSH_KEY = 'curse-fog-brush';
const FOG_TINT = 0x160726;
const FOG_ALPHA = 0.86;

const CURSE_BG = '#261438';
const CURSE_TEXT = '#e6ccff';

const TOAST_DURATION = 3.2;
const TOAST_FADE = 0.8;
const KILLFEED_MAX = 4;
const KILLFEED_DURATION = 4.5;
const KILLFEED_FADE = 0.8;
const KILLFEED_X = 48;
const KILLFEED_Y = 24;
const KILLFEED_STEP = 11;

export class CurseOverlay {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} config
   */
  constructor(scene, config) {
    this.scene = scene;
    this.config = config;
    this.w = config.display.width;
    this.h = config.display.height;

    const fixedHud = (obj) => obj.setScrollFactor(0).setDepth(DEPTH.HUD);

    // 1. Fog of war render texture + soft circular eraser brush
    this.fogRt = scene.add
      .renderTexture(0, 0, this.w, this.h)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD - 1)
      .setVisible(false);
    this.fogBrush = this.createFogBrush(scene);

    // 2. Control-alteration badge ('HEXED' / 'INVERTED') below the round sign
    this.badgeBorder = fixedHud(scene.add.rectangle(this.w / 2, 27, 10, 11, hexToInt(P.curse))).setVisible(false);
    this.badgeBg = fixedHud(scene.add.rectangle(this.w / 2, 27, 8, 9, hexToInt(CURSE_BG))).setVisible(false);
    this.badgeText = fixedHud(addPixelText(scene, this.w / 2, 24, '').setOrigin(0.5, 0))
      .setTint(hexToInt(CURSE_TEXT))
      .setVisible(false);

    // 3. Curse toast banner (top-center)
    this.toastRemaining = 0;
    this.toastBorder = scene.add
      .rectangle(this.w / 2, 46, 120, 15, hexToInt(P.curse))
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD + 1)
      .setVisible(false);
    this.toastBg = scene.add
      .rectangle(this.w / 2, 46, 118, 13, hexToInt(CURSE_BG), 0.92)
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD + 1)
      .setVisible(false);
    this.toastText = addPixelText(scene, this.w / 2, 43, '')
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD + 1)
      .setTint(hexToInt(CURSE_TEXT))
      .setVisible(false);

    // 4. Stacked purple killfeed lines
    /** @type {{ bg: object, accent: object, text: object, remaining: number }[]} */
    this.killfeed = [];
  }

  /** @private */
  createFogBrush(scene) {
    const outer = FOG_RADIUS + FOG_FEATHER;
    const size = outer * 2;
    if (!scene.textures.exists(FOG_BRUSH_KEY)) {
      const tex = scene.textures.createCanvas(FOG_BRUSH_KEY, size, size);
      const ctx = tex.getContext();
      const inner = Math.max(0, FOG_RADIUS - FOG_FEATHER);
      const grad = ctx.createRadialGradient(outer, outer, inner, outer, outer, outer);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      tex.refresh();
    }
    return scene.make.image({ key: FOG_BRUSH_KEY, add: false });
  }

  /**
   * Displays a purple-framed curse toast banner for ~3.2s with fade out.
   * @param {string} text
   */
  showCurseToast(text) {
    this.toastText.setText(toPixelText(text));
    const w = Math.max(120, Math.ceil(this.toastText.width) + 16);
    this.toastBorder.setSize(w, 15).setVisible(true).setAlpha(1);
    this.toastBg.setSize(w - 2, 13).setVisible(true).setAlpha(0.92);
    this.toastText.setVisible(true).setAlpha(1);
    this.toastRemaining = TOAST_DURATION;
  }

  /**
   * Adds a purple killfeed line (stacks up to 4 lines, each fading out after ~4.5s).
   * @param {string} text
   */
  addKillfeed(text) {
    while (this.killfeed.length >= KILLFEED_MAX) {
      const oldest = this.killfeed.shift();
      this.destroyKillfeedItem(oldest);
    }

    const formatted = toPixelText(text);
    const label = addPixelText(this.scene, KILLFEED_X + 5, KILLFEED_Y + 2, formatted)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD)
      .setTint(hexToInt(CURSE_TEXT));
    const w = Math.ceil(label.width) + 9;
    const bg = this.scene.add
      .rectangle(KILLFEED_X, KILLFEED_Y, w, 9, hexToInt(CURSE_BG), 0.78)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD);
    const accent = this.scene.add
      .rectangle(KILLFEED_X, KILLFEED_Y, 2, 9, hexToInt(P.curse), 1)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD);
    // Keep text above the backing rectangle
    label.setDepth(DEPTH.HUD + 0.1);

    this.killfeed.push({ bg, accent, text: label, remaining: KILLFEED_DURATION });
    this.layoutKillfeed();
  }

  /**
   * Updates fog-of-war mask center, control-alteration badge, and toast/killfeed timers.
   * @param {object|null} player - the viewed player
   * @param {number} [deltaSeconds=0]
   */
  update(player, deltaSeconds = 0) {
    this.updateFog(player);
    this.updateControlBadge(player);
    this.updateToast(deltaSeconds);
    this.updateKillfeed(deltaSeconds);
  }

  /** @private */
  updateFog(player) {
    const active = Boolean(player && player.alive && player.effects?.some((e) => e.id === 'fogOfWar'));
    if (!active) {
      this.fogRt.setVisible(false);
      return;
    }
    const cam = this.scene.cameras?.main;
    const sx = player.x - (cam?.scrollX ?? 0);
    const sy = player.y - (cam?.scrollY ?? 0);
    this.fogRt.setVisible(true);
    this.fogRt.clear();
    this.fogRt.fill(FOG_TINT, FOG_ALPHA);
    this.fogRt.erase(this.fogBrush, sx, sy);
  }

  /** @private */
  updateControlBadge(player) {
    const alive = Boolean(player && player.alive);
    const hasInvert = alive && Boolean(player.effects?.some((e) => e.id === 'invertControls'));
    const hasDelay = alive && Boolean(player.effects?.some((e) => e.id === 'inputDelay'));

    if (!hasInvert && !hasDelay) {
      this.badgeBorder.setVisible(false);
      this.badgeBg.setVisible(false);
      this.badgeText.setVisible(false);
      return;
    }

    const label = hasInvert && hasDelay ? 'INVERTED + HEXED' : hasInvert ? 'INVERTED' : 'HEXED';
    this.badgeText.setText(label).setVisible(true);
    const w = Math.ceil(this.badgeText.width) + 10;
    this.badgeBorder.setSize(w, 11).setVisible(true);
    this.badgeBg.setSize(w - 2, 9).setVisible(true);
  }

  /** @private */
  updateToast(dt) {
    if (this.toastRemaining <= 0) return;
    this.toastRemaining = Math.max(0, this.toastRemaining - dt);
    if (this.toastRemaining <= 0) {
      this.toastBorder.setVisible(false);
      this.toastBg.setVisible(false);
      this.toastText.setVisible(false);
      return;
    }
    const alpha = Math.min(1, this.toastRemaining / TOAST_FADE);
    this.toastBorder.setAlpha(alpha);
    this.toastBg.setAlpha(0.92 * alpha);
    this.toastText.setAlpha(alpha);
  }

  /** @private */
  updateKillfeed(dt) {
    if (this.killfeed.length === 0) return;
    let removed = false;
    for (let i = this.killfeed.length - 1; i >= 0; i--) {
      const item = this.killfeed[i];
      item.remaining -= dt;
      if (item.remaining <= 0) {
        this.destroyKillfeedItem(item);
        this.killfeed.splice(i, 1);
        removed = true;
      } else {
        const alpha = Math.min(1, item.remaining / KILLFEED_FADE);
        item.bg.setAlpha(0.78 * alpha);
        item.accent.setAlpha(alpha);
        item.text.setAlpha(alpha);
      }
    }
    if (removed) this.layoutKillfeed();
  }

  /** @private */
  layoutKillfeed() {
    this.killfeed.forEach((item, i) => {
      const y = KILLFEED_Y + i * KILLFEED_STEP;
      item.bg.setY(y);
      item.accent.setY(y);
      item.text.setY(y + 2);
    });
  }

  /** @private */
  destroyKillfeedItem(item) {
    item.bg.destroy();
    item.accent.destroy();
    item.text.destroy();
  }

  destroy() {
    this.fogRt.destroy();
    this.fogBrush.destroy();
    this.badgeBorder.destroy();
    this.badgeBg.destroy();
    this.badgeText.destroy();
    this.toastBorder.destroy();
    this.toastBg.destroy();
    this.toastText.destroy();
    for (const item of this.killfeed) this.destroyKillfeedItem(item);
    this.killfeed = [];
  }
}
