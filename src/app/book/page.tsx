"use client";

import { useCallback, useEffect, useState } from "react";
import { BookForm } from "@/components/BookForm";
import { type AvailabilityQuery, type BookingOptions, type BookingRequest, type BookingResult } from "@/lib/booking-form";
import { boatsNeeded, splitParty } from "@/lib/pricing";
import { guideBusy, halfOf, houseBusy, isBlocked, openPlaces, seasonFor } from "@/lib/rules";
import { SAMPLE_SUMMER_DAY } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { Booking, Data } from "@/lib/types";

const stamp = () => Date.now();
const tomorrow = () => new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA");

/** Which start times are open, worked out in the browser from the demo's sample data. */
function localOpenStarts(data: Data, q: AvailabilityQuery): string[] {
  const summer = seasonFor(q.date, data.settings) === "summer";
  const party = q.adults + q.children;
  const houses = data.houses.filter((h) => h.active && h.capacity >= party);
  return data.settings.startTimes.filter((t) => {
    const half = halfOf(t);
    if (summer) {
      if (openPlaces(data.bookings, data.guides, data.blockouts, q.date, half) < boatsNeeded(party, data.settings)) return false;
      return !q.guideId || (!guideBusy(data.bookings, q.guideId, q.date, half) && !isBlocked(data.blockouts, "guide", q.guideId, q.date, half));
    }
    const free = houses.filter((h) => !houseBusy(data.bookings, h.id, q.date, half) && !isBlocked(data.blockouts, "house", h.id, q.date, half));
    return q.houseId ? free.some((h) => h.id === q.houseId) : free.length > 0;
  });
}

/** Demo: everything happens in this browser against the sample data. */
function BookDemo() {
  const { data, ready, saveBookings } = useStore();
  const [query, setQuery] = useState<AvailabilityQuery | null>(null);
  if (!ready) return <main className="p-6 text-pencil">Loading…</main>;

  const options: BookingOptions = {
    guides: data.guides.filter((g) => g.active && g.requestable).map((g) => ({ id: g.id, name: g.name })),
    houses: data.houses.filter((h) => h.active).map((h) => ({ id: h.id, name: h.name, lake: h.lake, capacity: h.capacity })),
    lakes: data.lakes,
    settings: data.settings,
  };

  async function book(r: BookingRequest): Promise<BookingResult> {
    const season = seasonFor(r.date, data.settings);
    const summer = season === "summer";
    const party = r.adults + r.children;
    const half = halfOf(r.start);
    const boats = summer ? boatsNeeded(party, data.settings) : 1;
    const house = summer ? null : r.houseId || data.houses.find((h) => h.active && h.capacity >= party && !houseBusy(data.bookings, h.id, r.date, half) && !isBlocked(data.blockouts, "house", h.id, r.date, half))?.id || null;
    const at = stamp();
    const id = `web-${at}`;
    const base: Booking = {
      id, season, date: r.date, start: r.start, hours: r.hours, status: "confirmed", source: "online", createdAt: at,
      customerName: r.contact.name.trim(), phone: r.contact.phone.trim(), email: r.contact.email.trim(), adults: r.adults, children: r.children,
      childAges: r.childAges, fishing: null, stayingAt: r.contact.stayingAt, species: r.contact.species, referral: r.contact.referral,
      notes: r.contact.notes, lake: r.lake, requestedGuideId: summer && r.guideId ? r.guideId : null, guideId: summer && r.guideId ? r.guideId : null,
      manual: false, pontoon: false, requestedHouseId: summer ? null : r.houseId || null, houseId: house, overnight: false, groupId: null,
      guideTold: false, paid: false,
    };
    const list = boats > 1
      ? splitParty(r.adults, r.children, boats).map((p, i) => ({
          ...base, id: `${id}-${i + 1}`, groupId: `grp-${id}`, adults: p.adults, children: p.children,
          guideId: i === 0 ? base.guideId : null, requestedGuideId: i === 0 ? base.requestedGuideId : null,
          notes: [r.contact.notes, `${party} people, ${boats} boats`].filter(Boolean).join(" · "),
        }))
      : [base];
    saveBookings(list);
    return { ok: true, boats, guideName: data.guides.find((g) => g.id === base.guideId)?.name ?? null, houseName: data.houses.find((h) => h.id === house)?.name ?? null };
  }

  return <BookForm options={options} openStarts={query ? localOpenStarts(data, query) : []} onQuery={setQuery} book={book} initialDate={SAMPLE_SUMMER_DAY} demo />;
}

/** Real site: the public endpoints answer every question. No sign-in, and no schedule data reaches the browser. */
function BookLive() {
  const [options, setOptions] = useState<BookingOptions | null>(null);
  const [openStarts, setOpenStarts] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/public/options").then((r) => (r.ok ? r.json() : Promise.reject())).then(setOptions).catch(() => setFailed(true));
  }, []);

  const onQuery = useCallback((q: AvailabilityQuery) => {
    const params = new URLSearchParams({ date: q.date, adults: String(q.adults), children: String(q.children), guide: q.guideId, house: q.houseId });
    fetch(`/api/public/availability?${params}`)
      .then((r) => (r.ok ? r.json() : { starts: [] }))
      .then((body: { starts: string[] }) => setOpenStarts(body.starts))
      .catch(() => setOpenStarts([]));
  }, []);

  const book = useCallback(async (b: BookingRequest): Promise<BookingResult> => {
    const r = await fetch("/api/public/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
    return (await r.json().catch(() => ({ ok: false, error: "Your trip could not be booked just now. Please call 218-839-5598." }))) as BookingResult;
  }, []);

  if (failed) return <main className="p-6">Online booking is unavailable right now. Please call 218-839-5598.</main>;
  if (!options) return <main className="p-6 text-pencil">Loading…</main>;
  return <BookForm options={options} openStarts={openStarts} onQuery={onQuery} book={book} initialDate={tomorrow()} demo={false} />;
}

export default function Book() {
  return process.env.NEXT_PUBLIC_DATA_SOURCE === "database" ? <BookLive /> : <BookDemo />;
}
