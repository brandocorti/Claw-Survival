// Level-up card choice: dims the paused game and shows the cards on offer.
// Pick with the mouse or the keys 1 / 2 / 3 (phones: tap a card; ui/controlTexts.js). The pick is only a request; the
// simulation decides (it owns the choice; online it runs on the server).
import { addPixelText, toPixelText } from '../art/pixelFont.js';
import { PALETTE as P, hexToInt } from '../art/palette.js';
import { DEPTH } from '../systems/depth.js';
import { ABILITY_TYPES } from '../../shared/content/abilities/index.js';
import { EFFECT_TYPES } from '../../shared/content/effects/index.js';
import { wrapText } from './wrapText.js';
import { isTouchDevice } from '../touch/isTouch.js';
import { cardTitle, cardKeyLabel, targetTitle, targetLabel, backLabel } from './controlTexts.js';

const CARD_W = 116;
const CARD_H = 136;
const GAP = 14;
const TOP = 80;
const CURSE_BG = '#261438';
const CURSE_BG_HOVER = '#3b1f57';
const CURSE_TEXT = '#e6ccff';
const CURSE_RIM_HOVER = '#d199ff';
const TARGET_W = 220;
const TARGET_H = 22;
const TARGET_GAP = 6;
/** Ignore input right after the cards appear, so a held key or double click cannot pick by accident. */
const INPUT_DELAY_MS = 250;

