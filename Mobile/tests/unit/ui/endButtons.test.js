import { describe, it, expect } from 'vitest';
import { endButtonsFor, endButtonLabel, endHint } from '../../../src/client/ui/endButtons.js';

describe('endButtonsFor', () => {
  it.each([
    ['solo, still playing', { online: false, kind: null }, []],
    ['solo, washed out', { online: false, kind: 'dead' }, ['playAgain', 'menu']],
    ['solo, won', { online: false, kind: 'won' }, ['playAgain', 'menu']],
    ['online, still playing', { online: true, kind: null }, []],
    ['online, washed out', { online: true, kind: 'dead' }, ['menu']],
    ['online, boss beaten, waiting', { online: true, kind: 'won' }, ['menu']],
    ['online, match over', { online: true, kind: 'over' }, ['menu']],
    ['online, watching, 3 players left', { online: true, kind: null, spectating: true, watchCount: 3 }, ['prev', 'menu', 'next']],
    ['online, watching, 1 player left: no arrows', { online: true, kind: null, spectating: true, watchCount: 1 }, ['menu']],
    ['online, watching when the match ends: end screen wins', { online: true, kind: 'over', spectating: true, watchCount: 2 }, ['menu']],
  ])('%s', (_name, state, expected) => {
    expect(endButtonsFor(state)).toEqual(expected);
  });

  it('never offers PLAY AGAIN online (the match goes on without you)', () => {
    for (const kind of ['dead', 'won', 'over']) expect(endButtonsFor({ online: true, kind })).not.toContain('playAgain');
  });
});

describe('endButtonLabel', () => {
  it('shows the key on desktop and not on phones', () => {
    expect(endButtonLabel('playAgain', false)).toBe('[R] PLAY AGAIN');
    expect(endButtonLabel('playAgain', true)).toBe('PLAY AGAIN');
    expect(endButtonLabel('menu', true)).toBe('MENU');
    expect(endButtonLabel('prev', false)).toBe('[Q] <');
  });
});

describe('endHint', () => {
  it('never asks to press R', () => {
    for (const online of [true, false]) {
      for (const kind of ['dead', 'won', 'over']) {
        for (const othersToWatch of [true, false]) expect(endHint({ online, kind, othersToWatch })).not.toMatch(/PRESS|\bR\b/);
      }
    }
  });
  it('keeps the online messages', () => {
    expect(endHint({ online: true, kind: 'dead', othersToWatch: true })).toBe('SOON YOU WATCH THE OTHERS');
    expect(endHint({ online: true, kind: 'dead', othersToWatch: false })).toBe('THE OTHERS PLAY ON');
    expect(endHint({ online: true, kind: 'won' })).toBe('WAITING FOR THE OTHERS');
  });
});
