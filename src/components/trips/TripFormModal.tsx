import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Loader2, MapPin, Users } from 'lucide-react';
import {
  autocompleteLocations,
  geocodePlace,
  resolveGoogleMapsLink,
  type LocationSuggestion,
} from '../../services/placesService';
import type { Coordinates, Trip } from '../../types/travel';
import { ModalDialog } from '../ui/ModalDialog';

interface TripFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTrip?: Trip | null;
  onSubmit: (data: {
    name: string;
    destination: string;
    destinationCoordinates?: Coordinates;
    startDate: string;
    endDate: string;
    travellersCount: number;
  }) => void;
}

export const TripFormModal: React.FC<TripFormModalProps> = ({
  open,
  onClose,
  editingTrip,
  onSubmit,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const threeDaysLater = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [destinationCoordinates, setDestinationCoordinates] = useState<Coordinates | undefined>(
    undefined
  );
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searchingDest, setSearchingDest] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(threeDaysLater);
  const [travellersCount, setTravellersCount] = useState(2);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      if (editingTrip) {
        setName(editingTrip.name);
        setDestination(editingTrip.destination);
        setDestinationCoordinates(editingTrip.destinationCoordinates);
        setStartDate(editingTrip.startDate);
        setEndDate(editingTrip.endDate);
        setTravellersCount(editingTrip.travellersCount);
      } else {
        setName('');
        setDestination('');
        setDestinationCoordinates(undefined);
        setStartDate(today);
        setEndDate(threeDaysLater);
        setTravellersCount(2);
      }
      setSuggestions([]);
      setShowDropdown(false);
      setError('');
    }
  }, [open, editingTrip, today, threeDaysLater]);

  // Live OpenStreetMap destination autocomplete OR pasted Google Maps link
  useEffect(() => {
    if (!open || !showDropdown) return;
    const q = destination.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingDest(true);
      const linkRes = await resolveGoogleMapsLink(q);
      if (cancelled) return;
      if (linkRes.status === 'resolved' && linkRes.location) {
        setDestination(linkRes.location.name);
        setDestinationCoordinates(linkRes.location.coordinates);
        setShowDropdown(false);
        setSuggestions([]);
        setSearchingDest(false);
        return;
      }

      autocompleteLocations(q)
        .then((res) => {
          if (!cancelled) setSuggestions(res);
        })
        .finally(() => {
          if (!cancelled) setSearchingDest(false);
        });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [destination, open, showDropdown]);

  const durationDays = useMemo(() => {
    const s = new Date(`${startDate}T00:00:00`);
    const e = new Date(`${endDate}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
    return Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
  }, [startDate, endDate]);

  const handleSelectSuggestion = (s: LocationSuggestion) => {
    const label = s.subtitle && !s.name.includes(s.subtitle) ? `${s.name}, ${s.subtitle}` : s.name;
    setDestination(label);
    setDestinationCoordinates(s.coordinates);
    setShowDropdown(false);
    setSuggestions([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !destination.trim()) {
      setError('Please enter both a trip name and destination.');
      return;
    }
    if (durationDays <= 0) {
      setError('End date must be on or after the start date.');
      return;
    }
    if (durationDays > 60) {
      setError('Trips can be up to 60 days long.');
      return;
    }

    setSubmitting(true);
    let coords = destinationCoordinates;
    if (!coords) {
      // Automatically geocode typed destination (e.g., "Penang" or "Melaka") so the map locks to it!
      coords = (await geocodePlace(destination.trim())) ?? undefined;
    }
    setSubmitting(false);

    onSubmit({
      name: name.trim(),
      destination: destination.trim(),
      destinationCoordinates: coords,
      startDate,
      endDate,
      travellersCount: Math.max(1, travellersCount),
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingTrip ? 'Edit Trip' : 'Create New Trip'}
      subtitle="Type any city or region (e.g., Penang, Melaka, Kyoto) to lock the map and place search."
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Trip Name</label>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Penang Food & Heritage Weekend"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
            required
          />
        </div>

        <div className="relative">
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Destination (Search &amp; Pick Location)
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={destination}
              onChange={(e) => {
                setDestination(e.target.value);
                setDestinationCoordinates(undefined);
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              placeholder="Type Penang, Melaka, Kuala Lumpur, Tokyo..."
              className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              required
            />
            {searchingDest && (
              <Loader2 className="w-4 h-4 text-teal-600 animate-spin absolute right-3 top-3" />
            )}
            {!searchingDest && destinationCoordinates && (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3 top-3" />
            )}
          </div>

          {destinationCoordinates && (
            <p className="text-[11px] text-emerald-700 mt-1">
              Map locked to {destinationCoordinates.lat.toFixed(4)},{' '}
              {destinationCoordinates.lng.toFixed(4)}
            </p>
          )}

          {showDropdown && suggestions.length > 0 && (
            <div className="mt-1.5 bg-white border border-teal-200 rounded-xl shadow-md max-h-48 overflow-y-auto divide-y divide-slate-100">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectSuggestion(s)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-teal-50 transition-colors flex items-start gap-2.5"
                >
                  <MapPin className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{s.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{s.subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              required
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-teal-50 border border-teal-100">
          <div className="flex items-center gap-2 text-teal-800 text-sm font-medium">
            <Calendar className="w-4 h-4" />
            <span>Auto-calculated Duration</span>
          </div>
          <span className="text-sm font-bold text-teal-900">
            {durationDays > 0
              ? `${durationDays} ${durationDays === 1 ? 'Day' : 'Days'} (${Math.max(0, durationDays - 1)} Nights)`
              : 'Invalid dates'}
          </span>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Number of Travellers
          </label>
          <div className="relative">
            <Users className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="number"
              min={1}
              max={50}
              value={travellersCount}
              onChange={(e) => setTravellersCount(Number(e.target.value) || 1)}
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              required
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60 shadow-sm transition-colors"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {editingTrip ? 'Save Changes' : 'Create Trip'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
