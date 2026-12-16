import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { generateDaysForRange } from '../services/seedData';
import { storageService } from '../services/storageService';
import type {
  Accommodation,
  Coordinates,
  ExpenseReceipt,
  ItineraryItem,
  LocationPoint,
  Trip,
  UserProfile,
  WheelOption,
} from '../types/travel';

const MY_PROFILE_KEY = 'wayfarer_my_profile_v1';
const AVATAR_PALETTE = ['#0284c7', '#ea580c', '#4f46e5', '#059669', '#db2777', '#0891b2', '#d97706'];

interface CreateTripInput {
  name: string;
  destination: string;
  destinationCoordinates?: Coordinates;
  startDate: string;
  endDate: string;
  travellersCount: number;
}

interface TripContextValue {
  currentUser: UserProfile;
  needsOnboarding: boolean;
  setMyProfileName: (name: string) => void;

  trips: Trip[];
  accessibleTrips: Trip[];
  activeTrip: Trip | null;
  activeTripId: string | null;
  setActiveTripId: (tripId: string | null) => void;
  lastSyncedAt: string;
  cloudConnected: boolean;

  pendingInviteToken: string | null;
  clearPendingInviteToken: () => void;

  // Trip Management (FR-001 to FR-004)
  createTrip: (input: CreateTripInput) => Trip;
  updateTrip: (tripId: string, input: CreateTripInput) => void;
  deleteTrip: (tripId: string) => void;

  // Itinerary & Timeline (FR-005 to FR-010, FR-013, FR-018)
  addItineraryItem: (tripId: string, dayId: string, item: Omit<ItineraryItem, 'id'>) => void;
  updateItineraryItem: (tripId: string, dayId: string, item: ItineraryItem) => void;
  deleteItineraryItem: (tripId: string, dayId: string, itemId: string) => void;
  reorderItineraryItems: (tripId: string, dayId: string, orderedItemIds: string[]) => void;
  setDayStartEnd: (
    tripId: string,
    dayId: string,
    customStart: LocationPoint | null | undefined,
    customEnd: LocationPoint | null | undefined
  ) => void;

  // Accommodation (FR-023 to FR-025)
  addAccommodation: (tripId: string, acc: Omit<Accommodation, 'id'>) => void;
  updateAccommodation: (tripId: string, acc: Accommodation) => void;
  deleteAccommodation: (tripId: string, accId: string) => void;
  getDayDefaultAccommodation: (trip: Trip, dayId: string) => Accommodation | null;

  // Collaboration (FR-026 to FR-030)
  generateInviteLink: (tripId: string) => string;
  revokeInviteLink: (tripId: string, linkId: string) => void;
  joinTripByToken: (
    tokenOrUrl: string,
    joinerName?: string
  ) => Promise<{ ok: boolean; message: string; tripId?: string }>;
  removeMember: (tripId: string, memberUserId: string) => void;

  // Random Wheel Picker (FR-031 to FR-033)
  addWheelOption: (tripId: string, option: Omit<WheelOption, 'id'>) => void;
  removeWheelOption: (tripId: string, optionId: string) => void;

  // Shared Expenses (FR-041 to FR-046)
  addExpenseReceipt: (tripId: string, receipt: Omit<ExpenseReceipt, 'id' | 'createdAt'>) => void;
  updateExpenseReceipt: (tripId: string, receipt: ExpenseReceipt) => void;
  deleteExpenseReceipt: (tripId: string, receiptId: string) => void;
  toggleItemMemberShare: (
    tripId: string,
    receiptId: string,
    itemId: string,
    memberUserId: string
  ) => void;
}

