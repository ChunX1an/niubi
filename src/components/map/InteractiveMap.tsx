import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Clock,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Route,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  geocodePlace,
  searchMapLocations,
  type LocationSuggestion,
} from '../../services/placesService';
import { routingService } from '../../services/routingService';
import type {
  ActivityCategory,
  Coordinates,
  LocationPoint,
  PlaceResult,
  RouteOptimizationSuggestion,
  RouteSummary,
  TripDay,
} from '../../types/travel';

interface InteractiveMapProps {
  tripDestination: string;
  destinationCoordinates?: Coordinates;
  selectedDay: TripDay;
  routeSummary: RouteSummary;
  effectiveStart: LocationPoint | null;
  effectiveEnd: LocationPoint | null;
  focusedItemId?: string | null;
  previewPlace?: PlaceResult | null;
  onClearPreviewPlace?: () => void;
  onAcceptOptimizedOrder: (orderedItemIds: string[]) => void;
  onQuickAddPlace?: (place: {
    name: string;
    address: string;
    coordinates: Coordinates;
    category: ActivityCategory;
  }) => void;
}

/** Creates a clean numbered/lettered circular pin icon (only static safe characters). */
function createPinIcon(
  badge: string,
  bgHex: string,
  highlighted = false,
  offsetX = 0,
  offsetY = 0
): L.DivIcon {
  const safeBadge = badge.replace(/[^A-Za-z0-9★]/g, '').slice(0, 3);
  const ring = highlighted ? `box-shadow: 0 0 0 6px ${bgHex}40;` : 'box-shadow: 0 2px 6px rgba(15,23,42,0.35);';
  return L.divIcon({
    className: 'wayfarer-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bgHex};color:#ffffff;border:2.5px solid #ffffff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;font-family:Inter,system-ui,sans-serif;${ring}">${safeBadge}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14 - offsetX, 14 - offsetY],
    popupAnchor: [offsetX, -16 + offsetY],
  });
}

/** Builds an XSS-safe DOM popup node using textContent (never raw HTML strings). */
function createSafePopupElement(title: string, subtitle?: string): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.fontFamily = 'Inter, system-ui, sans-serif';
  wrap.style.minWidth = '140px';

  const strong = document.createElement('div');
  strong.style.fontWeight = '700';
  strong.style.fontSize = '13px';
  strong.style.color = '#0f172a';
  strong.textContent = title;
  wrap.appendChild(strong);

  if (subtitle) {
    const sub = document.createElement('div');
    sub.style.fontSize = '11px';
    sub.style.color = '#475569';
    sub.style.marginTop = '2px';
    sub.textContent = subtitle;
    wrap.appendChild(sub);
  }
  return wrap;
}

