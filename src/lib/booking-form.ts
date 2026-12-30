/** Shapes shared by the customer booking page and the server that answers it. */

import type { Settings } from "./settings.ts";

export interface BookingOptions {
  guides: { id: string; name: string }[];
  houses: { id: string; name: string; lake: string; capacity: number }[];
  lakes: string[];
  settings: Settings;
}

export interface AvailabilityQuery {
  date: string;
  adults: number;
  children: number;
  guideId: string;
  houseId: string;
}

export interface BookingRequest extends AvailabilityQuery {
  start: string;
  hours: number;
  childAges: string;
  lake: string;
  contact: { name: string; phone: string; email: string; stayingAt: string; species: string; referral: string; notes: string };
  /** A field real customers never see or fill in. Anything in it marks an automated submission. */
  website?: string;
}

export type BookingResult =
  | { ok: true; boats: number; guideName: string | null; houseName: string | null }
  | { ok: false; error: string };
