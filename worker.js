/**
 * Cloudflare Worker entrypoint for Wayfarer:
 * - Handles /api/resolve-maps-link to safely expand phone Google Maps short links
 *   (strictly whitelisted to maps.app.goo.gl and goo.gl only).
 * - Serves the built React + Vite static assets for all other routes.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/resolve-maps-link') {
      try {
        const target = url.searchParams.get('url')?.trim() || '';
        const parsed = new URL(target);
        const allowedHosts = new Set(['maps.app.goo.gl', 'goo.gl']);

        if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname.toLowerCase())) {
          return new Response(
            JSON.stringify({ error: 'Only official Google Maps short links are allowed.' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        let currentUrl = parsed.toString();
        for (let hop = 0; hop < 6; hop++) {
          const upstream = await fetch(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              'Accept-Language': 'en-US,en;q=0.9',
            },
          });

          const loc = upstream.headers.get('location');
          if (!loc) break;

          let nextUrl = new URL(loc, currentUrl).toString();
          try {
            const nextParsed = new URL(nextUrl);
            if (
              nextParsed.hostname.includes('consent.google.') &&
              nextParsed.searchParams.get('continue')
            ) {
              nextUrl = nextParsed.searchParams.get('continue');
            }
          } catch {
            // ignore URL parse errors
          }

          currentUrl = nextUrl;
          if (/(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(currentUrl)) {
            break;
          }
        }

        return new Response(JSON.stringify({ resolvedUrl: currentUrl }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      } catch {
        return new Response(JSON.stringify({ error: 'Unable to resolve link.' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // Serve static frontend files from ./dist
    return env.ASSETS.fetch(request);
  },
};
