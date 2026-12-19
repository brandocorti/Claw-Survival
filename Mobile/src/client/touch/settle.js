// Rotating a phone: the browser's numbers settle late. iPhone Safari can report the OLD
// innerWidth / innerHeight during (and right after) orientationchange, and even fire 'resize'
// before the new size is there. Deciding once, on the first event, can leave the "rotate your
// phone" screen stuck over the game, or missing in portrait. So:
//   - portrait or not comes from the browser's own orientation flag when it has one
//     (matchMedia('(orientation: portrait)')), checked against the page's real size;
//   - after any rotation or resize the layout is checked again a few times until it settles.
// Pure (no DOM), so every rule is unit tested.

/** When to look again after a rotation / resize event (ms after it). */
export const SETTLE_DELAYS_MS = Object.freeze([0, 100, 300, 600, 1000, 2000]);

/**
 * Is the screen upright? Uses the orientation media query when the browser answers it, and the
 * size only as a fallback. A size that disagrees with the media query is a stale reading.
 * @param {{ mediaPortrait?: boolean | null, width: number, height: number }} s
 */
export function isPortrait({ mediaPortrait = null, width, height }) {
  if (typeof mediaPortrait === 'boolean') return mediaPortrait;
  return height > width;
}

/**
 * Sizes that cannot be the final layout (mid-rotation reads): zero, missing, or not finite.
 * @param {number} width
 * @param {number} height
 */
export function usableSize(width, height) {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
}

/**
 * Re-runs `fn` at each settle delay; a new call restarts the schedule (rotating twice quickly).
 * @param {(fn: () => void, ms: number) => any} setTimer - setTimeout (injectable for tests)
 * @param {(handle: any) => void} clearTimer - clearTimeout
 * @returns {(fn: () => void) => void}
 */
export function makeSettler(setTimer, clearTimer, delays = SETTLE_DELAYS_MS) {
  let handles = [];
  return (fn) => {
    for (const h of handles) clearTimer(h);
    handles = delays.map((ms) => setTimer(fn, ms));
  };
}
