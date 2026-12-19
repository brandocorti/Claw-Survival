// Room state synced to every client by Colyseus (patched config.net.summaryRate
// times per second). It is only the small summary: lobby and how every player is doing.
// The arenas themselves are sent as separate snapshot messages, one arena per client.
import { schema, t } from '@colyseus/schema';

/** One player as everyone else sees them (HUD list, lobby list, the salesman's table). */
export const PlayerSummary = schema({
  name: t.string(),
  level: t.number(),
  alive: t.boolean(),
  /** The round this player is in: every island has its own clock. */
  round: t.number(),
  health: t.number(),
  maxHealth: t.number(),
  kills: t.number(),
  /** True once this player has beaten the final boss and waits for the others. */
  bossBeaten: t.boolean(),
  inGulag: t.boolean(),
  gulagUsed: t.boolean(),
  connected: t.boolean(),
  /** Lost the connection and may still come back (reconnect grace period): shown as RECONNECTING. */
  away: t.boolean(),
  isBot: t.boolean(),
}, 'PlayerSummary');

/** Everything every client in the room knows. */
export const MatchState = schema({
  /** 'lobby' | 'waves' | 'pvpCountdown' | 'pvp' | 'over' */
  phase: t.string(),
  /** The room code, e.g. "K7QD". */
  code: t.string(),
  /** sessionId of the host (the only one who can start or add bots). */
  hostId: t.string(),
  /** Length of the waves in seconds. The server decides it (dev option ?fast), clients follow. */
  duration: t.number(),
  /** Empty while nobody has won; also empty if everyone died on the same tick. */
  winnerId: t.string(),
  /** By player id: sessionId, or "bot-N". */
  players: t.map(PlayerSummary),
}, 'MatchState');
