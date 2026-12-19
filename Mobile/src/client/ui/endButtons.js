// Which on-screen buttons the end and spectating screens show, and their labels.
// Pure (no Phaser), so every case is unit tested. The keys keep working on desktop
// (R play again, M menu, Q/E or arrows to switch the watched player); the buttons let a
// phone player, who has no keyboard, do the same.

/** @typedef {'playAgain'|'menu'|'prev'|'next'} EndButtonId */

/**
 * @param {{ online: boolean, kind: 'dead'|'won'|'over'|null, spectating?: boolean, watchCount?: number }} s
 *   kind: which end screen is up (null: none); spectating: online, watching another island;
 *   watchCount: how many players can be watched
 * @returns {EndButtonId[]}
 */
export function endButtonsFor({ online, kind, spectating = false, watchCount = 0 }) {
  if (online && spectating && kind !== 'over') return watchCount > 1 ? ['prev', 'menu', 'next'] : ['menu'];
  if (!kind) return [];
  return online ? ['menu'] : ['playAgain', 'menu'];
}

/**
 * Button text. Desktop also shows the key, as the shop does ("[E] LEAVE"); phones do not.
 * @param {EndButtonId} id
 * @param {boolean} touch
 */
export function endButtonLabel(id, touch) {
  const labels = {
    playAgain: ['PLAY AGAIN', '[R] PLAY AGAIN'],
    menu: ['MENU', '[M] MENU'],
    prev: ['<', '[Q] <'],
    next: ['>', '> [E]'],
  };
  return labels[id][touch ? 0 : 1];
}

/**
 * The line under the end-screen stats, without "PRESS R" (the buttons replace it).
 * @param {{ online: boolean, kind: 'dead'|'won'|'over', othersToWatch?: boolean }} s
 * @returns {string} empty when nothing needs saying
 */
export function endHint({ online, kind, othersToWatch = false }) {
  if (!online) return '';
  if (kind === 'dead') return othersToWatch ? 'SOON YOU WATCH THE OTHERS' : 'THE OTHERS PLAY ON';
  if (kind === 'won') return 'WAITING FOR THE OTHERS';
  return '';
}
