import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Dices, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import type { Trip, WheelOption } from '../../types/travel';

interface RandomWheelPickerProps {
  trip: Trip;
  selectedDayId: string;
}

const SLICE_COLORS = [
  '#0f766e',
  '#f97316',
  '#4f46e5',
  '#059669',
  '#e11d48',
  '#d97706',
  '#0284c7',
  '#7c3aed',
];

export const RandomWheelPicker: React.FC<RandomWheelPickerProps> = ({ trip, selectedDayId }) => {
  const { addWheelOption, removeWheelOption, addItineraryItem } = useTrips();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<WheelOption | null>(null);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<'restaurant' | 'attraction' | 'cafe' | 'activity'>(
    'restaurant'
  );
  const [targetDayId, setTargetDayId] = useState(selectedDayId);
  const [addedMsg, setAddedMsg] = useState('');

  useEffect(() => {
    setTargetDayId(selectedDayId);
  }, [selectedDayId]);

  const options = trip.wheelOptions;

  // Draw wheel canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 12;

    ctx.clearRect(0, 0, size, size);

    if (options.length === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.font = '600 14px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Add options to spin!', cx, cy + 5);
      return;
    }

    const arc = (Math.PI * 2) / options.length;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);

    options.forEach((opt, i) => {
      const startAngle = i * arc;
      const endAngle = startAngle + arc;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = SLICE_COLORS[i % SLICE_COLORS.length];
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Label
      ctx.save();
      ctx.rotate(startAngle + arc / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px Inter, sans-serif';
      const label = opt.name.length > 18 ? `${opt.name.slice(0, 17)}…` : opt.name;
      ctx.fillText(label, radius - 14, 4);
      ctx.restore();
    });

    ctx.restore();

    // Center hub
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 4;
    ctx.stroke();
  }, [options, rotation]);

  const handleSpin = () => {
    if (spinning || options.length < 2) return;
    setSpinning(true);
    setWinner(null);
    setAddedMsg('');

    const startRot = rotation;
    const extraSpins = Math.PI * 2 * (5 + Math.random() * 4);
    const targetRot = startRot + extraSpins;
    const duration = 3400;
    const startTime = performance.now();

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startRot + (targetRot - startRot) * eased;
      setRotation(current);

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        setSpinning(false);
        // Pointer is at top (-Math.PI / 2)
        const normalized =
          (((-Math.PI / 2 - (current % (Math.PI * 2))) % (Math.PI * 2)) + Math.PI * 2) %
          (Math.PI * 2);
        const arc = (Math.PI * 2) / options.length;
        const winIdx = Math.floor(normalized / arc) % options.length;
        setWinner(options[winIdx]);
      }
    };

    requestAnimationFrame(animate);
  };

  const handleAddOption = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addWheelOption(trip.id, {
      name: newName.trim(),
      category: newCategory,
      location: {
        name: newName.trim(),
        address: trip.destination,
        coordinates: {
          lat: Number((35.66 + Math.random() * 0.05).toFixed(4)),
          lng: Number((139.69 + Math.random() * 0.09).toFixed(4)),
        },
      },
    });
    setNewName('');
  };

  const handleAddWinnerToItinerary = () => {
    if (!winner) return;
    addItineraryItem(trip.id, targetDayId, {
      name: winner.name,
      category: winner.category,
      location: winner.location ?? {
        name: winner.name,
        address: trip.destination,
        coordinates: { lat: 35.6762, lng: 139.6503 },
      },
      startTime: '19:00',
      durationMinutes: 90,
      notes: winner.notes || 'Selected via Random Wheel Picker!',
    });
    const dayNum = trip.days.find((d) => d.id === targetDayId)?.dayNumber ?? 1;
    setAddedMsg(`Added "${winner.name}" to Day ${dayNum}!`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Wheel Column */}
      <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 flex flex-col items-center">
        <div className="text-center mb-4">
          <h2 className="text-lg font-bold text-slate-900">Random Wheel Picker</h2>
          <p className="text-xs text-slate-500">
            Can’t decide where to eat or visit next? Spin the wheel and add the winner straight to your day.
          </p>
        </div>

        {/* Pointer + Canvas */}
        <div className="relative flex flex-col items-center">
          <div
            className="w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[20px] border-t-slate-900 -mb-2 z-10 drop-shadow-sm"
            aria-hidden="true"
          />
          <canvas
            ref={canvasRef}
            width={320}
            height={320}
            className="max-w-full h-auto"
          />
        </div>

        <button
          type="button"
          onClick={handleSpin}
          disabled={spinning || options.length < 2}
          className="mt-5 inline-flex items-center gap-2 px-7 py-3 rounded-2xl text-sm font-bold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-40 disabled:cursor-not-allowed shadow-md transition-all active:scale-95"
        >
          <Dices className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
          {spinning ? 'Spinning...' : 'Spin the Wheel'}
        </button>

        {options.length < 2 && (
          <p className="text-xs text-slate-400 mt-2">Add at least 2 options to spin.</p>
        )}

        {/* Winner Card (FR-032, FR-033) */}
        {winner && (
          <div className="mt-5 w-full rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-3">
            <div className="flex items-center gap-2 text-amber-800 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Selected Result
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-base font-bold text-slate-900">{winner.name}</p>
                <p className="text-xs text-slate-600 capitalize">{winner.category}</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={targetDayId}
                  onChange={(e) => setTargetDayId(e.target.value)}
                  className="px-2.5 py-2 rounded-xl bg-white border border-amber-300 text-xs font-semibold"
                >
                  {trip.days.map((d) => (
                    <option key={d.id} value={d.id}>
                      Day {d.dayNumber}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddWinnerToItinerary}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add to Itinerary
                </button>
              </div>
            </div>
            {addedMsg && (
              <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                {addedMsg}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Options Manager Column (FR-031) */}
      <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Wheel Options ({options.length})</h3>

        <form onSubmit={handleAddOption} className="space-y-2.5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Add restaurant or attraction..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            required
          />
          <div className="flex items-center gap-2">
            <select
              value={newCategory}
              onChange={(e) =>
                setNewCategory(
                  e.target.value as 'restaurant' | 'attraction' | 'cafe' | 'activity'
                )
              }
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium bg-white"
            >
              <option value="restaurant">Restaurant</option>
              <option value="attraction">Attraction</option>
              <option value="cafe">Cafe</option>
              <option value="activity">Activity</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </form>

        <div className="space-y-2 max-h-[340px] overflow-y-auto">
          {options.map((opt, idx) => (
            <div
              key={opt.id}
              className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-100"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length] }}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{opt.name}</p>
                  <p className="text-[11px] text-slate-400 capitalize">{opt.category}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeWheelOption(trip.id, opt.id)}
                aria-label={`Remove ${opt.name}`}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
