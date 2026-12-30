"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { assignGuides } from "./rules";
import { seedData } from "./seed";
import { cleanSettings, DEFAULT_SETTINGS, type Settings } from "./settings";
import { reloadTo } from "./supabase-browser";
import type { Blockout, Booking, Data, Guide, Half, House } from "./types";

const KEY = "walleyedan-prototype-v3";

interface Store {
  data: Data;
  ready: boolean;
  saveBookings: (list: Booking[]) => void;
  removeBooking: (id: string) => void;
  toggleBlockout: (kind: Blockout["kind"], resourceId: string, date: string, half: Half) => void;
  runRules: (dates: string[]) => Promise<number>;
  /** Stands in for Sunday noon: lock the week and run the rules. */
  lockWeek: (dates: string[]) => void;
  /** Stands in for Sunday 2 pm: send each guide their trips. */
  sendWeek: (dates: string[]) => void;
  reopenWeek: (dates: string[]) => void;
  setGuides: (guides: Guide[]) => void;
  setHouses: (houses: House[]) => void;
  setLakes: (lakes: string[]) => void;
  setSettings: (settings: Settings) => void;
  reset: () => void;
}

const Ctx = createContext<Store | null>(null);

/**
 * Prototype storage: everything lives in this browser's localStorage.
 * The real app replaces this file with calls to the online master calendar.
 */
function LocalProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data>(seedData);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Saved data can only be read in the browser, after the first render.
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        // Data saved before guides had these settings gets the defaults, so nobody's test bookings are lost.
        const saved = JSON.parse(raw) as Data;
        setData({ ...saved, settings: cleanSettings(saved.settings), guides: saved.guides.map((g) => ({ ...g, requestable: g.requestable ?? g.id !== "dan", autoAssign: g.autoAssign ?? g.id !== "dan" })) });
      }
    } catch {
      /* fall back to seed data */
    }
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const update = useCallback((fn: (d: Data) => Data) => {
    setData((prev) => {
      const next = fn(prev);
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable; keep working in memory */
      }
      return next;
    });
  }, []);

  const store = useMemo<Store>(
    () => ({
      data,
      ready,
      saveBookings: (list) =>
        update((d) => {
          const ids = new Set(list.map((b) => b.id));
          return { ...d, bookings: [...d.bookings.filter((b) => !ids.has(b.id)), ...list] };
        }),
      removeBooking: (id) => update((d) => ({ ...d, bookings: d.bookings.filter((b) => b.id !== id) })),
      toggleBlockout: (kind, resourceId, date, half) =>
        update((d) => {
          const same = (x: Blockout) => x.kind === kind && x.resourceId === resourceId && x.date === date && x.half === half;
          const exists = d.blockouts.some(same);
          return { ...d, blockouts: exists ? d.blockouts.filter((x) => !same(x)) : [...d.blockouts, { kind, resourceId, date, half }] };
        }),
      runRules: (dates) => {
        const next = assignGuides(data.bookings, data.guides, data.blockouts, dates);
        const changed = next.filter((b, i) => b.guideId !== data.bookings[i].guideId).length;
        update((d) => ({ ...d, bookings: next }));
        return Promise.resolve(changed);
      },
      lockWeek: (dates) =>
        update((d) => ({
          ...d,
          bookings: assignGuides(d.bookings, d.guides, d.blockouts, dates),
          weeks: { ...d.weeks, [dates[0]]: { lockedAt: Date.now(), sentAt: null } },
        })),
      sendWeek: (dates) =>
        update((d) => ({
          ...d,
          bookings: d.bookings.map((b) => (dates.includes(b.date) && b.guideId && b.status === "confirmed" ? { ...b, guideTold: true } : b)),
          weeks: { ...d.weeks, [dates[0]]: { lockedAt: d.weeks[dates[0]]?.lockedAt ?? Date.now(), sentAt: Date.now() } },
        })),
      reopenWeek: (dates) =>
        update((d) => {
          const weeks = { ...d.weeks };
          delete weeks[dates[0]];
          return { ...d, weeks };
        }),
      setGuides: (guides) => update((d) => ({ ...d, guides })),
      setHouses: (houses) => update((d) => ({ ...d, houses })),
      setLakes: (lakes) => update((d) => ({ ...d, lakes })),
      setSettings: (settings) => update((d) => ({ ...d, settings: cleanSettings(settings) })),
      reset: () => update(() => seedData()),
    }),
    [data, ready, update],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

function toSignIn(): void {
  if (!/^\/(login|auth|book)/.test(window.location.pathname)) reloadTo("/login");
}

const EMPTY: Data = { settings: DEFAULT_SETTINGS, weeks: {}, guides: [], houses: [], lakes: ["Guide's choice"], blockouts: [], bookings: [] };

/**
 * Real storage: every read and change goes to the server, which talks to the
 * database. Each change answers with the fresh schedule, so the screen always
 * shows what the master calendar holds.
 */
function RemoteProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // The sign-in page has no schedule to load. Loading it there would bounce straight back to sign-in, forever.
    if (window.location.pathname.startsWith("/login") || window.location.pathname.startsWith("/auth")) return;
    // The customer booking page uses its own public endpoints and never loads the schedule.
    if (window.location.pathname.startsWith("/book")) return;
    fetch("/api/state")
      .then(async (r) => {
        const body = await r.json().catch(() => ({ error: `The server answered with an error (${r.status}) and no details.` }));
        if (r.status === 401) return toSignIn();
        if (!r.ok) throw new Error(body.error ?? "The schedule could not be loaded.");
        setData(body as Data);
        setReady(true);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const call = useCallback(async (action: string, ...args: unknown[]): Promise<unknown> => {
    try {
      const r = await fetch("/api/rpc", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, args }) });
      const body = await r.json().catch(() => ({ error: `The server answered with an error (${r.status}) and no details.` }));
      if (r.status === 401) {
        toSignIn();
        return null;
      }
      if (!r.ok) {
        setError(body.error ?? "That change could not be saved.");
        return null;
      }
      setData(body.state as Data);
      return body.result;
    } catch {
      setError("No connection. That change was not saved.");
      return null;
    }
  }, []);

  const store = useMemo<Store>(
    () => ({
      data,
      ready,
      saveBookings: (list) => void call("saveBookings", list),
      removeBooking: (id) => void call("removeBooking", id),
      toggleBlockout: (kind, resourceId, date, half) => void call("toggleBlockout", kind, resourceId, date, half),
      runRules: async (dates) => Number((await call("runRules", dates[0])) ?? 0),
      lockWeek: (dates) => void call("lockWeek", dates[0]),
      sendWeek: (dates) => void call("sendWeek", dates[0]),
      reopenWeek: (dates) => void call("reopenWeek", dates[0]),
      setGuides: (guides) => void call("setGuides", guides),
      setHouses: (houses) => void call("setHouses", houses),
      setLakes: () => undefined,
      setSettings: (settings) => void call("setSettings", settings),
      reset: () => void call("reset"),
    }),
    [data, ready, call],
  );

  return (
    <Ctx.Provider value={store}>
      {children}
      {error && (
        <div role="alert" className="fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-3 bg-rule-red px-4 py-2 text-sm text-white">
          <span>{error}</span>
          <button type="button" className="underline" onClick={() => setError("")}>Dismiss</button>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** NEXT_PUBLIC_DATA_SOURCE=database switches the app from the browser-only demo to the real database. */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return process.env.NEXT_PUBLIC_DATA_SOURCE === "database" ? <RemoteProvider>{children}</RemoteProvider> : <LocalProvider>{children}</LocalProvider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
