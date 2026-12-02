// Level-up cards: offers a choice for each pending level-up and applies the pick.
// Online matches (world.cursesEnabled) also offer curses from CURSE_IDS.
import { gainAbility } from './abilities.js';
import { CURSE_IDS, EFFECT_TYPES } from '../../content/effects/index.js';

function getAvailableCurses(world) {
  if (!world.cursesEnabled) return [];
  const effects = world.effectTypes ?? EFFECT_TYPES;
  const base = CURSE_IDS.filter((id) => effects[id]?.kind === 'debuff' && world.config.effects?.[id]);
  for (const id of Object.keys(effects)) {
    if (effects[id]?.kind === 'debuff' && world.config.effects?.[id] && !base.includes(id)) {
      base.push(id);
    }
  }
  return base;
}

function isCurseCard(world, id) {
  return (world.effectTypes ?? EFFECT_TYPES)?.[id]?.kind === 'debuff';
}

/**
 * Draws up to `count` different cards (abilities, plus curses when world.cursesEnabled is true).
 * With `peek`, only tells whether any are left (no random numbers used).
 * @returns {string[]} ability and/or curse ids (empty when nothing is left)
 */
export function drawCards(world, player, count, { peek = false } = {}) {
  const abilityPool = Object.keys(world.abilityTypes).filter(
    (id) => (player.abilities[id] ?? 0) < world.config.abilities[id].maxLevel,
  );
  const cursePool = getAvailableCurses(world);
  const rawCurseTarget = cursePool.length > 0 ? Math.max(0, world.config.curses?.cardsPerOffer ?? 1) : 0;
  const curseCount = Math.min(count, rawCurseTarget, cursePool.length);

  if (peek) {
    const abCount = Math.min(abilityPool.length, count - curseCount);
    const curCount = curseCount > 0 ? Math.min(cursePool.length, count - abCount) : 0;
    return [...abilityPool.slice(0, abCount), ...cursePool.slice(0, curCount)];
  }

  const drawnAbilities = [];
  const abilityTarget = count - curseCount;
  while (drawnAbilities.length < abilityTarget && abilityPool.length > 0) {
    drawnAbilities.push(abilityPool.splice(world.rng.int(0, abilityPool.length - 1), 1)[0]);
  }

  const drawnCurses = [];
  if (rawCurseTarget > 0) {
    const remainingSlots = count - drawnAbilities.length;
    while (drawnCurses.length < remainingSlots && cursePool.length > 0) {
      drawnCurses.push(cursePool.splice(world.rng.int(0, cursePool.length - 1), 1)[0]);
    }
  }

  while (drawnAbilities.length + drawnCurses.length < count && abilityPool.length > 0) {
    drawnAbilities.push(abilityPool.splice(world.rng.int(0, abilityPool.length - 1), 1)[0]);
  }

  return [...drawnAbilities, ...drawnCurses];
}

/**
 * Applies picks and opens the next choice (the game is paused while one is open).
 * @param {object} world
 * @param {Record<string, import('../../protocol.js').PlayerInput>} inputs
 */
export function updateCards(world, inputs) {
  if (!world.cards || world.match.phase === 'won') return; // no more cards after winning
  for (const p of world.players) {
    if (!p.alive) {
      p.cardChoice = null;
      continue;
    }
    if (p.cardChoice) {
      const inp = inputs[p.id];
      applyPick(world, p, inp?.pick, inp?.targetId ?? null);
    }
    if (!p.cardChoice && !p.shopOpen && p.pendingLevelUps > 0) offer(world, p);
  }
}

/**
 * Applies a card pick (index or `{ index, targetId }`) for a player with an open choice.
 * @param {object} world
 * @param {import('../entities/player.js').Player} player
 * @param {number|{ index: number, targetId?: string|null }|null|undefined} pick
 * @param {string|null} [targetId]
 */
export function applyPick(world, player, pick, targetId = null) {
  const index = typeof pick === 'object' && pick !== null ? pick.index : pick;
  const resolvedTargetId =
    (typeof pick === 'object' && pick !== null ? pick.targetId : undefined) ?? targetId ?? null;
  const id = Number.isInteger(index) ? player.cardChoice[index] : undefined;
  if (id === undefined) return; // nothing picked yet, or not a card on offer

  if (isCurseCard(world, id)) {
    if (world.cursesEnabled) {
      if (typeof resolvedTargetId !== 'string' || resolvedTargetId.length === 0 || resolvedTargetId === player.id) {
        return; // wait until a valid rival target is chosen
      }
      player.cardChoice = null;
      player.pendingLevelUps--;
      world.events.push({ type: 'curseSent', senderId: player.id, targetId: resolvedTargetId, curseId: id });
      return;
    }
    // Last rival died while the choice was open: consume without sending or gaining an ability.
    player.cardChoice = null;
    player.pendingLevelUps--;
    return;
  }

  player.cardChoice = null;
  player.pendingLevelUps--;
  const level = gainAbility(world, player, id);
  world.events.push({ type: 'cardPicked', playerId: player.id, abilityId: id, level });
}

function offer(world, player) {
  const cards = drawCards(world, player, world.config.cards.choices);
  if (cards.length === 0) {
    player.pendingLevelUps = 0; // every ability is maxed: nothing left to choose
    return;
  }
  player.cardChoice = cards;
  player.cardOpenedAt = world.time;
  world.events.push({ type: 'cardsOffered', playerId: player.id, cards });
}
