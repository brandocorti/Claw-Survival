// Curse visual overlay: animated fog-of-war mist mask, control-alteration badge
// ('HEXED' / 'INVERTED') with screen-edge cues, teleport warp flash,
// curse toast banner, and stacked purple killfeed.
import { addPixelText, toPixelText } from '../art/pixelFont.js';
import { PALETTE as P, hexToInt } from '../art/palette.js';
import { DEPTH } from '../systems/depth.js';
import { valueNoise, bayer } from '../gfx/noise.js';

const FOG_RADIUS = 68;
const FOG_FEATHER = 14;
const FOG_BRUSH_KEY = 'curse-fog-brush';
const FOG_MIST_KEY = 'curse-fog-mist';
const FOG_TINT = 0x160726;
const FOG_ALPHA = 0.84;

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

    // 1. Fog of war render texture + drifting purple mist layers + soft circular eraser brush
    this.createFogMistTexture(scene);
    this.mistA = scene.add
      .tileSprite(0, 0, this.w, this.h, FOG_MIST_KEY)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD - 1.2)
      .setAlpha(0.45)
      .setVisible(false);
    this.mistB = scene.add
      .tileSprite(0, 0, this.w, this.h, FOG_MIST_KEY)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD - 1.1)
      .setAlpha(0.32)
      .setVisible(false);
    this.fogRt = scene.add
      .renderTexture(0, 0, this.w, this.h)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD - 1)
      .setVisible(false);
    this.fogBrush = this.createFogBrush(scene);
    this.fogHalo = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(DEPTH.HUD - 0.9)
      .setVisible(false);
    this.mistTime = 0;

    // 1b. Screen-edge curse cues (invertControls corner chevrons, inputDelay border, teleport warp flash)
    this.edgeFx = fixedHud(scene.add.graphics()).setDepth(DEPTH.HUD - 0.5).setVisible(false);
    this.teleportFlash = 0;

    // 2. Control-alteration badge ('HEXED' / 'INVERTED') below the round sign
    this.badgeBorder = fixedHud(scene.add.rectangle(this.w / 2, 27, 10, 13, hexToInt(P.curse))).setVisible(false);
    this.badgeBg = fixedHud(scene.add.rectangle(this.w / 2, 27, 8, 11, hexToInt(CURSE_BG))).setVisible(false);
    this.badgeIcon = fixedHud(scene.add.image(this.w / 2, 27, 'effect-invertControls').setScale(0.75)).setVisible(false);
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

  /** @private */
  createFogMistTexture(scene) {
    if (scene.textures.exists(FOG_MIST_KEY)) return;
    const size = 128;
    const tex = scene.textures.createCanvas(FOG_MIST_KEY, size, size);
    const ctx = tex.getContext();
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = Math.cos((x / size) * Math.PI * 2) * 24 + 40;
        const ny = Math.sin((y / size) * Math.PI * 2) * 24 + 40;
        const n = valueNoise(x, y, 22, 13) * 0.6 + valueNoise(nx, ny, 14, 29) * 0.4;
        const b = bayer(x, y);
        if (n + (b - 0.5) * 0.2 < 0.45) continue;
        const idx = (y * size + x) * 4;
        const bright = n > 0.72;
        img.data[idx] = bright ? 155 : 94;
        img.data[idx + 1] = bright ? 60 : 29;
        img.data[idx + 2] = bright ? 255 : 166;
        img.data[idx + 3] = bright ? 130 : 95;
      }
    }
    ctx.putImageData(img, 0, 0);
    tex.refresh();
  }

  /** Triggers screen-edge warp flash when the viewed player is teleported. */
  handle(events, viewedPlayerId) {
    for (const e of events) {
      if (e.type === 'playerTeleported' && e.playerId === viewedPlayerId) {
        this.teleportFlash = 0.28;
      }
    }
  }

  /**
   * Updates fog-of-war mask center & animated mist, control-alteration cues, and toast/killfeed timers.
   * @param {object|null} player - the viewed player
   * @param {number} [deltaSeconds=0]
   */
  update(player, deltaSeconds = 0) {
    this.mistTime += deltaSeconds;
    if (this.teleportFlash > 0) this.teleportFlash = Math.max(0, this.teleportFlash - deltaSeconds);
    this.updateFog(player);
    this.updateControlBadge(player);
    this.updateEdgeCues(player);
    this.updateToast(deltaSeconds);
    this.updateKillfeed(deltaSeconds);
  }

  /** @private */
  updateFog(player) {
    const active = Boolean(player && player.alive && player.effects?.some((e) => e.id === 'fogOfWar'));
    if (!active) {
      this.fogRt.setVisible(false);
      this.mistA.setVisible(false);
      this.mistB.setVisible(false);
      this.fogHalo.setVisible(false);
      return;
    }
    const cam = this.scene.cameras?.main;
    const sx = player.x - (cam?.scrollX ?? 0);
    const sy = player.y - (cam?.scrollY ?? 0);
    const breathe = 1 + Math.sin(this.mistTime * 2.4) * 0.045;

    this.mistA.setVisible(true).setTilePosition(this.mistTime * 18, this.mistTime * 9);
    this.mistB.setVisible(true).setTilePosition(-this.mistTime * 12, this.mistTime * 14);
    this.fogBrush.setScale(breathe);

    this.fogRt.setVisible(true);
    this.fogRt.clear();
    this.fogRt.fill(FOG_TINT, FOG_ALPHA);
    this.fogRt.erase(this.fogBrush, sx, sy);

    this.fogHalo.clear().setVisible(true);
    const r = FOG_RADIUS * breathe;
    this.fogHalo.lineStyle(2, hexToInt(P.curse), 0.35 + 0.15 * Math.sin(this.mistTime * 4));
    this.fogHalo.strokeCircle(sx, sy, r);
    this.fogHalo.lineStyle(1, 0xe6c2ff, 0.25);
    this.fogHalo.strokeCircle(sx, sy, r - 3);
  }

  /** @private */
  updateControlBadge(player) {
    const alive = Boolean(player && player.alive);
    const hasInvert = alive && Boolean(player.effects?.some((e) => e.id === 'invertControls'));
    const hasDelay = alive && Boolean(player.effects?.some((e) => e.id === 'inputDelay'));

    if (!hasInvert && !hasDelay) {
      this.badgeBorder.setVisible(false);
      this.badgeBg.setVisible(false);
      this.badgeIcon.setVisible(false);
      this.badgeText.setVisible(false);
      return;
    }

    const label = hasInvert && hasDelay ? 'INVERTED + HEXED' : hasInvert ? 'INVERTED' : 'HEXED';
    this.badgeText.setText(label).setVisible(true);
    const w = Math.ceil(this.badgeText.width) + 22;
    this.badgeBorder.setSize(w, 13).setVisible(true);
    this.badgeBg.setSize(w - 2, 11).setVisible(true);
    this.badgeIcon
      .setTexture(hasInvert ? 'effect-invertControls' : 'effect-inputDelay')
      .setPosition(Math.round(this.w / 2 - w / 2 + 8), 27)
      .setVisible(true);
    this.badgeText.setPosition(Math.round(this.w / 2 + 5), 24);
  }

  /** @private */
  updateEdgeCues(player) {
    const alive = Boolean(player && player.alive);
    const hasInvert = alive && Boolean(player.effects?.some((e) => e.id === 'invertControls'));
    const hasDelay = alive && Boolean(player.effects?.some((e) => e.id === 'inputDelay'));
    const g = this.edgeFx;
    g.clear();
    if (!hasInvert && !hasDelay && this.teleportFlash <= 0) {
      g.setVisible(false);
      return;
    }
    g.setVisible(true);
    if (this.teleportFlash > 0) {
      const a = (this.teleportFlash / 0.28) * 0.55;
      g.lineStyle(4, 0xe6c2ff, a).strokeRect(2, 2, this.w - 4, this.h - 4);
    }
    if (hasDelay) {
      const pulse = 0.28 + 0.22 * Math.sin(this.mistTime * 10);
      g.lineStyle(2, hexToInt(P.curse), pulse).strokeRect(1, 1, this.w - 2, this.h - 2);
    }
    if (hasInvert) {
      const a = 0.55 + 0.35 * Math.sin(this.mistTime * 8);
      g.lineStyle(1.5, 0xc278ff, a);
      for (const [cx, cy, dx, dy] of [
        [8, 8, 1, 1],
        [this.w - 8, 8, -1, 1],
        [8, this.h - 8, 1, -1],
        [this.w - 8, this.h - 8, -1, -1],
      ]) {
        g.strokePoints([
          { x: cx + dx * 6, y: cy },
          { x: cx, y: cy },
          { x: cx, y: cy + dy * 6 },
        ]);
      }
    }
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
    this.mistA.destroy();
    this.mistB.destroy();
    this.fogRt.destroy();
    this.fogBrush.destroy();
    this.fogHalo.destroy();
    this.edgeFx.destroy();
    this.badgeBorder.destroy();
    this.badgeBg.destroy();
    this.badgeIcon.destroy();
    this.badgeText.destroy();
    this.toastBorder.destroy();
    this.toastBg.destroy();
    this.toastText.destroy();
    for (const item of this.killfeed) this.destroyKillfeedItem(item);
    this.killfeed = [];
  }
}
