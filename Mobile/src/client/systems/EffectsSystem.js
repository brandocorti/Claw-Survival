// Turns simulation events into particles, flashes, shockwaves and screen shake.
// Visual only: nothing here changes the game state.
import { DEPTH } from './depth.js';
import { PALETTE as P, hexToInt } from '../art/palette.js';
import { HIT_TEXT_KEY } from '../art/hitText.js';

/** Debris colors per enemy type, for death bursts. */
const DEBRIS = {
  crab: ['#e2553a', '#ff9b70', '#ffffff'],
  coconut: ['#7a4a26', '#a06a3c', '#f2ead8'],
  skeleton: ['#f2ead8', '#c9bfa8', '#2b2420'],
  tiki: ['#b0703a', '#5a9a48', '#ffcf3a'],
  crabKing: ['#e2553a', '#f0c040', '#ffffff'],
  crabEmperor: ['#2f4a5e', '#f0c040', '#ffb52e'],
};

export class EffectsSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} options
   * @param {number} options.shotHeight - player bullets fly this many pixels above the ground
   * @param {string} options.localPlayerId
   * @param {(ms: number, intensity: number) => void} options.shake
   * @param {object} options.hitText - CONFIG.display.hitText (timings and offsets of the "HIT!" pop-up)
   */
  constructor(scene, { shotHeight, localPlayerId, shake, hitText }) {
    this.scene = scene;
    this.hitTextConfig = hitText;
    this.shotHeight = shotHeight;
    this.localPlayerId = localPlayerId;
    this.shake = shake;
    const ints = (colors) => colors.map(hexToInt);

    const burst = (tints, extra = {}) => scene.add.particles(0, 0, 'px', {
      speed: { min: 30, max: 90 },
      lifespan: { min: 150, max: 320 },
      scale: { start: 1, end: 0 },
      tint: ints(tints),
      emitting: false,
      ...extra,
    }).setDepth(DEPTH.FX);

    this.sparks = burst([P.shotCore, P.shotRim]);
    this.redSparks = burst([P.enemyShot, P.white]);
    this.healSparks = burst(['#5dff8a', P.white]);
    this.shieldSparks = burst([P.xpBar, P.white]);
    this.curseSparks = burst([P.curse, '#5e1da6', P.white]);
    this.lavaSparks = burst(['#fff7c2', '#ff8a2a', '#ff3d4a', '#3a2824'], { speed: { min: 40, max: 120 }, lifespan: { min: 220, max: 460 }, gravityY: 180 });
    this.fire = burst([P.explosion, P.shotRim, P.shotCore], { speed: { min: 40, max: 140 }, lifespan: { min: 200, max: 450 } });
    this.debris = Object.fromEntries(
      Object.entries(DEBRIS).map(([type, colors]) => [
        type,
        burst(colors, { speed: { min: 20, max: 80 }, lifespan: { min: 250, max: 500 }, gravityY: 120 }),
      ]),
    );
    this.rubble = burst([P.rockLight, P.rock, P.rockDeep], { lifespan: { min: 250, max: 550 }, gravityY: 120 });
    this.dust = scene.add.particles(0, 0, 'px', {
      speed: { min: 8, max: 35 },
      lifespan: { min: 200, max: 420 },
      scale: { start: 1, end: 0.5 },
      alpha: { start: 0.9, end: 0 },
      tint: ints([P.sandLight, P.sandDark]),
      gravityY: -12,
      emitting: false,
    }).setDepth(DEPTH.GROUND_FX);

    this.flashes = [];
    this.rings = [];
    this.hitTexts = [];
  }

  /** @param {import('../../shared/protocol.js').SimEvent[]} events */
  handle(events) {
    for (const e of events) {
      switch (e.type) {
        case 'shot':
          this.flash(e.x, e.y - this.shotHeight, 0xffffff);
          break;
        case 'enemyShot':
          this.flash(e.x, e.y - 8, hexToInt(P.enemyShot));
          break;
        case 'bulletHit':
          (e.team === 'enemy' ? this.redSparks : this.sparks).explode(5, e.x, e.y - this.shotHeight);
          this.dust.explode(2, e.x, e.y);
          break;
        case 'bulletExpired':
          this.dust.explode(2, e.x, e.y);
          break;
        case 'roll':
          this.dust.explode(7, e.x, e.y + 3);
          break;
        case 'rockCrushed':
          this.rubble.explode(12, e.x, e.y);
          this.shake(120, 0.004);
          break;
        case 'enemyDespawned':
        case 'enemySpawning':
          this.dust.explode(4, e.x, e.y);
          break;
        case 'enemyHit':
          this.sparks.explode(2, e.x, e.y - 6);
          break;
        case 'enemyDied':
          (this.debris[e.enemyType] ?? this.debris.crab).explode(e.boss ? 40 : 8, e.x, e.y - 6);
          this.dust.explode(e.boss ? 20 : 4, e.x, e.y);
          if (e.boss) this.shake(400, 0.012);
          break;
        case 'explosion':
          this.fire.explode(16, e.x, e.y - 4);
          this.shockwave(e.x, e.y - 2, e.radius);
          this.shake(140, 0.006);
          break;
        case 'pickupCollected':
          (e.kind === 'heart' ? this.redSparks : this.sparks).explode(6, e.x, e.y - 10);
          break;
        case 'rollBought':
          this.shake(80, 0.003);
          break;
        case 'playerHit':
          if (e.playerId === this.localPlayerId) this.shake(160, 0.008);
          this.redSparks.explode(8, e.x, e.y - 8);
          this.hitText(e.x, e.y);
          break;
        case 'playerDied':
          if (e.playerId === this.localPlayerId) this.shake(350, 0.014);
          this.redSparks.explode(20, e.x, e.y - 8);
          break;
        case 'bossSpawned':
          this.shake(500, 0.006);
          break;
        case 'buffPickupCollected':
          this.sparks.explode(10, e.x, e.y - 4);
          break;
        case 'totalShieldBlocked':
          this.shieldSparks.explode(8, e.x, e.y - 8);
          break;
        case 'shieldBlocked':
          this.shieldSparks.explode(5, e.x, e.y - 6);
          break;
        case 'shieldReflected':
          this.shieldSparks.explode(10, e.x, e.y - 6);
          break;
        case 'thornsHit':
          this.redSparks.explode(6, e.x, e.y - 6);
          break;
        case 'lifestealHeal':
          this.healSparks.explode(8, e.x, e.y - 8);
          break;
        case 'bombLaunched':
          this.dust.explode(5, e.x, e.y);
          break;
        case 'volcanoStarted':
          this.shake(260, 0.005);
          break;
        case 'volcanoRockImpact':
          this.lavaSparks.explode(14, e.x, e.y - 4);
          this.rubble.explode(10, e.x, e.y);
          this.shockwave(e.x, e.y, e.radius, P.enemyShot);
          this.shake(110, 0.004);
          break;
        case 'weaponJammed':
          this.weaponJamSpark(e.x, e.y - this.shotHeight);
          this.curseSparks.explode(4, e.x, e.y - this.shotHeight);
          break;
        case 'playerTeleported':
          this.teleportRift(e.fromX, e.fromY, e.x, e.y);
          this.curseSparks.explode(10, e.fromX, e.fromY - 6);
          this.curseSparks.explode(10, e.x, e.y - 6);
          break;
        case 'seagullStole':
          this.seagullSwoop(e.x, e.y);
          this.curseSparks.explode(5, e.x, e.y - 4);
          break;
        default:
          break;
      }
    }
  }

  flash(x, y, tint) {
    const img = this.flashes.pop() ?? this.scene.add.image(0, 0, 'muzzle').setDepth(DEPTH.FX);
    img.setPosition(Math.round(x), Math.round(y)).setTint(tint).setVisible(true);
    this.scene.time.delayedCall(50, () => {
      img.setVisible(false);
      this.flashes.push(img);
    });
  }

  /**
   * Comic "HIT!" next to a player who took damage: pops in with a tilt,
   * holds for a moment, then floats up and fades.
   * @param {number} x - player's feet
   * @param {number} y
   */
  hitText(x, y) {
    const c = this.hitTextConfig;
    if (!c) return;
    const img = this.hitTexts.pop() ?? this.scene.add.image(0, 0, HIT_TEXT_KEY).setOrigin(0, 1).setDepth(DEPTH.FX + 1);
    const tilt = (Math.random() * 2 - 1) * c.maxTiltDegrees;
    const top = Math.round(y - c.offsetY);
    img.setPosition(Math.round(x + c.offsetX), top).setAngle(tilt).setScale(0.3).setAlpha(1).setVisible(true);
    this.scene.tweens.killTweensOf(img);
    this.scene.tweens.chain({
      targets: img,
      tweens: [
        { scale: 1, duration: c.popSeconds * 1000, ease: 'Back.Out' },
        { y: top - c.rise, alpha: 0, delay: c.holdSeconds * 1000, duration: c.fadeSeconds * 1000, ease: 'Quad.In' },
      ],
      onComplete: () => {
        img.setVisible(false);
        this.hitTexts.push(img);
      },
    });
  }

  /** Expanding ring that shows exactly how far an explosion reaches. */
  shockwave(x, y, radius, color = P.explosion) {
    const ring = this.rings.pop() ?? this.scene.add.image(0, 0, 'ring').setDepth(DEPTH.FX);
    ring.setPosition(Math.round(x), Math.round(y)).setVisible(true).setAlpha(1).setScale(0.2)
      .setTint(hexToInt(color));
    this.scene.tweens.add({
      targets: ring,
      scale: radius / 16,
      alpha: 0,
      duration: 260,
      ease: 'Quad.Out',
      onComplete: () => {
        ring.setVisible(false);
        this.rings.push(ring);
      },
    });
  }

  /** Animated 3-frame purple fizzle spark at the weapon when a shot jams. */
  weaponJamSpark(x, y) {
    const img = this.scene.add.sprite(Math.round(x), Math.round(y), 'jamSpark', '0').setDepth(DEPTH.FX + 1);
    this.scene.time.delayedCall(70, () => img.scene && img.setFrame('1'));
    this.scene.time.delayedCall(140, () => img.scene && img.setFrame('2'));
    this.scene.tweens.add({
      targets: img,
      alpha: 0,
      scale: 1.35,
      duration: 230,
      ease: 'Quad.Out',
      onComplete: () => img.destroy(),
    });
  }

  /** Purple arcane departure/arrival rift rings and jagged connecting bolt on randomTeleport. */
  teleportRift(fromX, fromY, toX, toY) {
    const outRing = this.rings.pop() ?? this.scene.add.image(0, 0, 'ring').setDepth(DEPTH.FX + 1);
    outRing.setPosition(Math.round(fromX), Math.round(fromY) - 4).setVisible(true).setAlpha(0.95).setScale(1.0).setTint(hexToInt(P.curse));
    this.scene.tweens.add({
      targets: outRing,
      scale: 0.15,
      alpha: 0,
      duration: 240,
      ease: 'Quad.In',
      onComplete: () => {
        outRing.setVisible(false);
        this.rings.push(outRing);
      },
    });

    const inRing = this.rings.pop() ?? this.scene.add.image(0, 0, 'ring').setDepth(DEPTH.FX + 1);
    inRing.setPosition(Math.round(toX), Math.round(toY) - 4).setVisible(true).setAlpha(1).setScale(0.2).setTint(0xe6c2ff);
    this.scene.tweens.add({
      targets: inRing,
      scale: 1.3,
      alpha: 0,
      duration: 280,
      ease: 'Quad.Out',
      onComplete: () => {
        inRing.setVisible(false);
        this.rings.push(inRing);
      },
    });

    const bolt = this.scene.add.graphics().setDepth(DEPTH.FX + 1);
    bolt.lineStyle(1.5, hexToInt(P.curse), 0.9);
    const steps = 6;
    bolt.beginPath();
    bolt.moveTo(Math.round(fromX), Math.round(fromY) - 6);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const jx = (i % 2 === 0 ? 1 : -1) * 6;
      const jy = (i % 2 === 0 ? -1 : 1) * 4;
      bolt.lineTo(Math.round(fromX + (toX - fromX) * t + jx), Math.round(fromY + (toY - fromY) * t - 6 + jy));
    }
    bolt.lineTo(Math.round(toX), Math.round(toY) - 6);
    bolt.strokePath();
    this.scene.tweens.add({
      targets: bolt,
      alpha: 0,
      duration: 220,
      onComplete: () => bolt.destroy(),
    });
  }

  /** Swooping 3-frame wing-flapping purple seagull across the cursed player when stealing XP. */
  seagullSwoop(x, y) {
    const baseY = Math.round(y - 8);
    const gull = this.scene.add.sprite(Math.round(x - 24), baseY - 14, 'seagull', '0').setDepth(DEPTH.FX + 1);
    const flap = this.scene.time.addEvent({
      delay: 75,
      repeat: 5,
      callback: () => {
        if (gull.scene) gull.setFrame(String((Number(gull.frame.name) + 1) % 3));
      },
    });
    this.scene.tweens.chain({
      targets: gull,
      tweens: [
        { x: Math.round(x), y: baseY, duration: 180, ease: 'Quad.In' },
        { x: Math.round(x + 26), y: baseY - 15, alpha: 0, duration: 240, ease: 'Quad.Out' },
      ],
      onComplete: () => {
        flap.remove(false);
        gull.destroy();
      },
    });
  }
}
