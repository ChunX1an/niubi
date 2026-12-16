import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const LOCAL_DB_PATH = path.resolve(process.cwd(), '.local-trips-db.json');

function readLocalDb(): Record<string, unknown>[] {
  try {
    if (!fs.existsSync(LOCAL_DB_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalDb(trips: Record<string, unknown>[]) {
  try {
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(trips, null, 2), 'utf-8');
  } catch {
    // ignore local write errors
  }
}

function readJsonBody(req: NodeJS.ReadableStream): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

/**
 * Local dev middleware mirroring Cloudflare Worker endpoints:
 * - /api/resolve-maps-link: safely unshortens phone Google Maps links
 * - /api/trips/*: local JSON-backed cross-browser/incognito sync matching Cloudflare KV
 */
function wayfarerLocalApiPlugin(): Plugin {
  return {
    name: 'wayfarer-local-api',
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
            try {
              const nextParsed = new URL(nextUrl);
              if (
                nextParsed.hostname.includes('consent.google.') &&
                nextParsed.searchParams.get('continue')
              ) {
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

      server.middlewares.use('/api/trips', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');

        const reqUrl = new URL(req.url || '/', 'http://localhost');
        const subPath = reqUrl.pathname; // e.g., "/", "/invite/ABC", "/join", "/trip-123"
        const method = req.method || 'GET';

        try {
          // GET /api/trips?userId=...
          if ((subPath === '/' || subPath === '') && method === 'GET') {
            const userId = reqUrl.searchParams.get('userId')?.trim();
            const all = readLocalDb();
            const filtered = userId
              ? all.filter(
                  (t) =>
                    t.ownerId === userId ||
                    (Array.isArray(t.members) &&
                      t.members.some((m: { userId?: string }) => m.userId === userId))
                )
              : all;
            res.statusCode = 200;
            res.end(JSON.stringify({ trips: filtered, kvConfigured: true }));
            return;
          }

          // GET /api/trips/invite/<TOKEN>
          if (subPath.startsWith('/invite/') && method === 'GET') {
            const token = decodeURIComponent(subPath.slice('/invite/'.length)).trim().toUpperCase();
            const all = readLocalDb();
            const match = all.find(
              (t) =>
                Array.isArray(t.inviteLinks) &&
                t.inviteLinks.some(
                  (l: { token?: string; revoked?: boolean }) =>
                    l.token?.toUpperCase() === token && !l.revoked
                )
            );
            if (!match) {
              res.statusCode = 404;
              res.end(JSON.stringify({ found: false }));
              return;
            }
            res.statusCode = 200;
            res.end(
              JSON.stringify({
                found: true,
                trip: {
                  id: match.id,
                  name: match.name,
                  destination: match.destination,
                  startDate: match.startDate,
                  endDate: match.endDate,
                  travellersCount: match.travellersCount,
                  memberCount: Array.isArray(match.members) ? match.members.length : 1,
                },
              })
            );
            return;
          }

          // POST /api/trips/join
          if (subPath === '/join' && method === 'POST') {
            const body = await readJsonBody(req);
            const token = String(body.token || '').trim().toUpperCase();
            const user = body.user as Record<string, string> | undefined;
            if (!token || !user?.userId || !user?.name) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, message: 'Missing invite code or name.' }));
              return;
            }

            const all = readLocalDb();
            const idx = all.findIndex(
              (t) =>
                Array.isArray(t.inviteLinks) &&
                t.inviteLinks.some(
                  (l: { token?: string; revoked?: boolean }) =>
                    l.token?.toUpperCase() === token && !l.revoked
                )
            );
            if (idx === -1) {
              res.statusCode = 404;
              res.end(
                JSON.stringify({
                  ok: false,
                  message: 'Invitation link is invalid or has been revoked.',
                })
              );
              return;
            }

            const trip = all[idx];
            const members = Array.isArray(trip.members) ? [...trip.members] : [];
            const exists = members.some((m: { userId?: string }) => m.userId === user.userId);
            if (!exists) {
              members.push({
                userId: user.userId,
                name: String(user.name).trim(),
                email: String(user.email || ''),
                avatarColor: String(user.avatarColor || '#0284c7'),
                initials: String(user.initials || 'TR'),
                role: 'member',
                joinedAt: new Date().toISOString(),
              });
            }

            const updatedTrip = { ...trip, members, updatedAt: new Date().toISOString() };
            all[idx] = updatedTrip;
            writeLocalDb(all);
            const tripName = String(trip.name || 'Trip');
            res.statusCode = 200;
            res.end(
              JSON.stringify({
                ok: true,
                trip: updatedTrip,
                message: exists
                  ? `Opened "${tripName}" as ${user.name}.`
                  : `Joined "${tripName}" as ${user.name}!`,
              })
            );
            return;
          }

          // PUT /api/trips/<id>
          if (subPath.length > 1 && method === 'PUT') {
            const tripId = decodeURIComponent(subPath.slice(1));
            const incoming = await readJsonBody(req);
            if (!incoming || incoming.id !== tripId) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Trip ID mismatch.' }));
              return;
            }
            const all = readLocalDb();
            const idx = all.findIndex((t) => t.id === tripId);
            const nextTrip = { ...incoming, updatedAt: new Date().toISOString() };
            if (idx === -1) {
              all.unshift(nextTrip);
            } else {
              all[idx] = nextTrip;
            }
            writeLocalDb(all);
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true, trip: nextTrip }));
            return;
          }

          // DELETE /api/trips/<id>
          if (subPath.length > 1 && method === 'DELETE') {
            const tripId = decodeURIComponent(subPath.slice(1));
            const all = readLocalDb();
            writeLocalDb(all.filter((t) => t.id !== tripId));
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true }));
            return;
          }

          res.statusCode = 404;
          res.end(JSON.stringify({ error: 'Not found' }));
        } catch {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'Local sync API error' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), wayfarerLocalApiPlugin()],
});
