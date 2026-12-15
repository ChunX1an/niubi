import React, { useState } from 'react';
import { TopNav } from './components/layout/TopNav';
import { TripListView } from './components/trips/TripListView';
import { TripWorkspace } from './components/trips/TripWorkspace';
import { ModalDialog } from './components/ui/ModalDialog';
import { TripProvider, useTrips } from './context/TripContext';

const AppShell: React.FC = () => {
  const { activeTrip, pendingInviteToken, clearPendingInviteToken, joinTripByToken, trips } =
    useTrips();
  const [nameInput, setNameInput] = useState('');
  const [inviteError, setInviteError] = useState('');

  const matchingTrip = pendingInviteToken
    ? trips.find((t) =>
        t.inviteLinks.some((l) => l.token.toUpperCase() === pendingInviteToken && !l.revoked)
      )
    : null;

  const handleConfirmJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingInviteToken) return;
    if (!nameInput.trim()) {
      setInviteError('Please enter your name so the group knows who joined.');
      return;
    }
    const res = joinTripByToken(pendingInviteToken, nameInput.trim());
    if (!res.ok) {
      setInviteError(res.message);
    } else {
      setNameInput('');
      setInviteError('');
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <TopNav />
      <div className="flex-1">
        {activeTrip ? <TripWorkspace trip={activeTrip} /> : <TripListView />}
      </div>

      {/* Prompt for Name when opening an ?invite=TOKEN link directly */}
      <ModalDialog
        open={Boolean(pendingInviteToken)}
        onClose={clearPendingInviteToken}
        title={matchingTrip ? `Join "${matchingTrip.name}"` : 'Trip Invitation'}
        subtitle={
          matchingTrip
            ? `${matchingTrip.destination} · ${matchingTrip.startDate} to ${matchingTrip.endDate}`
            : 'Enter your name to join with this invitation link.'
        }
      >
        {!matchingTrip ? (
          <div className="space-y-4">
            <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              This invitation link is invalid or has been revoked by the trip owner.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={clearPendingInviteToken}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-900 text-white"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirmJoin} className="space-y-4">
            {inviteError && (
              <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                {inviteError}
              </p>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Type Your Name to Join
              </label>
              <input
                type="text"
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g., Sarah Tan"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={clearPendingInviteToken}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800"
              >
                Join Trip
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
};

export function App() {
  return (
    <TripProvider>
      <AppShell />
    </TripProvider>
  );
}

export default App;
