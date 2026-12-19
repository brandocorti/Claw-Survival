// Pure layout rules for phones and desktops (no DOM), so they can be unit tested.

/**
 * Whole-number zoom for the pixel-art canvas: the base resolution is enlarged by a whole
 * number of DEVICE pixels (x2, x3, x4...), never a fraction, so every game pixel is the same
 * size. Returns the zoom to give Phaser (in CSS pixels per game pixel).
 * @param {number} availWidth - CSS px available for the canvas
 * @param {number} availHeight - CSS px available for the canvas
 * @param {number} dpr - window.devicePixelRatio
 * @param {number} baseWidth - game width in game pixels (480)
 * @param {number} baseHeight - game height in game pixels (270)
 */
export function pickZoom(availWidth, availHeight, dpr, baseWidth, baseHeight) {
  const ratio = dpr > 0 ? dpr : 1;
  const deviceZoom = Math.max(
    1,
    Math.floor(Math.min((availWidth * ratio) / baseWidth, (availHeight * ratio) / baseHeight)),
  );
  return deviceZoom / ratio;
}

/**
 * Phones: the largest zoom that fits, fractions allowed, so the game fills the screen.
 * Whole-number zoom wastes too much of a phone (an iPhone in landscape could show the game
 * at ~60% of its size); at 2-3 device pixels per CSS pixel the uneven pixels are hard to see.
 * @param {number} availWidth - CSS px available for the canvas
 * @param {number} availHeight - CSS px available for the canvas
 * @param {number} baseWidth - game width in game pixels (480)
 * @param {number} baseHeight - game height in game pixels (270)
 */
export function fitZoom(availWidth, availHeight, baseWidth, baseHeight) {
  const zoom = Math.min(availWidth / baseWidth, availHeight / baseHeight);
  return Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
}

/**
 * Desktop keeps whole-number zoom (unchanged); touch devices fill the screen.
 * @param {boolean} touch
 */
export function zoomFor(touch, availWidth, availHeight, dpr, baseWidth, baseHeight) {
  return touch
    ? fitZoom(availWidth, availHeight, baseWidth, baseHeight)
    : pickZoom(availWidth, availHeight, dpr, baseWidth, baseHeight);
}

/**
 * The "rotate your phone" screen shows on touch devices held upright.
 * @param {number} width - viewport width (CSS px)
 * @param {number} height - viewport height (CSS px)
 * @param {boolean} touch - true on phones and tablets (coarse pointer)
 */
export function needsRotate(width, height, touch) {
  return Boolean(touch) && height > width;
}
