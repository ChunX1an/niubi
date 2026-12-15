import React, { useEffect, useState } from 'react';
import {
  Clock,
  Dices,
  ExternalLink,
  MapPin,
  Plus,
  Search,
  Star,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import { buildGoogleMapsReviewUrl, placesService } from '../../services/placesService';
import type { ActivityCategory, PlaceResult, Trip } from '../../types/travel';

interface PlaceDiscoveryProps {
  trip: Trip;
  selectedDayId: string;
  onViewPlaceOnMap: (place: PlaceResult) => void;
}

const FILTERS: Array<{ id: ActivityCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Places' },
  { id: 'restaurant', label: 'Restaurants' },
  { id: 'cafe', label: 'Cafes' },
  { id: 'attraction', label: 'Attractions' },
  { id: 'activity', label: 'Activities' },
];

export const PlaceDiscovery: React.FC<PlaceDiscoveryProps> = ({
  trip,
  selectedDayId,
  onViewPlaceOnMap,
}) => {
  const { addItineraryItem, addWheelOption } = useTrips();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ActivityCategory | 'all'>('all');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<PlaceResult | null>(null);
  const [targetDayId, setTargetDayId] = useState(selectedDayId);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  useEffect(() => {
    setTargetDayId(selectedDayId);
  }, [selectedDayId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    placesService
      .searchPlaces(query, category, trip.destination, trip.destinationCoordinates)
      .then((res) => {
        if (!active) return;
        setResults(res);
        setSelectedPlace((prev) =>
          prev && res.some((r) => r.id === prev.id) ? prev : res[0] ?? null
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, category, trip.destination, trip.destinationCoordinates]);

  const handleAddToItinerary = (place: PlaceResult) => {
    addItineraryItem(trip.id, targetDayId, {
      name: place.name,
      category: place.category,
      location: {
        name: place.name,
        address: place.address,
        coordinates: place.coordinates,
      },
      startTime: '12:00',
      durationMinutes: place.category === 'cafe' ? 45 : 90,
      notes: place.description,
      placeId: place.id,
      rating: place.rating,
    });
    const dayObj = trip.days.find((d) => d.id === targetDayId);
    setAddedToast(`Added "${place.name}" to Day ${dayObj?.dayNumber ?? 1}!`);
    setTimeout(() => setAddedToast(null), 2600);
  };

  const handleAddToWheel = (place: PlaceResult) => {
    addWheelOption(trip.id, {
      name: place.name,
      category: place.category,
      location: {
        name: place.name,
        address: place.address,
        coordinates: place.coordinates,
      },
      notes: place.description,
    });
    setAddedToast(`Added "${place.name}" to Random Wheel!`);
    setTimeout(() => setAddedToast(null), 2600);
  };

  return (
    <div className="space-y-4">
      {/* Search & Category Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search places in ${trip.destination} or paste a google.com/maps link...`}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="discover-target-day" className="text-xs font-medium text-slate-600">
              Add to:
            </label>
            <select
              id="discover-target-day"
              value={targetDayId}
              onChange={(e) => setTargetDayId(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {trip.days.map((d) => (
                <option key={d.id} value={d.id}>
                  Day {d.dayNumber} ({d.date.slice(5)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategory(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  category === f.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-emerald-700 font-medium">
            Free Live OpenStreetMap Search (Nominatim) · No API Key Needed
          </span>
        </div>

        {addedToast && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {addedToast}
          </div>
        )}
      </div>

      {/* Results List + Place Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Searching places...</div>
          ) : (
            results.map((place) => {
              const active = selectedPlace?.id === place.id;
              return (
                <div
                  key={place.id}
                  onClick={() => setSelectedPlace(place)}
                  className={`cursor-pointer rounded-2xl bg-white border p-4 transition-all ${
                    active
                      ? 'border-teal-500 ring-2 ring-teal-100 shadow-sm'
                      : 'border-slate-200 hover:border-teal-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm text-slate-900 truncate">
                          {place.name}
                        </h3>
                        <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {place.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-1 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        {place.address}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 shrink-0">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      <span className="text-xs font-bold text-amber-900">{place.rating}</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {place.reviewCount.toLocaleString()} Google reviews · {place.priceLevel}
                    </span>
                    <span
                      className={`font-semibold ${
                        place.isOpenNow ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {place.isOpenNow ? 'Open now' : 'Closed'}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Selected Place Details (FR-020, FR-021, FR-022) */}
        <div className="lg:col-span-6">
          {selectedPlace ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4 sticky top-20">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                    {selectedPlace.category} · {selectedPlace.city}
                  </span>
                  <h3 className="text-xl font-bold text-slate-900 mt-0.5">
                    {selectedPlace.name}
                  </h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {selectedPlace.address}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <span className="text-sm font-bold text-amber-950">{selectedPlace.rating}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {selectedPlace.reviewCount.toLocaleString()} reviews
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">{selectedPlace.description}</p>

              {/* Opening Hours */}
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
                <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5 mb-1.5">
                  <Clock className="w-3.5 h-3.5 text-teal-700" />
                  Opening Hours
                </p>
                <ul className="space-y-0.5 text-xs text-slate-600">
                  {selectedPlace.openingHours.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>

              {/* Action Buttons (FR-021, FR-022) */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleAddToItinerary(selectedPlace)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 shadow-xs transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add to Day {trip.days.find((d) => d.id === targetDayId)?.dayNumber ?? 1}
                </button>
                <button
                  type="button"
                  onClick={() => onViewPlaceOnMap(selectedPlace)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100 transition-colors"
                >
                  <Eye className="w-4 h-4" />
                  View on Map
                </button>
                <button
                  type="button"
                  onClick={() => handleAddToWheel(selectedPlace)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  <Dices className="w-4 h-4" />
                  Wheel
                </button>
              </div>

              {/* Reviews & Free Google Maps Link */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800">Reviews &amp; Details</p>
                  <a
                    href={buildGoogleMapsReviewUrl(selectedPlace.name, selectedPlace.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                  >
                    View Google Reviews
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                {selectedPlace.reviews.length > 0 ? (
                  selectedPlace.reviews.map((rev, i) => (
                    <div key={i} className="rounded-xl bg-slate-50 p-3 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{rev.author}</span>
                        <span className="text-slate-400 text-[11px]">
                          {'★'.repeat(rev.rating)} · {rev.relativeTime}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{rev.text}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3">
                    Live OpenStreetMap result — open the free Google Maps link above to browse
                    live ratings, photos, and visitor reviews.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Select a place to view ratings, opening hours, and reviews.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
