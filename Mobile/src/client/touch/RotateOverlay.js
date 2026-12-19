// "Rotate your phone" screen: covers the game on a touch device held upright, because the
// 480x270 picture would be tiny in portrait. Listeners can react (solo pauses the run).
import { isTouchDevice } from './isTouch.js';
import { isPortrait, makeSettler } from './settle.js';

const listeners = new Set();
let overlay = null;
let showing = false;

/** Builds the overlay once and keeps it in sync with the screen's orientation. */
export function installRotateOverlay() {
  if (overlay || typeof document === 'undefined') return;
  overlay = document.createElement('div');
  overlay.id = 'rotate-overlay';
  overlay.setAttribute('role', 'alert');
  overlay.innerHTML = `
    <div class="rotate-phone" aria-hidden="true"><div class="rotate-screen"></div></div>
    <p class="rotate-title">ROTATE YOUR PHONE</p>
    <p class="rotate-text">Claw Survival plays in landscape</p>`;
  document.body.appendChild(overlay);

  // iPhone Safari can still report the OLD size during and right after a rotation, so a single
  // check could leave this screen stuck over the game (or missing in portrait). The browser's own
  // orientation flag decides, and every rotation / resize is checked again until it settles.
  const portraitQuery = window.matchMedia?.('(orientation: portrait)') ?? null;
  const check = () => {
    const portrait = isPortrait({
      mediaPortrait: portraitQuery ? portraitQuery.matches : null,
      width: window.innerWidth,
      height: window.innerHeight,
    });
    const now = isTouchDevice() && portrait;
    if (now === showing) return;
    showing = now;
    overlay.classList.toggle('show', now);
    for (const fn of listeners) fn(now);
  };
  const settle = makeSettler(setTimeout, clearTimeout);
  const onChange = () => settle(check);
  window.addEventListener('resize', onChange);
  window.addEventListener('orientationchange', onChange);
  window.visualViewport?.addEventListener('resize', onChange);
  portraitQuery?.addEventListener?.('change', onChange);
  check();
}

/** @returns {boolean} true while the rotate screen covers the game */
export function rotateOverlayShowing() {
  return showing;
}

/**
 * Calls `fn(showing)` whenever the rotate screen appears or disappears.
 * @param {(showing: boolean) => void} fn
 * @returns {() => void} call it to stop listening
 */
export function onRotateOverlay(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
