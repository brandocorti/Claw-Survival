// A centred row of big pixel-art buttons (PLAY AGAIN / MENU / < >) for the end and
// spectating screens, in the shop's wood-and-gold style. Tap on phones, click on desktop;
// the keys keep working too. Which buttons to show comes from endButtons.js (tested).
import { addPixelText } from '../art/pixelFont.js';
import { PALETTE as P, hexToInt } from '../art/palette.js';
import { DEPTH } from '../systems/depth.js';
import { isTouchDevice } from '../touch/isTouch.js';
import { endButtonLabel } from './endButtons.js';

/** 32 game px = about 44-46 CSS px on an iPhone SE / 14 (the game is scaled ~1.4x there). */
const HEIGHT = 32;
const GAP = 10;
/** Ignore taps for a moment after the buttons appear (a finger still fighting must not restart). */
const ARM_DELAY_MS = 400;
/** Above the end screen; below the pause menu, whose backdrop then catches every tap. */
const LAYER = DEPTH.HUD + 20;
const FILL = hexToInt('#54402a');
const FILL_PRESSED = hexToInt('#7a5a36');
const GOLD = 0xffd23a;

export class EndButtonRow {
  /**
   * @param {Phaser.Scene} scene
   * @param {{ onPress: (id: string) => void, canPress: () => boolean }} actions
   */
  constructor(scene, { onPress, canPress }) {
    this.scene = scene;
    this.onPress = onPress;
    this.canPress = canPress;
    this.objects = [];
    this.key = '';
    this.done = false;
  }

  /**
   * Shows these buttons centred at (centerX, centerY); does nothing if they are already up.
   * @param {string[]} ids - from endButtonsFor()
   */
  show(ids, centerX, centerY) {
    const key = `${ids.join(',')}@${centerX},${centerY}`;
    if (key === this.key) return;
    this.clear();
    this.key = key;
    if (ids.length === 0) return;
    this.shownAt = this.scene.time.now;
    const touch = isTouchDevice();
    const fixed = (obj, depth) => obj.setScrollFactor(0).setDepth(depth);
    const texts = ids.map((id) => fixed(addPixelText(this.scene, 0, 0, endButtonLabel(id, touch)).setOrigin(0.5).setScale(2), LAYER + 1));
    const widths = texts.map((t, i) => {
      const arrow = ids[i] === 'prev' || ids[i] === 'next';
      return Math.max(arrow ? 44 : 96, Math.ceil(t.displayWidth) + (arrow ? 20 : 28));
    });
    const total = widths.reduce((a, b) => a + b, 0) + GAP * (ids.length - 1);
    let x = Math.round(centerX - total / 2);
    ids.forEach((id, i) => {
      const w = widths[i];
      const cx = x + w / 2;
      const rect = fixed(this.scene.add.rectangle(cx, centerY, w, HEIGHT, FILL), LAYER)
        .setStrokeStyle(2, hexToInt(P.shotRim))
        .setInteractive({ useHandCursor: true });
      rect.on('pointerdown', () => this.press(id, rect));
      texts[i].setPosition(cx, centerY).setTint(GOLD);
      this.objects.push(rect, texts[i]);
      x += w + GAP;
    });
  }

  press(id, rect) {
    if (this.done || !this.canPress()) return;
    if (this.scene.time.now - this.shownAt < ARM_DELAY_MS) return;
    // PLAY AGAIN and MENU leave this screen: act once, never twice.
    if (id === 'playAgain' || id === 'menu') this.done = true;
    rect.setFillStyle(FILL_PRESSED);
    this.scene.time.delayedCall(90, () => rect.active && rect.setFillStyle(FILL));
    this.onPress(id);
  }

  clear() {
    for (const obj of this.objects) obj.destroy();
    this.objects = [];
    this.key = '';
    this.done = false;
  }
}
