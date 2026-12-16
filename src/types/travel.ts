export interface Coordinates {
  lat: number;
  lng: number;
}

export interface LocationPoint {
  name: string;
  address: string;
  coordinates: Coordinates;
}

export type ActivityCategory = 'activity' | 'restaurant' | 'attraction' | 'cafe';

export interface ItineraryItem {
  id: string;
  name: string;
  category: ActivityCategory;
  location: LocationPoint;
  startTime: string; // HH:mm
  durationMinutes: number;
  notes: string;
  placeId?: string;
  rating?: number;
}

export interface Accommodation {
  id: string;
  name: string;
  location: LocationPoint;
  checkInDate: string; // YYYY-MM-DD
  checkOutDate: string; // YYYY-MM-DD
  assignedDayIds: string[];
  notes?: string;
}

export interface TripDay {
  id: string;
  dayNumber: number;
  date: string; // YYYY-MM-DD
  items: ItineraryItem[];
  /** Custom override for daily start point. If omitted, uses assigned accommodation. */
  customStart?: LocationPoint | null;
  /** Custom override for daily end point. If omitted, uses assigned accommodation. */
  customEnd?: LocationPoint | null;
}

export type MemberRole = 'owner' | 'member';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  initials: string;
}

export interface TripMember {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  initials: string;
  role: MemberRole;
  joinedAt: string;
}

export interface InviteLink {
  id: string;
  token: string;
  createdBy: string;
  createdAt: string;
  revoked: boolean;
}

export interface WheelOption {
  id: string;
  name: string;
  category: 'restaurant' | 'attraction' | 'cafe' | 'activity';
  location?: LocationPoint;
  notes?: string;
}

export interface ReceiptItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  /** userIds of trip members sharing this item */
  assignedMemberIds: string[];
}

export interface ExpenseReceipt {
  id: string;
  title: string;
  merchant: string;
  date: string; // YYYY-MM-DD
  currency: string;
  paidByUserId: string;
  imagePreviewUrl?: string;
  items: ReceiptItem[];
  createdAt: string;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  destinationCoordinates?: Coordinates;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  travellersCount: number;
  ownerId: string;
  members: TripMember[];
  inviteLinks: InviteLink[];
  days: TripDay[];
  accommodations: Accommodation[];
  wheelOptions: WheelOption[];
  expenses: ExpenseReceipt[];
  updatedAt: string;
}

export interface PlaceReview {
  author: string;
  rating: number;
  relativeTime: string;
  text: string;
}

export interface PlaceResult {
  id: string;
  name: string;
  category: ActivityCategory;
  address: string;
  city: string;
  coordinates: Coordinates;
  rating: number;
  reviewCount: number;
  priceLevel: '$' | '$$' | '$$$' | '$$$$';
  openingHours: string[];
  isOpenNow: boolean;
  description: string;
  reviews: PlaceReview[];
  source?: 'osm' | 'curated';
}

export interface RouteLeg {
  fromName: string;
  toName: string;
  distanceKm: number;
  durationMinutes: number;
}

export interface RouteSummary {
  stops: Array<{
    id: string;
    label: string;
    type: 'start' | 'activity' | 'end';
    coordinates: Coordinates;
    category?: ActivityCategory;
  }>;
  legs: RouteLeg[];
  totalDistanceKm: number;
  totalDurationMinutes: number;
  /** Real road-following [lat, lng] polyline points from OSRM (falls back to straight segments if unavailable) */
  geometry?: Array<[number, number]>;
  source?: 'osrm' | 'local';
}

export interface RouteOptimizationSuggestion {
  originalOrderIds: string[];
  optimizedOrderIds: string[];
  originalRoute: RouteSummary;
  optimizedRoute: RouteSummary;
  distanceSavedKm: number;
  timeSavedMinutes: number;
}
