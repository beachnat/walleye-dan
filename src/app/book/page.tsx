"use client";

import Link from "next/link";
import { useState } from "react";
import { boatsNeeded, quoteSummer, quoteWinter, splitParty, SUMMER_RATES, WINTER_RATES } from "@/lib/pricing";
import { endTime, fmtTime, guideBusy, halfOf, houseBusy, isBlocked, openPlaces, seasonFor } from "@/lib/rules";
import { SAMPLE_SUMMER_DAY } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { Booking } from "@/lib/types";

// Placeholder start times until Shelley says which she offers.
const STARTS = ["07:00", "07:30", "08:00", "13:00", "14:00", "15:00"];
const label = "block text-sm font-semibold";
const field = "mt-1 w-full rounded border border-ink/25 px-3 py-2 text-base";
/** Called only from the submit handler, never while rendering. */
const stamp = () => Date.now();
const ampm = (t: string) => `${fmtTime(t)} ${Number(t.slice(0, 2)) < 12 ? "am" : "pm"}`;

export default function Book() {
  const { data, ready, saveBookings } = useStore();
  const [date, setDate] = useState(SAMPLE_SUMMER_DAY);
  const [hours, setHours] = useState(4);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [childAges, setChildAges] = useState("");
  const [start, setStart] = useState("");
  const [lake, setLake] = useState("Guide's choice");
  const [guideId, setGuideId] = useState("");
  const [houseId, setHouseId] = useState("");
  const [contact, setContact] = useState({ name: "", phone: "", email: "", stayingAt: "", species: "Walleye", referral: "", notes: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState<Booking[] | null>(null);
  if (!ready) return <main className="p-6 text-pencil">Loading…</main>;

  const season = seasonFor(date);
  const summer = season === "summer";
  const party = adults + children;
  const boats = summer ? boatsNeeded(party) : 1;
  const hourOptions = Object.keys(summer ? SUMMER_RATES : WINTER_RATES).map(Number);
  const tripHours = hourOptions.includes(hours) ? hours : hourOptions[0];
  const price = summer ? quoteSummer(tripHours, adults, children) : quoteWinter(tripHours);
  const guides = data.guides.filter((g) => g.active && g.requestable);
  const houses = data.houses.filter((h) => h.active && h.capacity >= party);

  /** A start time is open when enough guides (or the chosen house) are free in that half of the day. */
  function isOpen(t: string): boolean {
    const half = halfOf(t);
    if (summer) {
      if (openPlaces(data.bookings, data.guides, data.blockouts, date, half) < boats) return false;
      return !guideId || (!guideBusy(data.bookings, guideId, date, half) && !isBlocked(data.blockouts, "guide", guideId, date, half));
    }
    const free = houses.filter((h) => !houseBusy(data.bookings, h.id, date, half) && !isBlocked(data.blockouts, "house", h.id, date, half));
    return houseId ? free.some((h) => h.id === houseId) : free.length > 0;
  }
  const openStarts = STARTS.filter(isOpen);
  const chosen = openStarts.includes(start) ? start : "";

  function submit() {
    if (!chosen) return setError("Pick a start time.");
    if (!contact.name.trim() || !contact.phone.trim()) return setError("We need your name and a phone number to confirm the trip.");
    if (party < 1) return setError("Tell us how many are coming.");
    const half = halfOf(chosen);
    const house = summer ? null : houseId || houses.find((h) => !houseBusy(data.bookings, h.id, date, half) && !isBlocked(data.blockouts, "house", h.id, date, half))?.id || null;
    const at = stamp();
    const id = `web-${at}`;
    const base: Booking = {
      id, season, date, start: chosen, hours: tripHours, status: "confirmed", source: "online", createdAt: at,
      customerName: contact.name.trim(), phone: contact.phone.trim(), email: contact.email.trim(), adults, children, childAges,
      fishing: null, stayingAt: contact.stayingAt, species: contact.species, referral: contact.referral, notes: contact.notes, lake,
      requestedGuideId: summer && guideId ? guideId : null, guideId: summer && guideId ? guideId : null, manual: false, pontoon: false,
      requestedHouseId: summer ? null : houseId || null, houseId: house, overnight: false, groupId: null, guideTold: false, paid: false,
    };
    const list = boats > 1
      ? splitParty(adults, children, boats).map((p, i) => ({
          ...base, id: `${id}-${i + 1}`, groupId: `grp-${id}`, adults: p.adults, children: p.children,
          guideId: i === 0 ? base.guideId : null, requestedGuideId: i === 0 ? base.requestedGuideId : null,
          notes: [contact.notes, `${party} people, ${boats} boats`].filter(Boolean).join(" · "),
        }))
      : [base];
    saveBookings(list);
    setDone(list);
    setError("");
  }

  const prettyDate = new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

  if (done) {
    const b = done[0];
    return (
      <main className="mx-auto max-w-xl p-4 sm:p-8">
        <p className="text-xs font-semibold tracking-[0.2em] text-rule-red uppercase">Walleyedan&apos;s Guide Service</p>
        <h1 className="mt-1 font-serif text-3xl font-semibold">You&apos;re booked.</h1>
        <div className="mt-4 rounded-lg border border-ink/20 bg-sheet p-5">
          <p className="font-serif text-xl font-semibold">{prettyDate}</p>
          <p className="mt-1">{ampm(b.start)} to {ampm(endTime(b.start, b.hours))} · {b.hours} hours · party of {party}{done.length > 1 ? ` in ${done.length} boats` : ""}</p>
          <p className="mt-1 text-pencil">
            {summer
              ? b.requestedGuideId ? `Your guide: ${data.guides.find((g) => g.id === b.requestedGuideId)?.name}.` : "Your guide will be assigned the Sunday before your trip."
              : `Fish house: ${data.houses.find((h) => h.id === b.houseId)?.name}.`}
            {summer && ` Lake: ${b.lake}.`}
          </p>
          <p className="mt-3 border-t border-ink/10 pt-3 text-sm">Estimated price <strong>${price}</strong>, plus 3.5% if paid by card. Shelley will call {b.phone} to take payment. Cancellations inside 24 hours are charged in full.</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <button type="button" className="rounded border border-ink/25 bg-sheet px-3 py-2" onClick={() => { setDone(null); setStart(""); }}>Book another trip</button>
          <Link href="/admin" className="rounded border border-ink/25 bg-sheet px-3 py-2">See it on Shelley&apos;s schedule (prototype)</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl p-4 sm:p-8">
      <p className="text-xs font-semibold tracking-[0.2em] text-rule-red uppercase">Walleyedan&apos;s Guide Service</p>
      <h1 className="mt-1 font-serif text-3xl font-semibold">Book a trip</h1>
      <p className="mt-1 text-pencil">{summer ? "Open water season: a guided trip by boat." : "Ice season: a heated fish house on the lake."}</p>

      <section className="mt-5 space-y-4 rounded-lg border border-ink/20 bg-sheet p-5">
        <label className={label}>Date<input type="date" className={field} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        <div className="grid grid-cols-3 gap-3">
          <label className={label}>Hours
            <select className={field} value={tripHours} onChange={(e) => setHours(Number(e.target.value))}>{hourOptions.map((h) => <option key={h} value={h}>{h}</option>)}</select>
          </label>
          <label className={label}>Adults<input type="number" min={1} max={24} className={field} value={adults} onChange={(e) => setAdults(Math.max(0, Number(e.target.value)))} /></label>
          <label className={label}>Children<input type="number" min={0} max={24} className={field} value={children} onChange={(e) => setChildren(Math.max(0, Number(e.target.value)))} /></label>
        </div>
        {children > 0 && <label className={label}>Children&apos;s ages<input className={field} value={childAges} onChange={(e) => setChildAges(e.target.value)} /></label>}
        {boats > 1 && <p className="rounded bg-lake px-3 py-2 text-sm">A party of {party} goes out in {boats} boats, up to 4 per boat, each with its own guide.</p>}

        {summer ? (
          <>
            <label className={label}>Lake
              <select className={field} value={lake} onChange={(e) => setLake(e.target.value)}>{data.lakes.map((l) => <option key={l}>{l}</option>)}</select>
            </label>
            <label className={label}>Guide
              <select className={field} value={guideId} onChange={(e) => setGuideId(e.target.value)}>
                <option value="">No preference</option>
                {guides.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          </>
        ) : (
          <label className={label}>Fish house
            <select className={field} value={houseId} onChange={(e) => setHouseId(e.target.value)}>
              <option value="">First available</option>
              {houses.map((h) => <option key={h.id} value={h.id}>{h.name} · {h.lake} · up to {h.capacity}</option>)}
            </select>
          </label>
        )}

        <fieldset>
          <legend className={label}>Start time</legend>
          {openStarts.length === 0 ? (
            <p className="mt-1 rounded bg-rule-red/10 px-3 py-2 text-sm text-rule-red">
              Nothing is open online for that day{guideId || houseId ? " with that choice" : ""}. Try another date, or call 218-839-5598.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {STARTS.map((t) => {
                const open = openStarts.includes(t);
                return (
                  <button key={t} type="button" disabled={!open} aria-pressed={chosen === t} onClick={() => setStart(t)}
                    className={`rounded-full border px-4 py-2 text-sm ${chosen === t ? "border-rule-blue bg-rule-blue font-semibold text-white" : open ? "border-ink/25 bg-white" : "border-ink/10 text-pencil/50 line-through"}`}>
                    {ampm(t)}
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>
      </section>

      <section className="mt-4 space-y-4 rounded-lg border border-ink/20 bg-sheet p-5">
        <label className={label}>Your name<input className={field} autoComplete="name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Cell phone<input type="tel" autoComplete="tel" className={field} value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></label>
          <label className={label}>Email<input type="email" autoComplete="email" className={field} value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} /></label>
        </div>
        <label className={label}>Where are you staying?<input className={field} value={contact.stayingAt} onChange={(e) => setContact({ ...contact, stayingAt: e.target.value })} /></label>
        <label className={label}>What do you want to fish for?<input className={field} value={contact.species} onChange={(e) => setContact({ ...contact, species: e.target.value })} /></label>
        <label className={label}>How did you hear about us?<input className={field} value={contact.referral} onChange={(e) => setContact({ ...contact, referral: e.target.value })} /></label>
        <label className={label}>Special requests or comments
          <span className="block text-xs font-normal text-pencil">For example, a guide you have fished with before, or anything we should plan for.</span>
          <textarea rows={3} className={field} value={contact.notes} onChange={(e) => setContact({ ...contact, notes: e.target.value })} /></label>
      </section>

      <section className="mt-4 rounded-lg border border-ink/20 bg-sheet p-5">
        <div className="flex items-baseline justify-between">
          <span className="font-semibold">Estimated price</span>
          <span className="font-serif text-2xl font-semibold">${price}</span>
        </div>
        <p className="mt-1 text-sm text-pencil">No payment now. We&apos;ll call to take a card; card payments add 3.5%. Cancellations inside 24 hours are charged in full.</p>
        {error && <p role="alert" className="mt-3 rounded bg-rule-red/10 px-3 py-2 text-sm text-rule-red">{error}</p>}
        <button type="button" className="mt-4 w-full rounded bg-rule-blue px-4 py-3 text-base font-semibold text-white" onClick={submit}>Book this trip</button>
      </section>
      <p className="mt-4 text-center text-xs text-pencil">Prototype with sample data. <Link href="/admin" className="underline">Shelley&apos;s schedule</Link></p>
    </main>
  );
}
