/** Shapes shared by the customer booking page and the server that answers it. */

// Placeholder start times until Shelley says which she offers.
export const STARTS = ["07:00", "07:30", "08:00", "13:00", "14:00", "15:00"];

export interface BookingOptions {
  guides: { id: string; name: string }[];
  houses: { id: string; name: string; lake: string; capacity: number }[];
  lakes: string[];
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
}

export type BookingResult =
  | { ok: true; boats: number; guideName: string | null; houseName: string | null }
  | { ok: false; error: string };
