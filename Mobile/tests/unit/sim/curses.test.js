// Milestone 6: Curses & Sabotage unit tests (all 9 curses, offering/targeting,
// queued delivery & compensation in match.js, and bot curse targeting).
import { describe, it, expect } from 'vitest';
import {
  TEST_CONFIG,
  OPEN_ROOM,
  BIG_ROOM,
  TICK,
  input,
  makeWorld,
  placeSturdyEnemy,
  run,
} from '../helpers/fixtures.js';
import { applyEffect } from '../../../src/shared/sim/systems/effects.js';
import { drawCards, updateCards } from '../../../src/shared/sim/systems/cards.js';
import { grantXp } from '../../../src/shared/sim/systems/xp.js';
import { damagePlayer } from '../../../src/shared/sim/systems/damage.js';
import { createGem } from '../../../src/shared/sim/entities/gem.js';
import { boxBlocked } from '../../../src/shared/sim/map.js';
import { stepWorld, drainEvents } from '../../../src/shared/sim/world.js';
import {
  createMatch,
  addMatchPlayer,
  startMatch,
  stepMatch,
  getMatchPlayer,
  drainMatchEvents,
} from '../../../src/shared/sim/match.js';
import { createBot, botInput } from '../../../src/shared/net/bot.js';
import { CURSE_IDS, EFFECT_TYPES } from '../../../src/shared/content/effects/index.js';

