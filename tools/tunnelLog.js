// Reads cloudflared's log for `npm run online` (tools/online.js). Pure, for unit tests.

/**
 * The public quick-tunnel link in a piece of cloudflared output, or null.
 * cloudflared also mentions https://api.trycloudflare.com, the address it asks for a
 * tunnel (often inside an error), which is not a link for players.
 * @param {string} text
 * @returns {string | null}
 */
export function findTunnelUrl(text) {
  const match = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(text);
  return match ? match[0] : null;
}

/**
 * The error lines in a piece of cloudflared output (it marks them " ERR "), trimmed.
 * @param {string} text
 * @returns {string[]}
 */
export function tunnelErrors(text) {
  return text.split('\n').filter((line) => /\sERR\s|error=/i.test(line)).map((line) => line.trim());
}
