// Shapes of the data exchanged between the input layer and the simulation.
// In milestone 5 these same objects travel over the network to the server.

/**
 * Survivors-style controls: the client only sends movement and the roll button.
 * Aiming and shooting are decided by the simulation (auto-aim).
 * @typedef {object} PlayerInput
 * @property {number} moveX - -1..1 (A/D)
 * @property {number} moveY - -1..1 (W/S), +1 is down the screen
 * @property {boolean} roll - roll pressed since the last tick (edge, not held)
 * @property {boolean} [interact] - E pressed since the last tick
 * @property {'buy'|'close'|null} [shop] - choice in the salesman's panel
 * @property {number|{ index: number, targetId?: string|null }|null} [pick] - index (or pick payload) of the level-up card chosen, or null
 * @property {string|null} [targetId] - rival player id when picking a curse card
 */

/** @returns {PlayerInput} an input with nothing pressed */
export function createEmptyInput() {
  return { moveX: 0, moveY: 0, roll: false, pick: null, targetId: null, interact: false, shop: null };
}

/**
 * Simulation events, emitted each tick for visuals and sound (never for game rules).
 * @typedef {{ type: 'shot', playerId: string, x: number, y: number, angle: number }
 *   | { type: 'bulletHit', x: number, y: number, team: string }
 *   | { type: 'bulletExpired', x: number, y: number, team: string }
 *   | { type: 'roll', playerId: string, x: number, y: number, dirX: number, dirY: number }
 *   | { type: 'enemySpawning', id: number, enemyType: string, x: number, y: number }
 *   | { type: 'enemyHit', id: number, x: number, y: number }
 *   | { type: 'enemyDied', id: number, enemyType: string, x: number, y: number, boss: boolean }
 *   | { type: 'enemyShot', id: number, x: number, y: number }
 *   | { type: 'explosion', x: number, y: number, radius: number }
 *   | { type: 'playerHit', playerId: string, x: number, y: number, health: number }
 *   | { type: 'playerDied', playerId: string, x: number, y: number }
 *   | { type: 'gemCollected', playerId: string, value: number }
 *   | { type: 'levelUp', playerId: string, level: number }
 *   | { type: 'pickupCollected', playerId: string, kind: 'coin'|'heart', x: number, y: number }
 *   | { type: 'rollBought', playerId: string, abilityId: string, level: number }
 *   | { type: 'cardsOffered', playerId: string, cards: string[] }
 *   | { type: 'cardPicked', playerId: string, abilityId: string, level: number }
 *   | { type: 'roundStarted', round: number }
 *   | { type: 'rockCrushed', tx: number, ty: number, x: number, y: number }
 *   | { type: 'enemyDespawned', x: number, y: number }
 *   | { type: 'finalBossIntro' }
 *   | { type: 'matchWon' }
 *   | { type: 'wavesOver' }
 *   | { type: 'bossSpawned', id: number, enemyType: string }
 *   | { type: 'effectApplied', playerId: string, effectId: string, kind: 'buff'|'debuff', duration: number, sourceId: string|null }
 *   | { type: 'effectExpired', playerId: string, effectId: string, kind: 'buff'|'debuff' }
 *   | { type: 'buffPickupSpawned', id: number, effectId: string, x: number, y: number }
 *   | { type: 'buffPickupCollected', id: number, playerId: string, effectId: string, x: number, y: number }
 *   | { type: 'totalShieldBlocked', playerId: string, x: number, y: number, source: any }
 *   | { type: 'shieldBlocked', playerId: string, x: number, y: number }
 *   | { type: 'shieldReflected', playerId: string, x: number, y: number }
 *   | { type: 'thornsHit', playerId: string, enemyId: number|null, targetPlayerId?: string, x: number, y: number, damage: number }
 *   | { type: 'lifestealHeal', playerId: string, x: number, y: number, health: number }
 *   | { type: 'bombLaunched', playerId: string, x: number, y: number, targetX: number, targetY: number }
 *   | { type: 'volcanoStarted', count: number }
 *   | { type: 'volcanoRockWarning', id: number, x: number, y: number, radius: number, duration: number }
 *   | { type: 'volcanoRockImpact', id: number, x: number, y: number, radius: number }
 *   | { type: 'curseSent', senderId: string, targetId: string, curseId: string }
 *   | { type: 'curseReceived', playerId: string, curseId: string, senderId: string }
 *   | { type: 'curseKillCredited', killerId: string, victimId: string, curseId: string|null }
 *   | { type: 'playerTeleported', playerId: string, fromX: number, fromY: number, x: number, y: number }
 *   | { type: 'ambushSpawned', playerId: string, count: number }
 *   | { type: 'weaponJammed', playerId: string, x: number, y: number }
 *   | { type: 'seagullStole', playerId: string, x: number, y: number, value: number }
 *   | { type: 'matchStarted' }
 *   | { type: 'matchOver', winnerId: string|null }
 *   | { type: 'gulagStarted', mode: 'survival'|'duel', playerIds: string[] }
 *   | { type: 'gulagWon', playerId: string }
 *   | { type: 'gulagLost', playerId: string }
 *   | { type: 'pvpStarted', playerIds: string[] }} SimEvent
 */
