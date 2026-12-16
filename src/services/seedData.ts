import type { Trip, TripDay, UserProfile } from '../types/travel';

export const DEMO_USERS: UserProfile[] = [
  {
    id: 'user-alex',
    name: 'Alex Tan',
    email: 'alex@wayfarer.demo',
    avatarColor: '#0284c7',
    initials: 'AT',
  },
  {
    id: 'user-maya',
    name: 'Maya Lim',
    email: 'maya@wayfarer.demo',
    avatarColor: '#ea580c',
    initials: 'ML',
  },
  {
    id: 'user-sam',
    name: 'Sam Wong',
    email: 'sam@wayfarer.demo',
    avatarColor: '#4f46e5',
    initials: 'SW',
  },
];

export function generateDaysForRange(
  startDate: string,
  endDate: string,
  existingDays: TripDay[] = []
): TripDay[] {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return existingDays.length > 0
      ? existingDays
      : [{ id: 'day-1', dayNumber: 1, date: startDate, items: [] }];
  }

  const days: TripDay[] = [];
  const cursor = new Date(start);
  let idx = 0;

  while (cursor <= end && idx < 60) {
    const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
      cursor.getDate()
    ).padStart(2, '0')}`;
    const existing = existingDays.find((d) => d.date === iso) ?? existingDays[idx];
    days.push({
      id: existing?.id ?? `day-${idx + 1}-${iso}`,
      dayNumber: idx + 1,
      date: iso,
      items: existing?.items ?? [],
      customStart: existing?.customStart ?? null,
      customEnd: existing?.customEnd ?? null,
    });
    cursor.setDate(cursor.getDate() + 1);
    idx++;
  }

  return days;
}

export function createInitialSeedTrips(): Trip[] {
  const hotelShinjuku = {
    name: 'Hotel Gracery Shinjuku',
    address: '1-19-1 Kabukicho, Shinjuku City, Tokyo',
    coordinates: { lat: 35.6955, lng: 139.7017 },
  };

  return [
    {
      id: 'trip-tokyo-spring',
      name: 'Tokyo Spring Explorer',
      destination: 'Tokyo, Japan',
      destinationCoordinates: { lat: 35.6812, lng: 139.7671 },
      startDate: '2026-04-10',
      endDate: '2026-04-12',
      travellersCount: 3,
      ownerId: 'user-alex',
      members: [
        {
          userId: 'user-alex',
          name: 'Alex Tan',
          email: 'alex@wayfarer.demo',
          avatarColor: '#0284c7',
          initials: 'AT',
          role: 'owner',
          joinedAt: '2026-03-01T09:00:00Z',
        },
        {
          userId: 'user-maya',
          name: 'Maya Lim',
          email: 'maya@wayfarer.demo',
          avatarColor: '#ea580c',
          initials: 'ML',
          role: 'member',
          joinedAt: '2026-03-02T14:20:00Z',
        },
      ],
      inviteLinks: [
        {
          id: 'inv-1',
          token: 'TOKYO2026',
          createdBy: 'user-alex',
          createdAt: '2026-03-02T10:00:00Z',
          revoked: false,
        },
      ],
      accommodations: [
        {
          id: 'acc-gracery',
          name: 'Hotel Gracery Shinjuku',
          location: hotelShinjuku,
          checkInDate: '2026-04-10',
          checkOutDate: '2026-04-12',
          assignedDayIds: ['day-tokyo-1', 'day-tokyo-2', 'day-tokyo-3'],
          notes: 'Check-in from 2:00 PM. Godzilla terrace on 8th floor.',
        },
      ],
      days: [
        {
          id: 'day-tokyo-1',
          dayNumber: 1,
          date: '2026-04-10',
          // Intentionally zig-zagged (West -> East -> West -> East) so Route Optimiser demonstrates clear savings!
          items: [
            {
              id: 'item-1',
              name: 'Senso-ji Temple',
              category: 'attraction',
              location: {
                name: 'Senso-ji Temple',
                address: '2-3-1 Asakusa, Taito City, Tokyo',
                coordinates: { lat: 35.7148, lng: 139.7967 },
              },
              startTime: '08:30',
              durationMinutes: 90,
              notes: 'Walk Nakamise street early before crowds arrive.',
              rating: 4.6,
            },
            {
              id: 'item-2',
              name: 'Meiji Jingu Shrine',
              category: 'attraction',
              location: {
                name: 'Meiji Jingu Shrine',
                address: '1-1 Yoyogikamizonocho, Shibuya City, Tokyo',
                coordinates: { lat: 35.6764, lng: 139.6993 },
              },
              startTime: '11:00',
              durationMinutes: 75,
              notes: 'Peaceful forest walk beside Harajuku.',
              rating: 4.6,
            },
            {
              id: 'item-3',
              name: 'Tsukiji Outer Market',
              category: 'restaurant',
              location: {
                name: 'Tsukiji Outer Market',
                address: '4-16-2 Tsukiji, Chuo City, Tokyo',
                coordinates: { lat: 35.6655, lng: 139.7707 },
              },
              startTime: '13:00',
              durationMinutes: 90,
              notes: 'Lunch: tuna donburi, tamagoyaki & matcha.',
              rating: 4.5,
            },
            {
              id: 'item-4',
              name: 'Shibuya Sky Observation Deck',
              category: 'attraction',
              location: {
                name: 'Shibuya Sky Observation Deck',
                address: '2-24-12 Shibuya, Shibuya City, Tokyo',
                coordinates: { lat: 35.6585, lng: 139.7022 },
              },
              startTime: '17:00',
              durationMinutes: 90,
              notes: 'Booked sunset slot — bring a light jacket.',
              rating: 4.7,
            },
          ],
        },
        {
          id: 'day-tokyo-2',
          dayNumber: 2,
          date: '2026-04-11',
          items: [
            {
              id: 'item-5',
              name: 'teamLab Planets TOKYO',
              category: 'activity',
              location: {
                name: 'teamLab Planets TOKYO',
                address: '6-1-16 Toyosu, Koto City, Tokyo',
                coordinates: { lat: 35.6491, lng: 139.7898 },
              },
              startTime: '09:30',
              durationMinutes: 120,
              notes: 'Wear shorts or roll-up pants for the water rooms.',
              rating: 4.6,
            },
            {
              id: 'item-6',
              name: 'Koffee Mameya Omotesando',
              category: 'cafe',
              location: {
                name: 'Koffee Mameya Omotesando',
                address: '4-15-3 Jingumae, Shibuya City, Tokyo',
                coordinates: { lat: 35.6673, lng: 139.7107 },
              },
              startTime: '14:00',
              durationMinutes: 45,
              notes: 'Specialty pour-over coffee tasting.',
              rating: 4.7,
            },
            {
              id: 'item-7',
              name: 'Gyukatsu Motomura Shinjuku',
              category: 'restaurant',
              location: {
                name: 'Gyukatsu Motomura Shinjuku',
                address: '3-32-2 Shinjuku, Shinjuku City, Tokyo',
                coordinates: { lat: 35.6897, lng: 139.7024 },
              },
              startTime: '18:30',
              durationMinutes: 75,
              notes: 'Crispy beef cutlet seared on personal stone grill.',
              rating: 4.6,
            },
          ],
        },
        {
          id: 'day-tokyo-3',
          dayNumber: 3,
          date: '2026-04-12',
          items: [
            {
              id: 'item-8',
              name: 'Tokyo National Museum (Ueno Park)',
              category: 'activity',
              location: {
                name: 'Tokyo National Museum (Ueno Park)',
                address: '13-9 Uenokoen, Taito City, Tokyo',
                coordinates: { lat: 35.7188, lng: 139.7765 },
              },
              startTime: '10:00',
              durationMinutes: 120,
              notes: 'Honkan Japanese gallery & cherry blossoms in Ueno Park.',
              rating: 4.6,
            },
          ],
        },
      ],
      wheelOptions: [
        {
          id: 'wheel-1',
          name: 'Ichiran Ramen Shibuya',
          category: 'restaurant',
          location: {
            name: 'Ichiran Ramen Shibuya',
            address: '1-22-7 Jinnan, Shibuya City, Tokyo',
            coordinates: { lat: 35.6611, lng: 139.701 },
          },
          notes: 'Tonkotsu ramen late-night dinner',
        },
        {
          id: 'wheel-2',
          name: 'Gyukatsu Motomura Shinjuku',
          category: 'restaurant',
          location: {
            name: 'Gyukatsu Motomura Shinjuku',
            address: '3-32-2 Shinjuku, Shinjuku City, Tokyo',
            coordinates: { lat: 35.6897, lng: 139.7024 },
          },
        },
        {
          id: 'wheel-3',
          name: 'Omoide Yokocho Yakitori',
          category: 'restaurant',
          location: {
            name: 'Omoide Yokocho',
            address: '1-2 Nishishinjuku, Shinjuku City, Tokyo',
            coordinates: { lat: 35.693, lng: 139.6995 },
          },
        },
        {
          id: 'wheel-4',
          name: 'Koffee Mameya Omotesando',
          category: 'cafe',
          location: {
            name: 'Koffee Mameya Omotesando',
            address: '4-15-3 Jingumae, Shibuya City, Tokyo',
            coordinates: { lat: 35.6673, lng: 139.7107 },
          },
        },
      ],
      expenses: [
        {
          id: 'exp-1',
          title: 'Day 1 Lunch — Tsukiji Market',
          merchant: 'Tsukiji Seafood & Grill',
          date: '2026-04-10',
          currency: 'USD',
          paidByUserId: 'user-alex',
          createdAt: '2026-04-10T05:30:00Z',
          items: [
            {
              id: 'ri-1',
              name: 'Bluefin Tuna Donburi',
              quantity: 1,
              unitPrice: 22.0,
              assignedMemberIds: ['user-alex'],
            },
            {
              id: 'ri-2',
              name: 'Salmon & Ikura Bowl',
              quantity: 1,
              unitPrice: 19.5,
              assignedMemberIds: ['user-maya'],
            },
            {
              id: 'ri-3',
              name: 'Grilled Wagyu Skewers (Shared)',
              quantity: 2,
              unitPrice: 12.0,
              assignedMemberIds: ['user-alex', 'user-maya'],
            },
            {
              id: 'ri-4',
              name: 'Tamagoyaki & Matcha Set',
              quantity: 1,
              unitPrice: 8.5,
              assignedMemberIds: ['user-alex', 'user-maya'],
            },
          ],
        },
      ],
      updatedAt: new Date().toISOString(),
    },
  ];
}
