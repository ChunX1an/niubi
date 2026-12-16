import React, { useState } from 'react';
import {
  Calendar,
  Compass,
  Edit3,
  Link2,
  MapPin,
  Plus,
  Trash2,
  Users,
  ArrowRight,
} from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import type { Trip } from '../../types/travel';
import { ModalDialog } from '../ui/ModalDialog';
import { TripFormModal } from './TripFormModal';

export const TripListView: React.FC = () => {
  const {
    currentUser,
    accessibleTrips,
    setActiveTripId,
    createTrip,
    updateTrip,
    deleteTrip,
    joinTripByToken,
  } = useTrips();

  const [formOpen, setFormOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [joinOpen, setJoinOpen] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [joinerName, setJoinerName] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinFeedback, setJoinFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleOpenCreate = () => {
    setEditingTrip(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (e: React.MouseEvent, trip: Trip) => {
    e.stopPropagation();
    setEditingTrip(trip);
    setFormOpen(true);
  };

  const handleDelete = (e: React.MouseEvent, trip: Trip) => {
    e.stopPropagation();
    if (window.confirm(`Delete "${trip.name}"? This cannot be undone.`)) {
      deleteTrip(trip.id);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoining(true);
    try {
      const res = await joinTripByToken(inviteInput, joinerName);
      setJoinFeedback(res);
      if (res.ok) {
        setInviteInput('');
        setJoinerName('');
        setJoinOpen(false);
      }
    } finally {
      setJoining(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Hero Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 mb-1">
            Signed in as {currentUser.name}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Your Trips
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Plan daily timelines, optimise routes, spin for dining picks, and split receipts together.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setJoinFeedback(null);
              setJoinOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-xs transition-colors"
          >
            <Link2 className="w-4 h-4 text-sky-600" />
            Join via Invite Link
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Trip
          </button>
        </div>
      </div>

      {/* Trip Cards Grid */}
      {accessibleTrips.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mx-auto mb-4">
            <Compass className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">No trips yet for {currentUser.name}</h2>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Create your first trip or paste an invite code (try <code className="px-1.5 py-0.5 rounded bg-slate-100 text-sky-700 font-semibold">TOKYO2026</code>) to join a shared itinerary.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => setJoinOpen(true)}
              className="px-4 py-2 rounded-xl text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Join with Code
            </button>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700"
            >
              Create Trip
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {accessibleTrips.map((trip) => {
            const isOwner = trip.ownerId === currentUser.id;
            const totalActivities = trip.days.reduce((sum, d) => sum + d.items.length, 0);
            const totalExpenses = trip.expenses.reduce(
              (sum, exp) =>
                sum + exp.items.reduce((s, it) => s + it.quantity * it.unitPrice, 0),
              0
            );

            return (
              <article
                key={trip.id}
                onClick={() => setActiveTripId(trip.id)}
                className="group cursor-pointer rounded-2xl bg-white border border-slate-200 hover:border-sky-400 hover:shadow-lg transition-all overflow-hidden flex flex-col"
              >
                <div className="h-24 bg-gradient-to-br from-sky-500 via-sky-400 to-blue-500 p-4 flex flex-col justify-between relative">
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        isOwner
                          ? 'bg-white/20 text-white backdrop-blur-xs'
                          : 'bg-amber-300 text-amber-950'
                      }`}
                    >
                      {isOwner ? 'Created by you' : 'Joined Trip'}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => handleOpenEdit(e, trip)}
                        aria-label={`Edit ${trip.name}`}
                        className="p-1.5 rounded-lg bg-white/15 hover:bg-white/30 text-white transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, trip)}
                          aria-label={`Delete ${trip.name}`}
                          className="p-1.5 rounded-lg bg-white/15 hover:bg-rose-500/80 text-white transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-sky-50 text-xs font-medium">
                    <MapPin className="w-3.5 h-3.5" />
                    <span className="truncate">{trip.destination}</span>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <h2 className="text-lg font-bold text-slate-900 group-hover:text-sky-600 transition-colors">
                    {trip.name}
                  </h2>

                  <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {trip.startDate} → {trip.endDate} ({trip.days.length}{' '}
                        {trip.days.length === 1 ? 'day' : 'days'})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {trip.travellersCount} travellers · {trip.members.length} active{' '}
                        {trip.members.length === 1 ? 'member' : 'members'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span>
                        <strong className="text-slate-800">{totalActivities}</strong> stops
                      </span>
                      <span>
                        <strong className="text-slate-800">${totalExpenses.toFixed(0)}</strong>{' '}
                        logged
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 group-hover:translate-x-0.5 transition-transform">
                      Open <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Trip Modal */}
      <TripFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingTrip={editingTrip}
        onSubmit={(data) => {
          if (editingTrip) {
            updateTrip(editingTrip.id, data);
          } else {
            const created = createTrip(data);
            setActiveTripId(created.id);
          }
        }}
      />

      {/* Join Trip via Invite Link Modal (FR-027) */}
      <ModalDialog
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Join a Shared Trip"
        subtitle="Enter your name and paste the invitation link or code shared by the trip owner."
      >
        <form onSubmit={(e) => void handleJoinSubmit(e)} className="space-y-4">
          {joinFeedback && (
            <div
              className={`p-3 rounded-xl text-sm border ${
                joinFeedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {joinFeedback.message}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Your Name
            </label>
            <input
              type="text"
              autoFocus
              value={joinerName}
              onChange={(e) => setJoinerName(e.target.value)}
              placeholder={`e.g., Jason Lee (leave blank to join as ${currentUser.name})`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Invitation Link or Code
            </label>
            <input
              type="text"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder="e.g., TOKYO2026 or http://localhost:5173/?invite=TOKYO2026"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              required
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setJoinOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={joining}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {joining ? 'Joining...' : 'Join Trip'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </main>
  );
};
