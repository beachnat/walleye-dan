"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { type AvailabilityQuery, type BookingOptions, type BookingRequest, type BookingResult } from "@/lib/booking-form";
import { boatsNeeded, hoursOffered, quoteSummer, quoteWinter } from "@/lib/pricing";
import { endTime, fmtTime, seasonFor } from "@/lib/rules";

const label = "block text-sm font-semibold";
const field = "mt-1 w-full rounded border border-ink/25 px-3 py-2 text-base";
const ampm = (t: string) => `${fmtTime(t)} ${Number(t.slice(0, 2)) < 12 ? "am" : "pm"}`;

/**
 * The customer booking form. It knows nothing about where data lives: the page
 * that renders it supplies the choices, the open start times and the booking call.
 */
export function BookForm({ options, openStarts, onQuery, book, initialDate, demo }: {
  options: BookingOptions;
  openStarts: string[];
  onQuery: (q: AvailabilityQuery) => void;
  book: (b: BookingRequest) => Promise<BookingResult>;
  initialDate: string;
  demo: boolean;
}) {
  const [date, setDate] = useState(initialDate);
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
  const [done, setDone] = useState<Extract<BookingResult, { ok: true }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [website, setWebsite] = useState("");

  useEffect(() => {
    onQuery({ date, adults, children, guideId, houseId });
  }, [onQuery, date, adults, children, guideId, houseId]);

  const settings = options.settings;
  const season = seasonFor(date, settings);
  const summer = season === "summer";
  const party = adults + children;
  const boats = summer ? boatsNeeded(party, settings) : 1;
  const hourOptions = hoursOffered(summer ? settings.summerRates : settings.winterRates);
  const tripHours = hourOptions.includes(hours) ? hours : hourOptions[0];
  const price = summer ? quoteSummer(tripHours, adults, children, settings) : quoteWinter(tripHours, settings);
  const guides = options.guides;
  const houses = options.houses.filter((h) => h.capacity >= party);
  const chosen = openStarts.includes(start) ? start : "";

  async function submit() {
    if (!chosen) return setError("Pick a start time.");
    if (!contact.name.trim() || !contact.phone.trim()) return setError("We need your name and a phone number to confirm the trip.");
    if (party < 1) return setError("Tell us how many are coming.");
    setBusy(true);
    setError("");
    const res = await book({ date, start: chosen, hours: tripHours, adults, children, childAges, lake, guideId: summer ? guideId : "", houseId: summer ? "" : houseId, contact, website })
      .catch((): BookingResult => ({ ok: false, error: "No connection. Your trip was not booked; please try again." }));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setDone(res);
  }

  const prettyDate = new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

  if (done) {
    return (
      <main className="mx-auto max-w-xl p-4 sm:p-8">
        <p className="text-xs font-semibold tracking-[0.2em] text-rule-red uppercase">Walleyedan&apos;s Guide Service</p>
        <h1 className="mt-1 font-serif text-3xl font-semibold">You&apos;re booked.</h1>
        <div className="mt-4 rounded-lg border border-ink/20 bg-sheet p-5">
          <p className="font-serif text-xl font-semibold">{prettyDate}</p>
          <p className="mt-1">{ampm(chosen)} to {ampm(endTime(chosen, tripHours))} · {tripHours} hours · party of {party}{done.boats > 1 ? ` in ${done.boats} boats` : ""}</p>
          <p className="mt-1 text-pencil">
            {summer
              ? done.guideName ? `Your guide: ${done.guideName}.` : "Your guide will be assigned the Sunday before your trip."
              : `Fish house: ${done.houseName ?? "to be confirmed"}.`}
            {summer && ` Lake: ${lake}.`}
          </p>
          <p className="mt-3 border-t border-ink/10 pt-3 text-sm">Estimated price <strong>${price}</strong>, plus {settings.cardFeePercent}% if paid by card. Shelley will call {contact.phone} to take payment. Cancellations inside 24 hours are charged in full.</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <button type="button" className="rounded border border-ink/25 bg-sheet px-3 py-2" onClick={() => { setDone(null); setStart(""); }}>Book another trip</button>
          {demo && <Link href="/admin" className="rounded border border-ink/25 bg-sheet px-3 py-2">See it on Shelley&apos;s schedule (prototype)</Link>}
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
        {boats > 1 && <p className="rounded bg-lake px-3 py-2 text-sm">A party of {party} goes out in {boats} boats, up to {settings.maxPerBoat} per boat, each with its own guide.</p>}

        {summer ? (
          <>
            <label className={label}>Lake
              <select className={field} value={lake} onChange={(e) => setLake(e.target.value)}>{options.lakes.map((l) => <option key={l}>{l}</option>)}</select>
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
              Nothing is open online for that day{guideId || houseId ? " with that choice" : ""}. Try another date, or call {settings.phone}.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {settings.startTimes.map((t) => {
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
        {/* Hidden from people; automated form-fillers tend to fill it in, which marks the submission as junk. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
        </div>
        <label className={label}>Special requests or comments
          <span className="block text-xs font-normal text-pencil">For example, a guide you have fished with before, or anything we should plan for.</span>
          <textarea rows={3} className={field} value={contact.notes} onChange={(e) => setContact({ ...contact, notes: e.target.value })} /></label>
      </section>

      <section className="mt-4 rounded-lg border border-ink/20 bg-sheet p-5">
        <div className="flex items-baseline justify-between">
          <span className="font-semibold">Estimated price</span>
          <span className="font-serif text-2xl font-semibold">${price}</span>
        </div>
        <p className="mt-1 text-sm text-pencil">No payment now. We&apos;ll call to take a card; card payments add {settings.cardFeePercent}%. Cancellations inside 24 hours are charged in full.</p>
        {error && <p role="alert" className="mt-3 rounded bg-rule-red/10 px-3 py-2 text-sm text-rule-red">{error}</p>}
        <button type="button" disabled={busy} className="mt-4 w-full rounded bg-rule-blue px-4 py-3 text-base font-semibold text-white disabled:opacity-60" onClick={submit}>{busy ? "Booking…" : "Book this trip"}</button>
      </section>
      {demo && <p className="mt-4 text-center text-xs text-pencil">Prototype with sample data. <Link href="/admin" className="underline">Shelley&apos;s schedule</Link></p>}
    </main>
  );
}
