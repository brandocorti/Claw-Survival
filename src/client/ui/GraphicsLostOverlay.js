// Phones can take the GPU away from a page (memory pressure, rotating with other apps open,
// backgrounding): the WebGL context is "lost" and the canvas shows nothing. Phaser redraws
// by itself when the browser gives it back; if that never happens the player would stare at a
// blank screen. So: say what is going on, and after a few seconds offer a reload.

/** Seconds to wait for the browser to give the graphics back before offering a reload. */
export const RESTORE_WAIT_SECONDS = 3;

/**
 * @param {HTMLCanvasElement} canvas - the game canvas
 * @param {{ reload?: () => void, waitSeconds?: number }} [options]
 */
export function installGraphicsLostOverlay(canvas, { reload = () => window.location.reload(), waitSeconds = RESTORE_WAIT_SECONDS } = {}) {
  if (!canvas || typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.id = 'graphics-overlay';
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <p class="gfx-title">RESTORING GRAPHICS…</p>
    <p class="gfx-text">Your phone paused the game's graphics.</p>
    <button type="button">TAP TO RELOAD THE GAME</button>`;
  document.body.appendChild(el);
  const title = el.querySelector('.gfx-title');
  const text = el.querySelector('.gfx-text');
  el.querySelector('button').addEventListener('click', () => reload());
  let timer = null;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // tells the browser we want the context back
    el.classList.remove('failed');
    title.textContent = 'RESTORING GRAPHICS…';
    text.textContent = "Your phone paused the game's graphics.";
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => {
      el.classList.add('failed');
      title.textContent = 'GRAPHICS LOST';
      text.textContent = 'The phone did not give them back. Reloading fixes it (online, a reload leaves the current match).';
    }, waitSeconds * 1000);
  }, false);

  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(timer);
    el.classList.remove('show', 'failed');
  }, false);
}
