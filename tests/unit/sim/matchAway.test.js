// Online reconnection: a player who lost the connection is "away" for a grace period.
// Their own island is frozen (they cannot die while gone) and curses sent to them wait.
import { describe, it, expect } from 'vitest';
import {
  createMatch, addMatchPlayer, removeMatchPlayer, startMatch, stepMatch, getMatchPlayer, setMatchPlayerAway,
} from '../../../src/shared/sim/match.js';
import { damagePlayer } from '../../../src/shared/sim/systems/damage.js';
import { BIG_ROOM, TEST_CONFIG, TEST_ENEMY_TYPES, TICK } from '../helpers/fixtures.js';

const PICK_FIRST = Object.freeze({ moveX: 0, moveY: 0, roll: false, pick: 0 });

function makeMatch(n = 2) {
  const match = createMatch({ config: TEST_CONFIG, arena: BIG_ROOM, seed: 1, worldOptions: { spawning: true, enemyTypes: TEST_ENEMY_TYPES } });
  for (let i = 1; i <= n; i++) addMatchPlayer(match, `p${i}`);
  startMatch(match);
  for (const e of match.players) getMatchPlayer(match, e.id).pveImmune = true;
  return match;
}
const run = (match, ticks) => {
  const inputs = Object.fromEntries(match.players.map((e) => [e.id, PICK_FIRST]));
  for (let i = 0; i < ticks; i++) stepMatch(match, inputs, TICK);
};
const island = (match, id) => match.players.find((e) => e.id === id);
const eliminate = (match, id) => {
  island(match, id).gulagUsed = true;
  const p = getMatchPlayer(match, id);
  p.pveImmune = false;
  p.invulnerableTime = 0;
  damagePlayer(island(match, id).world, p, 999);
};

describe('online match: a player who is away (reconnecting)', () => {
  it('starts not away', () => {
    expect(makeMatch().players.every((e) => e.away === false)).toBe(true);
  });

  it("freezes only the away player's island; the others keep going", () => {
    const match = makeMatch();
    run(match, 30);
    setMatchPlayerAway(match, 'p2', true);
    const t1 = island(match, 'p1').world.time;
    const t2 = island(match, 'p2').world.time;
    run(match, 60);
    expect(island(match, 'p1').world.time).toBeGreaterThan(t1 + 0.5);
    expect(island(match, 'p2').world.time).toBe(t2);
  });

  it('carries on from where it stopped once the player is back', () => {
    const match = makeMatch();
    run(match, 30);
    setMatchPlayerAway(match, 'p2', true);
    const t2 = island(match, 'p2').world.time;
    run(match, 60);
    setMatchPlayerAway(match, 'p2', false);
    run(match, 30);
    expect(island(match, 'p2').world.time).toBeCloseTo(t2 + 30 * TICK, 6);
  });

  it('keeps curses sent to an away player waiting, and delivers them on return', () => {
    const match = makeMatch();
    run(match, 5);
    setMatchPlayerAway(match, 'p2', true);
    island(match, 'p2').pendingCurses.push({ curseId: 'slow', senderId: 'p1' });
    run(match, 30);
    expect(island(match, 'p2').pendingCurses).toHaveLength(1);
    expect(getMatchPlayer(match, 'p2').effects.some((e) => e.id === 'slow')).toBe(false);
    setMatchPlayerAway(match, 'p2', false);
    run(match, 2);
    expect(island(match, 'p2').pendingCurses).toHaveLength(0);
    expect(getMatchPlayer(match, 'p2').effects.some((e) => e.id === 'slow')).toBe(true);
  });

  it('does not end the match while someone is still away; ends it once they really leave', () => {
    const match = makeMatch();
    run(match, 5);
    setMatchPlayerAway(match, 'p2', true);
    eliminate(match, 'p1');
    run(match, 30);
    expect(match.phase).toBe('waves');
    removeMatchPlayer(match, 'p2'); // grace period over: counts as leaving
    run(match, 2);
    expect(match.phase).toBe('over');
  });

  it('ignores unknown players', () => {
    const match = makeMatch();
    expect(() => setMatchPlayerAway(match, 'nobody', true)).not.toThrow();
  });
});
