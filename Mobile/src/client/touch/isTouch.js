// Is this a phone or tablet? A coarse pointer (a finger) is the main signal; laptops with a
// touch screen still report a fine pointer (the mouse or trackpad), so they stay "desktop".

/** @returns {boolean} */
export function isTouchDevice() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: coarse)').matches;
}
