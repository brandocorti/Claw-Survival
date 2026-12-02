// The main menu's title at full screen resolution. The game draws into a 480x270 canvas that
// is then enlarged, which would shrink the title art to 384 px first and lose its detail; this
// lays a normal <img> over the canvas instead, in exactly the spot the title takes in the game.
// The in-canvas title (a small copy) stays as the fallback until this image has loaded.

/**
 * Where an element must sit to cover a box given in game pixels, for a canvas on screen.
 * Pure, for unit tests.
 * @param {{ left: number, top: number, width: number, height: number }} canvasRect - CSS pixels
 * @param {{ width: number, height: number }} game - the game's resolution
 * @param {{ x: number, y: number, width: number, height: number }} box - centre and size, in game pixels
 * @returns {{ left: number, top: number, width: number, height: number }} CSS pixels
 */
export function placeOverCanvas(canvasRect, game, box) {
  const sx = canvasRect.width / game.width;
  const sy = canvasRect.height / game.height;
  return {
    left: canvasRect.left + (box.x - box.width / 2) * sx,
    top: canvasRect.top + (box.y - box.height / 2) * sy,
    width: box.width * sx,
    height: box.height * sy,
  };
}

export class TitleOverlay {
  /**
   * @param {Phaser.Scene} scene - removed with this scene
   * @param {object} o
   * @param {string} o.url - the full-resolution title image
   * @param {{ x: number, y: number, width: number, height: number }} o.box - where it goes, in game pixels
   * @param {() => void} [o.onShown] - called once the image is on screen (hide the fallback then)
   */
  constructor(scene, { url, box, onShown }) {
    this.scene = scene;
    this.box = box;
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    // Smooth downscaling suits the high-resolution art; pointer-events none keeps clicks on the game.
    Object.assign(img.style, { position: 'fixed', pointerEvents: 'none', userSelect: 'none', imageRendering: 'auto', zIndex: '1' });
    img.style.visibility = 'hidden';
    img.addEventListener('load', () => {
      if (!this.img) return;
      this.place();
      img.style.visibility = 'visible';
      onShown?.();
    });
    img.src = url;
    document.body.appendChild(img);
    this.img = img;

    // The integer zoom changes on resize; place after it has been applied.
    this.onResize = () => requestAnimationFrame(() => this.place());
    window.addEventListener('resize', this.onResize);
    scene.events.once('shutdown', () => this.destroy());
  }

  /** Puts the image over its spot on the canvas. */
  place() {
    const canvas = this.scene.game.canvas;
    if (!this.img || !canvas) return;
    const at = placeOverCanvas(canvas.getBoundingClientRect(), this.scene.scale.gameSize, this.box);
    Object.assign(this.img.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` });
  }

  destroy() {
    window.removeEventListener('resize', this.onResize);
    this.img?.remove();
    this.img = null;
  }
}
