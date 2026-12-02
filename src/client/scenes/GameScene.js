// The arena: survive the rounds on the beach clearing. WASD moves, Space rolls,
// the slingshot fires by itself at the nearest enemy, E talks to the salesman, Esc
// opens the pause menu.
// Solo: LocalTransport runs the simulation here. After the run, R restarts and M goes to the menu.
// Online: ColyseusTransport draws what the server sends. Your island is yours alone: picking a
// card or shopping freezes it without affecting anyone else. After the match, R or M leaves the room.
import * as Phaser from 'phaser';
import { CONFIG } from '../../shared/config.js';
import { BEACH_ARENA } from '../../shared/content/arenas/beach.js';
import { GULAG_ARENA } from '../../shared/content/arenas/gulag.js';
import { PVP_ARENA } from '../../shared/content/arenas/pvpBeach.js';
import { LocalTransport } from '../network/LocalTransport.js';
import { MapView } from '../entities/MapView.js';
import { PlayerView } from '../entities/PlayerView.js';
import { EnemyViews } from '../entities/EnemyViews.js';
import { BulletViews } from '../entities/BulletViews.js';
import { AbilityViews } from '../entities/AbilityViews.js';
import { PickupViews } from '../entities/PickupViews.js';
import { VendorView } from '../entities/VendorView.js';
import { GemViews } from '../entities/GemViews.js';
import { BuffPickupViews } from '../entities/BuffPickupViews.js';
import { InputSystem } from '../systems/InputSystem.js';
import { CameraSystem } from '../systems/CameraSystem.js';
import { EffectsSystem } from '../systems/EffectsSystem.js';
import { installEvidenceHotkey } from '../systems/evidence.js';
import { DEPTH } from '../systems/depth.js';
import { Hud } from '../ui/Hud.js';
import { CurseOverlay } from '../ui/CurseOverlay.js';
import { CardScreen } from '../ui/CardScreen.js';
import { EFFECT_TYPES } from '../../shared/content/effects/index.js';
import { ShopPanel } from '../ui/ShopPanel.js';
import { PauseMenu } from '../ui/PauseMenu.js';
import { Minimap } from '../ui/Minimap.js';
import { music } from '../audio/MusicPlayer.js';
import { musicFor } from '../audio/musicFor.js';
import { settings } from '../settings.js';
import { shopIsOpen, nearVendor } from '../../shared/sim/systems/shop.js';
import { addPixelText } from '../art/pixelFont.js';
import { readDevOptions } from '../devOptions.js';
import { TILESET_KEY } from './BootScene.js';
import { GFX, SCRIPTED, CAPTURE } from '../gfx/flags.js';
import { Lighting } from '../gfx/lighting.js';
import { Juice } from '../gfx/juice.js';
import { emperorDeath } from '../gfx/boss.js';
import { BossIntroCutscene } from '../ui/BossIntroCutscene.js';
import { watchablePlayers } from '../network/spectatorList.js';

/** Shortest time between two hit-stops, so chains of explosions do not stutter. */
const HIT_STOP_GAP_MS = 500;

/** Deterministic wander used for side-by-side captures (?script). */
function scriptedInput(frame) {
  const t = frame / 60;
  const a = Math.sin(t * 0.35) * 2.2 + Math.sin(t * 0.13) * 3;
  const moveX = Math.abs(Math.cos(a)) > 0.38 ? Math.sign(Math.cos(a)) : 0;
  const moveY = Math.abs(Math.sin(a)) > 0.38 ? Math.sign(Math.sin(a)) : 0;
  return { moveX, moveY, roll: frame % 170 === 0, pick: frame % 20 === 0 ? Math.floor(frame / 20) % 3 : null };
}

/** Stand-in player for the card screen when no choice may be shown. */
const NO_CARD_CHOICE = Object.freeze({ cardChoice: null });
/** Online, while the pause menu is open: nothing pressed (the island keeps running). */
const STAND_STILL = Object.freeze({ moveX: 0, moveY: 0, roll: false, pick: null, interact: false, shop: null });

