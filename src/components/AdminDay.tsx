"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookingDialog } from "@/components/BookingDialog";
import { DayGrid } from "@/components/DayGrid";
import { addDays, openPlaces, seasonFor, weekOf } from "@/lib/rules";
import { SAMPLE_SUMMER_DAY, SAMPLE_WINTER_DAY } from "@/lib/seed";
import { useStore } from "@/lib/store";
import { reloadTo, signInConfigured, supabaseBrowser } from "@/lib/supabase-browser";
import type { Settings } from "@/lib/settings";
import type { Booking, Half } from "@/lib/types";

const btn = "rounded border border-ink/25 bg-sheet px-3 py-1.5 text-sm hover:bg-white";

function blank(date: string, half: Half, columnId: string | null, settings: Settings): Booking {
  const season = seasonFor(date, settings);
  const summer = season === "summer";
  return {
    id: `b-${Date.now()}`, season, date, start: half === "AM" ? "07:30" : "13:00", hours: summer ? 4 : 3, status: "confirmed",
    source: "phone", createdAt: Date.now(), customerName: "", phone: "", email: "", adults: 2, children: 0, childAges: "",
    fishing: null, stayingAt: "", species: "Walleye", referral: "", notes: "", lake: "Guide's choice",
    requestedGuideId: null, guideId: summer ? columnId : null, manual: false, pontoon: false,
    requestedHouseId: null, houseId: summer ? null : columnId, overnight: false, groupId: null, guideTold: false, paid: false,
  };
}

export function AdminDay() {
  const { data, ready, runRules } = useStore();
  const [date, setDate] = useState(SAMPLE_SUMMER_DAY);
  const [editing, setEditing] = useState<{ booking: Booking; isNew: boolean } | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(t);
  }, [message]);

  if (!ready) return <main className="p-6 text-pencil">Loading schedule…</main>;

  const season = seasonFor(date, data.settings);
  const summer = season === "summer";
  const week = weekOf(date);
  const pretty = new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const unassigned = data.bookings.filter((b) => b.season === "summer" && b.status !== "cancelled" && week.includes(b.date) && !b.guideId).length;

  return (
    <main className="mx-auto max-w-[110rem] p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-rule-red uppercase">Walleyedan&apos;s Guide Service</p>
          <h1 className="font-serif text-3xl font-semibold">{pretty}</h1>
          <p className="mt-1 text-sm text-pencil">{summer ? "Open water season · scheduled by guide" : "Ice season · scheduled by fish house"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btn} onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">←</button>
          <input type="date" className={btn} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <button type="button" className={btn} onClick={() => setDate(addDays(date, 1))} aria-label="Next day">→</button>
          <button type="button" className={btn} onClick={() => setDate(new Date().toLocaleDateString("en-CA"))}>Today</button>
          <button type="button" className={btn} onClick={() => setDate(summer ? SAMPLE_WINTER_DAY : SAMPLE_SUMMER_DAY)}>{summer ? "Sample winter day" : "Sample summer day"}</button>
          <Link href={`/admin/week?date=${date}`} className={btn}>Week review</Link>
          <Link href="/admin/customers" className={btn}>Customers</Link>
          <Link href="/book" className={btn}>Customer booking page</Link>
          <Link href="/admin/settings" className={btn}>Guides, houses &amp; settings</Link>
          <button type="button" className="rounded bg-rule-blue px-3 py-1.5 text-sm font-semibold text-white" onClick={() => setEditing({ booking: blank(date, "AM", null, data.settings), isNew: true })}>New booking</button>
          {signInConfigured() && (
            <button type="button" className={btn} onClick={async () => { await supabaseBrowser().auth.signOut(); reloadTo("/login"); }}>Sign out</button>
          )}
        </div>
      </header>

      {summer && (
        <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink/15 bg-sheet px-4 py-3 text-sm">
          <p>
            <strong>{unassigned}</strong> {unassigned === 1 ? "trip has" : "trips have"} no guide this week ({week[0].slice(5)} to {week[6].slice(5)}).
            Open places today: morning {Math.max(0, openPlaces(data.bookings, data.guides, data.blockouts, date, "AM"))}, afternoon{" "}
            {Math.max(0, openPlaces(data.bookings, data.guides, data.blockouts, date, "PM"))}.
          </p>
          <button
            type="button"
            className="rounded bg-ink px-3 py-1.5 font-semibold text-white"
            onClick={async () => {
              const changed = await runRules(week);
              setMessage(changed ? `Rules ran for the week: ${changed} ${changed === 1 ? "trip" : "trips"} assigned or moved.` : "Rules ran for the week: nothing needed to change.");
            }}
          >
            Run rules for this week
          </button>
        </section>
      )}

      <div className="mt-4">
        <DayGrid
          date={date}
          season={season}
          onOpen={(booking) => setEditing({ booking, isNew: false })}
          onNew={(half, columnId) => setEditing({ booking: blank(date, half, columnId, data.settings), isNew: true })}
          onMessage={setMessage}
        />
      </div>

      <p className="mt-3 text-xs text-pencil">
        <span className="hidden md:inline">Drag a trip to another column to move it. </span>
        <span className="md:hidden">Tap a trip to change it or move it to another guide. </span>
        R means the customer requested that guide; the circled number is party size.
        Prototype: data is saved in this browser only.
      </p>

      {message && <div role="status" className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-white shadow-lg">{message}</div>}
      {editing && <BookingDialog key={editing.booking.id} initial={editing.booking} isNew={editing.isNew} onClose={() => setEditing(null)} />}
    </main>
  );
}
