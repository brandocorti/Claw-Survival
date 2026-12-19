// Reconnecting after a dropped connection (phones: screen locked, app switched, weak signal).
// The Colyseus 0.18 SDK already reconnects on its own (room.reconnection, room.onDrop,
// room.onReconnect); the server keeps the seat for config.net.reconnectGraceSeconds.
// This module only tunes the SDK for phones and decides when a connection is "stale".
// Pure (no DOM, no Phaser), so it is unit tested.

export const RECONNECT = Object.freeze({
  /** SDK default 5000: a room joined less than this ago does not auto-reconnect. A phone often
   *  switches to WhatsApp right after creating a room, to send the code. */
  minUptimeMs: 1000,
  /** Retry delays: 2^attempt * baseDelayMs, clamped to [minDelayMs, maxDelayMs]. A short maximum
   *  means a phone that comes back to the app is reconnected within about 2 s. */
  baseDelayMs: 100,
  minDelayMs: 250,
  maxDelayMs: 2000,
  /** Keep retrying a little longer than the server's grace period. */
  extraSeconds: 10,
  /** During play the server sends ~20 snapshots per second; none for this long means the
   *  connection is dead even if the browser has not noticed (a phone waking up). */
  staleSeconds: 3,
});

const sdkBackoff = (attempt, delay) => Math.floor(2 ** attempt * delay);

/**
 * How many retries cover the grace period (plus a margin), with the SDK's delay formula.
 * @param {number} graceSeconds
 * @returns {{ maxRetries: number, totalMs: number }}
 */
export function retryPlan(graceSeconds, options = RECONNECT, backoff = sdkBackoff) {
  const target = (graceSeconds + options.extraSeconds) * 1000;
  let total = 0;
  let retries = 0;
  while (total < target && retries < 500) {
    retries++;
    total += Math.min(options.maxDelayMs, Math.max(options.minDelayMs, backoff(retries, options.baseDelayMs)));
  }
  return { maxRetries: retries, totalMs: total };
}

/**
 * Tunes the SDK's automatic reconnection on a joined room.
 * @param {{ reconnection?: object }} room - a Colyseus SDK room
 * @param {number} graceSeconds - config.net.reconnectGraceSeconds
 */
export function configureReconnection(room, graceSeconds, options = RECONNECT) {
  const r = room?.reconnection;
  if (!r) return;
  const { maxRetries } = retryPlan(graceSeconds, options, r.backoff ?? sdkBackoff);
  Object.assign(r, {
    enabled: true,
    minUptime: options.minUptimeMs,
    delay: options.baseDelayMs,
    minDelay: options.minDelayMs,
    maxDelay: options.maxDelayMs,
    maxRetries,
  });
}

/**
 * True when the connection should be treated as dropped: playing, not already reconnecting,
 * and no snapshot for staleSeconds. Then the client closes it without consent, which starts
 * the SDK's reconnection at once instead of waiting for the browser to notice.
 * @param {{ reconnecting: boolean, phase: string, lastSnapshotAt: number|null, now: number, hidden?: boolean }} s
 */
export function isStale({ reconnecting, phase, lastSnapshotAt, now, hidden = false }, staleSeconds = RECONNECT.staleSeconds) {
  if (reconnecting || hidden || lastSnapshotAt === null) return false;
  if (phase !== 'waves' && phase !== 'pvpCountdown' && phase !== 'pvp') return false;
  return now - lastSnapshotAt > staleSeconds;
}
