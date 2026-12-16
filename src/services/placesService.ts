import type { ActivityCategory, Coordinates, LocationPoint, PlaceResult } from '../types/travel';

/**
 * 100% Free Place Discovery & Geocoding Service powered by Official OpenStreetMap Nominatim
 * over HTTPS (no API key, no credit card, no trackers), with in-memory caching.
 */
export interface IPlacesService {
  searchPlaces(
    query: string,
    category?: ActivityCategory | 'all',
    destinationHint?: string,
    biasCoordinates?: Coordinates
  ): Promise<PlaceResult[]>;
}

export interface LocationSuggestion extends LocationPoint {
  id: string;
  subtitle: string;
  category?: string;
}

const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';

export interface ParsedMapsLink {
  name?: string;
  coordinates?: Coordinates;
  queryFallback?: string;
  isShortLink?: boolean;
  shortUrl?: string;
  extractedTextHint?: string;
}

/**
 * Parses full Google Maps URLs, phone-shared maps.app.goo.gl links (even with surrounding text),
 * or raw "lat, lng" coordinates completely safely (no API key needed).
 */
export function parseGoogleMapsInput(input: string): ParsedMapsLink | null {
  const text = input.trim();
  if (!text) return null;

  // 1. Raw coordinates like "5.41413, 100.32875"
  const rawCoordMatch = text.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  if (rawCoordMatch) {
    const lat = Number.parseFloat(rawCoordMatch[1]);
    const lng = Number.parseFloat(rawCoordMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { coordinates: { lat, lng } };
    }
  }

  // Extract any embedded URL from phone share text (e.g. "Jonker Street\nhttps://maps.app.goo.gl/xyz")
  const urlMatch = text.match(/https?:\/\/[^\s]+/i);
  const extractedUrl = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : '';
  const surroundingText = urlMatch
    ? text.replace(urlMatch[0], '').replace(/\s+/g, ' ').trim()
    : '';

  // 2. Shortened phone Google Maps links (maps.app.goo.gl or goo.gl/maps)
  if (extractedUrl && /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(extractedUrl)) {
    return {
      isShortLink: true,
      shortUrl: extractedUrl,
      extractedTextHint: surroundingText || undefined,
    };
  }

  // 3. Full Google Maps URLs (desktop or mobile, including maps.google.com)
  const targetUrl = extractedUrl || text;
  if (!/(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(targetUrl)) {
    return null;
  }

  let name: string | undefined = surroundingText || undefined;
  let coordinates: Coordinates | undefined;
  let queryFallback: string | undefined;

  // Extract place name from /maps/place/<Place+Name>/
  const placeMatch = targetUrl.match(/\/maps\/place\/([^/?#]+)/i);
  if (placeMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
      if (decoded && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(decoded)) {
        name = decoded;
      }
    } catch {
      // ignore malformed encoding
    }
  }

  // Prefer exact pin coordinates (!3d<lat>!4d<lng>) over camera center (@<lat>,<lng>)
  const pinMatch = targetUrl.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (pinMatch) {
    const lat = Number.parseFloat(pinMatch[1]);
    const lng = Number.parseFloat(pinMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      coordinates = { lat, lng };
    }
  }

  if (!coordinates) {
    const atMatch = targetUrl.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
    if (atMatch) {
      const lat = Number.parseFloat(atMatch[1]);
      const lng = Number.parseFloat(atMatch[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        coordinates = { lat, lng };
      }
    }
  }

  // Check ?q= or ?query= params
  try {
    const url = new URL(targetUrl);
    const qParam = url.searchParams.get('query') || url.searchParams.get('q') || url.searchParams.get('ll');
    if (qParam) {
      const qCoord = qParam.trim().match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
      if (qCoord && !coordinates) {
        coordinates = {
          lat: Number.parseFloat(qCoord[1]),
          lng: Number.parseFloat(qCoord[2]),
        };
      } else if (!name) {
        name = qParam.trim();
        queryFallback = qParam.trim();
      }
    }
  } catch {
    // ignore URL parse errors
  }

  if (!coordinates && !name && !queryFallback) return null;
  return { name, coordinates, queryFallback: queryFallback || (!coordinates ? name : undefined) };
}

export async function reverseGeocode(coords: Coordinates): Promise<{ name: string; address: string } | null> {
  const params = new URLSearchParams({
    lat: coords.lat.toFixed(6),
    lon: coords.lng.toFixed(6),
    format: 'jsonv2',
    'accept-language': 'en',
  });

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${NOMINATIM_REVERSE_URL}?${params.toString()}`, {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as NominatimItem;
    const address = data.display_name || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
    const name =
      (data.name && data.name.trim()) ||
      address.split(',')[0].trim() ||
      'Pinned Location';
    return { name, address };
  } catch {
    window.clearTimeout(timer);
    return null;
  }
}

async function expandShortMapsLink(shortUrl: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(
      `/api/resolve-maps-link?url=${encodeURIComponent(shortUrl)}`,
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { resolvedUrl?: string };
    return typeof data.resolvedUrl === 'string' ? data.resolvedUrl : null;
  } catch {
    window.clearTimeout(timer);
    return null;
  }
}

export async function resolveGoogleMapsLink(input: string): Promise<{
  status: 'resolved' | 'short_link' | 'not_a_link';
  location?: LocationSuggestion;
}> {
  let parsed = parseGoogleMapsInput(input);
  if (!parsed) return { status: 'not_a_link' };

  // Expand phone maps.app.goo.gl short links via our safe local resolver endpoint
  if (parsed.isShortLink && parsed.shortUrl) {
    const expanded = await expandShortMapsLink(parsed.shortUrl);
    if (expanded) {
      const reparsed = parseGoogleMapsInput(expanded);
      if (reparsed && !reparsed.isShortLink) {
        parsed = {
          ...reparsed,
          name: reparsed.name || parsed.extractedTextHint,
        };
      } else if (parsed.extractedTextHint) {
        parsed = { name: parsed.extractedTextHint, queryFallback: parsed.extractedTextHint };
      } else {
        return { status: 'short_link' };
      }
    } else if (parsed.extractedTextHint) {
      // Fallback if hosted purely statically without /api/resolve-maps-link: geocode the shared place name
      parsed = { name: parsed.extractedTextHint, queryFallback: parsed.extractedTextHint };
    } else {
      return { status: 'short_link' };
    }
  }

  let coords = parsed.coordinates;
  let name = parsed.name;
  let address = '';

  if (coords) {
    const rev = await reverseGeocode(coords);
    if (rev) {
      if (!name) name = rev.name;
      address = rev.address;
    }
  } else if (parsed.queryFallback) {
    // Split comma-separated Google Maps query (e.g. "BM Duck Egg Char Koay Teow, 14000 Bukit Mertajam, Penang")
    const parts = parsed.queryFallback
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length > 1) {
      name = parts[0];
      address = parts.slice(1).join(', ');
    }

    // Progressively try full query first, then street/postcode/area if small shop isn't indexed in OSM
    for (let start = 0; start < parts.length; start++) {
      const candidateQuery = parts.slice(start).join(', ');
      const hits = await autocompleteLocations(candidateQuery);
      if (hits[0]) {
        coords = hits[0].coordinates;
        if (!name) name = hits[0].name;
        if (!address) address = hits[0].address;
        break;
      }
    }
  }

  if (!coords) return { status: 'not_a_link' };

  const finalName = name || 'Google Maps Pin';
  const finalAddress =
    address || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;

  return {
    status: 'resolved',
    location: {
      id: `gmaps-${coords.lat.toFixed(5)}-${coords.lng.toFixed(5)}`,
      name: finalName,
      address: finalAddress,
      subtitle: finalAddress,
      coordinates: coords,
    },
  };
}

const locationCache = new Map<string, LocationSuggestion[]>();
const placesCache = new Map<string, PlaceResult[]>();

/**
 * Generates a free, official Google Maps search deep-link (no API key required)
 * so users can view live Google reviews & photos directly in a new tab.
 */
export function buildGoogleMapsReviewUrl(name: string, address: string): string {
  const q = encodeURIComponent(`${name} ${address}`.trim());
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

interface NominatimItem {
  place_id?: number;
  osm_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  address?: {
    road?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    country?: string;
  };
}

function buildViewbox(center?: Coordinates, delta = 0.25): string | null {
  if (!center) return null;
  const left = (center.lng - delta).toFixed(4);
  const top = (center.lat + delta).toFixed(4);
  const right = (center.lng + delta).toFixed(4);
  const bottom = (center.lat - delta).toFixed(4);
  return `${left},${top},${right},${bottom}`;
}

async function fetchNominatim(
  query: string,
  limit = 10,
  biasCoordinates?: Coordinates
): Promise<NominatimItem[]> {
  const q = query.trim();
  if (!q) return [];

  const params = new URLSearchParams({
    q,
    format: 'jsonv2',
    limit: String(limit),
    addressdetails: '1',
    'accept-language': 'en',
  });

  const viewbox = buildViewbox(biasCoordinates);
  if (viewbox) {
    params.set('viewbox', viewbox);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${NOMINATIM_SEARCH_URL}?${params.toString()}`, {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    return Array.isArray(data) ? (data as NominatimItem[]) : [];
  } catch {
    window.clearTimeout(timer);
    return [];
  }
}

function mapNominatimCategory(category?: string, type?: string): ActivityCategory {
  const c = (category || '').toLowerCase();
  const t = (type || '').toLowerCase();
  if (t.includes('cafe') || t.includes('coffee') || t.includes('bakery')) return 'cafe';
  if (
    t.includes('restaurant') ||
    t.includes('fast_food') ||
    t.includes('food') ||
    t.includes('bar') ||
    t.includes('pub') ||
    t.includes('hawker')
  ) {
    return 'restaurant';
  }
  if (
    c === 'tourism' ||
    c === 'historic' ||
    t.includes('museum') ||
    t.includes('temple') ||
    t.includes('shrine') ||
    t.includes('attraction') ||
    t.includes('viewpoint') ||
    t.includes('monument') ||
    t.includes('gallery')
  ) {
    return 'attraction';
  }
  return 'activity';
}

function formatSubtitle(item: NominatimItem): string {
  const a = item.address;
  if (!a) return item.display_name || '';
  const parts = [a.city || a.town || a.village || a.suburb, a.state, a.country].filter(Boolean);
  return parts.join(', ') || item.display_name || '';
}

function itemToLocationSuggestion(item: NominatimItem, idx: number): LocationSuggestion | null {
  const lat = Number.parseFloat(item.lat ?? '');
  const lng = Number.parseFloat(item.lon ?? '');
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const name =
    (item.name && item.name.trim()) ||
    (item.display_name ? item.display_name.split(',')[0].trim() : '');
  if (!name) return null;

  return {
    id: `nom-${item.place_id ?? item.osm_id ?? idx}`,
    name,
    address: item.display_name || name,
    subtitle: formatSubtitle(item),
    coordinates: { lat, lng },
    category: item.type || item.category,
  };
}

export async function autocompleteLocations(
  query: string,
  biasCoordinates?: Coordinates
): Promise<LocationSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const cacheKey = `${q.toLowerCase()}|${biasCoordinates ? `${biasCoordinates.lat.toFixed(2)},${biasCoordinates.lng.toFixed(2)}` : ''}`;
  const cached = locationCache.get(cacheKey);
  if (cached) return cached;

  const raw = await fetchNominatim(q, 6, biasCoordinates);
  const seen = new Set<string>();
  const results: LocationSuggestion[] = [];

  raw.forEach((item, idx) => {
    const mapped = itemToLocationSuggestion(item, idx);
    if (!mapped) return;
    const key = `${mapped.name.toLowerCase()}|${mapped.subtitle.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(mapped);
  });

  if (results.length > 0) {
    locationCache.set(cacheKey, results);
  }
  return results;
}

export async function searchMapLocations(
  query: string,
  destinationHint: string,
  mapCenter?: Coordinates
): Promise<{
  results: LocationSuggestion[];
  notice?: string;
}> {
  const q = query.trim();
  if (q.length < 2) return { results: [] };

  // 1. Check if the user pasted a phone/desktop Google Maps link or raw coordinates
  const linkRes = await resolveGoogleMapsLink(q);
  if (linkRes.status === 'resolved' && linkRes.location) {
    return { results: [linkRes.location] };
  }
  if (linkRes.status === 'short_link') {
    return {
      results: [],
      notice:
        'Could not expand this short maps.app.goo.gl link. Make sure you are running locally or paste the full google.com/maps URL / coordinates.',
    };
  }

  // 2. Search nearby matching places (e.g. "McDonald's" -> every nearby McDonald's in the destination)
  const searchQuery =
    destinationHint && !q.toLowerCase().includes(destinationHint.toLowerCase().split(',')[0])
      ? `${q} ${destinationHint}`
      : q;

  const raw = await fetchNominatim(searchQuery, 15, mapCenter);
  const seen = new Set<string>();
  const mapped: LocationSuggestion[] = [];

  raw.forEach((item, idx) => {
    const loc = itemToLocationSuggestion(item, idx);
    if (!loc) return;
    // Deduplicate by coordinate grid (~50m) so multiple branches of McDonald's ALL show up!
    const key = `${loc.name.toLowerCase()}|${loc.coordinates.lat.toFixed(3)}|${loc.coordinates.lng.toFixed(3)}`;
    if (seen.has(key)) return;
    seen.add(key);
    mapped.push(loc);
  });

  // Fallback without destination appended if user searched a place in another city/area
  if (mapped.length === 0 && searchQuery !== q) {
    const broader = await fetchNominatim(q, 12, mapCenter);
    broader.forEach((item, idx) => {
      const loc = itemToLocationSuggestion(item, idx);
      if (!loc) return;
      const key = `${loc.name.toLowerCase()}|${loc.coordinates.lat.toFixed(3)}|${loc.coordinates.lng.toFixed(3)}`;
      if (seen.has(key)) return;
      seen.add(key);
      mapped.push(loc);
    });
  }

  return {
    results: mapped,
    notice: mapped.length === 0 ? `No places found for "${q}". Try another name or paste a Google Maps link.` : undefined,
  };
}

export async function geocodePlace(query: string): Promise<Coordinates | null> {
  const results = await autocompleteLocations(query);
  return results[0]?.coordinates ?? null;
}

const accommodationCache = new Map<string, LocationSuggestion[]>();

export async function searchNearbyAccommodations(
  destination: string,
  biasCoordinates?: Coordinates
): Promise<LocationSuggestion[]> {
  const dest = destination.trim();
  if (!dest) return [];

  const cacheKey = dest.toLowerCase();
  const cached = accommodationCache.get(cacheKey);
  if (cached) return cached;

  const queries = [
    `hotel in ${dest}`,
    `resort in ${dest}`,
    `guesthouse in ${dest}`,
    `hostel in ${dest}`,
  ];

  const seen = new Set<string>();
  const allStays: LocationSuggestion[] = [];

  for (const q of queries) {
    const raw = await fetchNominatim(q, 10, biasCoordinates);
    raw.forEach((item, idx) => {
      const mapped = itemToLocationSuggestion(item, idx);
      if (!mapped) return;
      const key = mapped.name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      allStays.push(mapped);
    });
  }

  if (allStays.length > 0) {
    accommodationCache.set(cacheKey, allStays);
  }
  return allStays;
}

const CURATED_PLACES: PlaceResult[] = [
  {
    id: 'place-tokyo-sensoji',
    name: 'Senso-ji Temple',
    category: 'attraction',
    address: '2-3-1 Asakusa, Taito City, Tokyo 111-0032, Japan',
    city: 'Tokyo',
    coordinates: { lat: 35.7148, lng: 139.7967 },
    rating: 4.6,
    reviewCount: 68420,
    priceLevel: '$',
    openingHours: ['Mon–Sun: 6:00 AM – 5:00 PM', 'Grounds open 24 hours'],
    isOpenNow: true,
    description: 'Tokyo’s oldest Buddhist temple, approached via the bustling Nakamise shopping street.',
    reviews: [
      { author: 'Mei Lin', rating: 5, relativeTime: '2 weeks ago', text: 'Stunning lantern gate! Go early before 8 AM to beat the tour groups.' },
    ],
    source: 'curated',
  },
  {
    id: 'place-tokyo-tsukiji',
    name: 'Tsukiji Outer Market',
    category: 'restaurant',
    address: '4-16-2 Tsukiji, Chuo City, Tokyo 104-0045, Japan',
    city: 'Tokyo',
    coordinates: { lat: 35.6655, lng: 139.7707 },
    rating: 4.5,
    reviewCount: 41200,
    priceLevel: '$$',
    openingHours: ['Mon–Sat: 5:00 AM – 2:00 PM', 'Sun: 8:00 AM – 2:00 PM'],
    isOpenNow: true,
    description: 'Iconic morning food market famous for fresh sashimi bowls, tamagoyaki, and matcha.',
    reviews: [
      { author: 'Hannah R.', rating: 5, relativeTime: '3 weeks ago', text: 'Best uni and tuna donburi of our entire trip. Bring cash for smaller stalls.' },
    ],
    source: 'curated',
  },
  {
    id: 'place-tokyo-shibuya-sky',
    name: 'Shibuya Sky Observation Deck',
    category: 'attraction',
    address: '2-24-12 Shibuya, Shibuya City, Tokyo 150-6145, Japan',
    city: 'Tokyo',
    coordinates: { lat: 35.6585, lng: 139.7022 },
    rating: 4.7,
    reviewCount: 29500,
    priceLevel: '$$',
    openingHours: ['Mon–Sun: 10:00 AM – 10:30 PM'],
    isOpenNow: true,
    description: '360-degree open-air rooftop observatory overlooking Shibuya Crossing and Mt. Fuji on clear days.',
    reviews: [
      { author: 'Priya S.', rating: 5, relativeTime: '1 week ago', text: 'Sunset tickets sell out fast—book ahead! Unforgettable skyline views.' },
    ],
    source: 'curated',
  },
  {
    id: 'place-tokyo-ichiran',
    name: 'Ichiran Ramen Shibuya',
    category: 'restaurant',
    address: '1-22-7 Jinnan, Shibuya City, Tokyo 150-0041, Japan',
    city: 'Tokyo',
    coordinates: { lat: 35.6611, lng: 139.701 },
    rating: 4.4,
    reviewCount: 15800,
    priceLevel: '$',
    openingHours: ['Mon–Sun: Open 24 hours'],
    isOpenNow: true,
    description: 'Customizable Hakata-style tonkotsu ramen served in signature solo flavor-focus booths.',
    reviews: [
      { author: 'Lucas W.', rating: 5, relativeTime: '5 days ago', text: 'Rich broth and super fast service even at midnight.' },
    ],
    source: 'curated',
  },
  {
    id: 'place-tokyo-koffee',
    name: 'Koffee Mameya Omotesando',
    category: 'cafe',
    address: '4-15-3 Jingumae, Shibuya City, Tokyo 150-0001, Japan',
    city: 'Tokyo',
    coordinates: { lat: 35.6673, lng: 139.7107 },
    rating: 4.7,
    reviewCount: 4120,
    priceLevel: '$$',
    openingHours: ['Mon–Sun: 10:00 AM – 6:00 PM'],
    isOpenNow: true,
    description: 'Minimalist specialty coffee bar with bespoke pour-over guidance from expert baristas.',
    reviews: [
      { author: 'Ethan P.', rating: 5, relativeTime: '2 weeks ago', text: 'Like a sommelier experience for coffee. Incredible Kenyan pour-over.' },
    ],
    source: 'curated',
  },
  {
    id: 'place-tokyo-teamlab',
    name: 'teamLab Planets TOKYO',
    category: 'activity',
    address: '6-1-16 Toyosu, Koto City, Tokyo 135-0061, Japan',
    city: 'Tokyo',
    coordinates: { lat: 35.6491, lng: 139.7898 },
    rating: 4.6,
    reviewCount: 54900,
    priceLevel: '$$',
    openingHours: ['Mon–Sun: 9:00 AM – 10:00 PM'],
    isOpenNow: true,
    description: 'Immersive barefoot digital art museum where visitors walk through water and floating flowers.',
    reviews: [
      { author: 'Sofia G.', rating: 5, relativeTime: '1 week ago', text: 'Wear shorts or rollable pants! The floating orchid garden is magical.' },
    ],
    source: 'curated',
  },
];

function nominatimToPlaceResult(
  item: NominatimItem,
  idx: number,
  forcedCategory: ActivityCategory | 'all',
  destinationHint?: string
): PlaceResult | null {
  const lat = Number.parseFloat(item.lat ?? '');
  const lng = Number.parseFloat(item.lon ?? '');
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const name =
    (item.name && item.name.trim()) ||
    (item.display_name ? item.display_name.split(',')[0].trim() : '');
  if (!name) return null;

  const cat =
    forcedCategory !== 'all'
      ? forcedCategory
      : mapNominatimCategory(item.category, item.type);

  const city =
    item.address?.city ||
    item.address?.town ||
    item.address?.state ||
    destinationHint ||
    '';

  return {
    id: `osm-${item.place_id ?? item.osm_id ?? idx}`,
    name,
    category: cat,
    address: item.display_name || destinationHint || 'OpenStreetMap Location',
    city,
    coordinates: { lat, lng },
    rating: 4.5,
    reviewCount: 0,
    priceLevel: '$$',
    openingHours: ['Open Google Maps link below for live opening hours'],
    isOpenNow: true,
    description: `Real OpenStreetMap ${
      item.type ? item.type.replace(/_/g, ' ') : cat
    } in ${city || destinationHint || 'your destination'}.`,
    reviews: [],
    source: 'osm',
  };
}

export const placesService: IPlacesService = {
  async searchPlaces(query, category = 'all', destinationHint, biasCoordinates) {
    const q = query.trim();
    const dest = (destinationHint || '').trim();

    // Support pasting a Google Maps link or raw coordinates right into Discover!
    const linkRes = await resolveGoogleMapsLink(q);
    if (linkRes.status === 'resolved' && linkRes.location) {
      const loc = linkRes.location;
      return [
        {
          id: loc.id,
          name: loc.name,
          category: category === 'all' ? 'attraction' : category,
          address: loc.address,
          city: dest || '',
          coordinates: loc.coordinates,
          rating: 4.6,
          reviewCount: 0,
          priceLevel: '$$',
          openingHours: ['Open Google Maps link below for live opening hours'],
          isOpenNow: true,
          description: 'Imported directly from your pasted Google Maps link with exact coordinates.',
          reviews: [],
          source: 'osm',
        },
      ];
    }

    const cacheKey = `${q.toLowerCase()}|${category}|${dest.toLowerCase()}`;
    const cached = placesCache.get(cacheKey);
    if (cached) return cached;

    // Include curated places only if they match the destination or explicit query
    const curatedMatches = CURATED_PLACES.filter((place) => {
      const catMatch = category === 'all' || place.category === category;
      if (!catMatch) return false;
      if (q) {
        const ql = q.toLowerCase();
        return (
          place.name.toLowerCase().includes(ql) ||
          place.city.toLowerCase().includes(ql) ||
          place.address.toLowerCase().includes(ql)
        );
      }
      if (dest) {
        const dl = dest.toLowerCase();
        return (
          dl.includes(place.city.toLowerCase()) ||
          place.address.toLowerCase().includes(dl)
        );
      }
      return true;
    });

    // Build smart Nominatim queries for real nearby restaurants, cafes, attractions, or custom search
    const queriesToRun: Array<{ text: string; cat: ActivityCategory | 'all' }> = [];
    if (q) {
      const catTerm =
        category === 'restaurant'
          ? 'restaurant'
          : category === 'cafe'
          ? 'cafe'
          : category === 'attraction'
          ? 'attraction'
          : '';
      const searchText = [q, catTerm, dest].filter(Boolean).join(' ');
      queriesToRun.push({ text: searchText, cat: category });
    } else if (dest) {
      if (category === 'all') {
        queriesToRun.push({ text: `restaurant in ${dest}`, cat: 'restaurant' });
        queriesToRun.push({ text: `attraction in ${dest}`, cat: 'attraction' });
        queriesToRun.push({ text: `cafe in ${dest}`, cat: 'cafe' });
      } else if (category === 'restaurant') {
        queriesToRun.push({ text: `restaurant in ${dest}`, cat: 'restaurant' });
      } else if (category === 'cafe') {
        queriesToRun.push({ text: `cafe in ${dest}`, cat: 'cafe' });
      } else if (category === 'attraction') {
        queriesToRun.push({ text: `attraction in ${dest}`, cat: 'attraction' });
      } else {
        queriesToRun.push({ text: `museum in ${dest}`, cat: 'activity' });
      }
    }

    const liveResults: PlaceResult[] = [];
    const seenNames = new Set(curatedMatches.map((p) => p.name.toLowerCase()));

    for (const req of queriesToRun) {
      const items = await fetchNominatim(req.text, category === 'all' ? 5 : 12, biasCoordinates);
      items.forEach((item, idx) => {
        const mapped = nominatimToPlaceResult(item, idx, req.cat, dest);
        if (!mapped) return;
        const key = mapped.name.toLowerCase();
        if (seenNames.has(key)) return;
        seenNames.add(key);
        liveResults.push(mapped);
      });
    }

    const combined = [...curatedMatches, ...liveResults];
    if (combined.length > 0) {
      placesCache.set(cacheKey, combined);
    }
    return combined;
  },
};
