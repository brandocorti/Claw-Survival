import { describe, it, expect } from 'vitest';
import {
  createMatch, addMatchPlayer, startMatch, stepMatch, drainMatchEvents, getMatchPlayer,
} from '../../../src/shared/sim/match.js';
import { closeGulag, enterGulag, canEnterGulag } from '../../../src/shared/sim/systems/gulag.js';
import { damagePlayer } from '../../../src/shared/sim/systems/damage.js';
import { placeEnemy, TEST_CONFIG, OPEN_ROOM, TEST_ENEMY_TYPES, TICK, input } from '../helpers/fixtures.js';

function makeGulagMatch(ids = ['p1', 'p2'], gulagOverrides = {}) {
  const config = {
    ...TEST_CONFIG,
    gulag: {
      ...TEST_CONFIG.gulag,
      countdownSeconds: 0.1,
      soloSurvivalSeconds: 0.5,
      spawnInterval: 10,
      ...gulagOverrides,
    },
  };
  const match = createMatch({
    config,
    arena: OPEN_ROOM,
    seed: 1,
    worldOptions: { spawning: false, cards: false, enemyTypes: TEST_ENEMY_TYPES },
  });
  for (const id of ids) addMatchPlayer(match, id);
  startMatch(match);
  drainMatchEvents(match);
  return { match, config };
}

function killOnIsland(match, id) {
  const entry = match.players.find((p) => p.id === id);
  const player = entry.world.players[0];
  player.invulnerableTime = 0;
  damagePlayer(entry.world, player, 999);
}

