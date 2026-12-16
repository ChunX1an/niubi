import type {
  Coordinates,
  ItineraryItem,
  LocationPoint,
  RouteLeg,
  RouteOptimizationSuggestion,
  RouteSummary,
} from '../types/travel';

/**
 * 100% Free Routing Service powered by OSRM (Open Source Routing Machine) over HTTPS,
 * with automatic instant local Haversine fallback when offline or rate-limited.
 */
export interface IRoutingService {
  calculateDayRoute(
    items: ItineraryItem[],
    startPoint?: LocationPoint | null,
    endPoint?: LocationPoint | null
  ): RouteSummary;
  fetchRoadRoute(
    items: ItineraryItem[],
    startPoint?: LocationPoint | null,
    endPoint?: LocationPoint | null,
    signal?: AbortSignal
  ): Promise<RouteSummary>;
  optimizeDayRoute(
    items: ItineraryItem[],
    startPoint?: LocationPoint | null,
    endPoint?: LocationPoint | null
  ): RouteOptimizationSuggestion | null;
}

const EARTH_RADIUS_KM = 6371;
const ROAD_DETOUR_FACTOR = 1.28;
const AVG_DRIVING_SPEED_KMH = 30;
const OSRM_BASE_URL = 'https://router.project-osrm.org/route/v1/driving';

export function haversineDistanceKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_KM * c * ROAD_DETOUR_FACTOR;
}

export function estimateDrivingMinutes(distanceKm: number): number {
  if (distanceKm < 0.05) return 0;
  return Math.max(3, Math.round((distanceKm / AVG_DRIVING_SPEED_KMH) * 60 + 2));
}

function buildLocalRouteSummary(
  items: ItineraryItem[],
  startPoint?: LocationPoint | null,
  endPoint?: LocationPoint | null
): RouteSummary {
  const stops: RouteSummary['stops'] = [];

  if (startPoint) {
    stops.push({
      id: '__start__',
      label: startPoint.name,
      type: 'start',
      coordinates: startPoint.coordinates,
    });
  }

  for (const item of items) {
    stops.push({
      id: item.id,
      label: item.name,
      type: 'activity',
      coordinates: item.location.coordinates,
      category: item.category,
    });
  }

  if (endPoint) {
    stops.push({
      id: '__end__',
      label: endPoint.name,
      type: 'end',
      coordinates: endPoint.coordinates,
    });
  }

  const legs: RouteLeg[] = [];
  let totalDistanceKm = 0;
  let totalDurationMinutes = 0;

  for (let i = 0; i < stops.length - 1; i++) {
    const from = stops[i];
    const to = stops[i + 1];
    const dist = Number(haversineDistanceKm(from.coordinates, to.coordinates).toFixed(2));
    const mins = estimateDrivingMinutes(dist);
    legs.push({
      fromName: from.label,
      toName: to.label,
      distanceKm: dist,
      durationMinutes: mins,
    });
    totalDistanceKm += dist;
    totalDurationMinutes += mins;
  }

  return {
    stops,
    legs,
    totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
    totalDurationMinutes,
    geometry: stops.map((s) => [s.coordinates.lat, s.coordinates.lng]),
    source: 'local',
  };
}

function routeDistance(
  items: ItineraryItem[],
  startPoint?: LocationPoint | null,
  endPoint?: LocationPoint | null
): number {
  if (items.length === 0) return 0;
  let total = 0;
  let prev: Coordinates | null = startPoint ? startPoint.coordinates : null;

  for (const item of items) {
    if (prev) {
      total += haversineDistanceKm(prev, item.location.coordinates);
    }
    prev = item.location.coordinates;
  }

  if (endPoint && prev) {
    total += haversineDistanceKm(prev, endPoint.coordinates);
  }
  return total;
}

