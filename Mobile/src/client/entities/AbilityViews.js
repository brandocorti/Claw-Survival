// Draws ability effects: orbiting coconuts, burning ground, orbiting shields
// (with reflected shell glow & parry flash), bombs (with fuse spark trail),
// and volcano hazards (expanding ground danger telegraph + falling lava rock).
import { DEPTH } from '../systems/depth.js';
import { GFX } from '../gfx/flags.js';
import { addGlow } from '../gfx/lighting.js';
import { orbitPositions } from '../../shared/content/abilities/orbitCoconuts.js';
import { shieldPositions } from '../../shared/content/abilities/orbitShield.js';
import { PALETTE as P, hexToInt } from '../art/palette.js';

export class AbilityViews {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} config
   */
  constructor(scene, config) {
    this.scene = scene;
    this.config = config;
    this.coconuts = [];
    this.fires = [];
    this.shields = [];
    this.bombs = [];
    this.hazards = [];
    this.parryRings = [];
    this.shieldFlashUntil = 0;
  }

  /** Visual reactions to shield block/reflect events. */
  handle(events) {
    for (const e of events) {
      if (e.type !== 'shieldBlocked' && e.type !== 'shieldReflected') continue;
      this.shieldFlashUntil = this.scene.time.now + 130;
      const ring = this.parryRings.pop() ?? this.scene.add.image(0, 0, 'ring').setDepth(DEPTH.FX + 1);
      ring.setPosition(Math.round(e.x), Math.round(e.y))
        .setVisible(true)
        .setAlpha(0.95)
        .setScale(e.type === 'shieldReflected' ? 0.3 : 0.2)
        .setTint(e.type === 'shieldReflected' ? 0xaef6ff : hexToInt(P.xpBar));
      this.scene.tweens.killTweensOf(ring);
      this.scene.tweens.add({
        targets: ring,
        scale: e.type === 'shieldReflected' ? 1.1 : 0.75,
        alpha: 0,
        duration: 200,
        ease: 'Quad.Out',
        onComplete: () => {
          ring.setVisible(false);
          this.parryRings.push(ring);
        },
      });
    }
  }

  /**
   * @param {object} world
   * @param {number} alpha - interpolation between ticks
   * @param {number} time - interpolated world time
   */
  sync(world, alpha, time) {
    const cfg = this.config.abilities.orbitCoconuts;
    let used = 0;
    for (const p of world.players) {
      const level = p.abilities.orbitCoconuts ?? 0;
      if (!p.alive || level === 0) continue;
      const center = { x: p.prevX + (p.x - p.prevX) * alpha, y: p.prevY + (p.y - p.prevY) * alpha };
      for (const at of orbitPositions(center, time, level, cfg)) {
        const view = (this.coconuts[used] ??= {
          image: this.scene.add.image(0, 0, 'orbitCoconut'),
          shadow: this.scene.add.image(0, 0, 'bulletShadow').setDepth(DEPTH.SHADOW).setScale(2, 1),
        });
        view.image.setVisible(true).setPosition(Math.round(at.x), Math.round(at.y) - 4).setDepth(at.y);
        view.shadow.setVisible(true).setPosition(Math.round(at.x), Math.round(at.y) + 3);
        used++;
      }
    }
    for (let i = used; i < this.coconuts.length; i++) {
      this.coconuts[i].image.setVisible(false);
      this.coconuts[i].shadow.setVisible(false);
    }

    world.fires.forEach((f, i) => {
      const image = (this.fires[i] ??= this.scene.add.image(0, 0, 'card-fireTrail').setOrigin(0.5, 0.8));
      const flicker = Math.floor(time * 10 + f.id) % 2 === 0;
      image.setVisible(true)
        .setPosition(Math.round(f.x), Math.round(f.y))
        .setDepth(f.y - 1)
        .setFlipX(flicker)
        .setAlpha(Math.min(1, f.life * 3));
      if (GFX.light) {
        const glow = (image.glow ??= addGlow(this.scene, 0xff8a2a, 1.3, 0.5));
        glow.setVisible(true).setPosition(Math.round(f.x), Math.round(f.y) - 3).setDepth(f.y - 2)
          .setAlpha(Math.min(1, f.life * 3) * (flicker ? 0.5 : 0.4));
      }
    });
    for (let i = world.fires.length; i < this.fires.length; i++) {
      this.fires[i].setVisible(false);
      this.fires[i].glow?.setVisible(false);
    }

    // Orbiting shell shields with reflected shell glow
    const shieldCfg = this.config.abilities?.orbitShield;
    const shieldPop = this.scene.time.now < this.shieldFlashUntil ? 1.25 : 1;
    let shieldsUsed = 0;
    if (shieldCfg) {
      for (const p of world.players) {
        const level = p.abilities.orbitShield ?? 0;
        if (!p.alive || level === 0) continue;
        const canReflect = level >= shieldCfg.bounceFromLevel;
        const center = { x: p.prevX + (p.x - p.prevX) * alpha, y: p.prevY + (p.y - p.prevY) * alpha };
        for (const at of shieldPositions(center, time, level, shieldCfg)) {
          const view = (this.shields[shieldsUsed] ??= {
            image: this.scene.add.sprite(0, 0, 'orbitShield', 'normal'),
            shadow: this.scene.add.image(0, 0, 'bulletShadow').setDepth(DEPTH.SHADOW).setScale(2, 1),
            glow: GFX.light ? addGlow(this.scene, 0x4de1ff, 0.9, 0.4) : null,
          });
          const sx = Math.round(at.x);
          const sy = Math.round(at.y) - 4;
          view.image
            .setVisible(true)
            .setFrame(canReflect ? 'reflect' : 'normal')
            .setPosition(sx, sy)
            .setScale(shieldPop)
            .setDepth(at.y);
          view.shadow.setVisible(true).setPosition(sx, Math.round(at.y) + 3);
          if (view.glow) {
            view.glow
              .setVisible(canReflect)
              .setPosition(sx, sy)
              .setDepth(at.y - 0.1)
              .setAlpha(0.35 + 0.2 * Math.sin(time * 9 + shieldsUsed));
          }
          shieldsUsed++;
        }
      }
    }
    for (let i = shieldsUsed; i < this.shields.length; i++) {
      this.shields[i].image.setVisible(false);
      this.shields[i].shadow.setVisible(false);
      this.shields[i].glow?.setVisible(false);
    }

    // Bombs with animated fuse, parabolic spark/smoke trail, and pulsing danger reticle
    const bombs = world.bombs ?? [];
    bombs.forEach((b, i) => {
      const view = (this.bombs[i] ??= {
        image: this.scene.add.sprite(0, 0, 'bomb', '0'),
        shadow: this.scene.add.image(0, 0, 'bulletShadow').setDepth(DEPTH.SHADOW).setScale(2.5, 1.2),
        target: this.scene.add.graphics().setDepth(DEPTH.GROUND_FX),
        glow: GFX.light ? addGlow(this.scene, 0xff8a2a, 0.8, 0.45) : null,
        trail: [0.85, 0.65, 0.48, 0.32, 0.18].map((a, k) =>
          this.scene.add.image(0, 0, 'px')
            .setScale(k < 2 ? 0.9 : 0.6)
            .setTint(k === 0 ? 0xfff7c2 : k < 3 ? 0xff8a2a : 0x6e5f50)
            .setAlpha(a)
            .setVisible(false)),
        hist: [],
      });
      const x = b.prevX + (b.x - b.prevX) * alpha;
      const y = b.prevY + (b.y - b.prevY) * alpha;
      const t = Math.min(1, b.elapsed / (b.flightTime || 1));
      const arc = Math.sin(t * Math.PI) * 28;
      const bx = Math.round(x);
      const by = Math.round(y - 4 - arc);

      if (t < 0.05) view.hist.length = 0;
      view.hist.unshift([bx, by - 3]);
      if (view.hist.length > 12) view.hist.pop();

      view.image
        .setVisible(true)
        .setFrame(Math.floor(time * 14 + b.id) % 2 === 0 ? '0' : '1')
        .setPosition(bx, by)
        .setAngle(t * 240)
        .setDepth(DEPTH.BULLET + 1);
      view.shadow.setVisible(true).setPosition(bx, Math.round(y) + 2);
      if (view.glow) {
        view.glow.setVisible(true).setPosition(bx, by).setDepth(DEPTH.BULLET);
      }

      view.trail.forEach((dot, k) => {
        const idx = (k + 1) * 2;
        const pt = view.hist[Math.min(view.hist.length - 1, idx)];
        dot.setVisible(view.hist.length > idx).setPosition(pt[0], pt[1]).setDepth(DEPTH.BULLET - 0.1);
      });

      const tx = Math.round(b.targetX);
      const ty = Math.round(b.targetY);
      const tg = view.target;
      tg.clear().setVisible(true);
      tg.fillStyle(hexToInt(P.explosion), 0.12 + t * 0.22).fillCircle(tx, ty, b.radius * t);
      tg.lineStyle(1, hexToInt(P.explosion), 0.45 + t * 0.45).strokeCircle(tx, ty, b.radius);
      tg.lineStyle(1, hexToInt(P.shotCore), 0.55).strokeCircle(tx, ty, Math.max(2, b.radius * (1 - t)));
    });
    for (let i = bombs.length; i < this.bombs.length; i++) {
      this.bombs[i].image.setVisible(false);
      this.bombs[i].shadow.setVisible(false);
      this.bombs[i].target.setVisible(false);
      this.bombs[i].glow?.setVisible(false);
      this.bombs[i].trail.forEach((dot) => dot.setVisible(false));
      this.bombs[i].hist.length = 0;
    }

    // Volcano hazards: growing danger circle telegraph + falling molten lava rock with ember trail
    const hazards = world.hazards ?? [];
    hazards.forEach((h, i) => {
      const view = (this.hazards[i] ??= {
        telegraph: this.scene.add.graphics().setDepth(DEPTH.GROUND_FX),
        shadow: this.scene.add.image(0, 0, 'shadow').setDepth(DEPTH.SHADOW),
        rock: this.scene.add.image(0, 0, 'lavaRock'),
        glow: GFX.light ? addGlow(this.scene, 0xff5a1f, 1.1, 0.55) : null,
        trail: [0.85, 0.65, 0.45, 0.25].map((a, k) =>
          this.scene.add.image(0, 0, 'px')
            .setScale(k < 2 ? 1 : 0.7)
            .setTint(k === 0 ? 0xfff7c2 : k < 3 ? 0xff8a2a : 0xff3d4a)
            .setAlpha(a)
            .setVisible(false)),
      });
      const progress = Math.max(0, Math.min(1, h.remaining / (h.duration || 1)));
      const elapsedFrac = 1 - progress;
      const hx = Math.round(h.x);
      const hy = Math.round(h.y);
      const rockY = Math.round(h.y - 6 - 72 * progress);

      const tg = view.telegraph;
      tg.clear().setVisible(true);
      const imminent = progress < 0.22;
      const rimColor = imminent && Math.floor(time * 20) % 2 === 0 ? 0xffd23a : hexToInt(P.enemyShot);
      tg.fillStyle(hexToInt(P.enemyShot), 0.14 + elapsedFrac * 0.22).fillCircle(hx, hy, h.radius * elapsedFrac);
      tg.lineStyle(1.5, rimColor, 0.65 + elapsedFrac * 0.35).strokeCircle(hx, hy, h.radius);
      tg.lineStyle(1, 0xff8a2a, 0.45).strokeCircle(hx, hy, Math.max(3, h.radius * 0.35));

      view.shadow
        .setVisible(true)
        .setPosition(hx, hy + 1)
        .setScale(0.45 + elapsedFrac * 0.75)
        .setAlpha(0.35 + elapsedFrac * 0.45);
      view.rock
        .setVisible(true)
        .setPosition(hx, rockY)
        .setAngle(elapsedFrac * 360)
        .setDepth(DEPTH.BULLET + 2);
      if (view.glow) {
        view.glow.setVisible(true).setPosition(hx, rockY).setDepth(DEPTH.BULLET + 1);
      }
      view.trail.forEach((dot, k) => {
        dot.setVisible(true)
          .setPosition(hx + Math.round(Math.sin(time * 18 + k + h.id) * 2), rockY - 5 - k * 5)
          .setDepth(DEPTH.BULLET + 1);
      });
    });
    for (let i = hazards.length; i < this.hazards.length; i++) {
      this.hazards[i].telegraph.setVisible(false);
      this.hazards[i].shadow.setVisible(false);
      this.hazards[i].rock.setVisible(false);
      this.hazards[i].glow?.setVisible(false);
      this.hazards[i].trail.forEach((dot) => dot.setVisible(false));
    }
  }
}
