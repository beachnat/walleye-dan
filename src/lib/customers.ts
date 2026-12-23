import type { Booking } from "./types.ts";

export interface CustomerRecord {
  key: string;
  name: string;
  phone: string;
  email: string;
  stayingAt: string;
  /** One entry per trip; a party split across boats counts once. */
  trips: Booking[];
}

const digits = (s: string) => s.replace(/\D/g, "");

/** Same phone number means same customer; with no phone on file, the name decides. */
export function customerKey(b: Pick<Booking, "customerName" | "phone">): string {
  const phone = digits(b.phone);
  return phone ? `p:${phone}` : `n:${b.customerName.trim().toLowerCase()}`;
}

/**
 * The customer list is built from the bookings themselves, so Shelley never
 * keeps a second list in step. Most recent details win.
 */
export function customersFrom(bookings: Booking[]): CustomerRecord[] {
  const map = new Map<string, CustomerRecord>();
  const seenGroups = new Set<string>();
  const ordered = [...bookings].sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  for (const b of ordered) {
    if (!b.customerName.trim()) continue;
    const key = customerKey(b);
    const rec = map.get(key) ?? { key, name: b.customerName.trim(), phone: "", email: "", stayingAt: "", trips: [] };
    rec.phone ||= b.phone;
    rec.email ||= b.email;
    rec.stayingAt ||= b.stayingAt;
    const group = b.groupId ? `${key}|${b.groupId}` : null;
    if (!group || !seenGroups.has(group)) rec.trips.push(b);
    if (group) seenGroups.add(group);
    map.set(key, rec);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
