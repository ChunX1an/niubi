import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEMO_USERS, generateDaysForRange } from '../services/seedData';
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

const USERS_STORAGE_KEY = 'wayfarer_users_v1';
const ACTIVE_USER_KEY = 'wayfarer_active_user_v1';
const AVATAR_PALETTE = ['#0f766e', '#ea580c', '#4f46e5', '#059669', '#db2777', '#0284c7', '#d97706'];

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
  allDemoUsers: UserProfile[];
  setCurrentUserId: (userId: string) => void;
  addCustomUser: (name: string, email?: string) => UserProfile;

  trips: Trip[];
  accessibleTrips: Trip[];
  activeTrip: Trip | null;
  activeTripId: string | null;
  setActiveTripId: (tripId: string | null) => void;
  lastSyncedAt: string;

  /** Populated when the page is opened with ?invite=TOKEN so user can type their name before joining */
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
  ) => { ok: boolean; message: string; tripId?: string };
  removeMember: (tripId: string, memberUserId: string) => void;

  // Random Wheel Picker (FR-031 to FR-033)
  addWheelOption: (tripId: string, option: Omit<WheelOption, 'id'>) => void;
  removeWheelOption: (tripId: string, optionId: string) => void;

  // Shared Expenses & Receipts (FR-037 to FR-046)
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
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function loadUsers(): UserProfile[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return DEMO_USERS;
    const parsed = JSON.parse(raw) as UserProfile[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEMO_USERS;
  } catch {
    return DEMO_USERS;
  }
}

export const TripProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<UserProfile[]>(() => loadUsers());
  const [currentUserId, setCurrentUserIdState] = useState<string>(() => {
    const saved = sessionStorage.getItem(ACTIVE_USER_KEY);
    return saved || DEMO_USERS[0].id;
  });
  const [trips, setTrips] = useState<Trip[]>(() => storageService.loadTrips());
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => new Date().toISOString());
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite')?.trim().toUpperCase() || null;
  });

  const setCurrentUserId = useCallback((userId: string) => {
    setCurrentUserIdState(userId);
    try {
      sessionStorage.setItem(ACTIVE_USER_KEY, userId);
    } catch {
      // ignore storage errors
    }
  }, []);

  const addCustomUser = useCallback(
    (name: string, email?: string): UserProfile => {
      const cleanName = name.trim() || 'Traveller';
      const existing = users.find((u) => u.name.toLowerCase() === cleanName.toLowerCase());
      if (existing) {
        setCurrentUserId(existing.id);
        return existing;
      }

      const newUser: UserProfile = {
        id: makeId('user'),
        name: cleanName,
        email:
          email?.trim() ||
          `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@wayfarer.trip`,
        avatarColor: AVATAR_PALETTE[users.length % AVATAR_PALETTE.length],
        initials: makeInitials(cleanName),
      };

      const nextUsers = [...users, newUser];
      setUsers(nextUsers);
      try {
        localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(nextUsers));
      } catch {
        // ignore
      }
      setCurrentUserId(newUser.id);
      return newUser;
    },
    [users, setCurrentUserId]
  );

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) ?? users[0],
    [users, currentUserId]
  );

  // Sync trips AND custom users across tabs in real time
  useEffect(() => {
    const unsub = storageService.subscribe((updatedTrips) => {
      setTrips(updatedTrips);
      setUsers(loadUsers());
      setLastSyncedAt(new Date().toISOString());
    });
    return unsub;
  }, []);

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

  const commitTrips = useCallback((updater: (prev: Trip[]) => Trip[]) => {
    setTrips((prev) => {
      const next = updater(prev);
      storageService.saveTrips(next);
      setLastSyncedAt(new Date().toISOString());
      return next;
    });
  }, []);

  const mutateTrip = useCallback(
    (tripId: string, fn: (trip: Trip) => Trip) => {
      commitTrips((prev) =>
        prev.map((t) =>
          t.id === tripId ? { ...fn(t), updatedAt: new Date().toISOString() } : t
        )
      );
    },
    [commitTrips]
  );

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
        // Automatically generate a ready-to-share invite link on creation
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
      commitTrips((prev) => [newTrip, ...prev]);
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

  const deleteTrip = useCallback(
    (tripId: string) => {
      commitTrips((prev) => prev.filter((t) => t.id !== tripId));
      setActiveTripId((curr) => (curr === tripId ? null : curr));
    },
    [commitTrips]
  );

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
    (
      tokenOrUrl: string,
      joinerName?: string
    ): { ok: boolean; message: string; tripId?: string } => {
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

      const targetTrip = trips.find((t) =>
        t.inviteLinks.some((l) => l.token.toUpperCase() === token && !l.revoked)
      );

      if (!targetTrip) {
        return { ok: false, message: 'Invitation link is invalid or has been revoked.' };
      }

      // If the joiner typed a name, create or switch to that user profile!
      const joiningUser = joinerName?.trim() ? addCustomUser(joinerName.trim()) : currentUser;

      const alreadyMember = targetTrip.members.some((m) => m.userId === joiningUser.id);
      if (!alreadyMember) {
        mutateTrip(targetTrip.id, (trip) => ({
          ...trip,
          members: [
            ...trip.members,
            {
              userId: joiningUser.id,
              name: joiningUser.name,
              email: joiningUser.email,
              avatarColor: joiningUser.avatarColor,
              initials: joiningUser.initials,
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
        message: alreadyMember
          ? `Opened "${targetTrip.name}" as ${joiningUser.name}.`
          : `Joined "${targetTrip.name}" as ${joiningUser.name}!`,
        tripId: targetTrip.id,
      };
    },
    [trips, currentUser, addCustomUser, mutateTrip, clearPendingInviteToken]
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
    allDemoUsers: users,
    setCurrentUserId,
    addCustomUser,
    trips,
    accessibleTrips,
    activeTrip,
    activeTripId,
    setActiveTripId,
    lastSyncedAt,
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
