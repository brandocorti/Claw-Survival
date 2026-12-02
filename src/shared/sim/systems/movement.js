// Player movement and dodge roll.
import { clampToUnit, EPSILON } from '../math.js';
import { moveBox } from '../map.js';

/**
 * Advances one player's movement by one tick.
 * Rolling: fixed direction and speed, invulnerable at the start, cooldown after.
 * @param {object} world - from createWorld()
 * @param {import('../entities/player.js').Player} player
 * @param {import('../../protocol.js').PlayerInput} input
 * @param {number} dt - seconds
 */
export function updatePlayerMovement(world, player, input, dt) {
  if (!player.alive) {
    player.moving = false;
    if (player.inputQueue?.length) player.inputQueue.length = 0;
    return;
  }
  const cfg = world.config.player;

  const delayTicks = player.stats?.inputDelayTicks ?? 0;
  let effectiveInput = input;
  if (delayTicks > 0) {
    if (!player.inputQueue) player.inputQueue = [];
    player.inputQueue.push({ moveX: input.moveX, moveY: input.moveY, roll: Boolean(input.roll) });
    if (player.inputQueue.length > delayTicks) {
      while (player.inputQueue.length > delayTicks + 1) player.inputQueue.shift();
      effectiveInput = player.inputQueue.shift();
    } else {
      effectiveInput = { moveX: 0, moveY: 0, roll: false };
    }
  } else if (player.inputQueue?.length > 0) {
    player.inputQueue.length = 0;
  }

  let moveX = effectiveInput.moveX;
  let moveY = effectiveInput.moveY;
  if (player.stats?.invertControls) {
    moveX = moveX ? -moveX : 0;
    moveY = moveY ? -moveY : 0;
  }
  const activeInput = { moveX, moveY, roll: Boolean(effectiveInput.roll) };

  player.rollCooldown = countDown(player.rollCooldown, dt);
  player.invulnerableTime = countDown(player.invulnerableTime, dt);

  if (player.rolling) {
    player.rollTime -= dt;
    if (player.rollTime <= EPSILON) {
      player.rolling = false;
      player.rollTime = 0;
      player.rollCooldown = cfg.roll.cooldown;
    }
  }

  if (!player.rolling && activeInput.roll && player.rollCooldown <= 0) {
    startRoll(world, player, activeInput);
  }

  let vx;
  let vy;
  if (player.rolling) {
    vx = player.rollDirX * cfg.roll.speed;
    vy = player.rollDirY * cfg.roll.speed;
  } else {
    const dir = clampToUnit(activeInput.moveX, activeInput.moveY);
    vx = dir.x * player.stats.moveSpeed;
    vy = dir.y * player.stats.moveSpeed;
    if (vx !== 0 || vy !== 0) player.moveAngle = Math.atan2(vy, vx);
  }

  const result = moveBox(world.map, player.x, player.y, cfg.radius, vx * dt, vy * dt);
  player.x = result.x;
  player.y = result.y;
  player.moving = !player.rolling && (vx !== 0 || vy !== 0);
}

/** Decreases a timer, snapping to exactly 0 when it is done. */
function countDown(timer, dt) {
  const t = timer - dt;
  return t <= EPSILON ? 0 : t;
}

/** Rolls toward the movement keys, or the way the player faces when standing still. */
function startRoll(world, player, input) {
  const cfg = world.config.player.roll;
  let dx = input.moveX;
  let dy = input.moveY;
  if (dx === 0 && dy === 0) {
    dx = Math.cos(player.aim);
    dy = Math.sin(player.aim);
  }
  const len = Math.hypot(dx, dy);
  player.rolling = true;
  player.rollTime = cfg.duration;
  player.rollDirX = dx / len;
  player.rollDirY = dy / len;
  player.invulnerableTime = Math.max(player.invulnerableTime, cfg.invulnerableTime);
  world.events.push({
    type: 'roll',
    playerId: player.id,
    x: player.x,
    y: player.y,
    dirX: player.rollDirX,
    dirY: player.rollDirY,
  });
}