describe('curses: individual effects', () => {
  it('slow reduces moveSpeed and fireRate', () => {
    const { world, player } = makeWorld();
    const baseMove = player.stats.moveSpeed;
    const baseFire = player.stats.fireRate;
    const cfg = TEST_CONFIG.effects.slow;

    applyEffect(world, player, 'slow');
    expect(player.stats.moveSpeed).toBeCloseTo(baseMove * cfg.moveScale, 5);
    expect(player.stats.fireRate).toBeCloseTo(baseFire * cfg.fireRateScale, 5);

    const startX = player.x;
    run(world, 30, input({ moveX: 1, moveY: 0 }));
    expect(player.x - startX).toBeCloseTo(baseMove * cfg.moveScale * 30 * TICK, 2);
  });

  it('invertControls negates movement and dodge-roll direction', () => {
    const { world, player } = makeWorld({ arena: BIG_ROOM });
    applyEffect(world, player, 'invertControls');
    expect(player.stats.invertControls).toBe(true);

    const startX = player.x;
    const startY = player.y;
    run(world, 10, input({ moveX: 1, moveY: 0 }));
    expect(player.x).toBeLessThan(startX);

    const beforeRollY = player.y;
    run(world, 5, input({ moveX: 0, moveY: 1, roll: true }));
    expect(player.rolling).toBe(true);
    expect(player.rollDirY).toBeLessThan(0);
    expect(player.y).toBeLessThan(beforeRollY);
  });

  it('fogOfWar sets fogRadius and reduces autoAim range', () => {
    const { world, player } = makeWorld({ arena: BIG_ROOM });
    const cfg = TEST_CONFIG.effects.fogOfWar;
    const fullRange = TEST_CONFIG.autoAim.range;
    // Place enemy inside full autoAim range (120), outside fogOfWar range (120 * 0.75 = 90)
    const enemy = placeSturdyEnemy(world, 'dummy', player.x + fullRange * 0.85, player.y);

    run(world, 1);
    expect(player.targetId).toBe(enemy.id);

    applyEffect(world, player, 'fogOfWar');
    expect(player.stats.fogRadius).toBe(cfg.visionRadius);
    expect(player.stats.autoAimRangeScale).toBeCloseTo(cfg.aimRangeScale, 5);

    run(world, 1);
    expect(player.targetId).toBe(null);
  });

  it('drunkAim widens spreadBonus on fired bullets', () => {
    const { world, player } = makeWorld({ arena: BIG_ROOM });
    placeSturdyEnemy(world, 'dummy', player.x + 80, player.y);
    applyEffect(world, player, 'drunkAim');
    expect(player.stats.spreadBonus).toBeCloseTo(TEST_CONFIG.effects.drunkAim.spreadBonus, 5);

    const angles = [];
    for (let i = 0; i < 120; i++) {
      stepWorld(world, { p1: input() }, TICK);
      for (const b of world.bullets) {
        if (b.team === 'player' && !b._seen) {
          b._seen = true;
          angles.push(Math.atan2(b.vy, b.vx));
        }
      }
    }
    expect(angles.length).toBeGreaterThan(5);
    const maxAbsAngle = Math.max(...angles.map((a) => Math.abs(a)));
    // Base test weapon has spread: 0, so any spread > 0.05 comes from drunkAim
    expect(maxAbsAngle).toBeGreaterThan(0.05);
    expect(maxAbsAngle).toBeLessThanOrEqual(TEST_CONFIG.effects.drunkAim.spreadBonus + 1e-6);
  });

  it('inputDelay buffers movement and roll by delayTicks and clears cleanly on expiry', () => {
    const delayTicks = TEST_CONFIG.effects.inputDelay.delayTicks;
    const { world, player } = makeWorld({ arena: BIG_ROOM });
    applyEffect(world, player, 'inputDelay', { duration: (delayTicks + 4) * TICK });
    expect(player.stats.inputDelayTicks).toBe(delayTicks);

    const startX = player.x;
    // During the first delayTicks ticks, movement input is buffered, not applied yet
    run(world, delayTicks, input({ moveX: 1, moveY: 0 }));
    expect(player.x).toBe(startX);
    expect(player.inputQueue.length).toBe(delayTicks);

    // Tick delayTicks + 1 pops the first buffered moveX=1
    run(world, 1, input({ moveX: 0, moveY: 0 }));
    expect(player.x).toBeGreaterThan(startX);

    // Run until effect expires; inputQueue should clear cleanly
    run(world, 10, input({ moveX: 0, moveY: 0 }));
    expect(player.stats.inputDelayTicks).toBe(0);
    expect(player.inputQueue.length).toBe(0);
  });

  it('randomTeleport moves to walkable reachable tile, grants grace invulnerability, and emits playerTeleported', () => {
    const { world, player } = makeWorld({ arena: BIG_ROOM });
    const fromX = player.x;
    const fromY = player.y;

    applyEffect(world, player, 'randomTeleport');
    const events = drainEvents(world);
    const tp = events.find((e) => e.type === 'playerTeleported');

    expect(tp).toBeDefined();
    expect(tp.playerId).toBe(player.id);
    expect(tp.fromX).toBe(fromX);
    expect(tp.fromY).toBe(fromY);
    expect(tp.x).toBe(player.x);
    expect(tp.y).toBe(player.y);
    expect(player.x !== fromX || player.y !== fromY).toBe(true);
    expect(boxBlocked(world.map, player.x, player.y, TEST_CONFIG.player.radius, 'walk')).toBe(false);
    expect(world.flowField.stepsAt(player.x, player.y)).not.toBe(0xffff);
    expect(player.invulnerableTime).toBeGreaterThanOrEqual(TEST_CONFIG.effects.randomTeleport.graceSeconds);
  });

  it('extraEnemies spawns enemies around target and emits ambushSpawned', () => {
    const { world, player } = makeWorld({ arena: BIG_ROOM });
    expect(world.enemies.length).toBe(0);

    applyEffect(world, player, 'extraEnemies');
    const events = drainEvents(world);
    const ambush = events.find((e) => e.type === 'ambushSpawned');

    expect(ambush).toBeDefined();
    expect(ambush.playerId).toBe(player.id);
    expect(ambush.count).toBe(TEST_CONFIG.effects.extraEnemies.count);
    expect(world.enemies.length).toBe(TEST_CONFIG.effects.extraEnemies.count);
  });

  it('weaponJam drops shots when rng < jamChance and emits weaponJammed', () => {
    const config = {
      ...TEST_CONFIG,
      effects: {
        ...TEST_CONFIG.effects,
        weaponJam: { duration: 6, jamChance: 0.9 },
      },
    };
    const { world, player } = makeWorld({ arena: BIG_ROOM, config });
    placeSturdyEnemy(world, 'dummy', player.x + 60, player.y);
    applyEffect(world, player, 'weaponJam');

    // Run enough ticks for several fire attempts; with jamChance 0.9, at least one jams
    const events = [];
    for (let i = 0; i < 60; i++) {
      stepWorld(world, { p1: input() }, TICK);
      events.push(...drainEvents(world));
    }
    const jammed = events.filter((e) => e.type === 'weaponJammed');
    expect(jammed.length).toBeGreaterThan(0);
    expect(jammed[0].playerId).toBe(player.id);
  });

  it('seagullSteal steals nearest ground gem on tick interval, or XP fallback, and emits seagullStole', () => {
    const { world, player } = makeWorld({ arena: BIG_ROOM });
    const interval = TEST_CONFIG.effects.seagullSteal.stealInterval;
    // Place two gems far enough not to magnetize; one closer than the other
    const nearGem = createGem(world.nextId++, 5, player.x + 70, player.y, 0, 0);
    const farGem = createGem(world.nextId++, 20, player.x + 140, player.y, 0, 0);
    world.gems.push(farGem, nearGem);

    applyEffect(world, player, 'seagullSteal');
    const ticksPerInterval = Math.ceil(interval / TICK) + 1;
    run(world, ticksPerInterval);
    let events = drainEvents(world);
    let stole = events.filter((e) => e.type === 'seagullStole');

    expect(stole.length).toBe(1);
    expect(stole[0]).toMatchObject({ playerId: player.id, x: nearGem.x, y: nearGem.y, value: 5 });
    expect(world.gems).toEqual([farGem]);

    // Remove remaining gem and give player XP to test XP fallback
    world.gems.length = 0;
    player.xp = 3;
    run(world, ticksPerInterval);
    events = drainEvents(world);
    stole = events.filter((e) => e.type === 'seagullStole');

    expect(stole.length).toBe(1);
    expect(stole[0]).toMatchObject({ playerId: player.id, value: TEST_CONFIG.effects.seagullSteal.xpSteal });
    expect(player.xp).toBe(3 - TEST_CONFIG.effects.seagullSteal.xpSteal);
  });
});

