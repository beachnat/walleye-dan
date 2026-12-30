"use client";

import { useState } from "react";
import { fmtTime } from "@/lib/rules";
import { cleanSettings, type Settings } from "@/lib/settings";

const input = "rounded border border-ink/25 px-2 py-1 text-sm";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function MonthDay({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [m, d] = value.split("-");
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="w-24">{label}</span>
      <select aria-label={`${label} month`} className={input} value={m} onChange={(e) => onChange(`${e.target.value}-${d}`)}>
        {MONTHS.map((name, i) => <option key={name} value={String(i + 1).padStart(2, "0")}>{name}</option>)}
      </select>
      <select aria-label={`${label} day`} className={input} value={d} onChange={(e) => onChange(`${m}-${e.target.value}`)}>
        {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((x) => <option key={x} value={x}>{Number(x)}</option>)}
      </select>
    </label>
  );
}

function Rates({ title, note, rates, onChange }: { title: string; note: string; rates: Record<string, number>; onChange: (r: Record<string, number>) => void }) {
  const rows = Object.entries(rates).map(([h, p]) => [Number(h), p] as const).sort((a, b) => a[0] - b[0]);
  const set = (hours: number, price: number, was?: number) => {
    const next = { ...rates };
    if (was !== undefined) delete next[String(was)];
    next[String(hours)] = price;
    onChange(next);
  };
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-xs text-pencil">{note}</p>
      <table className="mt-2 text-sm">
        <thead className="text-left text-xs tracking-wide text-pencil uppercase"><tr><th className="pr-3">Hours</th><th className="pr-3">Price</th><th /></tr></thead>
        <tbody>
          {rows.map(([h, p]) => (
            <tr key={h}>
              <td className="py-1 pr-3"><input aria-label="Hours" type="number" min={1} max={24} className={`${input} w-20`} value={h} onChange={(e) => Number(e.target.value) > 0 && set(Number(e.target.value), p, h)} /></td>
              <td className="pr-3">$ <input aria-label={`Price for ${h} hours`} type="number" min={0} className={`${input} w-24`} value={p} onChange={(e) => set(h, Number(e.target.value))} /></td>
              <td>{rows.length > 1 && <button type="button" className="text-rule-red underline" onClick={() => { const next = { ...rates }; delete next[String(h)]; onChange(next); }}>Remove</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="mt-1 text-sm text-rule-blue underline" onClick={() => set((rows.at(-1)?.[0] ?? 0) + 1, rows.at(-1)?.[1] ?? 0)}>Add a trip length</button>
    </div>
  );
}

/** Seasons, start times and prices. Changes are held here until Save, so a half-typed number never reaches customers. */
export function SettingsEditor({ saved, onSave }: { saved: Settings; onSave: (s: Settings) => void }) {
  const [s, setS] = useState<Settings>(saved);
  const [newTime, setNewTime] = useState("");
  const [note, setNote] = useState("");
  const patch = (p: Partial<Settings>) => { setS({ ...s, ...p }); setNote(""); };
  const dirty = JSON.stringify(cleanSettings(s)) !== JSON.stringify(cleanSettings(saved));
  const ampm = (t: string) => `${fmtTime(t)} ${Number(t.slice(0, 2)) < 12 ? "am" : "pm"}`;

  return (
    <section className="mt-6 rounded-lg border border-ink/20 bg-sheet p-4">
      <h2 className="border-b-2 border-rule-red pb-1 font-serif text-xl font-semibold">Seasons, times and prices</h2>
      <p className="mt-2 text-sm text-pencil">What customers see on the booking page. Nothing changes for them until you press Save.</p>

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="font-semibold">Ice season</h3>
          <p className="text-xs text-pencil">Between these dates customers book a fish house. The rest of the year they book a guided trip.</p>
          <MonthDay label="First day" value={s.iceStart} onChange={(v) => patch({ iceStart: v })} />
          <MonthDay label="Last day" value={s.iceEnd} onChange={(v) => patch({ iceEnd: v })} />
        </div>

        <div>
          <h3 className="font-semibold">Start times offered online</h3>
          <p className="text-xs text-pencil">Before noon counts as a morning trip, noon and later as an afternoon trip.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {s.startTimes.map((t) => (
              <span key={t} className="flex items-center gap-1 rounded-full border border-ink/25 bg-white px-3 py-1 text-sm">
                {ampm(t)}
                <button type="button" aria-label={`Remove ${ampm(t)}`} className="text-rule-red" onClick={() => s.startTimes.length > 1 && patch({ startTimes: s.startTimes.filter((x) => x !== t) })}>×</button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <input aria-label="New start time" type="time" className={input} value={newTime} onChange={(e) => setNewTime(e.target.value)} />
            <button type="button" className="text-sm text-rule-blue underline" onClick={() => { if (newTime) { patch({ startTimes: [...new Set([...s.startTimes, newTime])].sort() }); setNewTime(""); } }}>Add time</button>
          </div>
        </div>

        <Rates title="Guided trip prices" note={`Covers up to ${s.guestsIncluded} people in one boat.`} rates={s.summerRates} onChange={(r) => patch({ summerRates: r })} />
        <Rates title="Fish house prices" note="Per house, whatever the party size." rates={s.winterRates} onChange={(r) => patch({ winterRates: r })} />

        <div className="space-y-2 text-sm">
          <h3 className="font-semibold">Boats and extra guests</h3>
          <label className="flex items-center gap-2"><span className="w-56">People covered by the base price</span><input type="number" min={1} max={20} className={`${input} w-20`} value={s.guestsIncluded} onChange={(e) => patch({ guestsIncluded: Number(e.target.value) })} /></label>
          <label className="flex items-center gap-2"><span className="w-56">Each extra guest, per hour ($)</span><input type="number" min={0} className={`${input} w-20`} value={s.extraGuestPerHour} onChange={(e) => patch({ extraGuestPerHour: Number(e.target.value) })} /></label>
          <label className="flex items-center gap-2"><span className="w-56">Most people in one boat</span><input type="number" min={1} max={20} className={`${input} w-20`} value={s.maxPerBoat} onChange={(e) => patch({ maxPerBoat: Number(e.target.value) })} /></label>
        </div>

        <div className="space-y-2 text-sm">
          <h3 className="font-semibold">Shown to customers</h3>
          <label className="flex items-center gap-2"><span className="w-56">Card fee (%)</span><input type="number" min={0} max={10} step={0.1} className={`${input} w-20`} value={s.cardFeePercent} onChange={(e) => patch({ cardFeePercent: Number(e.target.value) })} /></label>
          <label className="flex items-center gap-2"><span className="w-56">Phone number to call</span><input className={`${input} w-40`} value={s.phone} onChange={(e) => patch({ phone: e.target.value })} /></label>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button type="button" disabled={!dirty} className="rounded bg-rule-blue px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={() => { const clean = cleanSettings(s); setS(clean); onSave(clean); setNote("Saved."); }}>Save changes</button>
        {dirty && <button type="button" className="text-sm underline" onClick={() => { setS(saved); setNote(""); }}>Undo</button>}
        {note && <span role="status" className="text-sm text-pencil">{note}</span>}
      </div>
    </section>
  );
}
