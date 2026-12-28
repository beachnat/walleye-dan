"use client";

import { endTime, fmtTime, partySize } from "@/lib/rules";
import type { Booking } from "@/lib/types";

export function BookingCard({ booking, boats, guideName, onOpen }: { booking: Booking; boats: number; guideName?: string; onOpen: () => void }) {
  const hold = booking.status === "hold";
  const requested = booking.season === "summer" && booking.requestedGuideId !== null && booking.requestedGuideId === booking.guideId;
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/booking-id", booking.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={onOpen}
      className={`w-full cursor-grab rounded-md border bg-sheet p-2 text-left shadow-sm transition hover:shadow active:cursor-grabbing ${
        hold ? "border-dashed border-pencil/70 opacity-80" : "border-ink/20"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-serif text-[15px] leading-tight font-semibold">{booking.customerName || "No name yet"}</span>
        <span className="flex shrink-0 items-center gap-1">
          {requested && (
            <span title="Customer requested this guide" className="grid h-5 w-5 place-items-center rounded-full border border-rule-red text-[11px] font-bold text-rule-red">
              R
            </span>
          )}
          <span title="Party size" className="grid h-5 min-w-5 place-items-center rounded-full border border-ink/60 px-1 text-[11px] font-semibold">
            {partySize(booking)}
          </span>
        </span>
      </div>
      <div className="mt-1 text-xs text-pencil">
        {booking.hours} hr · {fmtTime(booking.start)}–{fmtTime(endTime(booking.start, booking.hours))}
        {booking.overnight && " · overnight"}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1 text-[11px]">
        {booking.lake && <span className="rounded-full bg-lake px-2 py-0.5">{booking.lake}</span>}
        {guideName && <span className="rounded-full bg-amber-100 px-2 py-0.5">Guide: {guideName}</span>}
        {hold && <span className="rounded-full border border-pencil/60 px-2 py-0.5 font-semibold tracking-wide uppercase">Hold</span>}
        {boats > 1 && <span className="rounded-full bg-amber-100 px-2 py-0.5">{boats} boats</span>}
        {booking.pontoon && <span className="rounded-full bg-amber-100 px-2 py-0.5">Pontoon</span>}
        {booking.manual && <span title="Placed by hand; reruns leave it alone" className="rounded-full bg-ink/10 px-2 py-0.5">Placed</span>}
        {booking.source === "online" && <span className="rounded-full bg-emerald-100 px-2 py-0.5">Online</span>}
        {booking.notes && <span title={booking.notes} className="rounded-full bg-rose-100 px-2 py-0.5">Note</span>}
        {booking.guideTold && <span title="Guide has been told" className="rounded-full bg-emerald-100 px-2 py-0.5">Told ✓</span>}
      </div>
    </button>
  );
}
