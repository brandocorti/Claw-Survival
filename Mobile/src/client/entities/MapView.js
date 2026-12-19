// Draws an arena map: floor/cliffs/water as a Phaser tilemap, rocks as
// y-sorted sprites (so the player can stand behind or in front of them).
// Dispatches distinct environments for beach-clearing, gulag-pit, and pvp-beach.
import { TILE } from '../../shared/content/tiles.js';
import { tileAt } from '../../shared/sim/map.js';
import { TILE_ART } from '../art/tileArt.js';
import { DEPTH } from '../systems/depth.js';
import { GFX } from '../gfx/flags.js';
import { bakeTerrain } from '../gfx/terrain.js';
import { bakeGulagTerrain, GulagProps } from '../gfx/gulagPit.js';
import { bakePvpTerrain, PvpHorizon } from '../gfx/pvpBeach.js';
import { PropViews } from '../gfx/props.js';

export class MapView {
  /**
   * @param {Phaser.Scene} scene
   * @param {import('../../shared/sim/map.js').ArenaMap} map
   * @param {string} tilesetKey
   */
  constructor(scene, map, tilesetKey) {
    this.scene = scene;
    this.mapId = map.id ?? 'beach-clearing';
    const ts = map.tileSize;
    const data = [];
    for (let y = 0; y < map.height; y++) {
      const row = [];
      for (let x = 0; x < map.width; x++) row.push(artIndexFor(map, x, y));
      data.push(row);
    }

    this.tilemap = scene.make.tilemap({ data, tileWidth: ts, tileHeight: ts });
    const tileset = this.tilemap.addTilesetImage(tilesetKey, tilesetKey, ts, ts, 0, 0);
    this.layer = this.tilemap.createLayer(0, tileset, 0, 0).setDepth(DEPTH.FLOOR);
    if (this.mapId === 'gulag-pit') this.layer.setTint(0x5e6880);
    else if (this.mapId === 'pvp-beach') this.layer.setTint(0xf0b088);

    this.terrainKeys = [];
    this.ground = null;
    this.terrainTimer = null;
    this.gulagProps = null;
    this.pvpHorizon = null;

    if (GFX.terrain) {
      // The painted ground replaces the tilemap picture; collision stays on the tile grid.
      const prefix = `terrain-${this.mapId}-`;
      const keys = [0, 1, 2].map((i) => `${prefix}${i}`);
      const ready = keys.every((k) => scene.textures.exists(k));
      if (!ready) {
        if (this.mapId === 'gulag-pit') bakeGulagTerrain(scene, map, prefix);
        else if (this.mapId === 'pvp-beach') bakePvpTerrain(scene, map, prefix);
        else bakeTerrain(scene, map, prefix);
      }
      this.terrainKeys = keys;
      this.layer.setVisible(false);
      this.ground = scene.add.image(0, 0, keys[0]).setOrigin(0).setDepth(DEPTH.FLOOR);
      let frame = 0;
      this.terrainTimer = scene.time.addEvent({
        delay: 380,
        loop: true,
        callback: () => {
          if (this.ground?.scene) this.ground.setTexture(keys[(frame = (frame + 1) % keys.length)]);
        },
      });
    }

    if (this.mapId === 'gulag-pit') {
      this.props = null;
      this.gulagProps = GFX.props ? new GulagProps(scene, map) : null;
    } else {
      this.props = GFX.props ? new PropViews(scene, map) : null;
      if (this.mapId === 'pvp-beach' && GFX.terrain) {
        this.pvpHorizon = new PvpHorizon(scene, map);
      }
    }

    const rockKey = this.mapId === 'gulag-pit' ? 'gulagRock' : 'rock';
    /** @type {Map<string, Phaser.GameObjects.Image[]>} rock and its shadow, by 'tx,ty' */
    this.rocks = new Map();
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (tileAt(map, x, y) !== TILE.ROCK) continue;
        const bottom = (y + 1) * ts;
        const parts = [scene.add.image((x + 0.5) * ts, bottom, rockKey).setOrigin(0.5, 1).setDepth(bottom)];
        if (GFX.props) parts.push(scene.add.image((x + 0.5) * ts + 3, bottom - 1, 'shadow').setScale(1.5, 1.4).setDepth(DEPTH.SHADOW));
        this.rocks.set(`${x},${y}`, parts);
      }
    }
  }

  /** Animates swaying props, Gulag torches, and the PvP Rescue Ship horizon. */
  update(hidden, dt, time) {
    this.props?.update(hidden, dt);
    this.gulagProps?.update(time);
    this.pvpHorizon?.update(dt, time);
  }

  /** Removes rocks crushed by a boss. */
  handle(events) {
    for (const e of events) {
      if (e.type !== 'rockCrushed') continue;
      this.rocks.get(`${e.tx},${e.ty}`)?.forEach((part) => part.destroy());
      this.rocks.delete(`${e.tx},${e.ty}`);
    }
  }

  /** Cleans up arena terrain, props, horizon, and timers before switching maps. */
  destroy() {
    this.terrainTimer?.remove(false);
    this.terrainTimer = null;
    if (this.ground?.scene) this.ground.destroy();
    this.ground = null;
    this.gulagProps?.destroy();
    this.gulagProps = null;
    this.pvpHorizon?.destroy();
    this.pvpHorizon = null;
    for (const parts of this.rocks.values()) {
      for (const part of parts) {
        if (part?.scene) part.destroy();
      }
    }
    this.rocks.clear();
    this.layer?.destroy();
    this.tilemap?.destroy();
  }
}

/** Picks the tile image: cliff faces where a cliff meets open ground below it, etc. */
function artIndexFor(map, x, y) {
  const type = tileAt(map, x, y);
  switch (type) {
    case TILE.CLIFF:
      return y + 1 < map.height && tileAt(map, x, y + 1) !== TILE.CLIFF ? TILE_ART.CLIFF_FACE : TILE_ART.CLIFF_TOP;
    case TILE.WATER:
      return tileAt(map, x, y - 1) !== TILE.WATER ? TILE_ART.WATER_EDGE : TILE_ART.WATER;
    case TILE.ROCK:
      return TILE_ART.SAND_0; // the rock itself is a y-sorted sprite
    default: {
      // Sand (also under rocks): stable pseudo-random variant per tile
      const h = (x * 73856093) ^ (y * 19349663);
      const r = Math.abs(h) % 20;
      if (r === 0) return TILE_ART.SAND_SHELL;
      if (r < 6) return TILE_ART.SAND_1;
      if (r < 9) return TILE_ART.SAND_2;
      return TILE_ART.SAND_0;
    }
  }
}
