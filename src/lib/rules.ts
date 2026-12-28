import type { Blockout, Booking, Guide, Half, Season } from "./types.ts";

export function halfOf(start: string): Half {
  return Number(start.slice(0, 2)) < 12 ? "AM" : "PM";
}

export function partySize(b: Pick<Booking, "adults" | "children">): number {
  return b.adults + b.children;
}

/** Placeholder season rule: ice from December through March. Shelley will set real dates. */
export function seasonFor(date: string): Season {
  const month = Number(date.slice(5, 7));
  return month === 12 || month <= 3 ? "winter" : "summer";
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday through Sunday containing the date. */
export function weekOf(date: string): string[] {
  const dow = new Date(date + "T00:00:00Z").getUTCDay(); // 0 = Sunday
  const monday = addDays(date, dow === 0 ? -6 : 1 - dow);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function endTime(start: string, hours: number): string {
  const mins = Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5)) + Math.round(hours * 60);
  const h = Math.floor(mins / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

export function fmtTime(t: string): string {
  const h = Number(t.slice(0, 2));
  const m = t.slice(3, 5);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === "00" ? `${h12}` : `${h12}:${m}`;
}

export function isBlocked(blockouts: Blockout[], kind: Blockout["kind"], id: string, date: string, half: Half): boolean {
  return blockouts.some((x) => x.kind === kind && x.resourceId === id && x.date === date && x.half === half);
}

/** The fields the assignment rules read. The database layer passes rows with just these. */
export type RuleBooking = Pick<Booking, "season" | "status" | "date" | "start" | "adults" | "children" | "guideId" | "requestedGuideId" | "manual" | "createdAt">;

/** A booking stays where it is on a rerun when the customer asked for that guide or Shelley placed it. */
export function isPinned(b: RuleBooking): boolean {
  return b.guideId !== null && (b.manual || b.requestedGuideId === b.guideId);
}

const live = (b: Pick<Booking, "status">) => b.status !== "cancelled";

/**
 * Assign guides to summer bookings on the given dates.
 * Within each half day: pinned bookings keep their guide; the rest are sorted
 * largest party first (earliest booked wins a tie) and matched to free guides in rank order.
 * Bookings left over when guides run out come back with guideId null.
 */
export function assignGuides<T extends RuleBooking>(bookings: T[], guides: Pick<Guide, "id" | "active" | "autoAssign">[], blockouts: Blockout[], dates: string[]): T[] {
  const inScope = new Set(dates);
  const next = bookings.map((b) => ({ ...b }));
  const slots = new Map<string, T[]>();
  for (const b of next) {
    if (b.season !== "summer" || !live(b) || !inScope.has(b.date)) continue;
    const key = `${b.date}|${halfOf(b.start)}`;
    slots.set(key, [...(slots.get(key) ?? []), b]);
  }
  for (const [key, group] of slots) {
    const [date, half] = key.split("|") as [string, Half];
    const taken = new Set(group.filter(isPinned).map((b) => b.guideId));
    const free = guides.filter((g) => g.active && g.autoAssign && !taken.has(g.id) && !isBlocked(blockouts, "guide", g.id, date, half));
    const movable = group
      .filter((b) => !isPinned(b))
      .sort((a, b) => partySize(b) - partySize(a) || a.createdAt - b.createdAt);
    movable.forEach((b, i) => {
      b.guideId = free[i]?.id ?? null;
      b.manual = false;
    });
  }
  return next;
}

/**
 * How many more unrequested summer bookings a half day can take. Only guides
 * the rules may assign count, and a trip already sitting on a hand-filled guide
 * (Dan) does not use up one of those places.
 */
export function openPlaces(bookings: Booking[], guides: Guide[], blockouts: Blockout[], date: string, half: Half): number {
  const pool = new Set(guides.filter((g) => g.active && g.autoAssign).map((g) => g.id));
  const working = [...pool].filter((id) => !isBlocked(blockouts, "guide", id, date, half)).length;
  const booked = bookings.filter(
    (b) => b.season === "summer" && live(b) && b.date === date && halfOf(b.start) === half && (b.guideId === null || pool.has(b.guideId)),
  ).length;
  return working - booked;
}

/** True when the guide already has a live booking in that half day (other than `exceptId`). */
export function guideBusy(bookings: Booking[], guideId: string, date: string, half: Half, exceptId?: string): boolean {
  return bookings.some((b) => live(b) && b.id !== exceptId && b.guideId === guideId && b.date === date && halfOf(b.start) === half);
}

export function houseBusy(bookings: Booking[], houseId: string, date: string, half: Half, exceptId?: string): boolean {
  return bookings.some((b) => live(b) && b.id !== exceptId && b.houseId === houseId && b.date === date && halfOf(b.start) === half);
}

/** A guide's own trips for the given dates, in order. Holds and cancelled trips are left out. */
export function guideSchedule(bookings: Booking[], guideId: string, dates: string[]): Booking[] {
  return bookings
    .filter((b) => b.guideId === guideId && b.status === "confirmed" && dates.includes(b.date))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

export function fmtDay(date: string): string {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
