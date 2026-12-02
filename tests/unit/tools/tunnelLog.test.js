// `npm run online` must show the players' link, never cloudflared's own API address.
import { describe, it, expect } from 'vitest';
import { findTunnelUrl, tunnelErrors } from '../../../tools/tunnelLog.js';

// Lines in the shape cloudflared prints them.
const API_ERROR = '2026-12-02T15:01:02Z ERR Error requesting quick Tunnel error="failed to request quick Tunnel: Post \\"https://api.trycloudflare.com/tunnel\\": dial tcp: lookup api.trycloudflare.com: no such host"';
const REQUESTING = '2026-12-02T15:01:01Z INF Requesting new quick Tunnel on trycloudflare.com...';
const URL_BOX = '2026-12-02T15:01:05Z INF |  https://shell-brave-river-coast.trycloudflare.com                                |';

describe('cloudflared log', () => {
  it('ignores the api.trycloudflare.com address in an error', () => {
    expect(findTunnelUrl(API_ERROR)).toBe(null);
    expect(findTunnelUrl(REQUESTING)).toBe(null);
  });

  it('finds the players\' link once the tunnel is up', () => {
    expect(findTunnelUrl([REQUESTING, URL_BOX].join('\n'))).toBe('https://shell-brave-river-coast.trycloudflare.com');
  });

  it('picks out the error lines and leaves the info lines', () => {
    expect(tunnelErrors([REQUESTING, API_ERROR, URL_BOX].join('\n'))).toEqual([API_ERROR]);
  });
});
