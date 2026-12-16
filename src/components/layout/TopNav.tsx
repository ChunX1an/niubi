import React, { useState } from 'react';
import { ArrowLeft, Compass, Edit2, Radio } from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import { ModalDialog } from '../ui/ModalDialog';

export const TopNav: React.FC = () => {
  const {
    activeTrip,
    setActiveTripId,
    currentUser,
    setMyProfileName,
    lastSyncedAt,
    cloudConnected,
  } = useTrips();

  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');

  const syncTime = new Date(lastSyncedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const handleOpenEdit = () => {
    setNameInput(currentUser.name);
    setEditProfileOpen(true);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setMyProfileName(nameInput.trim());
    setEditProfileOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          {activeTrip ? (
            <button
              type="button"
              onClick={() => setActiveTripId(null)}
              aria-label="Back to all trips"
              className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">All Trips</span>
            </button>
          ) : (
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Compass className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-sm sm:text-base text-slate-900 tracking-tight truncate">
                {activeTrip ? activeTrip.name : 'Wayfarer'}
              </span>
              {activeTrip && (
                <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-sky-50 text-sky-600 border border-sky-100">
                  {activeTrip.destination}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 hidden sm:block truncate">
              {activeTrip
                ? `${activeTrip.startDate} to ${activeTrip.endDate} · ${activeTrip.days.length} days · ${activeTrip.travellersCount} travellers`
                : 'Collaborative Travel, Route & Expense Planner'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            title={`Last synced: ${syncTime}`}
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-xs font-medium"
          >
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>{cloudConnected ? 'Live Cloud Sync' : 'Local Sync'}</span>
          </div>

          {/* Real per-device user profile badge (no demo switching!) */}
          <button
            type="button"
            onClick={handleOpenEdit}
            title="Edit your display name"
            className="inline-flex items-center gap-2 bg-slate-100 hover:bg-slate-200/80 rounded-xl pl-2.5 pr-1.5 py-1 border border-slate-200 transition-colors max-w-[165px] sm:max-w-[220px]"
          >
            <span className="text-xs font-semibold text-slate-700 truncate">
              {currentUser.name}
            </span>
            <Edit2 className="w-3 h-3 text-slate-400 shrink-0" />
            <span
              className="w-6 h-6 rounded-lg text-[10px] font-bold text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: currentUser.avatarColor }}
            >
              {currentUser.initials}
            </span>
          </button>
        </div>
      </div>

      <ModalDialog
        open={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
        title="Your Profile Name"
        subtitle="Update how your name appears to other travellers on shared trips and expenses."
      >
        <form onSubmit={handleSaveName} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Your Name</label>
            <input
              type="text"
              autoFocus
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g., Chun Xian"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditProfileOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700"
            >
              Save Name
            </button>
          </div>
        </form>
      </ModalDialog>
    </header>
  );
};
