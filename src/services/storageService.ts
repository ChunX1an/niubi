import type { Trip } from '../types/travel';
import { createInitialSeedTrips } from './seedData';

const STORAGE_KEY = 'wayfarer_trips_v1';
const CHANNEL_NAME = 'wayfarer_realtime_sync_v1';

/**
 * Swappable Real-Time Storage Adapter.
 * Uses localStorage + BroadcastChannel to sync trip, itinerary, and expense changes
 * across open browser tabs in real time (FR-029 & FR-046).
 * Swap with Firebase Firestore or Supabase Realtime when backend APIs are connected.
 */
export interface IStorageService {
  loadTrips(): Trip[];
  saveTrips(trips: Trip[]): void;
  subscribe(onUpdate: (trips: Trip[]) => void): () => void;
}

let channel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
  }
  return channel;
}

export const storageService: IStorageService = {
  loadTrips(): Trip[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createInitialSeedTrips();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      const parsed = JSON.parse(raw) as Trip[];
      return Array.isArray(parsed) ? parsed : createInitialSeedTrips();
    } catch {
      return createInitialSeedTrips();
    }
  },

  saveTrips(trips: Trip[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
      getChannel()?.postMessage({ type: 'TRIPS_UPDATED', trips });
    } catch (err) {
      console.error('Failed to persist trips:', err);
    }
  },

  subscribe(onUpdate: (trips: Trip[]) => void): () => void {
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
          // ignore malformed storage updates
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
};
