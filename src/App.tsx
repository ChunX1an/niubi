import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { TopNav } from './components/layout/TopNav';
import { TripListView } from './components/trips/TripListView';
import { TripWorkspace } from './components/trips/TripWorkspace';
import { ModalDialog } from './components/ui/ModalDialog';
import { TripProvider, useTrips } from './context/TripContext';
import { storageService, type InviteTripPreview } from './services/storageService';

const AppShell: React.FC = () => {
  const {
    activeTrip,
    currentUser,
    needsOnboarding,
    setMyProfileName,
    pendingInviteToken,
    clearPendingInviteToken,
    joinTripByToken,
    trips,
  } = useTrips();

  const [onboardingName, setOnboardingName] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [invitePreview, setInvitePreview] = useState<InviteTripPreview | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(false);
  const [joiningInvite, setJoiningInvite] = useState(false);
  const [inviteError, setInviteError] = useState('');

  // Look up the invited trip from the cloud (works on a brand-new phone/browser!)
  useEffect(() => {
    if (!pendingInviteToken) {
      setInvitePreview(null);
      return;
    }

    let cancelled = false;
    setLoadingInvite(true);
    setInviteError('');
    setInviteName(currentUser.name !== 'Traveller' ? currentUser.name : '');

    storageService
      .lookupInviteToken(pendingInviteToken)
      .then((cloudPreview) => {
        if (cancelled) return;
        if (cloudPreview) {
          setInvitePreview(cloudPreview);
        } else {
          // Fallback to local trips if cloud KV isn't bound
          const localMatch = trips.find((t) =>
            t.inviteLinks.some(
              (l) => l.token.toUpperCase() === pendingInviteToken && !l.revoked
            )
          );
          if (localMatch) {
            setInvitePreview({
              id: localMatch.id,
              name: localMatch.name,
              destination: localMatch.destination,
              startDate: localMatch.startDate,
              endDate: localMatch.endDate,
              travellersCount: localMatch.travellersCount,
              memberCount: localMatch.members.length,
            });
          } else {
            setInvitePreview(null);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInvite(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pendingInviteToken, trips, currentUser.name]);

  const handleConfirmOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingName.trim()) return;
    setMyProfileName(onboardingName.trim());
    setOnboardingName('');
  };

  const handleConfirmJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingInviteToken) return;
    if (!inviteName.trim()) {
      setInviteError('Please enter your name so the group knows who joined.');
      return;
    }
    setJoiningInvite(true);
    setInviteError('');
    try {
      const res = await joinTripByToken(pendingInviteToken, inviteName.trim());
      if (!res.ok) {
        setInviteError(res.message);
      } else {
        setInviteName('');
      }
    } finally {
      setJoiningInvite(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <TopNav />
      <div className="flex-1">
        {activeTrip ? <TripWorkspace trip={activeTrip} /> : <TripListView />}
      </div>

      {/* First-time user onboarding: set your own device profile name */}
      <ModalDialog
        open={needsOnboarding}
        onClose={() => {
          if (onboardingName.trim()) setMyProfileName(onboardingName.trim());
        }}
        title="Welcome to Wayfarer"
        subtitle="Enter your name once so your trips, itineraries, and shared expenses belong to your profile."
      >
        <form onSubmit={handleConfirmOnboarding} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Your Name</label>
            <input
              type="text"
              autoFocus
              value={onboardingName}
              onChange={(e) => setOnboardingName(e.target.value)}
              placeholder="e.g., Chun Xian"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              required
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700"
            >
              Get Started
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Prompt for Name when opening an ?invite=TOKEN link directly */}
      <ModalDialog
        open={Boolean(pendingInviteToken)}
        onClose={clearPendingInviteToken}
        title={invitePreview ? `Join "${invitePreview.name}"` : 'Trip Invitation'}
        subtitle={
          invitePreview
            ? `${invitePreview.destination} · ${invitePreview.startDate} to ${invitePreview.endDate}`
            : 'Checking invitation link...'
        }
      >
        {loadingInvite ? (
          <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
            Loading trip details...
          </div>
        ) : !invitePreview ? (
          <div className="space-y-4">
            <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              This invitation link is invalid, revoked, or cloud sync storage is not bound yet.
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
          <form onSubmit={(e) => void handleConfirmJoin(e)} className="space-y-4">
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
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="e.g., Jason Lee"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Your name will appear in the trip's member list and shared expense splits.
              </p>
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
                disabled={joiningInvite}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-60"
              >
                {joiningInvite && <Loader2 className="w-4 h-4 animate-spin" />}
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
