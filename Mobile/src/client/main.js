// Entry point: creates the Phaser game with pixel-perfect settings.
import * as Phaser from 'phaser';
import { CONFIG } from '../shared/config.js';
import { BootScene, AssetsScene } from './scenes/BootScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { LobbyScene } from './scenes/LobbyScene.js';
import { GameScene } from './scenes/GameScene.js';
import { CAPTURE } from './gfx/flags.js';
import { installIntegerScaling } from './systems/integerScaling.js';
import { installRotateOverlay } from './touch/RotateOverlay.js';
import { installAutoFullscreen } from './touch/fullscreen.js';
import { installGraphicsLostOverlay } from './ui/GraphicsLostOverlay.js';

// Captures: the same "random" particles every time, and tweens (which read the real
// clock) follow the harness clock instead.
if (CAPTURE) {
  Date.now = () => window.__t ?? 0;
  let seed = 1;
  Math.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const { width, height } = CONFIG.display;

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width,
  height,
  backgroundColor: '#1a1212',
  render: { preserveDrawingBuffer: CAPTURE }, // lets the capture harness read the canvas
  pixelArt: true, // nearest-neighbor filtering, no smoothing
  roundPixels: true, // draw sprites on whole pixels
  scale: {
    mode: Phaser.Scale.NONE, // we pick the zoom ourselves (integer only)
    autoCenter: Phaser.Scale.NO_CENTER, // centered with CSS flexbox in index.html
  },
  scene: [BootScene, AssetsScene, MenuScene, LobbyScene, GameScene],
});

installIntegerScaling(game, width, height);
installRotateOverlay();
installAutoFullscreen();
// Never a silent blank screen if the phone takes the GPU away (WebGL context lost).
game.events.once(Phaser.Core.Events.READY, () => installGraphicsLostOverlay(game.canvas));

// iOS Safari ignores user-scalable=no for pinch gestures; stop them on the page.
for (const type of ['gesturestart', 'gesturechange']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}

if (import.meta.env.DEV) window.__game = game;
