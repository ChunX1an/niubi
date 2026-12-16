/**
 * Cloudflare Worker entrypoint for Wayfarer:
 * 1. /api/resolve-maps-link — safely expands phone Google Maps short links (maps.app.goo.gl / goo.gl).
 * 2. /api/trips/* — real-time cross-device trip, member, invite & expense sync backed by Cloudflare KV (env.TRIPS_KV).
 * 3. All other requests — serves the built React + Vite static assets from ./dist.
 */

const TRIPS_KEY = 'wayfarer_all_trips_v1';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

async function readAllTrips(env) {
  if (!env.TRIPS_KV) return null;
  try {
    const raw = await env.TRIPS_KV.get(TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAllTrips(env, trips) {
  if (!env.TRIPS_KV) return false;
  await env.TRIPS_KV.put(TRIPS_KEY, JSON.stringify(trips));
  return true;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. Safe phone Google Maps short-link expander
    if (url.pathname === '/api/resolve-maps-link') {
      try {
        const target = url.searchParams.get('url')?.trim() || '';
        const parsed = new URL(target);
        const allowedHosts = new Set(['maps.app.goo.gl', 'goo.gl']);

        if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname.toLowerCase())) {
          return jsonResponse({ error: 'Only official Google Maps short links are allowed.' }, 400);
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

        return jsonResponse({ resolvedUrl: currentUrl });
      } catch {
        return jsonResponse({ error: 'Unable to resolve link.' }, 502);
      }
    }

    // 2. Cloud Trip Sync API (backed by Cloudflare KV binding `TRIPS_KV`)
    if (url.pathname.startsWith('/api/trips')) {
      if (!env.TRIPS_KV) {
        return jsonResponse(
          {
            error: 'Cloudflare KV binding TRIPS_KV is not configured yet.',
            kvConfigured: false,
          },
          503
        );
      }

      // GET /api/trips?userId=<id> — fetch all trips accessible by this user
      if (url.pathname === '/api/trips' && request.method === 'GET') {
        const userId = url.searchParams.get('userId')?.trim();
        const all = (await readAllTrips(env)) || [];
        const filtered = userId
          ? all.filter(
              (t) =>
                t.ownerId === userId ||
                (Array.isArray(t.members) && t.members.some((m) => m.userId === userId))
            )
          : all;
        return jsonResponse({ trips: filtered, kvConfigured: true });
      }

      // GET /api/trips/invite/<TOKEN> — preview trip info for an invite link
      if (url.pathname.startsWith('/api/trips/invite/') && request.method === 'GET') {
        const token = decodeURIComponent(url.pathname.slice('/api/trips/invite/'.length))
          .trim()
          .toUpperCase();
        const all = (await readAllTrips(env)) || [];
        const match = all.find(
          (t) =>
            Array.isArray(t.inviteLinks) &&
            t.inviteLinks.some((l) => l.token?.toUpperCase() === token && !l.revoked)
        );
        if (!match) {
          return jsonResponse({ found: false }, 404);
        }
        return jsonResponse({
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
        });
      }

      // POST /api/trips/join — join a trip with an active invite token and the joiner's own profile
      if (url.pathname === '/api/trips/join' && request.method === 'POST') {
        try {
          const body = await request.json();
          const token = String(body?.token || '').trim().toUpperCase();
          const user = body?.user;
          if (!token || !user?.userId || !user?.name) {
            return jsonResponse({ ok: false, message: 'Missing invite code or name.' }, 400);
          }

          const all = (await readAllTrips(env)) || [];
          const idx = all.findIndex(
            (t) =>
              Array.isArray(t.inviteLinks) &&
              t.inviteLinks.some((l) => l.token?.toUpperCase() === token && !l.revoked)
          );
          if (idx === -1) {
            return jsonResponse(
              { ok: false, message: 'Invitation link is invalid or has been revoked.' },
              404
            );
          }

          const trip = all[idx];
          const members = Array.isArray(trip.members) ? [...trip.members] : [];
          const exists = members.some((m) => m.userId === user.userId);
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

          const updatedTrip = {
            ...trip,
            members,
            updatedAt: new Date().toISOString(),
          };
          all[idx] = updatedTrip;
          await writeAllTrips(env, all);

          return jsonResponse({
            ok: true,
            trip: updatedTrip,
            message: exists
              ? `Opened "${updatedTrip.name}" as ${user.name}.`
              : `Joined "${updatedTrip.name}" as ${user.name}!`,
          });
        } catch {
          return jsonResponse({ ok: false, message: 'Invalid join request.' }, 400);
        }
      }

      // PUT /api/trips/<id> — create or update a trip
      if (url.pathname.startsWith('/api/trips/') && request.method === 'PUT') {
        try {
          const tripId = decodeURIComponent(url.pathname.slice('/api/trips/'.length));
          const incoming = await request.json();
          if (!incoming || incoming.id !== tripId) {
            return jsonResponse({ error: 'Trip ID mismatch.' }, 400);
          }
          const all = (await readAllTrips(env)) || [];
          const idx = all.findIndex((t) => t.id === tripId);
          const nextTrip = { ...incoming, updatedAt: new Date().toISOString() };
          if (idx === -1) {
            all.unshift(nextTrip);
          } else {
            all[idx] = nextTrip;
          }
          await writeAllTrips(env, all);
          return jsonResponse({ ok: true, trip: nextTrip });
        } catch {
          return jsonResponse({ error: 'Failed to save trip.' }, 400);
        }
      }

      // DELETE /api/trips/<id> — delete a trip
      if (url.pathname.startsWith('/api/trips/') && request.method === 'DELETE') {
        const tripId = decodeURIComponent(url.pathname.slice('/api/trips/'.length));
        const all = (await readAllTrips(env)) || [];
        const next = all.filter((t) => t.id !== tripId);
        await writeAllTrips(env, next);
        return jsonResponse({ ok: true });
      }
    }

    // 3. Serve static frontend files from ./dist
    return env.ASSETS.fetch(request);
  },
};
