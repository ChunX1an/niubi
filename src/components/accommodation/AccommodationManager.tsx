import React, { useEffect, useState } from 'react';
import {
  BedDouble,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Home,
  Loader2,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import {
  autocompleteLocations,
  geocodePlace,
  resolveGoogleMapsLink,
  searchNearbyAccommodations,
  type LocationSuggestion,
} from '../../services/placesService';
import type { Accommodation, Coordinates, Trip } from '../../types/travel';
import { ModalDialog } from '../ui/ModalDialog';

interface AccommodationManagerProps {
  trip: Trip;
}

export const AccommodationManager: React.FC<AccommodationManagerProps> = ({ trip }) => {
  const { addAccommodation, updateAccommodation, deleteAccommodation } = useTrips();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Accommodation | null>(null);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [linkNote, setLinkNote] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [checkInDate, setCheckInDate] = useState(trip.startDate);
  const [checkOutDate, setCheckOutDate] = useState(trip.endDate);
  const [assignedDayIds, setAssignedDayIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [nearbyHotels, setNearbyHotels] = useState<LocationSuggestion[]>([]);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [nearbyPage, setNearbyPage] = useState(1);
  const [nearbyFilter, setNearbyFilter] = useState('');
  const ITEMS_PER_PAGE = 6;

  // Fetch nearby real hotels, resorts, and guesthouses in the trip's destination automatically
  useEffect(() => {
    let cancelled = false;
    setLoadingNearby(true);
    setNearbyPage(1);
    searchNearbyAccommodations(trip.destination, trip.destinationCoordinates)
      .then((res) => {
        if (!cancelled) setNearbyHotels(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingNearby(false);
      });
    return () => {
      cancelled = true;
    };
  }, [trip.destination, trip.destinationCoordinates]);

  const filteredNearby = nearbyHotels.filter((h) => {
    const q = nearbyFilter.trim().toLowerCase();
    if (!q) return true;
    return h.name.toLowerCase().includes(q) || h.address.toLowerCase().includes(q);
  });
  const totalPages = Math.max(1, Math.ceil(filteredNearby.length / ITEMS_PER_PAGE));
  const safePage = Math.min(nearbyPage, totalPages);
  const pagedNearby = filteredNearby.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  useEffect(() => {
    if (!modalOpen || !showDropdown) return;
    const q = address.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setLinkNote(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingLoc(true);
      const linkRes = await resolveGoogleMapsLink(q);
      if (cancelled) return;

      if (linkRes.status === 'short_link') {
        setLinkNote({
          type: 'warn',
          text: 'Short maps.app.goo.gl links cannot be read directly in the browser. Open it once and paste the full google.com/maps/... URL or lat, lng coordinates.',
        });
        setSuggestions([]);
        setSearchingLoc(false);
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
        setSearchingLoc(false);
        return;
      }

      setLinkNote(null);
      autocompleteLocations(`${q} ${trip.destination}`, trip.destinationCoordinates)
        .then((res) => {
          if (!cancelled) setSuggestions(res);
        })
        .finally(() => {
          if (!cancelled) setSearchingLoc(false);
        });
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [address, modalOpen, showDropdown, trip.destination, trip.destinationCoordinates, name]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setAddress('');
    setCoords(null);
    setSuggestions([]);
    setShowDropdown(false);
    setCheckInDate(trip.startDate);
    setCheckOutDate(trip.endDate);
    setAssignedDayIds(trip.days.map((d) => d.id));
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (acc: Accommodation) => {
    setEditing(acc);
    setName(acc.name);
    setAddress(acc.location.address);
    setCoords(acc.location.coordinates);
    setSuggestions([]);
    setShowDropdown(false);
    setCheckInDate(acc.checkInDate);
    setCheckOutDate(acc.checkOutDate);
    setAssignedDayIds(acc.assignedDayIds);
    setNotes(acc.notes || '');
    setModalOpen(true);
  };

  const toggleDay = (dayId: string) => {
    setAssignedDayIds((prev) =>
      prev.includes(dayId) ? prev.filter((id) => id !== dayId) : [...prev, dayId]
    );
  };

  const handleAutoAssignFromDates = () => {
    const matching = trip.days
      .filter((d) => d.date >= checkInDate && d.date <= checkOutDate)
      .map((d) => d.id);
    setAssignedDayIds(matching);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    let finalCoords = coords;
    if (!finalCoords) {
      finalCoords =
        (await geocodePlace(`${address.trim() || name.trim()} ${trip.destination}`)) ??
        trip.destinationCoordinates ?? { lat: 4.2105, lng: 101.9758 };
    }
    setSaving(false);

    const payload = {
      name: name.trim(),
      location: {
        name: name.trim(),
        address: address.trim() || trip.destination,
        coordinates: finalCoords,
      },
      checkInDate,
      checkOutDate,
      assignedDayIds,
      notes: notes.trim(),
    };

    if (editing) {
      updateAccommodation(trip.id, { ...payload, id: editing.id });
    } else {
      addAccommodation(trip.id, payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Accommodations</h2>
          <p className="text-xs text-slate-500">
            Assigned accommodations automatically serve as the default daily start &amp; end point for route planning.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700 shadow-xs self-start"
        >
          <Plus className="w-4 h-4" />
          Add Accommodation
        </button>
      </div>

      {trip.accommodations.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-10 text-center">
          <BedDouble className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-700">No accommodations added yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Add your hotel or Airbnb and assign it to trip days to set your default route origin/destination.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {trip.accommodations.map((acc) => (
            <div
              key={acc.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                      <Home className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-slate-900 break-words">{acc.name}</h3>
                      <p className="text-xs text-slate-500 flex items-start gap-1 mt-0.5 break-words">
                        <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                        <span className="min-w-0 break-words">{acc.location.address}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(acc)}
                      aria-label={`Edit ${acc.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAccommodation(trip.id, acc.id)}
                      aria-label={`Delete ${acc.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl">
                  <Calendar className="w-3.5 h-3.5 text-sky-600" />
                  <span>
                    Check-in: <strong>{acc.checkInDate}</strong> · Check-out:{' '}
                    <strong>{acc.checkOutDate}</strong>
                  </span>
                </div>

                {acc.notes && <p className="mt-3 text-xs text-slate-600">{acc.notes}</p>}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Default Route Base For:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {trip.days.map((day) => {
                    const assigned = acc.assignedDayIds.includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => {
                          const nextIds = assigned
                            ? acc.assignedDayIds.filter((id) => id !== day.id)
                            : [...acc.assignedDayIds, day.id];
                          updateAccommodation(trip.id, { ...acc, assignedDayIds: nextIds });
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          assigned
                            ? 'bg-sky-50 border-sky-300 text-sky-700'
                            : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {assigned && <Check className="w-3 h-3" />}
                        Day {day.dayNumber}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Paginated Nearby Hotels Quick-Add in Trip Destination */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">
              Suggested Stays in {trip.destination}
            </h3>
            <p className="text-xs text-slate-500">
              {loadingNearby
                ? 'Searching nearby hotels, resorts & guesthouses...'
                : `${filteredNearby.length} places found · Page ${safePage} of ${totalPages}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="search"
              value={nearbyFilter}
              onChange={(e) => {
                setNearbyFilter(e.target.value);
                setNearbyPage(1);
              }}
              placeholder="Filter stays..."
              className="w-full sm:w-48 px-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            {loadingNearby && <Loader2 className="w-4 h-4 text-sky-500 animate-spin shrink-0" />}
          </div>
        </div>

        {!loadingNearby && pagedNearby.length === 0 ? (
          <p className="text-xs text-slate-400">
            No matching stays found — use "Add Accommodation" to search by name or paste a Google Maps link.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {pagedNearby.map((hotel) => (
                <div
                  key={hotel.id}
                  className="rounded-xl border border-slate-200 p-3 flex flex-col justify-between gap-2 hover:border-sky-300 transition-colors min-w-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="text-xs font-bold text-slate-900 truncate">{hotel.name}</p>
                      {hotel.category && (
                        <span className="text-[10px] capitalize px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                          {hotel.category.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 break-words">
                      {hotel.address}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      addAccommodation(trip.id, {
                        name: hotel.name,
                        location: {
                          name: hotel.name,
                          address: hotel.address,
                          coordinates: hotel.coordinates,
                        },
                        checkInDate: trip.startDate,
                        checkOutDate: trip.endDate,
                        assignedDayIds: trip.days.map((d) => d.id),
                        notes: '',
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 text-sky-700 hover:bg-sky-100 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add as Trip Stay
                  </button>
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setNearbyPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous
                </button>

                <div className="flex items-center gap-1 flex-wrap justify-center">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setNearbyPage(pageNum)}
                      className={`w-7 h-7 rounded-lg text-xs font-semibold transition-colors ${
                        pageNum === safePage
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setNearbyPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Accommodation' : 'Add Accommodation'}
        subtitle="Set stay details and assign which trip days use this stay as the default route start/end."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Hotel / Stay Name
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`e.g., Eastern & Oriental Hotel`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              required
            />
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
                placeholder={`Search hotel in ${trip.destination} or paste a google.com/maps link...`}
                className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
              {searchingLoc && (
                <Loader2 className="w-4 h-4 text-sky-500 animate-spin absolute right-3 top-3" />
              )}
              {!searchingLoc && coords && (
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
              <div className="mt-1.5 bg-white border border-sky-200 rounded-xl shadow-md max-h-44 overflow-y-auto divide-y divide-slate-100">
                {suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (!name.trim()) setName(s.name);
                      setAddress(s.address);
                      setCoords(s.coordinates);
                      setShowDropdown(false);
                      setSuggestions([]);
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-sky-50 flex items-start gap-2"
                  >
                    <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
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
              <label className="block text-sm font-medium text-slate-700 mb-1">Check-in Date</label>
              <input
                type="date"
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Check-out Date
              </label>
              <input
                type="date"
                value={checkOutDate}
                min={checkInDate}
                onChange={(e) => setCheckOutDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium text-slate-700">Assign to Trip Days</label>
              <button
                type="button"
                onClick={handleAutoAssignFromDates}
                className="text-xs font-medium text-sky-600 hover:underline"
              >
                Match check-in/out dates
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {trip.days.map((d) => {
                const active = assignedDayIds.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDay(d.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Day {d.dayNumber} ({d.date.slice(5)})
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Booking ref, check-in window, luggage drop..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'Save Changes' : 'Add Stay'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
