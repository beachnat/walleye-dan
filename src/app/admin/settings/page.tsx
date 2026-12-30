"use client";

import Link from "next/link";
import { SettingsEditor } from "@/components/SettingsEditor";
import { useStore } from "@/lib/store";
import type { House } from "@/lib/types";

const input = "w-full rounded border border-ink/25 px-2 py-1 text-sm";

export default function Settings() {
  const { data, ready, setGuides, setHouses, setSettings, reset } = useStore();
  if (!ready) return <main className="p-6 text-pencil">Loading…</main>;

  const move = (i: number, by: number) => {
    const next = [...data.guides];
    const j = i + by;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setGuides(next);
  };
  const patchHouse = (id: string, patch: Partial<House>) => setHouses(data.houses.map((h) => (h.id === id ? { ...h, ...patch } : h)));

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-6">
      <Link href="/admin" className="text-sm text-rule-blue underline">← Back to the schedule</Link>
      <h1 className="mt-2 font-serif text-3xl font-semibold">Guides, houses &amp; settings</h1>

      <section className="mt-6 rounded-lg border border-ink/20 bg-sheet p-4">
        <h2 className="border-b-2 border-rule-red pb-1 font-serif text-xl font-semibold">Guide ranking</h2>
        <p className="mt-2 text-sm text-pencil">Top of the list gets the biggest unrequested party. A guide with &ldquo;Rules assign&rdquo; off only gets the trips you put on them yourself, and one with &ldquo;Bookable online&rdquo; off cannot be picked by customers.</p>
        <ol className="mt-3 divide-y divide-ink/10">
          {data.guides.map((g, i) => (
            <li key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="w-6 text-right font-serif text-lg text-pencil">{i + 1}</span>
              <input aria-label={`Name of guide ${i + 1}`} className={`${input} max-w-xs`} value={g.name} onChange={(e) => setGuides(data.guides.map((x) => (x.id === g.id ? { ...x, name: e.target.value } : x)))} />
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={g.active} onChange={(e) => setGuides(data.guides.map((x) => (x.id === g.id ? { ...x, active: e.target.checked } : x)))} />Active</label>
              <label className="flex items-center gap-1 text-sm" title="Customers can pick this guide on the booking page"><input type="checkbox" checked={g.requestable} onChange={(e) => setGuides(data.guides.map((x) => (x.id === g.id ? { ...x, requestable: e.target.checked } : x)))} />Bookable online</label>
              <label className="flex items-center gap-1 text-sm" title="The rules can give this guide trips nobody requested"><input type="checkbox" checked={g.autoAssign} onChange={(e) => setGuides(data.guides.map((x) => (x.id === g.id ? { ...x, autoAssign: e.target.checked } : x)))} />Rules assign</label>
              <span className="ml-auto flex gap-1">
                <button type="button" className="rounded border border-ink/25 px-2 py-1 text-sm disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${g.name} up`}>↑</button>
                <button type="button" className="rounded border border-ink/25 px-2 py-1 text-sm disabled:opacity-30" disabled={i === data.guides.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${g.name} down`}>↓</button>
                <button type="button" className="rounded border border-ink/25 px-2 py-1 text-sm text-rule-red" onClick={() => setGuides(data.guides.filter((x) => x.id !== g.id))}>Remove</button>
              </span>
            </li>
          ))}
        </ol>
        <button type="button" className="mt-3 rounded border border-ink/25 px-3 py-1.5 text-sm" onClick={() => setGuides([...data.guides, { id: `guide-${Date.now()}`, name: "New guide", active: true, requestable: true, autoAssign: true }])}>Add a guide</button>
      </section>

      <section className="mt-6 rounded-lg border border-ink/20 bg-sheet p-4">
        <h2 className="border-b-2 border-rule-red pb-1 font-serif text-xl font-semibold">Fish houses this season</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="text-xs tracking-wide text-pencil uppercase">
              <tr><th className="py-1 pr-2">Name</th><th className="pr-2">Type</th><th className="pr-2">Holds</th><th className="pr-2">Lake</th><th className="pr-2">Location</th><th className="pr-2">Out</th><th /></tr>
            </thead>
            <tbody>
              {data.houses.map((h) => (
                <tr key={h.id} className="border-t border-ink/10">
                  <td className="py-1.5 pr-2"><input aria-label="House name" className={input} value={h.name} onChange={(e) => patchHouse(h.id, { name: e.target.value })} /></td>
                  <td className="pr-2">
                    <select aria-label="House type" className={input} value={h.kind} onChange={(e) => patchHouse(h.id, { kind: e.target.value as House["kind"] })}>
                      <option value="day">Day house</option><option value="sleeper">Sleeper</option><option value="snobear">SnoBear</option>
                    </select>
                  </td>
                  <td className="w-20 pr-2"><input aria-label="Capacity" type="number" min={1} className={input} value={h.capacity} onChange={(e) => patchHouse(h.id, { capacity: Number(e.target.value) })} /></td>
                  <td className="pr-2">
                    <select aria-label="Lake" className={input} value={h.lake} onChange={(e) => patchHouse(h.id, { lake: e.target.value })}>
                      {data.lakes.filter((l) => l !== "Guide's choice").map((l) => <option key={l}>{l}</option>)}
                    </select>
                  </td>
                  <td className="pr-2"><input aria-label="Location" className={input} placeholder="Access or spot" value={h.location} onChange={(e) => patchHouse(h.id, { location: e.target.value })} /></td>
                  <td className="pr-2"><input aria-label="On the ice" type="checkbox" checked={h.active} onChange={(e) => patchHouse(h.id, { active: e.target.checked })} /></td>
                  <td><button type="button" className="text-rule-red underline" onClick={() => setHouses(data.houses.filter((x) => x.id !== h.id))}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" className="mt-3 rounded border border-ink/25 px-3 py-1.5 text-sm" onClick={() => setHouses([...data.houses, { id: `house-${Date.now()}`, name: "New house", kind: "day", capacity: 4, lake: "Gull", location: "", active: true }])}>Add a house</button>
      </section>

      <SettingsEditor saved={data.settings} onSave={setSettings} />

      {process.env.NEXT_PUBLIC_DATA_SOURCE !== "database" && (
        <button type="button" className="mt-6 text-sm text-pencil underline" onClick={reset}>Reset the prototype to its sample data</button>
      )}
    </main>
  );
}
