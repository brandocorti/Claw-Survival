// Full screen on phones: browsers only allow it from a tap, so on touch devices every tap
// asks for it while the game is not full screen, unless the player turned it off in Settings.
// Android Chrome and iPad support this; iPhone Safari does not (no Fullscreen API for pages),
// so there it does nothing and the page fills the visible area instead.
import { isTouchDevice } from './isTouch.js';

let auto = true;

/** @returns {boolean} true if this browser can put the page in full screen */
export function canFullscreen() {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement;
  return Boolean(document.fullscreenEnabled ?? document.webkitFullscreenEnabled) &&
    Boolean(el.requestFullscreen ?? el.webkitRequestFullscreen);
}

/** @returns {boolean} */
export function isFullscreen() {
  return Boolean(document.fullscreenElement ?? document.webkitFullscreenElement);
}

/** Enters full screen and, where allowed, locks landscape. Must run inside a tap. */
export function enterFullscreen() {
  if (!canFullscreen() || isFullscreen()) return;
  const el = document.documentElement;
  const request = el.requestFullscreen ?? el.webkitRequestFullscreen;
  Promise.resolve(request.call(el, { navigationUI: 'hide' }))
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => {});
}

export function exitFullscreen() {
  if (!isFullscreen()) return;
  const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
  Promise.resolve(exit?.call(document)).catch(() => {});
}

/**
 * Settings: on = enter now and keep coming back to full screen after a tap;
 * off = leave and stop asking.
 * @param {boolean} on
 */
export function setAutoFullscreen(on) {
  auto = on;
  if (on) enterFullscreen();
  else exitFullscreen();
}

/** Touch devices: go full screen on the first tap (and after returning to the app). */
export function installAutoFullscreen() {
  if (!isTouchDevice() || !canFullscreen()) return;
  const onTap = () => {
    if (auto) enterFullscreen();
  };
  // pointerup/touchend count as a user gesture in Chrome and Safari.
  document.addEventListener('pointerup', onTap, { passive: true });
  document.addEventListener('touchend', onTap, { passive: true });
}
