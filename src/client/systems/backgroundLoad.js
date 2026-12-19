// Big, optional downloads (the Crab Emperor's entrance frames) happen in the background, in small
// batches, and never while an online room is in use: on a slow connection they would fill the
// line, so joining a room timed out ("seat reservation expired") and online play could lag.
// The start menu and solo runs allow them; the online lobby and online matches hold them.

let allowed = true;
const waiting = new Set();

/** @returns {boolean} true when a new background batch may start */
export function backgroundLoadAllowed() {
  return allowed;
}

/** Called by each scene as it opens: false for the online lobby and online matches. */
export function setBackgroundLoadAllowed(value) {
  allowed = Boolean(value);
  if (!allowed) return;
  const callbacks = [...waiting];
  waiting.clear();
  for (const fn of callbacks) fn();
}

/** Runs fn now if background loading is allowed, otherwise as soon as it is. */
export function whenBackgroundLoadAllowed(fn) {
  if (allowed) fn();
  else waiting.add(fn);
}
