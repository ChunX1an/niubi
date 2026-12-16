import React, { useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Car,
  Clock,
  Coffee,
  Compass,
  Edit3,
  GripVertical,
  Home,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import { autocompleteLocations, resolveGoogleMapsLink } from '../../services/placesService';
import type {
  ActivityCategory,
  ItineraryItem,
  LocationPoint,
  RouteSummary,
  Trip,
  TripDay,
} from '../../types/travel';
import { ActivityModal } from './ActivityModal';

interface ItineraryPlannerProps {
  trip: Trip;
  selectedDay: TripDay;
  onSelectDay: (dayId: string) => void;
  routeSummary: RouteSummary;
  effectiveStart: LocationPoint | null;
  effectiveEnd: LocationPoint | null;
  onFocusItemOnMap?: (itemId: string) => void;
}

const CATEGORY_META: Record<
  ActivityCategory,
  { label: string; bg: string; text: string; Icon: React.FC<{ className?: string }> }
> = {
  attraction: { label: 'Attraction', bg: 'bg-indigo-50', text: 'text-indigo-700', Icon: Compass },
  restaurant: { label: 'Restaurant', bg: 'bg-orange-50', text: 'text-orange-700', Icon: Utensils },
  cafe: { label: 'Cafe', bg: 'bg-amber-50', text: 'text-amber-700', Icon: Coffee },
  activity: { label: 'Activity', bg: 'bg-sky-50', text: 'text-sky-600', Icon: Sparkles },
};

function formatEndTime(startTime: string, durationMinutes: number): string {
  const [h, m] = startTime.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return '';
  const total = h * 60 + m + durationMinutes;
  const eh = Math.floor(total / 60) % 24;
  const em = total % 60;
  return `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
}

interface SortableStopCardProps {
  item: ItineraryItem;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
  onFocusMap?: () => void;
}

const SortableStopCard: React.FC<SortableStopCardProps> = ({
  item,
  index,
  onEdit,
  onDelete,
  onFocusMap,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
  };

  const meta = CATEGORY_META[item.category];
  const CatIcon = meta.Icon;
  const endTime = formatEndTime(item.startTime, item.durationMinutes);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group relative rounded-2xl bg-white border p-4 transition-all ${
        isDragging
          ? 'border-sky-500 shadow-xl ring-2 ring-sky-200 opacity-95'
          : 'border-slate-200 hover:border-sky-300 shadow-xs'
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Drag handle + stop number */}
        <div className="flex flex-col items-center gap-1.5 pt-0.5">
          <span className="w-6 h-6 rounded-full bg-sky-600 text-white text-xs font-bold flex items-center justify-center">
            {index + 1}
          </span>
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder ${item.name}`}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-grab active:cursor-grabbing touch-none"
          >
            <GripVertical className="w-4 h-4" />
          </button>
        </div>

        {/* Main details */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
              <Clock className="w-3 h-3 text-sky-600" />
              {item.startTime}
              {endTime ? ` – ${endTime}` : ''} ({item.durationMinutes}m)
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md ${meta.bg} ${meta.text}`}
            >
              <CatIcon className="w-3 h-3" />
              {meta.label}
            </span>
          </div>

          <button
            type="button"
            onClick={onFocusMap}
            className="mt-1.5 text-left font-semibold text-slate-900 hover:text-sky-600 transition-colors block break-words w-full"
          >
            {item.name}
          </button>

          <p className="text-xs text-slate-500 flex items-start gap-1 mt-0.5 break-words">
            <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
            <span className="min-w-0 break-words">{item.location.address}</span>
          </p>

          {item.notes && (
            <p className="mt-2 text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5 break-words">
              {item.notes}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${item.name}`}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${item.name}`}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const ItineraryPlanner: React.FC<ItineraryPlannerProps> = ({
  trip,
  selectedDay,
  onSelectDay,
  routeSummary,
  effectiveStart,
  effectiveEnd,
  onFocusItemOnMap,
}) => {
  const {
    addItineraryItem,
    updateItineraryItem,
    deleteItineraryItem,
    reorderItineraryItems,
    setDayStartEnd,
    getDayDefaultAccommodation,
  } = useTrips();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [showAnchorEditor, setShowAnchorEditor] = useState(false);
  const [customStartName, setCustomStartName] = useState('');
  const [customEndName, setCustomEndName] = useState('');
  const [resolvingAnchors, setResolvingAnchors] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const defaultAcc = getDayDefaultAccommodation(trip, selectedDay.id);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = selectedDay.items.findIndex((i) => i.id === active.id);
    const newIndex = selectedDay.items.findIndex((i) => i.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const moved = arrayMove(selectedDay.items, oldIndex, newIndex);
    reorderItineraryItems(
      trip.id,
      selectedDay.id,
      moved.map((i) => i.id)
    );
  };

  const resolveAnchorPoint = async (rawInput: string): Promise<LocationPoint | null> => {
    const trimmed = rawInput.trim();
    if (!trimmed) return null;

    // 1. Check if user pasted a phone or desktop Google Maps link / coordinates
    const linkRes = await resolveGoogleMapsLink(trimmed);
    if (linkRes.status === 'resolved' && linkRes.location) {
      return {
        name: linkRes.location.name,
        address: linkRes.location.address,
        coordinates: linkRes.location.coordinates,
      };
    }

    // 2. Otherwise geocode the typed place name within the trip's destination
    const hits = await autocompleteLocations(
      `${trimmed} ${trip.destination}`,
      trip.destinationCoordinates
    );
    if (hits[0]) {
      return {
        name: hits[0].name,
        address: hits[0].address,
        coordinates: hits[0].coordinates,
      };
    }

    const fallbackCoords =
      defaultAcc?.location.coordinates ??
      trip.destinationCoordinates ?? { lat: 4.2105, lng: 101.9758 };
    return {
      name: trimmed,
      address: `${trimmed}, ${trip.destination}`,
      coordinates: fallbackCoords,
    };
  };

  const handleSaveAnchors = async (e: React.FormEvent) => {
    e.preventDefault();
    setResolvingAnchors(true);
    try {
      const [startOverride, endOverride] = await Promise.all([
        resolveAnchorPoint(customStartName),
        resolveAnchorPoint(customEndName),
      ]);
      setDayStartEnd(trip.id, selectedDay.id, startOverride, endOverride);
      setShowAnchorEditor(false);
    } finally {
      setResolvingAnchors(false);
    }
  };

  // Map legs to UI slots: if effectiveStart exists, leg[0] is Start -> Stop 1, leg[i] is Stop i -> Stop i+1
  const legOffset = effectiveStart ? 1 : 0;

  return (
    <div className="space-y-4">
      {/* Day Selector Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {trip.days.map((day) => {
          const active = day.id === selectedDay.id;
          return (
            <button
              key={day.id}
              type="button"
              onClick={() => onSelectDay(day.id)}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-left border transition-all ${
                active
                  ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300'
              }`}
            >
              <div className="text-xs font-bold">Day {day.dayNumber}</div>
              <div className={`text-[11px] ${active ? 'text-sky-100' : 'text-slate-400'}`}>
                {day.date.slice(5)} · {day.items.length} stops
              </div>
            </button>
          );
        })}
      </div>

      {/* Day Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Day {selectedDay.dayNumber} Timeline · {selectedDay.date}
          </h2>
          <p className="text-xs text-slate-500">
            Drag stops to rearrange — map and route distances update automatically.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCustomStartName(selectedDay.customStart?.name || '');
              setCustomEndName(selectedDay.customEnd?.name || '');
              setShowAnchorEditor((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <Home className="w-3.5 h-3.5 text-sky-600" />
            Start / End
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingItem(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Stop
          </button>
        </div>
      </div>

      {/* Optional Start / End Override Editor (FR-013 & FR-025) */}
      {showAnchorEditor && (
        <form
          onSubmit={(e) => void handleSaveAnchors(e)}
          className="rounded-2xl bg-sky-50/70 border border-sky-200 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-sky-900">
              Daily Route Start &amp; End Locations
            </p>
            {defaultAcc && (
              <span className="text-[11px] text-sky-600">
                Default accommodation: <strong>{defaultAcc.name}</strong>
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Start Location (place name or Google Maps link)
              </label>
              <input
                type="text"
                value={customStartName}
                onChange={(e) => setCustomStartName(e.target.value)}
                placeholder={
                  defaultAcc ? `Default: ${defaultAcc.name}` : 'Place name or Google Maps link...'
                }
                className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                End Location (place name or Google Maps link)
              </label>
              <input
                type="text"
                value={customEndName}
                onChange={(e) => setCustomEndName(e.target.value)}
                placeholder={
                  defaultAcc ? `Default: ${defaultAcc.name}` : 'Place name or Google Maps link...'
                }
                className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDayStartEnd(trip.id, selectedDay.id, null, null);
                setShowAnchorEditor(false);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-white"
            >
              Reset to Accommodation
            </button>
            <button
              type="submit"
              disabled={resolvingAnchors}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {resolvingAnchors && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Apply
            </button>
          </div>
        </form>
      )}

      {/* Start Anchor Banner */}
      {effectiveStart && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-5 h-5 rounded-full bg-sky-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
              S
            </span>
            <span className="truncate">
              <strong>Start:</strong> {effectiveStart.name}
            </span>
          </div>
          {!selectedDay.customStart && (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-sky-700 shrink-0 ml-2">
              Accommodation
            </span>
          )}
        </div>
      )}

      {/* Leg from Start -> Stop 1 */}
      {effectiveStart && selectedDay.items.length > 0 && routeSummary.legs[0] && (
        <div className="flex items-center gap-2 pl-6 text-[11px] text-slate-500">
          <div className="w-px h-4 bg-slate-300" />
          <Car className="w-3.5 h-3.5 text-slate-400" />
          <span>
            {routeSummary.legs[0].distanceKm} km · ~{routeSummary.legs[0].durationMinutes} min drive
          </span>
        </div>
      )}

      {/* Sortable Daily Timeline */}
      {selectedDay.items.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-700">No stops planned for Day {selectedDay.dayNumber}</p>
          <p className="text-xs text-slate-500 mt-1">
            Add an activity manually, pick one from Place Discovery, or spin the Random Wheel!
          </p>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={selectedDay.items.map((i) => i.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-2">
              {selectedDay.items.map((item, idx) => {
                const nextLeg = routeSummary.legs[idx + legOffset];
                const isLast = idx === selectedDay.items.length - 1;
                return (
                  <React.Fragment key={item.id}>
                    <SortableStopCard
                      item={item}
                      index={idx}
                      onEdit={() => {
                        setEditingItem(item);
                        setModalOpen(true);
                      }}
                      onDelete={() => deleteItineraryItem(trip.id, selectedDay.id, item.id)}
                      onFocusMap={() => onFocusItemOnMap?.(item.id)}
                    />
                    {!isLast && nextLeg && (
                      <div className="flex items-center gap-2 pl-6 text-[11px] text-slate-500">
                        <div className="w-px h-4 bg-slate-300" />
                        <Car className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {nextLeg.distanceKm} km · ~{nextLeg.durationMinutes} min drive
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Leg from Last Stop -> End */}
      {effectiveEnd && selectedDay.items.length > 0 && routeSummary.legs[routeSummary.legs.length - 1] && (
        <div className="flex items-center gap-2 pl-6 text-[11px] text-slate-500">
          <div className="w-px h-4 bg-slate-300" />
          <Car className="w-3.5 h-3.5 text-slate-400" />
          <span>
            {routeSummary.legs[routeSummary.legs.length - 1].distanceKm} km · ~
            {routeSummary.legs[routeSummary.legs.length - 1].durationMinutes} min drive back
          </span>
        </div>
      )}

      {/* End Anchor Banner */}
      {effectiveEnd && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-5 h-5 rounded-full bg-slate-700 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
              E
            </span>
            <span className="truncate">
              <strong>End:</strong> {effectiveEnd.name}
            </span>
          </div>
          {!selectedDay.customEnd && (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 shrink-0 ml-2">
              Accommodation
            </span>
          )}
        </div>
      )}

      <ActivityModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingItem={editingItem}
        destinationHint={trip.destination}
        destinationCoordinates={trip.destinationCoordinates}
        onSave={(saved) => {
          if (saved.id) {
            updateItineraryItem(trip.id, selectedDay.id, saved as ItineraryItem);
          } else {
            addItineraryItem(trip.id, selectedDay.id, saved);
          }
        }}
      />
    </div>
  );
};