describe('curses: level-up offering and targeting', () => {
  it('solo (cursesEnabled = false) never offers curses', () => {
    const { world, player } = makeWorld({ cards: true });
    world.cursesEnabled = false;
    expect(world.cursesEnabled).toBe(false);
    for (let i = 0; i < 20; i++) {
      const cards = drawCards(world, player, 3);
      for (const id of cards) {
        expect(EFFECT_TYPES[id]?.kind).not.toBe('debuff');
      }
    }
  });

  it('online (cursesEnabled = true) offers cursesPerOffer curses; requires valid rival targetId and emits curseSent without gainAbility', () => {
    const { world, player } = makeWorld({ cards: true });
    world.cursesEnabled = true;
    grantXp(world, player, 10);
    stepWorld(world, {}, TICK);

    expect(player.cardChoice).not.toBe(null);
    const curseIdx = player.cardChoice.findIndex((id) => EFFECT_TYPES[id]?.kind === 'debuff');
    expect(curseIdx).toBeGreaterThanOrEqual(0);
    const curseCount = player.cardChoice.filter((id) => EFFECT_TYPES[id]?.kind === 'debuff').length;
    expect(curseCount).toBe(TEST_CONFIG.curses.cardsPerOffer);

    // Picking without targetId or with self targetId is ignored
    updateCards(world, { p1: input({ pick: curseIdx, targetId: null }) });
    expect(player.cardChoice).not.toBe(null);
    updateCards(world, { p1: input({ pick: curseIdx, targetId: 'p1' }) });
    expect(player.cardChoice).not.toBe(null);

    // Picking with valid rival targetId emits curseSent and does not call gainAbility
    const chosenCurse = player.cardChoice[curseIdx];
    const abilitiesBefore = { ...player.abilities };
    updateCards(world, { p1: input({ pick: curseIdx, targetId: 'p2' }) });
    const events = drainEvents(world);

    expect(player.cardChoice).toBe(null);
    expect(player.abilities).toEqual(abilitiesBefore);
    expect(events).toContainEqual({
      type: 'curseSent',
      senderId: 'p1',
      targetId: 'p2',
      curseId: chosenCurse,
    });
  });
});

