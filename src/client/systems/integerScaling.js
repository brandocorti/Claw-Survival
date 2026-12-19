// Pixel-perfect scaling: the 480x270 canvas is enlarged by a whole number of
// DEVICE pixels (x2, x3, x4...), never a fraction, so every game pixel is the
// same size. Works with Windows display scaling (125%, 150%) too.
//
// The space measured is the #game box minus its padding, which index.html sets to the
// phone's safe areas (notch, rounded corners, home bar). On a desktop the padding is 0,
// so this is the whole window, as before.
import { zoomFor } from '../touch/layout.js';
import { isTouchDevice } from '../touch/isTouch.js';
import { makeSettler, usableSize } from '../touch/settle.js';

/**
 * @param {Phaser.Game} game - created with scale.mode NONE
 * @param {number} baseWidth
 * @param {number} baseHeight
 */
export function installIntegerScaling(game, baseWidth, baseHeight) {
  const box = document.getElementById('game');
  const available = () => {
    if (!box) return { width: window.innerWidth, height: window.innerHeight };
    const style = window.getComputedStyle(box);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    return { width: box.clientWidth - (padX || 0), height: box.clientHeight - (padY || 0) };
  };
  const apply = () => {
    const { width, height } = available();
    if (!usableSize(width, height)) return; // a mid-rotation reading: the next check gets it right
    // Desktop: whole device pixels (unchanged). Phones and tablets: fill the screen.
    game.scale.setZoom(zoomFor(isTouchDevice(), width, height, window.devicePixelRatio || 1, baseWidth, baseHeight));
  };
  // Phones: the address bar sliding in and out, full screen, and rotation (iOS reports the new
  // size late): measure again several times until the layout has settled.
  const settle = makeSettler(setTimeout, clearTimeout);
  const onChange = () => settle(apply);
  window.addEventListener('resize', onChange);
  document.addEventListener('fullscreenchange', onChange);
  window.visualViewport?.addEventListener('resize', onChange);
  window.addEventListener('orientationchange', onChange);
  window.matchMedia?.('(orientation: portrait)')?.addEventListener?.('change', onChange);
  apply();
}
