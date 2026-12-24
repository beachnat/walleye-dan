"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { endTime, fmtDay, fmtTime, guideSchedule, halfOf, partySize, weekOf } from "@/lib/rules";
import { SAMPLE_SUMMER_DAY } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { Booking } from "@/lib/types";

const btn = "rounded border border-ink/25 bg-sheet px-3 py-1.5 text-sm hover:bg-white";
const primary = "rounded bg-rule-blue px-3 py-1.5 text-sm font-semibold text-white";

function tripLine(b: Booking): string {
  const bits = [
    `${fmtDay(b.date)}, ${fmtTime(b.start)}–${fmtTime(endTime(b.start, b.hours))} (${b.hours} hr)`,
    `${b.customerName}, party of ${partySize(b)}${b.fishing !== null ? `, ${b.fishing} fishing` : ""}`,
    b.lake,
    b.stayingAt && `staying at ${b.stayingAt}`,
    b.pontoon && "pontoon",
    b.requestedGuideId === b.guideId && "asked for you",
    b.phone,
    b.notes,
  ];
  return bits.filter(Boolean).join(" · ");
}

function WeekReview() {
  const { data, ready, lockWeek, sendWeek, reopenWeek, runRules } = useStore();
  const date = useSearchParams().get("date") ?? SAMPLE_SUMMER_DAY;
  const [note, setNote] = useState("");
  if (!ready) return <main className="p-6 text-pencil">Loading…</main>;

  const week = weekOf(date);
  const state = data.weeks[week[0]];
  const locked = Boolean(state?.lockedAt);
  const sent = Boolean(state?.sentAt);
  const trips = data.bookings
    .filter((b) => week.includes(b.date) && b.status !== "cancelled")
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const needGuide = trips.filter((b) => b.season === "summer" && !b.guideId);
  const name = (id: string | null) => data.guides.find((g) => g.id === id)?.name;
  const house = (id: string | null) => data.houses.find((h) => h.id === id)?.name;
  const step = sent ? 3 : locked ? 2 : 1;

  return (
    <main className="mx-auto max-w-6xl p-4 sm:p-6">
      <Link href="/admin" className="text-sm text-rule-blue underline">← Back to the schedule</Link>
      <p className="mt-3 text-xs font-semibold tracking-[0.2em] text-rule-red uppercase">Sunday routine</p>
      <h1 className="font-serif text-3xl font-semibold">Week of {fmtDay(week[0])} to {fmtDay(week[6])}</h1>

      <ol className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
        {["Noon: week locks, rules assign guides", "Noon to 2 pm: you review and edit", "2 pm: each guide gets their trips"].map((label, i) => (
          <li key={label} className={`rounded-lg border px-3 py-2 ${step === i + 1 ? "border-rule-blue bg-lake font-semibold" : step > i + 1 ? "border-ink/15 bg-sheet text-pencil" : "border-ink/15 bg-sheet"}`}>
            {step > i + 1 ? "✓ " : `${i + 1}. `}{label}
          </li>
        ))}
      </ol>

      <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink/15 bg-sheet px-4 py-3 text-sm">
        <p>
          {!locked && "This week is still open. In the real tool it locks by itself on Sunday at noon Central."}
          {locked && !sent && (needGuide.length ? `${needGuide.length} ${needGuide.length === 1 ? "trip still needs" : "trips still need"} a guide. Fix on the schedule, then send.` : "Every trip has a guide. Look it over, change anything on the schedule, then send.")}
          {sent && "Schedules sent. Changes from here notify only the guides affected."}
          {note && <span className="ml-2 font-semibold">{note}</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          {!locked && <button type="button" className={primary} onClick={() => lockWeek(week)}>Lock week and run rules</button>}
          {locked && !sent && (
            <>
              <button type="button" className={btn} onClick={async () => { const n = await runRules(week); setNote(n ? `Rerun moved ${n}.` : "Rerun changed nothing."); }}>Rerun rules</button>
              <button type="button" className={primary} onClick={() => sendWeek(week)}>Send schedules to guides</button>
            </>
          )}
          {locked && <button type="button" className={btn} onClick={() => { reopenWeek(week); setNote(""); }}>Reopen week (prototype only)</button>}
        </div>
      </section>

      <section className="mt-6 overflow-x-auto rounded-lg border border-ink/20 bg-sheet">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="border-b-2 border-rule-red text-xs tracking-wide text-pencil uppercase">
            <tr><th className="px-3 py-2">Day</th><th>Time</th><th>Customer</th><th>Party</th><th>Lake</th><th>Guide / house</th><th className="pr-3">How it got there</th></tr>
          </thead>
          <tbody>
            {trips.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-pencil">No trips booked this week.</td></tr>}
            {trips.map((b) => (
              <tr key={b.id} className={`border-t border-ink/10 ${b.season === "summer" && !b.guideId ? "bg-rule-red/5" : ""}`}>
                <td className="px-3 py-2 whitespace-nowrap">{fmtDay(b.date)} · {halfOf(b.start)}</td>
                <td className="whitespace-nowrap">{fmtTime(b.start)}–{fmtTime(endTime(b.start, b.hours))}</td>
                <td className="font-serif font-semibold">{b.customerName}{b.status === "hold" && <span className="ml-2 rounded-full border border-pencil/60 px-2 text-[11px] font-sans font-semibold uppercase">Hold</span>}</td>
                <td>{partySize(b)}</td>
                <td>{b.lake}</td>
                <td>{b.season === "winter" ? [house(b.houseId), name(b.guideId) && `guide ${name(b.guideId)}`].filter(Boolean).join(" · ") : name(b.guideId) ?? <span className="font-semibold text-rule-red">Needs a guide</span>}</td>
                <td className="pr-3 text-pencil">{b.season === "winter" ? "House booking" : !b.guideId ? "" : b.requestedGuideId === b.guideId ? "Customer requested" : b.manual ? "Placed by you" : "Rules"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <h2 className="mt-8 font-serif text-xl font-semibold">What each guide {sent ? "was sent" : "will be sent"}</h2>
      <p className="text-sm text-pencil">Each guide sees only their own trips. Holds are left out until they are confirmed.</p>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {data.guides.filter((g) => g.active).map((g) => {
          const mine = guideSchedule(data.bookings, g.id, week);
          return (
            <article key={g.id} className="rounded-lg border border-ink/20 bg-sheet p-4 text-sm">
              <p className="text-xs text-pencil">To: {g.name}</p>
              <p className="font-semibold">Your trips, {fmtDay(week[0])} to {fmtDay(week[6])} (subject to change)</p>
              {mine.length === 0 ? (
                <p className="mt-2 text-pencil">Nothing booked for you this week yet.</p>
              ) : (
                <ul className="mt-2 list-disc space-y-1 pl-5">{mine.map((b) => <li key={b.id}>{tripLine(b)}</li>)}</ul>
              )}
            </article>
          );
        })}
      </div>
    </main>
  );
}

export default function WeekPage() {
  return (
    <Suspense fallback={<main className="p-6 text-pencil">Loading…</main>}>
      <WeekReview />
    </Suspense>
  );
}