describe('curses: match delivery, compensation, and bot targeting', () => {
  it('queues curse while target island is paused and delivers after unpause, emitting curseReceived', () => {
    const match = createMatch({
      config: TEST_CONFIG,
      arena: BIG_ROOM,
      seed: 1,
      worldOptions: { spawning: false, cards: true },
    });
    addMatchPlayer(match, 'p1');
    addMatchPlayer(match, 'p2');
    startMatch(match);

    const p1Entry = match.players.find((e) => e.id === 'p1');
    const p2Entry = match.players.find((e) => e.id === 'p2');
    const p1 = getMatchPlayer(match, 'p1');
    const p2 = getMatchPlayer(match, 'p2');

    // Open card choice on p2 so p2's island is paused
    grantXp(p2Entry.world, p2, 10);
    stepMatch(match, { p1: input(), p2: input() });
    expect(p2Entry.world.paused).toBe(true);
    expect(p2.cardChoice).not.toBe(null);

    // Open card choice on p1 and send a curse to p2
    grantXp(p1Entry.world, p1, 10);
    stepMatch(match, { p1: input(), p2: input() });
    const curseIdx = p1.cardChoice.findIndex((id) => EFFECT_TYPES[id]?.kind === 'debuff');
    expect(curseIdx).toBeGreaterThanOrEqual(0);
    const curseId = p1.cardChoice[curseIdx];

    stepMatch(match, { p1: input({ pick: curseIdx, targetId: 'p2' }), p2: input() });
    // Curse should be queued in p2Entry.pendingCurses, not applied while p2 is paused
    expect(p2Entry.pendingCurses).toEqual([{ curseId, senderId: 'p1' }]);
    expect(p2.effects).toEqual([]);

    // Unpause p2 by picking an ability card (non-curse index)
    const abIdx = p2.cardChoice.findIndex((id) => EFFECT_TYPES[id]?.kind !== 'debuff');
    stepMatch(match, { p1: input(), p2: input({ pick: abIdx }) });
    // On the next tick, p2 is unpaused so pendingCurses delivers before stepWorld
    drainEvents(p2Entry.world);
    stepMatch(match, { p1: input(), p2: input() });
    const p2Events = drainEvents(p2Entry.world);

    expect(p2Entry.pendingCurses).toEqual([]);
    expect(p2Events).toContainEqual({
      type: 'curseReceived',
      playerId: 'p2',
      curseId,
      senderId: 'p1',
    });
  });

  it('credits living sender with bonusXp + freeCardPicks and emits curseKillCredited for active debuffs and grace-window deaths (including instant curses)', () => {
    const match = createMatch({
      config: TEST_CONFIG,
      arena: BIG_ROOM,
      seed: 2,
      worldOptions: { spawning: false, cards: false },
    });
    addMatchPlayer(match, 'p1');
    addMatchPlayer(match, 'p2');
    startMatch(match);

    const p1 = getMatchPlayer(match, 'p1');
    const p2Entry = match.players.find((e) => e.id === 'p2');
    const p2 = getMatchPlayer(match, 'p2');

    // Case 1: Instant curse (randomTeleport) -> kill within grace window
    p2Entry.pendingCurses.push({ curseId: 'randomTeleport', senderId: 'p1' });
    stepMatch(match, { p1: input(), p2: input() });
    drainMatchEvents(match);

    // Advance 1 second (well within compensationGraceSeconds = 5)
    for (let i = 0; i < 60; i++) stepMatch(match, { p1: input(), p2: input() });

    p2.invulnerableTime = 0;
    damagePlayer(p2Entry.world, p2, 999);
    stepMatch(match, { p1: input(), p2: input() });
    const matchEvents = drainMatchEvents(match);

    expect(matchEvents).toContainEqual({
      type: 'curseKillCredited',
      killerId: 'p1',
      victimId: 'p2',
      curseId: 'randomTeleport',
    });
    expect(p1.pendingLevelUps).toBeGreaterThanOrEqual(TEST_CONFIG.curses.compensation.freeCardPicks);
    // L1->L2 costs 5 XP, L2->L3 costs 8 XP, so level 3 + 2 xp = 15 total XP
    expect(p1.level).toBeGreaterThanOrEqual(3);
    expect(p1.xp + (p1.level >= 2 ? 5 : 0) + (p1.level >= 3 ? 8 : 0)).toBeGreaterThanOrEqual(
      TEST_CONFIG.curses.compensation.bonusXp,
    );
  });

  it('credits sender when victim dies after a timed debuff expires but still within compensationGraceSeconds', () => {
    const shortConfig = {
      ...TEST_CONFIG,
      curses: { ...TEST_CONFIG.curses, compensationGraceSeconds: 5 },
      effects: { ...TEST_CONFIG.effects, slow: { duration: 0.2, moveScale: 0.65, fireRateScale: 0.72 } },
    };
    const match = createMatch({
      config: shortConfig,
      arena: BIG_ROOM,
      seed: 3,
      worldOptions: { spawning: false, cards: false },
    });
    addMatchPlayer(match, 'p1');
    addMatchPlayer(match, 'p2');
    startMatch(match);

    const p1 = getMatchPlayer(match, 'p1');
    const p2Entry = match.players.find((e) => e.id === 'p2');
    const p2 = getMatchPlayer(match, 'p2');

    p2Entry.pendingCurses.push({ curseId: 'slow', senderId: 'p1' });
    stepMatch(match, { p1: input(), p2: input() });
    drainMatchEvents(match);

    // Wait 0.5s so 'slow' (0.2s) has expired, but we're still within 5s grace
    for (let i = 0; i < 30; i++) stepMatch(match, { p1: input(), p2: input() });
    expect(p2.effects.length).toBe(0);

    p2.invulnerableTime = 0;
    damagePlayer(p2Entry.world, p2, 999);
    stepMatch(match, { p1: input(), p2: input() });
    const matchEvents = drainMatchEvents(match);

    expect(matchEvents).toContainEqual({
      type: 'curseKillCredited',
      killerId: 'p1',
      victimId: 'p2',
      curseId: 'slow',
    });
    expect(p1.pendingLevelUps).toBeGreaterThanOrEqual(1);
  });

  it('botInput chooses a living rival targetId when picking a curse card', () => {
    const bot = createBot('bot-1', 42);
    const player = {
      id: 'bot-1',
      alive: true,
      cardChoice: [CURSE_IDS[0], CURSE_IDS[1], CURSE_IDS[2]],
    };
    // Step past pickDelayMax so bot makes a pick
    let picked = null;
    for (let i = 0; i < 60; i++) {
      const inp = botInput(bot, player, TEST_CONFIG, TICK, ['bot-1', 'p1', 'p2']);
      if (inp.pick !== null) {
        picked = inp;
        break;
      }
    }
    expect(picked).not.toBe(null);
    expect(['p1', 'p2']).toContain(picked.targetId);
  });
});
