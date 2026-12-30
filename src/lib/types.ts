import type { Settings } from "./settings.ts";

export type Season = "summer" | "winter";
export type Half = "AM" | "PM";
export type BookingStatus = "hold" | "confirmed" | "cancelled";

export interface Guide {
  id: string;
  name: string;
  /** Position in this array order is the rank; kept as data so Shelley can reorder. */
  active: boolean;
  /** Customers can pick this guide on the public booking page. Off for Dan, whose trips Shelley fills herself. */
  requestable: boolean;
  /** The rules may give this guide unrequested trips. When off, only Shelley puts trips on this guide. */
  autoAssign: boolean;
}

export interface House {
  id: string;
  name: string;
  kind: "day" | "sleeper" | "snobear";
  capacity: number;
  lake: string;
  location: string;
  active: boolean;
}

export interface Blockout {
  kind: "guide" | "house";
  resourceId: string;
  date: string; // YYYY-MM-DD
  half: Half;
}

export interface Booking {
  id: string;
  season: Season;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM, 24h
  hours: number;
  status: BookingStatus;
  source: "phone" | "online";
  createdAt: number;

  customerName: string;
  phone: string;
  email: string;
  adults: number;
  children: number;
  childAges: string;
  /** Number actually fishing; blank means everyone. */
  fishing: number | null;
  stayingAt: string;
  species: string;
  referral: string;
  notes: string;
  lake: string;

  /** Summer: guide the customer asked for. Winter: optional guide add-on. */
  requestedGuideId: string | null;
  guideId: string | null;
  /** True when Shelley placed this booking on a guide by hand. Reruns leave it alone. */
  manual: boolean;
  pontoon: boolean;

  requestedHouseId: string | null;
  houseId: string | null;
  overnight: boolean;

  /** Bookings that are one party split across boats share a groupId. */
  groupId: string | null;
  guideTold: boolean;
  paid: boolean;
}

/** Where a Monday-to-Sunday week stands in the Sunday routine. Keyed by its Monday. */
export interface WeekState {
  lockedAt: number | null;
  sentAt: number | null;
}

export interface Data {
  settings: Settings;
  weeks: Record<string, WeekState>;
  guides: Guide[];
  houses: House[];
  lakes: string[];
  blockouts: Blockout[];
  bookings: Booking[];
}
