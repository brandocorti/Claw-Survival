// "RECONNECTING…" over the game (or the lobby) while the connection is down and the SDK is
// trying to get it back. Plain HTML, styled in index.html like the rotate screen; it does
// not block the pause menu underneath, only shows what is happening.

let el = null;

function element() {
  if (el || typeof document === 'undefined') return el;
  el = document.createElement('div');
  el.id = 'reconnect-overlay';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<p class="reconnect-title">RECONNECTING…</p><p class="reconnect-text">Hold on, your game is paused</p>';
  document.body.appendChild(el);
  return el;
}

/** @param {boolean} show */
export function setReconnecting(show) {
  const node = show ? element() : el;
  node?.classList.toggle('show', Boolean(show));
}