export class CardScreen {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} config
   */
  constructor(scene, config) {
    this.scene = scene;
    this.config = config;
    this.objects = [];
    this.shown = null;
    this.currentPlayer = null;
    this.rivals = [];
    this.pendingCardIndex = null;
    this.targetRivals = [];
    this.openedAt = 0;
    this.pick = null;
    this.touch = isTouchDevice();
    ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'NUMPAD_ONE', 'NUMPAD_TWO', 'NUMPAD_THREE', 'NUMPAD_FOUR', 'NUMPAD_FIVE'].forEach((key, i) => {
      scene.input.keyboard.on(`keydown-${key}`, () => this.choose(i % 5));
    });
    scene.input.keyboard.on('keydown-ESC', () => {
      if (this.isTargeting && !this.scene.pauseMenu?.isOpen) this.backToCards();
    });
  }

  /** True while the two-step curse target picker is open. */
  get isTargeting() {
    return this.pendingCardIndex !== null;
  }

  /**
   * Call every frame with the local player (and optional online rivals); opens and closes itself.
   * @param {object} player
   * @param {{ id: string, name: string, level: number, alive: boolean }[]} [rivals=[]]
   */
  update(player, rivals = []) {
    this.rivals = rivals;
    if (player.cardChoice === this.shown) return;
    this.close();
    if (player.cardChoice) this.open(player);
  }

  /**
   * The finalized card pick since the last call, or null.
   * @returns {{ index: number, targetId: string|null } | null}
   */
  takePick() {
    const pick = this.pick;
    this.pick = null;
    return pick;
  }

  choose(index) {
    if (!this.shown || this.scene.pauseMenu?.isOpen) return;
    if (this.scene.time.now - this.openedAt < INPUT_DELAY_MS) return;
    if (this.pendingCardIndex !== null) {
      if (index >= this.targetRivals.length) return;
      this.pick = { index: this.pendingCardIndex, targetId: this.targetRivals[index].id };
      return;
    }
    if (index >= this.shown.length) return;
    const id = this.shown[index];
    const isCurse = EFFECT_TYPES[id]?.kind === 'debuff';
    if (isCurse && this.rivals.length > 0) {
      const aliveRivals = this.rivals.filter((r) => r && r.alive).slice(0, 5);
      if (aliveRivals.length > 0) {
        this.openTargetPicker(index, id, aliveRivals);
        return;
      }
    }
    this.pick = { index, targetId: null };
  }

  open(player) {
    const { width, height } = this.config.display;
    this.currentPlayer = player;
    this.pendingCardIndex = null;
    this.targetRivals = [];
    this.shown = player.cardChoice;
    this.openedAt = this.scene.time.now;

    this.add(this.scene.add.rectangle(0, 0, width, height, 0x0d0a08, 0.72).setOrigin(0));
    // Several level-ups can be queued: show the level this choice belongs to.
    const level = player.level - player.pendingLevelUps + 1;
    this.add(addPixelText(this.scene, width / 2, 36, `LEVEL ${level}!`).setOrigin(0.5).setScale(3)).setTint(hexToInt(P.xpBar));
    this.add(addPixelText(this.scene, width / 2, 60, cardTitle(this.touch)).setOrigin(0.5));

    const n = this.shown.length;
    const left = Math.round((width - n * CARD_W - (n - 1) * GAP) / 2);
    this.shown.forEach((id, i) => this.addCard(id, i, left + i * (CARD_W + GAP), player));
  }

  addCard(id, index, x, player) {
    const isCurse = EFFECT_TYPES[id]?.kind === 'debuff';
    const cx = x + CARD_W / 2;

    if (isCurse) {
      const def = EFFECT_TYPES[id];
      const cfg = this.config.effects?.[id] ?? {};
      const desc = def.describe ? def.describe(cfg) : '';

      const frame = this.add(this.scene.add.rectangle(x, TOP, CARD_W, CARD_H, hexToInt(CURSE_BG)).setOrigin(0));
      const idle = () => frame.setFillStyle(hexToInt(CURSE_BG)).setStrokeStyle(2, hexToInt(P.curse));
      const hover = () => frame.setFillStyle(hexToInt(CURSE_BG_HOVER)).setStrokeStyle(2, hexToInt(CURSE_RIM_HOVER));
      idle();
      frame.setInteractive({ useHandCursor: true })
        .on('pointerover', hover)
        .on('pointerout', idle)
        .on('pointerdown', (pointer) => { if (pointer.leftButtonDown()) this.choose(index); });

      this.add(this.scene.add.image(cx, TOP + 30, `effect-${id}`).setScale(3));
      this.add(addPixelText(this.scene, cx, TOP + 58, def.name).setOrigin(0.5, 0)).setTint(hexToInt(CURSE_TEXT));
      this.add(addPixelText(this.scene, cx, TOP + 70, wrapText(desc, 26)).setOrigin(0.5, 0).setCenterAlign());
      this.add(addPixelText(this.scene, cx, TOP + 102, 'CURSE').setOrigin(0.5, 0)).setTint(hexToInt(P.curse));
      this.add(addPixelText(this.scene, cx, TOP + 116, cardKeyLabel(index, this.touch)).setOrigin(0.5, 0).setScale(2));
      return;
    }

    const def = ABILITY_TYPES[id];
    const cfg = this.config.abilities[id];
    const next = (player.abilities[id] ?? 0) + 1;

    const frame = this.add(this.scene.add.rectangle(x, TOP, CARD_W, CARD_H, hexToInt('#3a2a1c')).setOrigin(0));
    const idle = () => frame.setFillStyle(hexToInt('#3a2a1c')).setStrokeStyle(2, hexToInt(P.wood));
    const hover = () => frame.setFillStyle(hexToInt('#54402a')).setStrokeStyle(2, hexToInt(P.shotRim));
    idle();
    frame.setInteractive({ useHandCursor: true })
      .on('pointerover', hover)
      .on('pointerout', idle)
      .on('pointerdown', (pointer) => { if (pointer.leftButtonDown()) this.choose(index); });

    this.add(this.scene.add.image(cx, TOP + 30, `card-${id}`).setScale(3));
    this.add(addPixelText(this.scene, cx, TOP + 58, def.name).setOrigin(0.5, 0)).setTint(hexToInt(P.shotRim));
    this.add(addPixelText(this.scene, cx, TOP + 70, wrapText(def.describe(next, cfg), 26)).setOrigin(0.5, 0).setCenterAlign());
    this.add(addPixelText(this.scene, cx, TOP + 102, next === 1 ? 'NEW' : `LEVEL ${next}/${cfg.maxLevel}`).setOrigin(0.5, 0))
      .setTint(hexToInt(next === 1 ? '#5dff8a' : P.xpBar));
    this.add(addPixelText(this.scene, cx, TOP + 116, cardKeyLabel(index, this.touch)).setOrigin(0.5, 0).setScale(2));
  }

  openTargetPicker(cardIndex, curseId, aliveRivals) {
    this.clearObjects();
    this.pendingCardIndex = cardIndex;
    this.targetRivals = aliveRivals;
    this.openedAt = this.scene.time.now;

    const { width, height } = this.config.display;
    const def = EFFECT_TYPES[curseId];
    this.add(this.scene.add.rectangle(0, 0, width, height, 0x0d0a08, 0.76).setOrigin(0));
    this.add(addPixelText(this.scene, width / 2, 34, `CURSE: ${def?.name ?? curseId}`).setOrigin(0.5).setScale(2))
      .setTint(hexToInt(P.curse));
    this.add(addPixelText(this.scene, width / 2, 54, targetTitle(aliveRivals.length, this.touch)).setOrigin(0.5))
      .setTint(hexToInt(CURSE_TEXT));

    const startY = 74;
    const left = Math.round((width - TARGET_W) / 2);
    aliveRivals.forEach((rival, i) => {
      const y = startY + i * (TARGET_H + TARGET_GAP);
      const row = this.add(this.scene.add.rectangle(left, y, TARGET_W, TARGET_H, hexToInt(CURSE_BG)).setOrigin(0));
      const idle = () => row.setFillStyle(hexToInt(CURSE_BG)).setStrokeStyle(1, hexToInt(P.curse));
      const hover = () => row.setFillStyle(hexToInt(CURSE_BG_HOVER)).setStrokeStyle(1, hexToInt(CURSE_RIM_HOVER));
      idle();
      row.setInteractive({ useHandCursor: true })
        .on('pointerover', hover)
        .on('pointerout', idle)
        .on('pointerdown', (pointer) => { if (pointer.leftButtonDown()) this.choose(i); });

      const label = targetLabel(i, toPixelText(rival.name), rival.level, this.touch);
      this.add(addPixelText(this.scene, width / 2, y + 7, label).setOrigin(0.5, 0)).setTint(hexToInt(CURSE_TEXT));
    });

    const backY = startY + aliveRivals.length * (TARGET_H + TARGET_GAP) + 8;
    const backBtn = this.add(this.scene.add.rectangle(width / 2 - 50, backY, 100, 18, hexToInt('#261c16')).setOrigin(0));
    const backIdle = () => backBtn.setFillStyle(hexToInt('#261c16')).setStrokeStyle(1, hexToInt(P.wood));
    const backHover = () => backBtn.setFillStyle(hexToInt('#3a2a1c')).setStrokeStyle(1, hexToInt(P.shotRim));
    backIdle();
    backBtn.setInteractive({ useHandCursor: true })
      .on('pointerover', backHover)
      .on('pointerout', backIdle)
      .on('pointerdown', (pointer) => { if (pointer.leftButtonDown()) this.backToCards(); });
    this.add(addPixelText(this.scene, width / 2, backY + 5, backLabel(this.touch)).setOrigin(0.5, 0));
  }

  backToCards() {
    if (this.pendingCardIndex === null || !this.currentPlayer) return;
    this.clearObjects();
    this.open(this.currentPlayer);
  }

  add(obj) {
    obj.setScrollFactor(0).setDepth(DEPTH.MENU);
    this.objects.push(obj);
    return obj;
  }

  clearObjects() {
    for (const obj of this.objects) obj.destroy();
    this.objects = [];
    this.scene.input?.setDefaultCursor?.('default');
  }

  close() {
    this.clearObjects();
    this.shown = null;
    this.currentPlayer = null;
    this.pendingCardIndex = null;
    this.targetRivals = [];
    this.pick = null;
  }
}