const TripContext = createContext<TripContextValue | null>(null);

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${rand}`;
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ME';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function loadOrCreateDeviceProfile(): { profile: UserProfile; isNamed: boolean } {
  try {
    const raw = localStorage.getItem(MY_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfile;
      if (parsed?.id && parsed?.name) {
        return { profile: parsed, isNamed: true };
      }
    }
  } catch {
    // ignore
  }

  const newId = makeId('user');
  return {
    profile: {
      id: newId,
      name: 'Traveller',
      email: '',
      avatarColor: pickAvatarColor(newId),
      initials: 'TR',
    },
    isNamed: false,
  };
}

export const TripProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = useMemo(() => loadOrCreateDeviceProfile(), []);
  const [currentUser, setCurrentUser] = useState<UserProfile>(initial.profile);
  const [hasNamedProfile, setHasNamedProfile] = useState<boolean>(initial.isNamed);

  const [trips, setTrips] = useState<Trip[]>(() => storageService.loadLocalTrips());
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => new Date().toISOString());
  const [cloudConnected, setCloudConnected] = useState<boolean>(false);
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite')?.trim().toUpperCase() || null;
  });

  // Track last local mutation timestamp so background polling never overwrites an in-flight local edit
  const lastLocalWriteRef = useRef<number>(0);

  const persistProfile = useCallback((profile: UserProfile) => {
    setCurrentUser(profile);
    setHasNamedProfile(true);
    try {
      localStorage.setItem(MY_PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, []);

  const commitTrips = useCallback((updater: (prev: Trip[]) => Trip[], changedTrip?: Trip) => {
    lastLocalWriteRef.current = Date.now();
    setTrips((prev) => {
      const next = updater(prev);
      storageService.saveLocalTrips(next);
      setLastSyncedAt(new Date().toISOString());
      return next;
    });
    if (changedTrip) {
      void storageService.saveCloudTrip(changedTrip).then((ok) => {
        if (ok) setCloudConnected(true);
      });
    }
  }, []);

  const mutateTrip = useCallback(
    (tripId: string, fn: (trip: Trip) => Trip) => {
      let updatedTarget: Trip | undefined;
      lastLocalWriteRef.current = Date.now();
      setTrips((prev) => {
        const next = prev.map((t) => {
          if (t.id !== tripId) return t;
          updatedTarget = { ...fn(t), updatedAt: new Date().toISOString() };
          return updatedTarget;
        });
        storageService.saveLocalTrips(next);
        setLastSyncedAt(new Date().toISOString());
        return next;
      });
      if (updatedTarget) {
        void storageService.saveCloudTrip(updatedTarget).then((ok) => {
          if (ok) setCloudConnected(true);
        });
      }
    },
    []
  );

  const setMyProfileName = useCallback(
    (name: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const updatedProfile: UserProfile = {
        ...currentUser,
        name: cleanName,
        initials: makeInitials(cleanName),
        avatarColor: pickAvatarColor(currentUser.id),
      };
      persistProfile(updatedProfile);

      // Keep the user's name updated in all trips they belong to
      setTrips((prev) => {
        const next = prev.map((t) => {
          if (!t.members.some((m) => m.userId === updatedProfile.id)) return t;
          const updatedTrip: Trip = {
            ...t,
            members: t.members.map((m) =>
              m.userId === updatedProfile.id
                ? {
                    ...m,
                    name: updatedProfile.name,
                    initials: updatedProfile.initials,
                    avatarColor: updatedProfile.avatarColor,
                  }
                : m
            ),
            updatedAt: new Date().toISOString(),
          };
          void storageService.saveCloudTrip(updatedTrip);
          return updatedTrip;
        });
        storageService.saveLocalTrips(next);
        return next;
      });
    },
    [currentUser, persistProfile]
  );

  // Local multi-tab sync
  useEffect(() => {
    return storageService.subscribeLocal((updatedTrips) => {
      setTrips(updatedTrips);
      setLastSyncedAt(new Date().toISOString());
    });
  }, []);

  // Cross-device cloud polling sync (every 3.5s while tab is visible)
  useEffect(() => {
    let active = true;

    const syncFromCloud = async () => {
      if (document.visibilityState === 'hidden') return;
      // Give just-sent writes 1.5s to land before polling overwrites
      if (Date.now() - lastLocalWriteRef.current < 1500) return;

      const { trips: cloudTrips, cloudAvailable } = await storageService.fetchCloudTrips(
        currentUser.id
      );
      if (!active) return;
      setCloudConnected(cloudAvailable);

      if (cloudAvailable) {
        setTrips((prev) => {
          // If local had trips created before cloud connected, push them up seamlessly
          const cloudIds = new Set(cloudTrips.map((t) => t.id));
          const localOnly = prev.filter(
            (t) =>
              !cloudIds.has(t.id) &&
              (t.ownerId === currentUser.id || t.members.some((m) => m.userId === currentUser.id))
          );
          for (const lt of localOnly) {
            void storageService.saveCloudTrip(lt);
          }

          const merged = [...cloudTrips, ...localOnly];
          storageService.saveLocalTrips(merged);
          return merged;
        });
        setLastSyncedAt(new Date().toISOString());
      }
    };

    void syncFromCloud();
    const intervalId = window.setInterval(() => {
      void syncFromCloud();
    }, 3500);

    const handleVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncFromCloud();
      }
    };
    document.addEventListener('visibilitychange', handleVisible);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [currentUser.id]);

  const clearPendingInviteToken = useCallback(() => {
    setPendingInviteToken(null);
    const params = new URLSearchParams(window.location.search);
    if (params.has('invite')) {
      params.delete('invite');
      const nextUrl = `${window.location.pathname}${
        params.toString() ? `?${params.toString()}` : ''
      }`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const accessibleTrips = useMemo(
    () =>
      trips.filter(
        (t) => t.ownerId === currentUser.id || t.members.some((m) => m.userId === currentUser.id)
      ),
    [trips, currentUser.id]
  );

  const activeTrip = useMemo(
    () => accessibleTrips.find((t) => t.id === activeTripId) ?? null,
    [accessibleTrips, activeTripId]
  );

  useEffect(() => {
    if (activeTripId && !accessibleTrips.some((t) => t.id === activeTripId)) {
      setActiveTripId(null);
    }
  }, [activeTripId, accessibleTrips]);

  const createTrip = useCallback(
    (input: CreateTripInput): Trip => {
      const initialToken = Math.random().toString(36).slice(2, 10).toUpperCase();
      const newTrip: Trip = {
        id: makeId('trip'),
        name: input.name.trim(),
        destination: input.destination.trim(),
        destinationCoordinates: input.destinationCoordinates,
        startDate: input.startDate,
        endDate: input.endDate,
        travellersCount: Math.max(1, input.travellersCount),
        ownerId: currentUser.id,
        members: [
          {
            userId: currentUser.id,
            name: currentUser.name,
            email: currentUser.email,
            avatarColor: currentUser.avatarColor,
            initials: currentUser.initials,
            role: 'owner',
            joinedAt: new Date().toISOString(),
          },
        ],
        inviteLinks: [
          {
            id: makeId('inv'),
            token: initialToken,
            createdBy: currentUser.id,
            createdAt: new Date().toISOString(),
            revoked: false,
          },
        ],
        days: generateDaysForRange(input.startDate, input.endDate),
        accommodations: [],
        wheelOptions: [],
        expenses: [],
        updatedAt: new Date().toISOString(),
      };
      commitTrips((prev) => [newTrip, ...prev], newTrip);
      return newTrip;
    },
    [commitTrips, currentUser]
  );

  const updateTrip = useCallback(
    (tripId: string, input: CreateTripInput) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        name: input.name.trim(),
        destination: input.destination.trim(),
        destinationCoordinates: input.destinationCoordinates ?? trip.destinationCoordinates,
        startDate: input.startDate,
        endDate: input.endDate,
        travellersCount: Math.max(1, input.travellersCount),
        days: generateDaysForRange(input.startDate, input.endDate, trip.days),
      }));
    },
    [mutateTrip]
  );

  const deleteTrip = useCallback((tripId: string) => {
    lastLocalWriteRef.current = Date.now();
    setTrips((prev) => {
      const next = prev.filter((t) => t.id !== tripId);
      storageService.saveLocalTrips(next);
      return next;
    });
    setActiveTripId((curr) => (curr === tripId ? null : curr));
    void storageService.deleteCloudTrip(tripId);
  }, []);

  const addItineraryItem = useCallback(
    (tripId: string, dayId: string, item: Omit<ItineraryItem, 'id'>) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        days: trip.days.map((d) =>
          d.id === dayId ? { ...d, items: [...d.items, { ...item, id: makeId('item') }] } : d
        ),
      }));
    },
    [mutateTrip]
  );

  const updateItineraryItem = useCallback(
    (tripId: string, dayId: string, item: ItineraryItem) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        days: trip.days.map((d) =>
          d.id === dayId
            ? { ...d, items: d.items.map((it) => (it.id === item.id ? item : it)) }
            : d
        ),
      }));
    },
    [mutateTrip]
  );

  const deleteItineraryItem = useCallback(
    (tripId: string, dayId: string, itemId: string) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        days: trip.days.map((d) =>
          d.id === dayId ? { ...d, items: d.items.filter((it) => it.id !== itemId) } : d
        ),
      }));
    },
    [mutateTrip]
  );

  const reorderItineraryItems = useCallback(
    (tripId: string, dayId: string, orderedItemIds: string[]) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        days: trip.days.map((d) => {
          if (d.id !== dayId) return d;
          const byId = new Map(d.items.map((it) => [it.id, it]));
          const reordered = orderedItemIds
            .map((id) => byId.get(id))
            .filter((it): it is ItineraryItem => Boolean(it));
          return { ...d, items: reordered };
        }),
      }));
    },
    [mutateTrip]
  );

  const setDayStartEnd = useCallback(
    (
      tripId: string,
      dayId: string,
      customStart: LocationPoint | null | undefined,
      customEnd: LocationPoint | null | undefined
    ) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        days: trip.days.map((d) =>
          d.id === dayId
            ? {
                ...d,
                customStart: customStart === undefined ? d.customStart : customStart,
                customEnd: customEnd === undefined ? d.customEnd : customEnd,
              }
            : d
        ),
      }));
    },
    [mutateTrip]
  );

  const addAccommodation = useCallback(
    (tripId: string, acc: Omit<Accommodation, 'id'>) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        accommodations: [...trip.accommodations, { ...acc, id: makeId('acc') }],
      }));
    },
    [mutateTrip]
  );

  const updateAccommodation = useCallback(
    (tripId: string, acc: Accommodation) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        accommodations: trip.accommodations.map((a) => (a.id === acc.id ? acc : a)),
      }));
    },
    [mutateTrip]
  );

  const deleteAccommodation = useCallback(
    (tripId: string, accId: string) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        accommodations: trip.accommodations.filter((a) => a.id !== accId),
      }));
    },
    [mutateTrip]
  );

  const getDayDefaultAccommodation = useCallback((trip: Trip, dayId: string): Accommodation | null => {
    const direct = trip.accommodations.find((a) => a.assignedDayIds.includes(dayId));
    if (direct) return direct;
    const day = trip.days.find((d) => d.id === dayId);
    if (!day) return null;
    return (
      trip.accommodations.find((a) => day.date >= a.checkInDate && day.date <= a.checkOutDate) ??
      null
    );
  }, []);

  const generateInviteLink = useCallback(
    (tripId: string): string => {
      const token = Math.random().toString(36).slice(2, 10).toUpperCase();
      mutateTrip(tripId, (trip) => ({
        ...trip,
        inviteLinks: [
          {
            id: makeId('inv'),
            token,
            createdBy: currentUser.id,
            createdAt: new Date().toISOString(),
            revoked: false,
          },
          ...trip.inviteLinks,
        ],
      }));
      return token;
    },
    [mutateTrip, currentUser.id]
  );

  const revokeInviteLink = useCallback(
    (tripId: string, linkId: string) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        inviteLinks: trip.inviteLinks.map((l) => (l.id === linkId ? { ...l, revoked: true } : l)),
      }));
    },
    [mutateTrip]
  );

  const joinTripByToken = useCallback(
    async (
      tokenOrUrl: string,
      joinerName?: string
    ): Promise<{ ok: boolean; message: string; tripId?: string }> => {
      let token = tokenOrUrl.trim();
      try {
        if (token.includes('invite=')) {
          const url = new URL(token, window.location.origin);
          token = url.searchParams.get('invite') || token;
        }
      } catch {
        // treat as raw token
      }
      token = token.trim().toUpperCase();

      if (!token) {
        return { ok: false, message: 'Please enter an invitation code or link.' };
      }

      // Build/save this device's own profile with the name the traveller typed!
      const cleanName = joinerName?.trim() || currentUser.name;
      const myProfile: UserProfile = {
        ...currentUser,
        name: cleanName,
        initials: makeInitials(cleanName),
        avatarColor: pickAvatarColor(currentUser.id),
      };
      persistProfile(myProfile);

      // 1. Try cloud sync join first (works across different phones/devices!)
      const cloudRes = await storageService.joinCloudTrip(token, myProfile);
      if (cloudRes.cloudAvailable) {
        setCloudConnected(true);
        if (!cloudRes.ok || !cloudRes.trip) {
          return { ok: false, message: cloudRes.message };
        }
        const joinedTrip = cloudRes.trip;
        lastLocalWriteRef.current = Date.now();
        setTrips((prev) => {
          const exists = prev.some((t) => t.id === joinedTrip.id);
          const next = exists
            ? prev.map((t) => (t.id === joinedTrip.id ? joinedTrip : t))
            : [joinedTrip, ...prev];
          storageService.saveLocalTrips(next);
          return next;
        });
        clearPendingInviteToken();
        setActiveTripId(joinedTrip.id);
        return { ok: true, message: cloudRes.message, tripId: joinedTrip.id };
      }

      // 2. Fallback to local trips if cloud KV isn't configured yet
      const targetTrip = trips.find((t) =>
        t.inviteLinks.some((l) => l.token.toUpperCase() === token && !l.revoked)
      );
      if (!targetTrip) {
        return {
          ok: false,
          message:
            'Invitation link not found. Make sure Cloudflare KV (TRIPS_KV) is bound for cross-device invites.',
        };
      }

      const alreadyMember = targetTrip.members.some((m) => m.userId === myProfile.id);
      if (!alreadyMember) {
        mutateTrip(targetTrip.id, (trip) => ({
          ...trip,
          members: [
            ...trip.members,
            {
              userId: myProfile.id,
              name: myProfile.name,
              email: myProfile.email,
              avatarColor: myProfile.avatarColor,
              initials: myProfile.initials,
              role: 'member',
              joinedAt: new Date().toISOString(),
            },
          ],
        }));
      }

      clearPendingInviteToken();
      setActiveTripId(targetTrip.id);
      return {
        ok: true,
        message: `Joined "${targetTrip.name}" as ${myProfile.name}!`,
        tripId: targetTrip.id,
      };
    },
    [trips, currentUser, persistProfile, mutateTrip, clearPendingInviteToken]
  );

  const removeMember = useCallback(
    (tripId: string, memberUserId: string) => {
      mutateTrip(tripId, (trip) => {
        if (trip.ownerId === memberUserId) return trip;
        return {
          ...trip,
          members: trip.members.filter((m) => m.userId !== memberUserId),
        };
      });
    },
    [mutateTrip]
  );

  const addWheelOption = useCallback(
    (tripId: string, option: Omit<WheelOption, 'id'>) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        wheelOptions: [...trip.wheelOptions, { ...option, id: makeId('wheel') }],
      }));
    },
    [mutateTrip]
  );

  const removeWheelOption = useCallback(
    (tripId: string, optionId: string) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        wheelOptions: trip.wheelOptions.filter((w) => w.id !== optionId),
      }));
    },
    [mutateTrip]
  );

  const addExpenseReceipt = useCallback(
    (tripId: string, receipt: Omit<ExpenseReceipt, 'id' | 'createdAt'>) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        expenses: [
          {
            ...receipt,
            id: makeId('exp'),
            createdAt: new Date().toISOString(),
          },
          ...trip.expenses,
        ],
      }));
    },
    [mutateTrip]
  );

  const updateExpenseReceipt = useCallback(
    (tripId: string, receipt: ExpenseReceipt) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        expenses: trip.expenses.map((e) => (e.id === receipt.id ? receipt : e)),
      }));
    },
    [mutateTrip]
  );

  const deleteExpenseReceipt = useCallback(
    (tripId: string, receiptId: string) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        expenses: trip.expenses.filter((e) => e.id !== receiptId),
      }));
    },
    [mutateTrip]
  );

  const toggleItemMemberShare = useCallback(
    (tripId: string, receiptId: string, itemId: string, memberUserId: string) => {
      mutateTrip(tripId, (trip) => ({
        ...trip,
        expenses: trip.expenses.map((exp) => {
          if (exp.id !== receiptId) return exp;
          return {
            ...exp,
            items: exp.items.map((item) => {
              if (item.id !== itemId) return item;
              const exists = item.assignedMemberIds.includes(memberUserId);
              return {
                ...item,
                assignedMemberIds: exists
                  ? item.assignedMemberIds.filter((id) => id !== memberUserId)
                  : [...item.assignedMemberIds, memberUserId],
              };
            }),
          };
        }),
      }));
    },
    [mutateTrip]
  );

  const value: TripContextValue = {
    currentUser,
    needsOnboarding: !hasNamedProfile && !pendingInviteToken,
    setMyProfileName,
    trips,
    accessibleTrips,
    activeTrip,
    activeTripId,
    setActiveTripId,
    lastSyncedAt,
    cloudConnected,
    pendingInviteToken,
    clearPendingInviteToken,
    createTrip,
    updateTrip,
    deleteTrip,
    addItineraryItem,
    updateItineraryItem,
    deleteItineraryItem,
    reorderItineraryItems,
    setDayStartEnd,
    addAccommodation,
    updateAccommodation,
    deleteAccommodation,
    getDayDefaultAccommodation,
    generateInviteLink,
    revokeInviteLink,
    joinTripByToken,
    removeMember,
    addWheelOption,
    removeWheelOption,
    addExpenseReceipt,
    updateExpenseReceipt,
    deleteExpenseReceipt,
    toggleItemMemberShare,
  };

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
};

export function useTrips(): TripContextValue {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error('useTrips must be used inside TripProvider');
  return ctx;
}
