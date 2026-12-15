import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MapPin } from 'lucide-react';
import {
  autocompleteLocations,
  geocodePlace,
  resolveGoogleMapsLink,
  type LocationSuggestion,
} from '../../services/placesService';
import type { ActivityCategory, Coordinates, ItineraryItem } from '../../types/travel';
import { ModalDialog } from '../ui/ModalDialog';

interface ActivityModalProps {
  open: boolean;
  onClose: () => void;
  editingItem?: ItineraryItem | null;
  destinationHint: string;
  destinationCoordinates?: Coordinates;
  onSave: (item: Omit<ItineraryItem, 'id'> & { id?: string }) => void;
}

const CATEGORIES: Array<{ value: ActivityCategory; label: string }> = [
  { value: 'attraction', label: 'Attraction' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'cafe', label: 'Cafe' },
  { value: 'activity', label: 'Activity' },
];

export const ActivityModal: React.FC<ActivityModalProps> = ({
  open,
  onClose,
  editingItem,
  destinationHint,
  destinationCoordinates,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ActivityCategory>('attraction');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [startTime, setStartTime] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [notes, setNotes] = useState('');

  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [saving, setSaving] = useState(false);
  const [linkNote, setLinkNote] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setAddress(editingItem.location.address);
      setCoords(editingItem.location.coordinates);
      setStartTime(editingItem.startTime);
      setDurationMinutes(editingItem.durationMinutes);
      setNotes(editingItem.notes);
    } else {
      setName('');
      setCategory('attraction');
      setAddress('');
      setCoords(null);
      setStartTime('10:00');
      setDurationMinutes(90);
      setNotes('');
    }
    setSuggestions([]);
    setShowDropdown(false);
    setLinkNote(null);
  }, [open, editingItem]);

  // Live OpenStreetMap location search OR Google Maps link / coordinate detection
  useEffect(() => {
    if (!open || !showDropdown) return;
    const q = address.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setLinkNote(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const linkRes = await resolveGoogleMapsLink(q);
      if (cancelled) return;

      if (linkRes.status === 'short_link') {
        setLinkNote({
          type: 'warn',
          text: 'Short maps.app.goo.gl links cannot be read directly in the browser. Open the link once and copy the full google.com/maps/... URL (or right-click → copy coordinates).',
        });
        setSuggestions([]);
        setSearching(false);
        return;
      }

      if (linkRes.status === 'resolved' && linkRes.location) {
        if (!name.trim()) setName(linkRes.location.name);
        setAddress(linkRes.location.address);
        setCoords(linkRes.location.coordinates);
        setShowDropdown(false);
        setSuggestions([]);
        setLinkNote({
          type: 'ok',
          text: `Google Maps location registered (${linkRes.location.coordinates.lat.toFixed(4)}, ${linkRes.location.coordinates.lng.toFixed(4)})`,
        });
        setSearching(false);
        return;
      }

      setLinkNote(null);
      autocompleteLocations(`${q} ${destinationHint}`, destinationCoordinates)
        .then((res) => {
          if (!cancelled) setSuggestions(res);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [address, open, showDropdown, destinationHint, destinationCoordinates, name]);

  const handlePickLocation = (s: LocationSuggestion) => {
    if (!name.trim()) setName(s.name);
    setAddress(s.address);
    setCoords(s.coordinates);
    setShowDropdown(false);
    setSuggestions([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    let finalCoords = coords;
    if (!finalCoords) {
      const lookupQuery = [address.trim() || name.trim(), destinationHint].filter(Boolean).join(' ');
      finalCoords =
        (await geocodePlace(lookupQuery)) ??
        destinationCoordinates ?? { lat: 4.2105, lng: 101.9758 };
    }
    setSaving(false);

    onSave({
      id: editingItem?.id,
      name: name.trim(),
      category,
      location: {
        name: name.trim(),
        address: address.trim() || destinationHint,
        coordinates: finalCoords,
      },
      startTime,
      durationMinutes: Math.max(15, durationMinutes),
      notes: notes.trim(),
      rating: editingItem?.rating,
      placeId: editingItem?.placeId,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingItem ? 'Edit Itinerary Stop' : 'Add Activity / Place'}
      subtitle={`Search any real place in ${destinationHint} — coordinates and map pins fill automatically.`}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Activity / Place Name
          </label>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`e.g., Jonker Street Night Market`}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
          <div className="grid grid-cols-4 gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCategory(c.value)}
                className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-colors ${
                  category === c.value
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Location, Address, or Google Maps Link
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setCoords(null);
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              placeholder={`Search a place in ${destinationHint} or paste a google.com/maps link...`}
              className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            {searching && (
              <Loader2 className="w-4 h-4 text-teal-600 animate-spin absolute right-3 top-3" />
            )}
            {!searching && coords && (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3 top-3" />
            )}
          </div>

          {linkNote && (
            <p
              className={`text-[11px] mt-1 ${
                linkNote.type === 'ok' ? 'text-emerald-700 font-medium' : 'text-amber-700'
              }`}
            >
              {linkNote.text}
            </p>
          )}

          {showDropdown && suggestions.length > 0 && (
            <div className="mt-1.5 bg-white border border-teal-200 rounded-xl shadow-md max-h-44 overflow-y-auto divide-y divide-slate-100">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handlePickLocation(s)}
                  className="w-full text-left px-3.5 py-2 hover:bg-teal-50 flex items-start gap-2"
                >
                  <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{s.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{s.address}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Start Time</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Duration (minutes)
            </label>
            <input
              type="number"
              min={15}
              max={720}
              step={15}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value) || 60)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Tickets, dress code, recommended dishes..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {editingItem ? 'Save Changes' : 'Add to Day'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
