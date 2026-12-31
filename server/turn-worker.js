/**
 * Cloudflare Worker: hands the game a password for Cloudflare's TURN relay that expires in a few hours.
 * The key that makes those passwords stays here. Secrets it needs: TURN_KEY_ID and TURN_KEY_API_TOKEN.
 */
const ALLOWED_ORIGIN = 'https://antrueda.github.io';
const TTL_SECONDS = 6 * 60 * 60;

export default {
  async fetch(request, env) {
    // Keeps other pages from using it, but not someone who fakes the header outside a browser.
    if (request.method !== 'GET' || request.headers.get('Origin') !== ALLOWED_ORIGIN) {
      return new Response('Forbidden', { status: 403 });
    }
    const headers = { 'Access-Control-Allow-Origin': ALLOWED_ORIGIN, 'Cache-Control': 'no-store' };
    const answer = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: TTL_SECONDS }),
      }
    );
    if (!answer.ok) return Response.json({ error: `TURN ${answer.status}` }, { status: 502, headers });
    const { iceServers } = await answer.json();
    // Browsers block port 53, and trying it only makes connecting slower.
    const usable = iceServers.map((s) => ({ ...s, urls: [s.urls].flat().filter((url) => !/:53(\?|$)/.test(url)) }));
    return Response.json({ iceServers: usable }, { headers });
  },
};
