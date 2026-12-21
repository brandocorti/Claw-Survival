// Every on-screen text that tells the player which control to use, in two versions: phones and
// tablets (touch: drag, the round ROLL button, taps) and desktop (keys and the mouse). Kept in one
// place so a phone never shows a key it does not have. Pure, for unit tests.

/** Start-menu help lines. The last two (no controls in them) are the same on both. */
const HELP_TAIL = ['', 'YOUR SLINGSHOT FIRES BY ITSELF.', 'SURVIVE 5 MINUTES, THEN BEAT THE FINAL BOSS.'];

/**
 * @param {boolean} touch
 * @returns {string[]}
 */
export function helpLines(touch) {
  const controls = touch
    ? [
      'DRAG ANYWHERE     MOVE',
      'ROLL BUTTON       DODGE ROLL',
      'TAP THE SALESMAN  SHOP',
      'TAP A CARD        PICK A CARD',
      'PAUSE BUTTON      PAUSE',
    ]
    : [
      'WASD OR ARROWS   MOVE',
      'SPACE            DODGE ROLL',
      'E                TALK TO THE SALESMAN',
      'MOUSE OR 1 2 3   PICK A CARD',
      'ESC              PAUSE',
    ];
  return [...controls, ...HELP_TAIL];
}

/** @param {boolean} touch @returns {string} the hint at the bottom of the screen when a run starts */
export function hudHint(touch) {
  return touch ? 'DRAG TO MOVE   ROLL BUTTON TO DODGE' : 'WASD MOVE   SPACE ROLL   E TALK   ESC PAUSE';
}

/** @param {boolean} touch @returns {string} the title line over the level-up cards */
export function cardTitle(touch) {
  return touch ? 'CHOOSE A CARD - TAP IT' : 'CHOOSE A CARD - CLICK IT OR PRESS ITS NUMBER';
}

/**
 * The number under each card ("[1]"); phones have no number keys, so nothing.
 * @param {number} index - 0-based
 * @param {boolean} touch
 */
export function cardKeyLabel(index, touch) {
  return touch ? '' : `[${index + 1}]`;
}

/**
 * @param {number} count - rivals to choose from
 * @param {boolean} touch
 */
export function targetTitle(count, touch) {
  return touch ? 'CHOOSE A TARGET - TAP A NAME' : `CHOOSE A TARGET - CLICK OR PRESS 1-${count}`;
}

/**
 * One row of the curse target list.
 * @param {number} index - 0-based
 * @param {string} name - already in pixel-font text
 * @param {number} level
 * @param {boolean} touch
 */
export function targetLabel(index, name, level, touch) {
  return `${touch ? '' : `[${index + 1}] `}${name} (LV ${level})`;
}

/** @param {boolean} touch */
export function backLabel(touch) {
  return touch ? 'BACK' : '[ESC] BACK';
}

/** @param {boolean} touch */
export function shopLeaveLabel(touch) {
  return touch ? 'LEAVE' : '[E] LEAVE';
}

/** @param {number} price @param {boolean} touch */
export function shopBuyLabel(price, touch) {
  return touch ? `BUY FOR ${price}` : `[1] BUY FOR ${price}`;
}

/** @param {boolean} touch @returns {string} over the salesman's head when you are close */
export function vendorPrompt(touch) {
  return touch ? 'TAP ME' : 'E TALK';
}

/**
 * Phones: did a tap land on the salesman (his body, the coin over his hat or the "TAP ME" sign)?
 * Generous, because a finger is much bigger than the 480x270 picture's pixels.
 * @param {{ x: number, y: number }} at - his feet, world pixels
 * @param {number} top - top of his hat, world pixels
 * @param {number} x - tap, world pixels
 * @param {number} y
 */
export function tapHitsVendor(at, top, x, y) {
  return Math.abs(x - at.x) <= 22 && y >= top - 34 && y <= at.y + 16;
}

/** A finger counts as a tap (not a drag) when it lifts quickly without moving far. */
export const TAP = Object.freeze({ maxMs: 350, maxMove: 12 });

/**
 * @param {number} durationMs
 * @param {number} distance - screen pixels the finger moved
 */
export function isTap(durationMs, distance) {
  return durationMs <= TAP.maxMs && distance <= TAP.maxMove;
}