export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  /**
   * @param {{ mode?: 'solo' | 'online', transport?: import('../network/ColyseusTransport.js').ColyseusTransport }} [data]
   */
  create(data = {}) {
    this.online = data.mode === 'online';
    if (this.online) {
      this.transport = data.transport;
      this.config = this.transport.config;
    } else {
      const { config, startRound, startCards, startAtBoss, spawnStartPickup, arena, seed } = readDevOptions(
        CONFIG,
        window.location.search,
      );
      this.config = config;
      const arenaDef = arena === 'gulag'
        ? GULAG_ARENA
        : arena === 'pvp'
          ? { ...PVP_ARENA, props: GFX.props }
          : { ...BEACH_ARENA, props: GFX.props };
      this.transport = new LocalTransport({
        // The classic look has no props, so they must not block the way either.
        config,
        arena: arenaDef,
        seed,
        startRound,
        startCards,
        startAtBoss,
        spawnStartPickup,
      });
    }
    const config = this.config;
    const handHeight = config.player.handHeight;
    const world = this.transport.world;
    const localId = this.transport.localPlayerId;

    this.currentMapId = world.map.id ?? 'beach-clearing';
    this.currentArenaId = this.online ? this.transport.arenaId : 'solo';
    this.createMapView(world.map);
    /** @type {Map<string, PlayerView>} */
    this.playerViews = new Map();
    this.enemyViews = new EnemyViews(this);
    this.bulletViews = new BulletViews(this, handHeight);
    this.gemViews = new GemViews(this);
    this.pickupViews = new PickupViews(this);
    this.buffPickupViews = new BuffPickupViews(this);
    this.vendorView = world.map.vendor ? new VendorView(this, world.map.vendor) : null;
    this.abilityViews = new AbilityViews(this, config);
    this.inputSystem = new InputSystem(this);
    this.cameraSystem = new CameraSystem(this, config.camera, world.map);
    this.effects = new EffectsSystem(this, {
      shotHeight: handHeight,
      localPlayerId: localId,
      shake: (ms, intensity) => this.cameraSystem.shake(ms, intensity),
      hitText: config.display.hitText,
    });
    const room = this.online ? this.transport.room : null;
    this.hud = new Hud(this, config, localId, { room });
    this.curseOverlay = new CurseOverlay(this, config);
    this.bossIntro = new BossIntroCutscene(this, config.finalBoss.introCutscene);
    this.lighting = GFX.light ? new Lighting(this, config.display, world.map, this.lightingPresetFor(this.currentMapId)) : null;
    this.juice = GFX.juice ? new Juice(this, world.map, localId) : null;
    /** Frames left with the picture frozen (the simulation keeps running). */
    this.hitStop = 0;
    this.nextHitStop = 0;
    this.camFocus = null;
    this.frame = 0;
    this.minimap = new Minimap(this, world.map, config.display);
    this.shopPanel = new ShopPanel(this, config);
    this.pauseMenu = this.online
      ? new PauseMenu(this, config.display, { online: true, onQuit: () => this.backToMenu() })
      : new PauseMenu(this, config.display);
    // Register ESC before CardScreen so backing out of curse targeting doesn't also open the pause menu.
    this.input.keyboard.on('keydown-ESC', (event) => {
      if (event.repeat) return;
      if (this.pauseMenu.isOpen) this.pauseMenu.close();
      else if (this.cardScreen?.isTargeting) this.cardScreen.backToCards();
      else if (this.shopPanel.isOpen) this.shopPanel.choose('close');
      else this.pauseMenu.open();
    });
    this.cardScreen = new CardScreen(this, config);
    this.targetMark = this.add.image(0, 0, 'targetMark').setDepth(DEPTH.FX).setVisible(false);

    this.fpsText = addPixelText(this, config.display.width - 4, 38, '')
      .setOrigin(1, 0).setScrollFactor(0).setDepth(DEPTH.HUD).setAlpha(0.6);
    this.fpsTimer = 0;
    this.lastInput = { moveX: 0, moveY: 0, roll: false };

    this.input.keyboard.on('keydown-R', () => {
      if (!this.runIsOver() || this.pauseMenu.isOpen) return;
      if (this.online) this.backToMenu();
      else this.scene.restart({ mode: 'solo' });
    });
    this.input.keyboard.on('keydown-M', () => {
      if (!this.runIsOver() || this.pauseMenu.isOpen) return;
      if (this.online) this.backToMenu();
      else this.scene.start('Menu');
    });
    if (this.online) {
      // Once out: Q / E (or the arrow keys) watch the previous / next player still playing.
      /** Seconds since our own run ended (online), for the spectator delay. */
      this.outFor = 0;
      /** Seconds until we ask the server again, if a request found nobody. */
      this.spectateRetry = 0;
      /** Whose island the views show, to clear them when it changes. */
      this.shownIsland = null;
      const watch = (step) => {
        if (this.pauseMenu.isOpen || !this.ownRunOver() || room.state.phase === 'over') return;
        this.transport.spectate(step);
      };
      for (const key of ['Q', 'LEFT']) this.input.keyboard.on(`keydown-${key}`, () => watch(-1));
      for (const key of ['E', 'RIGHT']) this.input.keyboard.on(`keydown-${key}`, () => watch(1));
      // The server closed the room or the connection dropped (reconnecting is step 6).
      this.onRoomLeave = () => this.scene.start('Lobby', { error: 'Disconnected from the game server.' });
      room.onLeave(this.onRoomLeave);
      this.events.once('shutdown', () => room.onLeave.remove(this.onRoomLeave));
    }
    music.rewind();
    if (CAPTURE) {
      this.game.loop.sleep(); // the capture harness steps the frames itself
      window.__ready = true;
    }
    installEvidenceHotkey(this, this.online ? 'm5-online' : 'm4-graphics');
    if (import.meta.env.DEV) window.__scene = this; // for debugging in the console
  }

  /** True once the local player is out, or the run (solo) or the match (online) is decided. */
  runIsOver() {
    if (this.online) return this.ownRunOver() || this.transport.room.state.phase === 'over';
    const local = this.transport.getLocalPlayer();
    if (!local) return false;
    return !local.alive || this.transport.world.match.phase === 'won';
  }

  /** Moves every sprite to where the simulation says it is. */
  syncViews(world, local, alpha, dt) {
    const activeIds = new Set(world.players.map((p) => p.id));
    for (const [id, view] of this.playerViews) {
      if (!activeIds.has(id)) {
        view.destroy();
        this.playerViews.delete(id);
      }
    }
    for (const p of world.players) {
      let view = this.playerViews.get(p.id);
      if (!view) {
        view = new PlayerView(this, this.config.player);
        this.playerViews.set(p.id, view);
      }
      view.update(p, alpha, dt, world.time);
    }
    this.enemyViews.sync(world.enemies, alpha, world.time);
    this.bulletViews.sync(world.bullets, alpha);
    this.gemViews.sync(world.gems, alpha, world.time);
    this.pickupViews.sync(world.pickups, alpha, world.time);
    this.buffPickupViews.sync(world.buffPickups, alpha, world.time);
    const open = shopIsOpen(world);
    const near = nearVendor(world, local) && !local.shopOpen && !(this.online && this.transport.spectating);
    this.vendorView?.update({ open, near, time: this.time.now / 1000 });
    this.abilityViews.sync(world, alpha, this.transport.renderTime);
    const hidden = world.enemies.filter((e) => e.boss);
    for (const p of world.players) if (p.alive) hidden.push(p);
    this.mapView.update(hidden, dt, world.time);
  }

  /** Visual reactions to simulation events. */
  handleEvents(events, world) {
    this.mapView.handle(events);
    this.abilityViews.handle(events);
    this.curseOverlay.handle(events, this.hud.viewedPlayerId);
    this.effects.handle(events);
    this.requestHitStop(this.juice?.handle(events) ?? 0);
    this.hud.handle(events);
    for (const e of events) {
      if (e.type === 'shot') this.playerViews.get(e.playerId)?.onShot();
      // The simulation holds the island while this plays (world.cutsceneLeft), whatever the look.
      if (e.type === 'bossSpawned' && e.enemyType === 'crabEmperor') this.bossIntro.play();
      if (e.type === 'curseReceived' && (e.playerId === this.hud.viewedPlayerId || e.playerId === this.transport.localPlayerId)) {
        const room = this.online ? this.transport.room : null;
        const senderName = String(room?.state?.players?.get(e.senderId)?.name ?? e.senderId ?? 'SOMEONE');
        const curseName = String(EFFECT_TYPES[e.curseId]?.name ?? e.curseId ?? 'CURSE');
        this.curseOverlay.showCurseToast(`${senderName.toUpperCase()} CURSED YOU: ${curseName.toUpperCase()}!`);
      } else if (e.type === 'curseKillCredited') {
        const killer = String(e.killerName ?? e.killerId ?? 'SOMEONE');
        const victim = String(e.victimName ?? e.victimId ?? 'SOMEONE');
        this.curseOverlay.addKillfeed(`${killer.toUpperCase()}'S CURSE TOOK DOWN ${victim.toUpperCase()}! (+1 CARD)`);
      } else if (e.type === 'gulagStarted') {
        const names = (e.playerNames?.length ? e.playerNames : e.playerIds ?? []).join(' VS ');
        if (names) this.curseOverlay.addKillfeed(`GULAG ${e.mode === 'duel' ? 'DUEL' : 'TRIAL'}: ${names.toUpperCase()}`);
      } else if (e.type === 'gulagWon') {
        const name = String(e.playerName ?? e.playerId ?? 'CASTAWAY');
        this.curseOverlay.addKillfeed(`${name.toUpperCase()} SURVIVED THE GULAG!`);
      } else if (e.type === 'gulagLost') {
        const name = String(e.playerName ?? e.playerId ?? 'CASTAWAY');
        this.curseOverlay.addKillfeed(`${name.toUpperCase()} FELL IN THE GULAG`);
      } else if (e.type === 'pvpStarted') {
        this.curseOverlay.addKillfeed('FINAL PVP HAS BEGUN!');
      }
      if (!GFX.boss) continue;
      if (e.type === 'bossSpawned' && e.enemyType === 'crabEmperor') {
        this.camFocus = { id: e.id, until: world.time + 1.8 };
        this.cameraSystem.shake(600, 0.006);
      } else if (e.type === 'enemyDied' && e.enemyType === 'crabEmperor') {
        emperorDeath(this, e.x, e.y, (ms, k) => this.cameraSystem.shake(ms, k));
      }
    }
  }

  requestHitStop(frames) {
    if (frames === 0 || this.time.now < this.nextHitStop) return;
    this.hitStop = frames;
    this.nextHitStop = this.time.now + HIT_STOP_GAP_MS;
  }

  update(_time, deltaMs) {
    // Captures: nothing happens until the harness steps (it sets window.__t), and every
    // step is exactly one tick, so two runs give the same frames.
    if (CAPTURE) {
      if (window.__t === undefined) return;
      deltaMs = 1000 / 60;
    }
    const dt = deltaMs / 1000;

    // 1. Input -> simulation
    let input = { ...this.inputSystem.read(), pick: this.cardScreen.takePick(), shop: this.shopPanel.takeChoice() };
    if (SCRIPTED) input = scriptedInput(this.frame);
    this.frame++;
    this.lastInput = input;
    // Solo: the pause menu freezes the game. Online it cannot (the server runs the island):
    // the player stands still, and snapshots keep coming in.
    // The boss entrance freezes the island in the simulation itself (world.cutsceneLeft),
    // so it holds solo and online alike; here the animation only plays on top.
    if (!this.pauseMenu.isOpen) this.transport.update(deltaMs, input);
    else if (this.online) this.transport.update(deltaMs, STAND_STILL);
    this.bossIntro.update(this.pauseMenu.isOpen && !this.online ? 0 : dt);
    const frozen = this.pauseMenu.isOpen || this.bossIntro.isPlaying;

    // 2. Simulation -> visuals (online: nothing to draw until the first snapshot).
    // `local` is the player on screen: ours, or (online, once out) the one we watch.
    const world = this.transport.world;
    const alpha = this.transport.alpha;
    const spectating = this.online && this.transport.spectating;
    const local = this.online ? this.transport.getViewedPlayer() : this.transport.getLocalPlayer();
    if (!local) return;
    const room = this.online ? this.transport.room : null;
    if (this.online) {
      this.updateSpectating(dt);
      if (world.map.id && world.map.id !== this.currentMapId) {
        this.currentMapId = world.map.id;
        this.rebuildMap(world.map);
      }
      const nextArena = this.transport.arenaId;
      const island = this.transport.viewedPlayerId;
      if (
        (nextArena !== null && this.currentArenaId !== null && nextArena !== this.currentArenaId) ||
        (this.shownIsland !== null && island !== this.shownIsland)
      ) {
        this.clearIslandViews();
      }
      this.currentArenaId = nextArena;
      this.shownIsland = island;
      // Shakes, hearts and footprints follow the player on screen.
      this.effects.localPlayerId = island;
      this.hud.viewedPlayerId = island;
      if (this.juice) this.juice.localPlayerId = island;
    }
    // Hit-stop: the picture freezes for a few frames; the simulation does not.
    if (this.hitStop > 0) this.hitStop--;
    else this.syncViews(world, local, alpha, dt);

    const events = this.transport.drainEvents();
    this.handleEvents(events, world);
    if (!world.paused && !frozen) this.juice?.update(dt, local);
    this.lighting?.update(dt);
    this.hud.update(world, local, { spectating });
    this.curseOverlay.update(local, dt);
    this.minimap.update(world, local, shopIsOpen(world), this.time.now / 1000);
    // No cards or shop once you are out or the match is decided (online the last snapshot can still hold one).
    const choosing = local.alive && !spectating && room?.state.phase !== 'over';
    const rivals = room?.state?.players
      ? [...room.state.players.entries()]
        .filter(([id, p]) => id !== this.transport.localPlayerId && p.alive && !p.inGulag && !p.bossBeaten)
        .map(([id, p]) => ({ id, name: p.name, level: p.level, alive: p.alive }))
      : [];
    this.cardScreen.update(choosing ? local : NO_CARD_CHOICE, rivals);
    this.shopPanel.update(world, choosing ? local : { ...local, shopOpen: false });
    music.play(musicFor(world.match, { paused: this.pauseMenu.isOpen, shopping: choosing && local.shopOpen }));

    // 3. Auto-aim target marker
    const target = local.targetId != null ? world.enemies.find((e) => e.id === local.targetId) : null;
    if (target && !target.dead && !(GFX.boss && target.boss)) { // brackets would cover a boss
      const c = this.enemyViews.bodyCenter(target, alpha);
      this.targetMark.setVisible(true).setPosition(c.x, c.y).setScale(Math.max(1, Math.round(target.radius / 5)));
    } else {
      this.targetMark.setVisible(false);
    }

    // 4. Camera
    let px = local.prevX + (local.x - local.prevX) * alpha;
    let py = local.prevY + (local.y - local.prevY) * alpha;
    if (this.camFocus && world.time < this.camFocus.until) {
      const boss = world.enemies.find((e) => e.id === this.camFocus.id);
      if (boss) {
        px = boss.x;
        py = boss.y - 20;
      }
    }
    // No look-ahead from our keys on someone else's island, or while the boss entrance holds the game.
    const lead = spectating || this.bossIntro.isPlaying ? STAND_STILL : input;
    this.cameraSystem.update(px, py, lead.moveX, lead.moveY, dt);

    this.fpsText.setVisible(settings.showFps);
    this.fpsTimer -= dt;
    if (this.fpsTimer <= 0) {
      this.fpsTimer = 0.25;
      this.fpsText.setText(`FPS ${Math.round(this.game.loop.actualFps)}  ${world.enemies.length}`);
    }
  }

  /**
   * Online: true once our own run is over (eliminated after Gulag, beaten boss while waiting
   * in waves, or died in Final PvP). While fighting in Gulag or PvP, returns false.
   */
  ownRunOver() {
    const state = this.transport.room.state;
    const me = state?.players?.get(this.transport.localPlayerId);
    if (!me) return false;
    if (state.phase === 'pvpCountdown' || state.phase === 'pvp' || state.phase === 'over') {
      return !me.alive;
    }
    return (!me.alive && !me.inGulag) || me.bossBeaten;
  }

  /**
   * Online, once out: after config.net.spectateDelaySeconds, start watching the others
   * (and ask again now and then if the first request found nobody).
   */
  updateSpectating(dt) {
    const room = this.transport.room;
    const out = room.state.phase === 'waves' && this.ownRunOver();
    if (!out || this.transport.spectating) {
      if (!out) this.outFor = 0;
      return;
    }
    this.outFor += dt;
    this.spectateRetry -= dt;
    if (this.outFor < this.config.net.spectateDelaySeconds || this.spectateRetry > 0) return;
    if (watchablePlayers(room.state.players, this.transport.localPlayerId).length === 0) return;
    this.transport.spectate(1);
    this.spectateRetry = 1;
  }

  lightingPresetFor(mapId) {
    return mapId === 'gulag-pit' ? 'gulag' : mapId === 'pvp-beach' ? 'pvp' : 'beach';
  }

  createMapView(map) {
    const before = new Set(this.children.list);
    this.mapView = new MapView(this, map, TILESET_KEY);
    this.mapViewObjects = this.children.list.filter((obj) => !before.has(obj));
  }

  destroyMapView() {
    this.mapView?.destroy();
    if (this.mapViewObjects) {
      for (const obj of this.mapViewObjects) {
        this.tweens.killTweensOf(obj);
        if (obj.scene) obj.destroy();
      }
      this.mapViewObjects = [];
    }
    this.mapView = null;
  }

  /** Rebuilds terrain, props, vendor, minimap, camera bounds, and lighting when the map changes. */
  rebuildMap(map) {
    this.destroyMapView();
    this.createMapView(map);

    if (this.vendorView) {
      for (const obj of [
        this.vendorView.rug, this.vendorView.shadow, this.vendorView.body, this.vendorView.mark, this.vendorView.prompt,
      ]) {
        if (obj?.scene) obj.destroy();
      }
      this.vendorView = null;
    }
    this.vendorView = map.vendor ? new VendorView(this, map.vendor) : null;

    if (this.minimap) {
      for (const obj of [this.minimap.frame, this.minimap.image, this.minimap.dots]) {
        if (obj?.scene) obj.destroy();
      }
      this.minimap = null;
    }
    if (this.textures.exists('minimap')) this.textures.remove('minimap');
    this.minimap = new Minimap(this, map, this.config.display);

    this.cameraSystem.cam.setBounds(0, 0, map.width * map.tileSize, map.height * map.tileSize);
    this.cameraSystem.started = false;
    this.lighting?.setPreset(this.lightingPresetFor(map.id), map);
    if (this.juice) {
      this.juice.decals.clear();
      this.juice.decals.resize(map.width * map.tileSize, map.height * map.tileSize);
      this.juice.lastFoot = null;
    }
    this.clearIslandViews();
  }

  /** The snapshots switched to another arena or watched player: drop the sprites of the old one. */
  clearIslandViews() {
    for (const view of this.playerViews.values()) view.destroy();
    this.playerViews.clear();
    this.enemyViews.sync([], 1, 0);
    this.bulletViews.sync([], 1);
    this.gemViews.sync([], 1, 0);
    this.pickupViews.sync([], 1, 0);
    this.buffPickupViews.sync([], 1, 0);
    this.abilityViews.sync({ players: [], fires: [], bombs: [], hazards: [] }, 1, 0);
    this.targetMark.setVisible(false);
    if (this.juice) {
      this.juice.decals.clear();
      this.juice.lastFoot = null;
    }
    this.camFocus = null;
  }

  /** Online: leave the room and return to the online lobby. */
  backToMenu() {
    this.transport.room.onLeave.remove(this.onRoomLeave);
    this.transport.leave();
    this.scene.start('Lobby', {}); // {}: not the last start data (e.g. an old error)
  }
}
