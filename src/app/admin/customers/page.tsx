"use client";

import Link from "next/link";
import { useState } from "react";
import { customersFrom } from "@/lib/customers";
import { endTime, fmtTime, partySize } from "@/lib/rules";
import { useStore } from "@/lib/store";

export default function Customers() {
  const { data, ready } = useStore();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  if (!ready) return <main className="p-6 text-pencil">Loading…</main>;

  const all = customersFrom(data.bookings);
  const q = query.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  const shown = all.filter((c) => !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || (qDigits && c.phone.replace(/\D/g, "").includes(qDigits)));
  const guide = (id: string | null) => data.guides.find((g) => g.id === id)?.name;
  const house = (id: string | null) => data.houses.find((h) => h.id === id)?.name;
  const day = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-6">
      <Link href="/admin" className="text-sm text-rule-blue underline">← Back to the schedule</Link>
      <h1 className="mt-2 font-serif text-3xl font-semibold">Customers</h1>
      <p className="mt-1 text-sm text-pencil">Built from the bookings, so there is no second list to keep up. No card details are kept here.</p>

      <input
        type="search"
        aria-label="Search customers"
        placeholder="Search by name, phone or email"
        className="mt-4 w-full max-w-md rounded border border-ink/25 px-3 py-2 text-sm"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <section className="mt-4 overflow-x-auto rounded-lg border border-ink/20 bg-sheet">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b-2 border-rule-red text-xs tracking-wide text-pencil uppercase">
            <tr><th className="px-3 py-2">Name</th><th>Phone</th><th>Email</th><th>Trips</th><th className="pr-3">Most recent</th></tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-pencil">{all.length ? "No customer matches that search." : "Customers appear here once a booking is entered."}</td></tr>}
            {shown.map((c) => (
              <tr key={c.key} className="border-t border-ink/10 align-top">
                <td className="px-3 py-2">
                  <button type="button" className="font-serif font-semibold underline decoration-ink/30" aria-expanded={open === c.key} onClick={() => setOpen(open === c.key ? null : c.key)}>{c.name}</button>
                  {open === c.key && (
                    <ul className="mt-2 space-y-1 font-sans text-xs text-pencil">
                      {c.trips.map((t) => (
                        <li key={t.id}>
                          {day(t.date)} · {fmtTime(t.start)}–{fmtTime(endTime(t.start, t.hours))} · party of {partySize(t)} · {t.lake}
                          {t.season === "winter" ? ` · ${house(t.houseId) ?? "house not set"}` : ` · ${guide(t.guideId) ?? "guide not set"}${t.requestedGuideId && t.requestedGuideId === t.guideId ? " (requested)" : ""}`}
                          {t.status !== "confirmed" && ` · ${t.status}`}
                        </li>
                      ))}
                      {c.stayingAt && <li>Stays at: {c.stayingAt}</li>}
                    </ul>
                  )}
                </td>
                <td className="py-2 whitespace-nowrap">{c.phone || "—"}</td>
                <td className="py-2">{c.email || "—"}</td>
                <td className="py-2">{c.trips.length}</td>
                <td className="py-2 pr-3 whitespace-nowrap">{day(c.trips[0].date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