export const InteractiveMap: React.FC<InteractiveMapProps> = ({
  tripDestination,
  destinationCoordinates,
  selectedDay,
  routeSummary,
  effectiveStart,
  effectiveEnd,
  focusedItemId,
  previewPlace,
  onClearPreviewPlace,
  onAcceptOptimizedOrder,
  onQuickAddPlace,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);

  const [resolvedCenter, setResolvedCenter] = useState<Coordinates | null>(
    destinationCoordinates ?? null
  );
  const [suggestion, setSuggestion] = useState<RouteOptimizationSuggestion | null>(null);
  const [suggestedGeometry, setSuggestedGeometry] = useState<Array<[number, number]> | null>(null);
  const [alreadyOptimalMsg, setAlreadyOptimalMsg] = useState(false);

  // Live Map Search state (multi-pin nearby search + phone/desktop Google Maps link navigation)
  const [mapQuery, setMapQuery] = useState('');
  const [mapSearching, setMapSearching] = useState(false);
  const [searchPins, setSearchPins] = useState<LocationSuggestion[]>([]);
  const [selectedSearchPinId, setSelectedSearchPinId] = useState<string | null>(null);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);

  const handleMapSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = mapQuery.trim();
    if (!q) return;

    setMapSearching(true);
    setSearchNotice(null);
    setSelectedSearchPinId(null);

    const mapCenterObj = mapInstanceRef.current?.getCenter();
    const bias = mapCenterObj
      ? { lat: mapCenterObj.lat, lng: mapCenterObj.lng }
      : resolvedCenter ?? undefined;

    try {
      const { results, notice } = await searchMapLocations(q, tripDestination, bias);
      setSearchPins(results);
      setSearchNotice(notice ?? null);
      if (results.length === 1) {
        setSelectedSearchPinId(results[0].id);
      }
    } finally {
      setMapSearching(false);
    }
  };

  const handleClearSearch = () => {
    setMapQuery('');
    setSearchPins([]);
    setSelectedSearchPinId(null);
    setSearchNotice(null);
  };

  // Resolve trip destination coordinates if not already saved (e.g., trips created before autocomplete)
  useEffect(() => {
    if (destinationCoordinates) {
      setResolvedCenter(destinationCoordinates);
      return;
    }
    let cancelled = false;
    if (tripDestination.trim()) {
      geocodePlace(tripDestination).then((coords) => {
        if (!cancelled && coords) setResolvedCenter(coords);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [tripDestination, destinationCoordinates]);

  // Clear stale route suggestion when switching day or editing stops
  useEffect(() => {
    setSuggestion(null);
    setSuggestedGeometry(null);
    setAlreadyOptimalMsg(false);
  }, [selectedDay.id, selectedDay.items]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialCenter: L.LatLngExpression = resolvedCenter
      ? [resolvedCenter.lat, resolvedCenter.lng]
      : [4.2105, 101.9758];

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 12,
      zoomControl: true,
    });

    // Official free OpenStreetMap HTTPS tiles (no API key required)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const overlayGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    overlayLayerRef.current = overlayGroup;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      overlayLayerRef.current = null;
    };
  }, []);

  // Re-render markers and route polylines whenever route, focus, preview, or suggestion changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = overlayLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    // 1. Draw current route polyline (real road-following OSRM geometry if available)
    const currentPath: L.LatLngExpression[] =
      routeSummary.geometry && routeSummary.geometry.length >= 2
        ? routeSummary.geometry
        : routeSummary.stops.map((s) => [s.coordinates.lat, s.coordinates.lng]);

    if (currentPath.length >= 2) {
      L.polyline(currentPath, {
        color: suggestion ? '#94a3b8' : '#0284c7',
        weight: suggestion ? 3.5 : 4.5,
        opacity: suggestion ? 0.7 : 0.9,
        dashArray: suggestion ? '7 7' : undefined,
      }).addTo(layer);
    }

    // 2. Draw suggested optimized route overlay
    if (suggestion) {
      const optPath: L.LatLngExpression[] =
        suggestedGeometry && suggestedGeometry.length >= 2
          ? suggestedGeometry
          : suggestion.optimizedRoute.stops.map((s) => [s.coordinates.lat, s.coordinates.lng]);

      if (optPath.length >= 2) {
        L.polyline(optPath, {
          color: '#059669',
          weight: 5,
          opacity: 0.95,
          dashArray: '10 6',
        }).addTo(layer);
      }
    }

    // 3. Plot markers for Start, Activities, End (fan out overlapping pins so H / Start is never hidden!)
    const coordUsage = new Map<string, number>();
    let activityIndex = 0;
    for (const stop of routeSummary.stops) {
      if (stop.type === 'activity') activityIndex++;

      // Skip duplicate end pin if identical to start pin
      if (
        stop.type === 'end' &&
        effectiveStart &&
        effectiveEnd &&
        effectiveStart.coordinates.lat === effectiveEnd.coordinates.lat &&
        effectiveStart.coordinates.lng === effectiveEnd.coordinates.lng
      ) {
        continue;
      }

      const latLng: L.LatLngExpression = [stop.coordinates.lat, stop.coordinates.lng];
      boundsPoints.push(latLng);

      // Compute pixel fan-out offset when multiple pins share the same coordinate
      const coordKey = `${stop.coordinates.lat.toFixed(4)},${stop.coordinates.lng.toFixed(4)}`;
      const seenCount = coordUsage.get(coordKey) ?? 0;
      coordUsage.set(coordKey, seenCount + 1);
      const angle = seenCount * ((Math.PI * 2) / 3);
      const offsetX = seenCount === 0 ? 0 : Math.round(Math.cos(angle) * 20);
      const offsetY = seenCount === 0 ? 0 : Math.round(Math.sin(angle) * 16);

      const isHighlighted = focusedItemId === stop.id;
      const bgHex =
        stop.type === 'start'
          ? '#1d4ed8'
          : stop.type === 'end'
          ? '#334155'
          : isHighlighted
          ? '#ea580c'
          : '#0284c7';
      const badge =
        stop.type === 'start' ? 'H' : stop.type === 'end' ? 'E' : String(activityIndex);

      const marker = L.marker(latLng, {
        icon: createPinIcon(badge, bgHex, isHighlighted, offsetX, offsetY),
        zIndexOffset: isHighlighted ? 500 : stop.type === 'start' ? 300 : stop.type === 'activity' ? 200 : 100,
      }).addTo(layer);

      const subtitle =
        stop.type === 'start'
          ? 'Daily Start (Accommodation)'
          : stop.type === 'end'
          ? 'Daily End Location'
          : `Stop #${activityIndex}${stop.category ? ` · ${stop.category}` : ''}`;

      marker.bindPopup(createSafePopupElement(stop.label, subtitle));
      if (isHighlighted) {
        marker.openPopup();
      }
    }

    // 4. Plot previewed discovered place pin (FR-021)
    if (previewPlace) {
      const latLng: L.LatLngExpression = [
        previewPlace.coordinates.lat,
        previewPlace.coordinates.lng,
      ];
      boundsPoints.push(latLng);
      const marker = L.marker(latLng, {
        icon: createPinIcon('★', '#f97316', true),
        zIndexOffset: 700,
      }).addTo(layer);
      marker.bindPopup(createSafePopupElement(previewPlace.name, previewPlace.address));
      marker.openPopup();
    }

    // 5. Plot live Map Search result pins (e.g., all nearby McDonald's or pasted Google Maps pin!)
    const searchBoundsPoints: L.LatLngExpression[] = [];
    searchPins.forEach((pin, idx) => {
      const latLng: L.LatLngExpression = [pin.coordinates.lat, pin.coordinates.lng];
      searchBoundsPoints.push(latLng);
      const isSelected = selectedSearchPinId === pin.id;
      const marker = L.marker(latLng, {
        icon: createPinIcon(searchPins.length === 1 ? '★' : String.fromCharCode(65 + (idx % 26)), '#f97316', isSelected),
        zIndexOffset: isSelected ? 800 : 650,
      }).addTo(layer);
      marker.bindPopup(createSafePopupElement(pin.name, pin.address));
      marker.on('click', () => setSelectedSearchPinId(pin.id));
      if (isSelected) {
        marker.openPopup();
      }
    });

    // Prioritize focusing on active search pins so searching "McDonald" or pasting a link immediately navigates there!
    if (selectedSearchPinId) {
      const picked = searchPins.find((p) => p.id === selectedSearchPinId);
      if (picked) {
        map.flyTo([picked.coordinates.lat, picked.coordinates.lng], 15, { duration: 0.7 });
      }
    } else if (searchBoundsPoints.length === 1) {
      map.flyTo(searchBoundsPoints[0], 15, { duration: 0.7 });
    } else if (searchBoundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(searchBoundsPoints), { padding: [46, 46], maxZoom: 15 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14, { animate: true });
    } else if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [46, 46], maxZoom: 15 });
    } else if (resolvedCenter) {
      map.setView([resolvedCenter.lat, resolvedCenter.lng], 12, { animate: true });
    }
  }, [
    routeSummary,
    effectiveStart,
    effectiveEnd,
    focusedItemId,
    previewPlace,
    suggestion,
    suggestedGeometry,
    resolvedCenter,
    searchPins,
    selectedSearchPinId,
  ]);

  const handleRequestOptimize = async () => {
    setAlreadyOptimalMsg(false);
    const result = routingService.optimizeDayRoute(
      selectedDay.items,
      effectiveStart,
      effectiveEnd
    );
    if (!result) return;

    const orderChanged = result.optimizedOrderIds.some(
      (id, idx) => id !== result.originalOrderIds[idx]
    );
    if (!orderChanged || result.distanceSavedKm <= 0.05) {
      setSuggestion(null);
      setSuggestedGeometry(null);
      setAlreadyOptimalMsg(true);
      return;
    }

    setSuggestion(result);

    // Fetch real OSRM road geometry for the suggested order in the background
    const byId = new Map(selectedDay.items.map((it) => [it.id, it]));
    const optItems = result.optimizedOrderIds
      .map((id) => byId.get(id))
      .filter((it): it is NonNullable<typeof it> => Boolean(it));

    const roadOpt = await routingService.fetchRoadRoute(optItems, effectiveStart, effectiveEnd);
    if (roadOpt.geometry && roadOpt.geometry.length >= 2) {
      setSuggestedGeometry(roadOpt.geometry);
    }
  };

  const handleAccept = () => {
    if (!suggestion) return;
    onAcceptOptimizedOrder(suggestion.optimizedOrderIds);
    setSuggestion(null);
    setSuggestedGeometry(null);
    setAlreadyOptimalMsg(false);
  };

  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden flex flex-col">
      {/* Header & Route Stats Bar (FR-014, FR-015) */}
      <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Interactive Map · Day {selectedDay.dayNumber}
            </h3>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
              {routeSummary.source === 'osrm' ? 'OSM + Live Road Route' : 'OpenStreetMap'}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1 font-medium">
              <Navigation className="w-3.5 h-3.5 text-sky-600" />
              {routeSummary.totalDistanceKm.toFixed(1)} km total
            </span>
            <span className="inline-flex items-center gap-1 font-medium">
              <Clock className="w-3.5 h-3.5 text-sky-600" />~{routeSummary.totalDurationMinutes}{' '}
              min driving
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={selectedDay.items.length < 2}
          onClick={() => void handleRequestOptimize()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Optimise Route
        </button>
      </div>

      {/* Live Map Search Bar (search any brand/place nearby OR paste a Google Maps link) */}
      <form
        onSubmit={(e) => void handleMapSearch(e)}
        className="px-3 sm:px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center gap-2"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={mapQuery}
            onChange={(e) => setMapQuery(e.target.value)}
            placeholder={`Search e.g. "McDonald", "Starbucks" or paste Google Maps link...`}
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          {mapQuery && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear map search"
              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={mapSearching || !mapQuery.trim()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50 shrink-0"
        >
          {mapSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Search'}
        </button>
      </form>

      {searchNotice && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-2">
          <span>{searchNotice}</span>
          <button
            type="button"
            onClick={() => setSearchNotice(null)}
            className="font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search Results Strip (click any pin to fly there, or 1-click Add to Day) */}
      {searchPins.length > 0 && (
        <div className="px-3 sm:px-4 py-2.5 bg-sky-50/60 border-b border-sky-100 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-sky-900">
              Found {searchPins.length} {searchPins.length === 1 ? 'location' : 'locations'} on map
            </span>
            <button
              type="button"
              onClick={handleClearSearch}
              className="text-sky-700 hover:underline font-medium"
            >
              Clear pins
            </button>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {searchPins.map((pin, idx) => {
              const active = selectedSearchPinId === pin.id;
              return (
                <div
                  key={pin.id}
                  onClick={() => setSelectedSearchPinId(pin.id)}
                  className={`shrink-0 w-56 cursor-pointer rounded-xl bg-white border p-2.5 transition-all flex flex-col justify-between gap-2 ${
                    active
                      ? 'border-orange-400 ring-2 ring-orange-100 shadow-xs'
                      : 'border-slate-200 hover:border-sky-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {searchPins.length === 1 ? '★' : String.fromCharCode(65 + (idx % 26))}
                      </span>
                      <p className="text-xs font-bold text-slate-900 truncate">{pin.name}</p>
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-1 break-words">
                      <MapPin className="w-3 h-3 inline mr-0.5 text-slate-400" />
                      {pin.address}
                    </p>
                  </div>
                  {onQuickAddPlace && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickAddPlace({
                          name: pin.name,
                          address: pin.address,
                          coordinates: pin.coordinates,
                          category: 'attraction',
                        });
                      }}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-600 text-white hover:bg-sky-700"
                    >
                      <Plus className="w-3 h-3" />
                      Add to Day {selectedDay.dayNumber}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Already Optimal Feedback */}
      {alreadyOptimalMsg && (
        <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-xs text-emerald-800">
          <span>Your current Day {selectedDay.dayNumber} route is already the shortest path!</span>
          <button
            type="button"
            onClick={() => setAlreadyOptimalMsg(false)}
            className="text-emerald-700 hover:underline font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Route Optimization Suggestion Banner (FR-016, FR-017, FR-018) */}
      {suggestion && (
        <div className="px-4 py-3 bg-amber-50 border-b border-amber-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                <Route className="w-4 h-4 text-amber-600" />
                Optimised Route Found — Save ~{suggestion.distanceSavedKm.toFixed(1)} km &amp; ~
                {suggestion.timeSavedMinutes} min!
              </p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Suggested efficient sequence shown as dashed green path on the map.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSuggestion(null);
                  setSuggestedGeometry(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-amber-300 text-amber-900 hover:bg-amber-100"
              >
                <X className="w-3.5 h-3.5" />
                Reject
              </button>
              <button
                type="button"
                onClick={handleAccept}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                Accept Route
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-amber-950">
            <span className="font-semibold text-amber-700">Suggested order:</span>
            {suggestion.optimizedOrderIds.map((id, i) => {
              const item = selectedDay.items.find((it) => it.id === id);
              return (
                <React.Fragment key={id}>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-amber-200 font-medium">
                    {i + 1}. {item?.name}
                  </span>
                  {i < suggestion.optimizedOrderIds.length - 1 && (
                    <span className="text-amber-500">→</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Previewed Discovered Place Banner (FR-021) */}
      {previewPlace && (
        <div className="px-4 py-2 bg-orange-50 border-b border-orange-200 flex items-center justify-between gap-2 text-xs">
          <div className="truncate">
            <span className="font-bold text-orange-800">Pinned Place: </span>
            <span className="font-semibold text-slate-900">{previewPlace.name}</span>
          </div>
          {onClearPreviewPlace && (
            <button
              type="button"
              onClick={onClearPreviewPlace}
              className="text-orange-700 hover:underline font-medium shrink-0"
            >
              Clear Pin
            </button>
          )}
        </div>
      )}

      {/* Real Leaflet OpenStreetMap Container */}
      <div className="relative z-0" style={{ height: 420 }}>
        <div ref={mapContainerRef} className="w-full h-full" />
      </div>

      {/* Legend Footer */}
      <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Stay / Start
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-600" /> Itinerary Stop
          </span>
          {previewPlace && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Discovered Place
            </span>
          )}
        </div>
        <span className="text-[10px] text-slate-400">
          100% Free · Leaflet + OpenStreetMap + OSRM
        </span>
      </div>
    </div>
  );
};
