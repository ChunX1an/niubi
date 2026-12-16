import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

/**
 * Local dev middleware to safely unshorten phone Google Maps links
 * (maps.app.goo.gl / goo.gl/maps) without CORS issues.
 * Strictly whitelisted to official Google Maps shortener hostnames only.
 */
function googleMapsShortLinkPlugin(): Plugin {
  return {
    name: 'google-maps-short-link-resolver',
    configureServer(server) {
      server.middlewares.use('/api/resolve-maps-link', async (req, res) => {
        try {
          const reqUrl = new URL(req.url || '', 'http://localhost');
          const target = reqUrl.searchParams.get('url')?.trim() || '';
          const parsed = new URL(target);

          const allowedHosts = new Set(['maps.app.goo.gl', 'goo.gl']);
          if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname.toLowerCase())) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Only official Google Maps short links are allowed.' }));
            return;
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

            // Unwrap Google consent interstitial redirect (?continue=https://www.google.com/maps/...)
            try {
              const nextParsed = new URL(nextUrl);
              if (nextParsed.hostname.includes('consent.google.') && nextParsed.searchParams.get('continue')) {
                nextUrl = nextParsed.searchParams.get('continue')!;
              }
            } catch {
              // ignore
            }

            currentUrl = nextUrl;
            if (/(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(currentUrl)) {
              break;
            }
          }

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ resolvedUrl: currentUrl }));
        } catch {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Unable to resolve link.' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), googleMapsShortLinkPlugin()],
});
