"use client";

import { guideBusy, halfOf, houseBusy, isBlocked } from "@/lib/rules";
import { useStore } from "@/lib/store";
import type { Booking, Half, Season } from "@/lib/types";
import { BookingCard } from "./BookingCard";

interface Column {
  id: string | null; // null is the "not assigned" column
  title: string;
  sub: string;
}

const HALVES: { half: Half; label: string }[] = [
  { half: "AM", label: "Morning" },
  { half: "PM", label: "Afternoon" },
];

export function DayGrid({ date, season, onOpen, onNew, onMessage }: {
  date: string;
  season: Season;
  onOpen: (b: Booking) => void;
  onNew: (half: Half, columnId: string | null) => void;
  onMessage: (text: string) => void;
}) {
  const { data, saveBookings, toggleBlockout } = useStore();
  const summer = season === "summer";
  const kind = summer ? "guide" : "house";
  const day = data.bookings.filter((b) => b.date === date && b.season === season && b.status !== "cancelled");
  const columnOf = (b: Booking) => (summer ? b.guideId : b.houseId);

  const columns: Column[] = summer
    ? [
        { id: null, title: "Not assigned", sub: "Rules will pick" },
        ...data.guides.filter((g) => g.active).map((g, i) => ({ id: g.id, title: g.name, sub: g.autoAssign ? `Rank ${i + 1}` : `Rank ${i + 1} · you fill` })),
      ]
    : data.houses.filter((h) => h.active).map((h) => ({ id: h.id, title: h.name, sub: `${h.lake} · up to ${h.capacity}` }));

  function drop(id: string, half: Half, columnId: string | null) {
    const b = data.bookings.find((x) => x.id === id);
    if (!b || columnOf(b) === columnId && halfOf(b.start) === half) return;
    if (halfOf(b.start) !== half) return onMessage("To move a trip between morning and afternoon, open it and change the start time.");
    if (summer) {
      if (columnId && guideBusy(data.bookings, columnId, date, half, b.id)) return onMessage("That guide already has a trip then.");
      saveBookings([{ ...b, guideId: columnId, manual: columnId !== null && b.requestedGuideId !== columnId, requestedGuideId: columnId === b.requestedGuideId ? b.requestedGuideId : null }]);
    } else {
      if (!columnId) return;
      if (houseBusy(data.bookings, columnId, date, half, b.id)) return onMessage("That house is already booked then.");
      saveBookings([{ ...b, houseId: columnId }]);
    }
  }

  const boatsOf = (b: Booking) => (b.groupId ? data.bookings.filter((x) => x.groupId === b.groupId && x.status !== "cancelled").length : 1);

  return (
    <>
      {/* Phones: the day as a list, morning then afternoon, one row per guide or house. */}
      <div className="space-y-4 md:hidden">
        {HALVES.map(({ half, label }) => (
          <section key={half} className="overflow-hidden rounded-lg border border-ink/20 bg-sheet shadow-sm">
            <h2 className="flex items-center justify-between border-b-2 border-rule-red px-3 py-2">
              <span className="font-serif text-lg font-semibold">{label}</span>
              <button type="button" className="text-sm text-rule-blue underline" onClick={() => onNew(half, null)}>+ Add</button>
            </h2>
            <ul className="divide-y divide-ink/10">
              {columns.map((c) => {
                const blocked = c.id !== null && isBlocked(data.blockouts, kind, c.id, date, half);
                const cards = day.filter((b) => columnOf(b) === c.id && halfOf(b.start) === half);
                if (c.id === null && cards.length === 0) return null;
                return (
                  <li key={c.id ?? "none"} className={`flex gap-3 p-2 ${blocked ? "blocked" : ""} ${c.id ? "" : "bg-paper"}`}>
                    <div className="w-20 shrink-0 pt-1">
                      <div className="font-serif leading-tight font-semibold">{c.title}</div>
                      <div className="text-[11px] text-pencil">{c.id ? c.sub.split(" · ")[0] : "Needs a guide"}</div>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      {cards.map((b) => (
                        <BookingCard key={b.id} booking={b} boats={boatsOf(b)} guideName={summer ? undefined : data.guides.find((g) => g.id === b.guideId)?.name} onOpen={() => onOpen(b)} />
                      ))}
                      {cards.length === 0 && (
                        <div className="flex items-center justify-between py-1 text-sm text-pencil">
                          <span>{blocked ? (summer ? "Off" : "Closed") : "Open"}</span>
                          <span className="flex gap-3">
                            {!blocked && <button type="button" className="text-rule-blue underline" onClick={() => onNew(half, c.id)}>Add</button>}
                            <button type="button" className="underline" onClick={() => toggleBlockout(kind, c.id!, date, half)}>{blocked ? "Mark available" : summer ? "Mark off" : "Close"}</button>
                          </span>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

    <div className="hidden overflow-x-auto rounded-lg border border-ink/20 bg-sheet shadow-sm md:block">
      <div className="grid min-w-max" style={{ gridTemplateColumns: `6.5rem repeat(${columns.length}, minmax(11.5rem, 1fr))` }}>
        <div className="border-b-2 border-rule-red" />
        {columns.map((c) => (
          <div key={c.id ?? "none"} className={`border-b-2 border-l border-rule-red border-l-rule-blue/40 px-3 py-2 ${c.id ? "" : "bg-paper"}`}>
            <div className="font-serif text-lg leading-tight font-semibold">{c.title}</div>
            <div className="text-xs text-pencil">{c.sub}</div>
          </div>
        ))}

        {HALVES.map(({ half, label }) => (
          <div key={half} className="contents">
            <div className="border-b border-ink/15 px-3 py-3 text-xs font-semibold tracking-wide text-pencil uppercase">{label}</div>
            {columns.map((c) => {
              const blocked = c.id !== null && isBlocked(data.blockouts, kind, c.id, date, half);
              const cards = day.filter((b) => columnOf(b) === c.id && halfOf(b.start) === half);
              return (
                <div
                  key={c.id ?? "none"}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    drop(e.dataTransfer.getData("text/booking-id"), half, c.id);
                  }}
                  className={`group ledger flex min-h-44 flex-col gap-2 border-b border-l border-ink/15 border-l-rule-blue/40 p-2 ${blocked ? "blocked" : ""} ${c.id ? "" : "bg-paper"}`}
                >
                  {blocked && <div className="font-serif text-lg font-semibold text-pencil">NO {c.title}</div>}
                  {cards.map((b) => (
                    <BookingCard
                      key={b.id}
                      booking={b}
                      boats={b.groupId ? data.bookings.filter((x) => x.groupId === b.groupId && x.status !== "cancelled").length : 1}
                      guideName={summer ? undefined : data.guides.find((g) => g.id === b.guideId)?.name}
                      onOpen={() => onOpen(b)}
                    />
                  ))}
                  <div className="mt-auto flex justify-between text-xs opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
                    {!blocked && <button type="button" className="text-rule-blue underline" onClick={() => onNew(half, c.id)}>+ Add</button>}
                    {c.id && cards.length === 0 && (
                      <button type="button" className="ml-auto text-pencil underline" onClick={() => toggleBlockout(kind, c.id!, date, half)}>
                        {blocked ? "Mark available" : summer ? "Mark off" : "Close house"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
    </>
  );
}
