"use client";

import { useState } from "react";
import { customersFrom } from "@/lib/customers";
import { guideBusy, halfOf, houseBusy } from "@/lib/rules";
import { useStore } from "@/lib/store";
import type { Booking } from "@/lib/types";

const label = "block text-xs font-semibold tracking-wide text-pencil uppercase";
const field = "mt-1 w-full rounded border border-ink/25 px-2 py-1.5 text-sm";

export function BookingDialog({ initial, isNew, onClose }: { initial: Booking; isNew: boolean; onClose: () => void }) {
  const { data, saveBookings, removeBooking } = useStore();
  const [b, setB] = useState<Booking>(initial);
  const [requested, setRequested] = useState(initial.requestedGuideId !== null && initial.requestedGuideId === initial.guideId);
  const [boats, setBoats] = useState(1);
  const [error, setError] = useState("");
  const set = <K extends keyof Booking>(key: K, value: Booking[K]) => setB((prev) => ({ ...prev, [key]: value }));
  const summer = b.season === "summer";
  const guides = data.guides.filter((g) => g.active);
  const customers = customersFrom(data.bookings);

  /** Typing or picking a returning customer's name fills in what is on file, without overwriting anything typed. */
  function setName(name: string) {
    const known = customers.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
    setB((prev) => ({
      ...prev,
      customerName: name,
      phone: prev.phone || known?.phone || "",
      email: prev.email || known?.email || "",
      stayingAt: prev.stayingAt || known?.stayingAt || "",
    }));
  }

  function save() {
    const half = halfOf(b.start);
    if (!b.customerName.trim()) return setError("Add the customer's name.");
    if (b.status !== "cancelled") {
      if (b.guideId && guideBusy(data.bookings, b.guideId, b.date, half, b.id)) {
        return setError("That guide already has a trip in that half of the day.");
      }
      if (!summer && !b.houseId) return setError("Pick a fish house.");
      if (!summer && b.houseId && houseBusy(data.bookings, b.houseId, b.date, half, b.id)) {
        return setError("That house is already booked for that half of the day.");
      }
    }
    const base: Booking = {
      ...b,
      requestedGuideId: b.guideId && requested ? b.guideId : null,
      requestedHouseId: summer ? null : b.houseId,
      // Shelley choosing a guide the customer did not ask for counts as placing it by hand.
      manual: Boolean(b.guideId) && !requested,
    };
    if (isNew && summer && boats > 1) {
      // One party across several boats: linked bookings, guides left to the rules.
      const groupId = `grp-${Date.now()}`;
      const total = b.adults;
      const list = Array.from({ length: boats }, (_, i) => ({
        ...base,
        id: `${b.id}-${i + 1}`,
        groupId,
        guideId: i === 0 ? base.guideId : null,
        requestedGuideId: i === 0 ? base.requestedGuideId : null,
        manual: i === 0 ? base.manual : false,
        adults: Math.floor(total / boats) + (i < total % boats ? 1 : 0),
        children: i === 0 ? b.children : 0,
      }));
      saveBookings(list);
    } else {
      saveBookings([base]);
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-20 grid place-items-start overflow-y-auto bg-ink/40 p-4 sm:place-items-center" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-lg bg-sheet p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-baseline justify-between border-b-2 border-rule-red pb-2">
          <h2 className="font-serif text-xl font-semibold">{isNew ? "New booking" : "Edit booking"}</h2>
          <span className="text-sm text-pencil">{summer ? "Open water · by guide" : "Ice season · by fish house"}</span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className={label}>Date<input type="date" className={field} value={b.date} onChange={(e) => set("date", e.target.value)} /></label>
          <label className={label}>Start<input type="time" className={field} value={b.start} onChange={(e) => set("start", e.target.value)} /></label>
          <label className={label}>Hours<input type="number" min={1} max={24} className={field} value={b.hours} onChange={(e) => set("hours", Number(e.target.value))} /></label>
          <label className={label}>Status
            <select className={field} value={b.status} onChange={(e) => set("status", e.target.value as Booking["status"])}>
              <option value="confirmed">Confirmed</option>
              <option value="hold">Hold (maybe)</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>

          <label className={`${label} col-span-2`}>Name<input className={field} list="known-customers" autoComplete="off" value={b.customerName} onChange={(e) => setName(e.target.value)} />
            <datalist id="known-customers">{customers.map((c) => <option key={c.key} value={c.name} />)}</datalist>
          </label>
          <label className={label}>Cell phone<input className={field} value={b.phone} onChange={(e) => set("phone", e.target.value)} /></label>
          <label className={label}>Email<input className={field} value={b.email} onChange={(e) => set("email", e.target.value)} /></label>

          <label className={label}>Adults<input type="number" min={0} className={field} value={b.adults} onChange={(e) => set("adults", Number(e.target.value))} /></label>
          <label className={label}>Children<input type="number" min={0} className={field} value={b.children} onChange={(e) => set("children", Number(e.target.value))} /></label>
          <label className={label}>Ages<input className={field} value={b.childAges} onChange={(e) => set("childAges", e.target.value)} /></label>
          <label className={label}>Fishing<input type="number" min={0} placeholder="All" className={field} value={b.fishing ?? ""} onChange={(e) => set("fishing", e.target.value === "" ? null : Number(e.target.value))} /></label>

          <label className={`${label} col-span-2`}>Lake
            <select className={field} value={b.lake} onChange={(e) => set("lake", e.target.value)}>
              {data.lakes.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          <label className={`${label} col-span-2`}>Staying at<input className={field} value={b.stayingAt} onChange={(e) => set("stayingAt", e.target.value)} /></label>

          {!summer && (
            <label className={`${label} col-span-2`}>Fish house
              <select className={field} value={b.houseId ?? ""} onChange={(e) => set("houseId", e.target.value || null)}>
                <option value="">Choose a house</option>
                {data.houses.filter((h) => h.active).map((h) => <option key={h.id} value={h.id}>{h.name} (up to {h.capacity})</option>)}
              </select>
            </label>
          )}
          <label className={`${label} col-span-2`}>{summer ? "Guide" : "Guide add-on"}
            <select className={field} value={b.guideId ?? ""} onChange={(e) => set("guideId", e.target.value || null)}>
              <option value="">{summer ? "Not assigned (the rules will pick)" : "No guide"}</option>
              {guides.map((g, i) => <option key={g.id} value={g.id}>#{i + 1} {g.name}</option>)}
            </select>
          </label>
          {summer && isNew && (
            <label className={label}>Boats<input type="number" min={1} max={guides.length} className={field} value={boats} onChange={(e) => setBoats(Number(e.target.value))} /></label>
          )}

          <label className={`${label} col-span-2`}>Fishing for<input className={field} value={b.species} onChange={(e) => set("species", e.target.value)} /></label>
          <label className={`${label} col-span-2`}>Heard about us<input className={field} value={b.referral} onChange={(e) => set("referral", e.target.value)} /></label>
          <label className={`${label} col-span-2 sm:col-span-4`}>Notes<textarea rows={2} className={field} value={b.notes} onChange={(e) => set("notes", e.target.value)} /></label>
        </div>

        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {b.guideId && summer && (
            <label className="flex items-center gap-2"><input type="checkbox" checked={requested} onChange={(e) => setRequested(e.target.checked)} />Customer requested this guide</label>
          )}
          {summer && <label className="flex items-center gap-2"><input type="checkbox" checked={b.pontoon} onChange={(e) => set("pontoon", e.target.checked)} />Pontoon</label>}
          {!summer && <label className="flex items-center gap-2"><input type="checkbox" checked={b.overnight} onChange={(e) => set("overnight", e.target.checked)} />Overnight (sleeper)</label>}
          <label className="flex items-center gap-2"><input type="checkbox" checked={b.guideTold} onChange={(e) => set("guideTold", e.target.checked)} />Guide told</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={b.paid} onChange={(e) => set("paid", e.target.checked)} />Paid (card taken by phone)</label>
        </div>

        {error && <p role="alert" className="mt-3 rounded bg-rule-red/10 px-3 py-2 text-sm text-rule-red">{error}</p>}

        <div className="mt-5 flex items-center justify-between">
          {isNew ? <span /> : (
            <button type="button" className="text-sm text-rule-red underline" onClick={() => { removeBooking(b.id); onClose(); }}>Delete booking</button>
          )}
          <div className="flex gap-2">
            <button type="button" className="rounded border border-ink/25 px-4 py-2 text-sm" onClick={onClose}>Cancel</button>
            <button type="button" className="rounded bg-rule-blue px-4 py-2 text-sm font-semibold text-white" onClick={save}>Save booking</button>
          </div>
        </div>
      </div>
    </div>
  );
}
