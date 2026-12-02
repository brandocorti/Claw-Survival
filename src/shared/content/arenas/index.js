import { BEACH_ARENA } from './beach.js';
import { GULAG_ARENA } from './gulag.js';
import { PVP_ARENA } from './pvpBeach.js';

export const ARENAS = Object.freeze({
  [BEACH_ARENA.id]: BEACH_ARENA,
  [GULAG_ARENA.id]: GULAG_ARENA,
  [PVP_ARENA.id]: PVP_ARENA,
});

export const ARENA_IDS = Object.freeze(Object.keys(ARENAS));
