import React, { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  CalendarDays,
  Compass,
  Dices,
  Receipt,
  Users,
} from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import { routingService } from '../../services/routingService';
import type { PlaceResult, RouteSummary, Trip } from '../../types/travel';
import { AccommodationManager } from '../accommodation/AccommodationManager';
import { CollaborationPanel } from '../collaboration/CollaborationPanel';
import { PlaceDiscovery } from '../discover/PlaceDiscovery';
import { ExpensesPanel } from '../expenses/ExpensesPanel';
import { ItineraryPlanner } from '../itinerary/ItineraryPlanner';
import { InteractiveMap } from '../map/InteractiveMap';
import { RandomWheelPicker } from '../wheel/RandomWheelPicker';

type WorkspaceTab = 'itinerary' | 'discover' | 'stays' | 'wheel' | 'expenses' | 'members';

interface TripWorkspaceProps {
  trip: Trip;
}

const TABS: Array<{ id: WorkspaceTab; label: string; Icon: React.FC<{ className?: string }> }> = [
  { id: 'itinerary', label: 'Itinerary & Map', Icon: CalendarDays },
  { id: 'discover', label: 'Discover', Icon: Compass },
  { id: 'stays', label: 'Accommodations', Icon: BedDouble },
  { id: 'wheel', label: 'Random Wheel', Icon: Dices },
  { id: 'expenses', label: 'Expenses', Icon: Receipt },
  { id: 'members', label: 'Members & Share', Icon: Users },
];

export const TripWorkspace: React.FC<TripWorkspaceProps> = ({ trip }) => {
  const { getDayDefaultAccommodation, reorderItineraryItems, addItineraryItem } = useTrips();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('itinerary');
  const [selectedDayId, setSelectedDayId] = useState<string>(trip.days[0]?.id ?? '');
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [previewPlace, setPreviewPlace] = useState<PlaceResult | null>(null);

  // Keep selectedDayId valid if trip days change
  useEffect(() => {
    if (!trip.days.some((d) => d.id === selectedDayId) && trip.days[0]) {
      setSelectedDayId(trip.days[0].id);
    }
  }, [trip.days, selectedDayId]);

  const selectedDay = useMemo(
    () => trip.days.find((d) => d.id === selectedDayId) ?? trip.days[0],
    [trip.days, selectedDayId]
  );

  const defaultAcc = useMemo(
    () => (selectedDay ? getDayDefaultAccommodation(trip, selectedDay.id) : null),
    [trip, selectedDay, getDayDefaultAccommodation]
  );

  const effectiveStart = selectedDay?.customStart ?? defaultAcc?.location ?? null;
  const effectiveEnd = selectedDay?.customEnd ?? defaultAcc?.location ?? null;

  const localRouteSummary = useMemo(
    () =>
      selectedDay
        ? routingService.calculateDayRoute(selectedDay.items, effectiveStart, effectiveEnd)
        : { stops: [], legs: [], totalDistanceKm: 0, totalDurationMinutes: 0 },
    [selectedDay, effectiveStart, effectiveEnd]
  );

  const [roadRouteSummary, setRoadRouteSummary] = useState<RouteSummary | null>(null);

  // Fetch real road-following OSRM driving route whenever stops or start/end change (FR-010, FR-014)
  useEffect(() => {
    if (!selectedDay || selectedDay.items.length === 0) {
      setRoadRouteSummary(null);
      return;
    }
    const controller = new AbortController();
    setRoadRouteSummary(null);
    routingService
      .fetchRoadRoute(selectedDay.items, effectiveStart, effectiveEnd, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setRoadRouteSummary(res);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [selectedDay, effectiveStart, effectiveEnd]);

  const routeSummary = roadRouteSummary ?? localRouteSummary;

  const handleViewPlaceOnMap = (place: PlaceResult) => {
    setPreviewPlace(place);
    setActiveTab('itinerary');
  };

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 overflow-x-hidden">
      {/* Sub-navigation Tabs — scrollable horizontally on mobile without overflowing page */}
      <nav
        aria-label="Trip workspace sections"
        className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto max-w-full bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs snap-x"
      >
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`shrink-0 snap-start inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                active
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
              {id === 'members' && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {trip.members.length}
                </span>
              )}
              {id === 'expenses' && trip.expenses.length > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {trip.expenses.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Section */}
      {activeTab === 'itinerary' && selectedDay && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-6">
            <ItineraryPlanner
              trip={trip}
              selectedDay={selectedDay}
              onSelectDay={(id) => {
                setSelectedDayId(id);
                setFocusedItemId(null);
              }}
              routeSummary={routeSummary}
              effectiveStart={effectiveStart}
              effectiveEnd={effectiveEnd}
              onFocusItemOnMap={(itemId) => setFocusedItemId(itemId)}
            />
          </div>
          <div className="xl:col-span-6 xl:sticky xl:top-20">
            <InteractiveMap
              tripDestination={trip.destination}
              destinationCoordinates={trip.destinationCoordinates}
              selectedDay={selectedDay}
              routeSummary={routeSummary}
              effectiveStart={effectiveStart}
              effectiveEnd={effectiveEnd}
              focusedItemId={focusedItemId}
              previewPlace={previewPlace}
              onClearPreviewPlace={() => setPreviewPlace(null)}
              onAcceptOptimizedOrder={(orderedIds) =>
                reorderItineraryItems(trip.id, selectedDay.id, orderedIds)
              }
              onQuickAddPlace={(place) =>
                addItineraryItem(trip.id, selectedDay.id, {
                  name: place.name,
                  category: place.category,
                  location: {
                    name: place.name,
                    address: place.address,
                    coordinates: place.coordinates,
                  },
                  startTime: '12:00',
                  durationMinutes: 60,
                  notes: 'Added from Map Search',
                })
              }
            />
          </div>
        </div>
      )}

      {activeTab === 'discover' && selectedDay && (
        <PlaceDiscovery
          trip={trip}
          selectedDayId={selectedDay.id}
          onViewPlaceOnMap={handleViewPlaceOnMap}
        />
      )}

      {activeTab === 'stays' && <AccommodationManager trip={trip} />}

      {activeTab === 'wheel' && selectedDay && (
        <RandomWheelPicker trip={trip} selectedDayId={selectedDay.id} />
      )}

      {activeTab === 'expenses' && <ExpensesPanel trip={trip} />}

      {activeTab === 'members' && <CollaborationPanel trip={trip} />}
    </main>
  );
};
