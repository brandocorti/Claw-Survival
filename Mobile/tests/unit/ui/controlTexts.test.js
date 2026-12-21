import { describe, it, expect } from 'vitest';
import {
  helpLines, hudHint, cardTitle, cardKeyLabel, targetTitle, targetLabel, backLabel,
  shopLeaveLabel, shopBuyLabel, vendorPrompt, tapHitsVendor, isTap,
} from '../../../src/client/ui/controlTexts.js';

/** Words a phone player has no use for: keys and the mouse. */
const KEY_WORDS = /\bWASD\b|\bSPACE\b|\bESC\b|CLICK|MOUSE|\bPRESS\b|ARROWS|\[[A-Z0-9]+\]|^E\b|\bE TALK\b|\b1 2 3\b|\b1-\d/;

const touchTexts = () => [
  ...helpLines(true), hudHint(true), cardTitle(true), cardKeyLabel(0, true), cardKeyLabel(2, true),
  targetTitle(3, true), targetLabel(1, 'ANA', 4, true), backLabel(true), shopLeaveLabel(true),
  shopBuyLabel(30, true), vendorPrompt(true),
];

describe('control texts on phones', () => {
  it('never mention a key or the mouse', () => {
    for (const text of touchTexts()) expect(text, text).not.toMatch(KEY_WORDS);
  });

  it('name the phone controls', () => {
    const help = helpLines(true).join('\n');
    expect(help).toContain('DRAG');
    expect(help).toContain('ROLL BUTTON');
    expect(help).toContain('TAP THE SALESMAN');
    expect(help).toContain('TAP A CARD');
    expect(help).toContain('PAUSE BUTTON');
    expect(hudHint(true)).toBe('DRAG TO MOVE   ROLL BUTTON TO DODGE');
    expect(cardTitle(true)).toBe('CHOOSE A CARD - TAP IT');
    expect(targetTitle(3, true)).toBe('CHOOSE A TARGET - TAP A NAME');
    expect(targetLabel(1, 'ANA', 4, true)).toBe('ANA (LV 4)');
    expect(backLabel(true)).toBe('BACK');
    expect(shopLeaveLabel(true)).toBe('LEAVE');
    expect(shopBuyLabel(30, true)).toBe('BUY FOR 30');
    expect(vendorPrompt(true)).toBe('TAP ME');
    expect(cardKeyLabel(0, true)).toBe('');
  });

  it('fit the 480 px screen (pixel font, at most 5 px per character, help column starts at x=140)', () => {
    for (const line of helpLines(true)) expect(140 + line.length * 5, line).toBeLessThanOrEqual(480);
    for (const text of [hudHint(true), cardTitle(true), targetTitle(5, true)]) expect(text.length * 5).toBeLessThanOrEqual(470);
  });
});

describe('control texts on desktop are unchanged', () => {
  it('keep the exact old wording', () => {
    expect(helpLines(false)).toEqual([
      'WASD OR ARROWS   MOVE',
      'SPACE            DODGE ROLL',
      'E                TALK TO THE SALESMAN',
      'MOUSE OR 1 2 3   PICK A CARD',
      'ESC              PAUSE',
      '',
      'YOUR SLINGSHOT FIRES BY ITSELF.',
      'SURVIVE 5 MINUTES, THEN BEAT THE FINAL BOSS.',
    ]);
    expect(hudHint(false)).toBe('WASD MOVE   SPACE ROLL   E TALK   ESC PAUSE');
    expect(cardTitle(false)).toBe('CHOOSE A CARD - CLICK IT OR PRESS ITS NUMBER');
    expect(cardKeyLabel(0, false)).toBe('[1]');
    expect(cardKeyLabel(2, false)).toBe('[3]');
    expect(targetTitle(3, false)).toBe('CHOOSE A TARGET - CLICK OR PRESS 1-3');
    expect(targetLabel(1, 'ANA', 4, false)).toBe('[2] ANA (LV 4)');
    expect(backLabel(false)).toBe('[ESC] BACK');
    expect(shopLeaveLabel(false)).toBe('[E] LEAVE');
    expect(shopBuyLabel(30, false)).toBe('[1] BUY FOR 30');
    expect(vendorPrompt(false)).toBe('E TALK');
  });
});

describe('tapping the salesman (phones)', () => {
  const at = { x: 200, y: 300 };
  const top = 270; // top of his hat
  it('hits his body, the coin over his hat and the TAP ME sign', () => {
    expect(tapHitsVendor(at, top, 200, 290)).toBe(true); // body
    expect(tapHitsVendor(at, top, 210, 262)).toBe(true); // coin
    expect(tapHitsVendor(at, top, 195, 240)).toBe(true); // sign
    expect(tapHitsVendor(at, top, 218, 312)).toBe(true); // rug edge
  });
  it('misses taps away from him', () => {
    expect(tapHitsVendor(at, top, 240, 290)).toBe(false);
    expect(tapHitsVendor(at, top, 200, 200)).toBe(false);
    expect(tapHitsVendor(at, top, 200, 330)).toBe(false);
  });
  it('counts only quick, short touches as taps, not drags', () => {
    expect(isTap(120, 2)).toBe(true);
    expect(isTap(350, 12)).toBe(true);
    expect(isTap(600, 2)).toBe(false);
    expect(isTap(120, 40)).toBe(false);
  });
});
