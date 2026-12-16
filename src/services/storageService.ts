import type { Trip, UserProfile } from '../types/travel';

const STORAGE_KEY = 'wayfarer_trips_v2';
const CHANNEL_NAME = 'wayfarer_realtime_sync_v2';

export interface InviteTripPreview {
  id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  travellersCount: number;
  memberCount: number;
}

let channel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
  }
  return channel;
}

export const storageService = {
  loadLocalTrips(): Trip[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as Trip[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveLocalTrips(trips: Trip[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
      getChannel()?.postMessage({ type: 'TRIPS_UPDATED', trips });
    } catch {
      // ignore storage quota errors
    }
  },

  subscribeLocal(onUpdate: (trips: Trip[]) => void): () => void {
    const ch = getChannel();
    const handleBroadcast = (event: MessageEvent) => {
      if (event.data?.type === 'TRIPS_UPDATED' && Array.isArray(event.data.trips)) {
        onUpdate(event.data.trips);
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue) as Trip[];
          if (Array.isArray(parsed)) onUpdate(parsed);
        } catch {
          // ignore
        }
      }
    };

    ch?.addEventListener('message', handleBroadcast);
    window.addEventListener('storage', handleStorage);
    return () => {
      ch?.removeEventListener('message', handleBroadcast);
      window.removeEventListener('storage', handleStorage);
    };
  },

  async fetchCloudTrips(userId: string): Promise<{ trips: Trip[]; cloudAvailable: boolean }> {
    try {
      const res = await fetch(`/api/trips?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (!res.ok) return { trips: [], cloudAvailable: false };
      const data = (await res.json()) as { trips?: Trip[]; kvConfigured?: boolean };
      return {
        trips: Array.isArray(data.trips) ? data.trips : [],
        cloudAvailable: Boolean(data.kvConfigured),
      };
    } catch {
      return { trips: [], cloudAvailable: false };
    }
  },

  async saveCloudTrip(trip: Trip): Promise<boolean> {
    try {
      const res = await fetch(`/api/trips/${encodeURIComponent(trip.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(trip),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async deleteCloudTrip(tripId: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/trips/${encodeURIComponent(tripId)}`, {
        method: 'DELETE',
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async lookupInviteToken(token: string): Promise<InviteTripPreview | null> {
    try {
      const res = await fetch(`/api/trips/invite/${encodeURIComponent(token.trim().toUpperCase())}`, {
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { found?: boolean; trip?: InviteTripPreview };
      return data.found && data.trip ? data.trip : null;
    } catch {
      return null;
    }
  },

  async joinCloudTrip(
    token: string,
    user: UserProfile
  ): Promise<{ ok: boolean; message: string; trip?: Trip; cloudAvailable: boolean }> {
    try {
      const res = await fetch('/api/trips/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token.trim().toUpperCase(),
          user: {
            userId: user.id,
            name: user.name,
            email: user.email,
            avatarColor: user.avatarColor,
            initials: user.initials,
          },
        }),
      });
      if (res.status === 503) {
        return {
          ok: false,
          message: 'Cloud sync storage (TRIPS_KV) is not bound yet on Cloudflare.',
          cloudAvailable: false,
        };
      }
      const data = (await res.json()) as { ok?: boolean; message?: string; trip?: Trip };
      return {
        ok: Boolean(data.ok),
        message: data.message || (data.ok ? 'Joined trip!' : 'Could not join trip.'),
        trip: data.trip,
        cloudAvailable: true,
      };
    } catch {
      return {
        ok: false,
        message: 'Could not reach sync server.',
        cloudAvailable: false,
      };
    }
  },
};