function solveOptimizedOrder(
  items: ItineraryItem[],
  startPoint?: LocationPoint | null,
  endPoint?: LocationPoint | null
): ItineraryItem[] {
  if (items.length <= 2) return [...items];

  if (items.length <= 7) {
    let bestOrder = [...items];
    let bestDist = routeDistance(bestOrder, startPoint, endPoint);

    const permute = (arr: ItineraryItem[], l: number) => {
      if (l === arr.length - 1) {
        const d = routeDistance(arr, startPoint, endPoint);
        if (d + 0.001 < bestDist) {
          bestDist = d;
          bestOrder = [...arr];
        }
        return;
      }
      for (let i = l; i < arr.length; i++) {
        [arr[l], arr[i]] = [arr[i], arr[l]];
        permute(arr, l + 1);
        [arr[l], arr[i]] = [arr[i], arr[l]];
      }
    };
    permute([...items], 0);
    return bestOrder;
  }

  const remaining = [...items];
  const ordered: ItineraryItem[] = [];
  let currentCoord: Coordinates = startPoint
    ? startPoint.coordinates
    : remaining.shift()!.location.coordinates;

  if (!startPoint) {
    ordered.push(items[0]);
  }

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineDistanceKm(currentCoord, remaining[i].location.coordinates);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    currentCoord = next.location.coordinates;
  }

  let improved = true;
  let best = ordered;
  let bestDist = routeDistance(best, startPoint, endPoint);

  while (improved) {
    improved = false;
    for (let i = 0; i < best.length - 1; i++) {
      for (let k = i + 1; k < best.length; k++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, k + 1).reverse(),
          ...best.slice(k + 1),
        ];
        const candDist = routeDistance(candidate, startPoint, endPoint);
        if (candDist + 0.01 < bestDist) {
          best = candidate;
          bestDist = candDist;
          improved = true;
        }
      }
    }
  }

  return best;
}

interface OsrmResponse {
  code?: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry?: {
      coordinates?: Array<[number, number]>;
    };
    legs?: Array<{
      distance: number;
      duration: number;
    }>;
  }>;
}

export const routingService: IRoutingService = {
  calculateDayRoute(items, startPoint, endPoint) {
    return buildLocalRouteSummary(items, startPoint, endPoint);
  },

  async fetchRoadRoute(items, startPoint, endPoint, signal) {
    const localSummary = buildLocalRouteSummary(items, startPoint, endPoint);
    if (localSummary.stops.length < 2) return localSummary;

    const coordParam = localSummary.stops
      .map((s) => `${s.coordinates.lng.toFixed(6)},${s.coordinates.lat.toFixed(6)}`)
      .join(';');

    const url = `${OSRM_BASE_URL}/${coordParam}?overview=full&geometries=geojson`;

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 6000);
      const onExternalAbort = () => controller.abort();
      signal?.addEventListener('abort', onExternalAbort, { once: true });

      const response = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);

      if (!response.ok) return localSummary;

      const data = (await response.json()) as OsrmResponse;
      const route = data?.code === 'Ok' ? data.routes?.[0] : undefined;
      if (!route || !Array.isArray(route.geometry?.coordinates)) {
        return localSummary;
      }

      const geometry: Array<[number, number]> = route.geometry.coordinates
        .filter(
          (pair): pair is [number, number] =>
            Array.isArray(pair) &&
            pair.length >= 2 &&
            Number.isFinite(pair[0]) &&
            Number.isFinite(pair[1])
        )
        .map(([lng, lat]) => [lat, lng]);

      const legs: RouteLeg[] = localSummary.stops.slice(0, -1).map((stop, idx) => {
        const osrmLeg = route.legs?.[idx];
        const distKm = osrmLeg
          ? Number((osrmLeg.distance / 1000).toFixed(2))
          : localSummary.legs[idx]?.distanceKm ?? 0;
        const mins = osrmLeg
          ? Math.max(1, Math.round(osrmLeg.duration / 60))
          : localSummary.legs[idx]?.durationMinutes ?? 0;
        return {
          fromName: stop.label,
          toName: localSummary.stops[idx + 1].label,
          distanceKm: distKm,
          durationMinutes: mins,
        };
      });

      return {
        stops: localSummary.stops,
        legs,
        totalDistanceKm: Number((route.distance / 1000).toFixed(2)),
        totalDurationMinutes: Math.max(1, Math.round(route.duration / 60)),
        geometry: geometry.length >= 2 ? geometry : localSummary.geometry,
        source: 'osrm',
      };
    } catch {
      return localSummary;
    }
  },

  optimizeDayRoute(items, startPoint, endPoint) {
    if (items.length < 2) return null;
    const originalRoute = buildLocalRouteSummary(items, startPoint, endPoint);
    const optimizedItems = solveOptimizedOrder(items, startPoint, endPoint);
    const optimizedRoute = buildLocalRouteSummary(optimizedItems, startPoint, endPoint);

    const distanceSavedKm = Number(
      Math.max(0, originalRoute.totalDistanceKm - optimizedRoute.totalDistanceKm).toFixed(2)
    );
    const timeSavedMinutes = Math.max(
      0,
      originalRoute.totalDurationMinutes - optimizedRoute.totalDurationMinutes
    );

    return {
      originalOrderIds: items.map((i) => i.id),
      optimizedOrderIds: optimizedItems.map((i) => i.id),
      originalRoute,
      optimizedRoute,
      distanceSavedKm,
      timeSavedMinutes,
    };
  },
};