describe('Gulag comeback system', () => {
  it('first-time island death sends player to Gulag in survival mode', () => {
    const { match } = makeGulagMatch(['p1', 'p2']);
    killOnIsland(match, 'p1');
    stepMatch(match, { p1: input(), p2: input() });

    const p1 = match.players[0];
    expect(p1.inGulag).toBe(true);
    expect(p1.gulagUsed).toBe(true);
    expect(p1.eliminated).toBe(false);
    expect(match.gulag.mode).toBe('survival');
    expect(match.gulag.entrants.map((e) => e.id)).toEqual(['p1']);
    expect(match.gulag.world).not.toBeNull();
    expect(match.phase).toBe('waves');

    const events = drainMatchEvents(match);
    expect(events).toContainEqual({ type: 'gulagStarted', mode: 'survival', playerIds: ['p1'] });
  });

  it('solo survival comeback returns player to their island with reduced health and grace invulnerability', () => {
    const { match, config } = makeGulagMatch(['p1', 'p2'], {
      countdownSeconds: 0.05,
      soloSurvivalSeconds: 0.2,
      returnHealthFraction: 0.5,
      returnGraceSeconds: 2,
    });
    killOnIsland(match, 'p1');
    stepMatch(match, { p1: input(), p2: input() });
    drainMatchEvents(match);

    // Step through countdown (0.05s) + survival (0.2s) + buffer
    const totalTicks = Math.ceil((0.05 + 0.25) / TICK);
    for (let i = 0; i < totalTicks; i++) {
      stepMatch(match, { p1: input(), p2: input() });
    }

    const p1 = match.players[0];
    const islandP1 = p1.world.players[0];
    expect(p1.inGulag).toBe(false);
    expect(p1.gulagUsed).toBe(true);
    expect(p1.eliminated).toBe(false);
    expect(islandP1.alive).toBe(true);
    expect(islandP1.health).toBe(Math.round(islandP1.maxHealth * config.gulag.returnHealthFraction));
    expect(islandP1.invulnerableTime).toBeGreaterThan(1.5);
    expect(match.gulag.world).toBeNull();

    const events = drainMatchEvents(match);
    expect(events).toContainEqual({ type: 'gulagWon', playerId: 'p1' });
  });

  it('dying in solo Gulag survival permanently eliminates the player', () => {
    const { match } = makeGulagMatch(['p1', 'p2'], { countdownSeconds: 0.05, soloSurvivalSeconds: 5 });
    killOnIsland(match, 'p1');
    stepMatch(match, { p1: input(), p2: input() });
    drainMatchEvents(match);

    // Advance past countdown so Gulag is active
    for (let i = 0; i < 6; i++) stepMatch(match, { p1: input(), p2: input() });

    const gulagP1 = getMatchPlayer(match, 'p1');
    gulagP1.invulnerableTime = 0;
    damagePlayer(match.gulag.world, gulagP1, 999);
    stepMatch(match, { p1: input(), p2: input() });

    const p1 = match.players[0];
    expect(p1.inGulag).toBe(false);
    expect(p1.eliminated).toBe(true);
    expect(match.gulag.world).toBeNull();

    const events = drainMatchEvents(match);
    expect(events).toContainEqual({ type: 'gulagLost', playerId: 'p1' });
  });

  it('upgrades survival to 1v1 duel when a second player enters, clearing enemies; winner returns and loser is eliminated', () => {
    const { match } = makeGulagMatch(['p1', 'p2', 'p3'], {
      countdownSeconds: 0.05,
      soloSurvivalSeconds: 5,
    });
    killOnIsland(match, 'p1');
    stepMatch(match, {});
    // Advance past countdown and place an enemy in the Gulag world
    for (let i = 0; i < 6; i++) stepMatch(match, {});
    placeEnemy(match.gulag.world, 'crab', match.gulag.world.map.spawn.x + 20, match.gulag.world.map.spawn.y);
    expect(match.gulag.world.enemies.length).toBeGreaterThan(0);
    drainMatchEvents(match);

    // Second player dies on island and enters Gulag
    killOnIsland(match, 'p2');
    stepMatch(match, {});

    expect(match.gulag.mode).toBe('duel');
    expect(match.gulag.world.enemies).toHaveLength(0);
    expect(match.gulag.entrants.map((e) => e.id)).toEqual(['p1', 'p2']);

    const startedEvents = drainMatchEvents(match);
    expect(startedEvents).toContainEqual({ type: 'gulagStarted', mode: 'duel', playerIds: ['p1', 'p2'] });

    // Advance past duel countdown, then kill p2 inside the Gulag duel
    for (let i = 0; i < 6; i++) stepMatch(match, {});
    const gulagP2 = getMatchPlayer(match, 'p2');
    gulagP2.invulnerableTime = 0;
    damagePlayer(match.gulag.world, gulagP2, 999);
    stepMatch(match, {});

    const [p1, p2] = match.players;
    expect(p1.inGulag).toBe(false);
    expect(p1.eliminated).toBe(false);
    expect(p1.world.players[0].alive).toBe(true);
    expect(p2.inGulag).toBe(false);
    expect(p2.eliminated).toBe(true);

    const endEvents = drainMatchEvents(match);
    expect(endEvents).toContainEqual({ type: 'gulagLost', playerId: 'p2' });
    expect(endEvents).toContainEqual({ type: 'gulagWon', playerId: 'p1' });
  });

  it('second island death does not re-enter Gulag and permanently eliminates the player', () => {
    const { match } = makeGulagMatch(['p1', 'p2'], {
      countdownSeconds: 0.05,
      soloSurvivalSeconds: 0.1,
    });
    killOnIsland(match, 'p1');
    stepMatch(match, {});

    // Survive Gulag and return to island
    const ticks = Math.ceil(0.25 / TICK);
    for (let i = 0; i < ticks; i++) stepMatch(match, {});
    const p1 = match.players[0];
    expect(p1.inGulag).toBe(false);
    expect(p1.gulagUsed).toBe(true);
    expect(canEnterGulag(match, p1)).toBe(false);

    // Die a second time on the island
    killOnIsland(match, 'p1');
    stepMatch(match, {});

    expect(p1.inGulag).toBe(false);
    expect(p1.eliminated).toBe(true);
    expect(match.gulag.world).toBeNull();
    // With p1 permanently eliminated and p2 still alive? No, p2 is alive, so match continues or if p2 dies:
    // Actually p2 is alive in waves, so match.phase is 'waves' until p2 finishes or dies.
    expect(match.phase).toBe('waves');
  });

  it('closeGulag closes the Gulag and eliminates active entrants and queued players', () => {
    const { match } = makeGulagMatch(['p1', 'p2', 'p3', 'p4'], {
      countdownSeconds: 1,
      soloSurvivalSeconds: 10,
    });
    const [p1, p2, p3] = match.players;
    enterGulag(match, p1);
    enterGulag(match, p2);
    const queuedResult = enterGulag(match, p3);
    expect(queuedResult).toBe('queued');
    expect(match.gulag.entrants).toHaveLength(2);
    expect(match.gulag.queue).toHaveLength(1);

    closeGulag(match);

    expect(match.gulag.closed).toBe(true);
    expect(match.gulag.world).toBeNull();
    expect(match.gulag.entrants).toHaveLength(0);
    expect(match.gulag.queue).toHaveLength(0);
    expect(p1.inGulag).toBe(false);
    expect(p1.eliminated).toBe(true);
    expect(p2.inGulag).toBe(false);
    expect(p2.eliminated).toBe(true);
    expect(p3.inGulag).toBe(false);
    expect(p3.eliminated).toBe(true);
    expect(canEnterGulag(match, match.players[3])).toBe(false);
  });
});
