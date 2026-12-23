"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { assignGuides } from "./rules";
import { seedData } from "./seed";
import type { Blockout, Booking, Data, Guide, Half, House } from "./types";

const KEY = "walleyedan-prototype-v1";

interface Store {
  data: Data;
  ready: boolean;
  saveBookings: (list: Booking[]) => void;
  removeBooking: (id: string) => void;
  toggleBlockout: (kind: Blockout["kind"], resourceId: string, date: string, half: Half) => void;
  runRules: (dates: string[]) => number;
  setGuides: (guides: Guide[]) => void;
  setHouses: (houses: House[]) => void;
  setLakes: (lakes: string[]) => void;
  reset: () => void;
}

const Ctx = createContext<Store | null>(null);

/**
 * Prototype storage: everything lives in this browser's localStorage.
 * The real app replaces this file with calls to the online master calendar.
 */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data>(seedData);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Saved data can only be read in the browser, after the first render.
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) setData(JSON.parse(raw) as Data);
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
        return changed;
      },
      setGuides: (guides) => update((d) => ({ ...d, guides })),
      setHouses: (houses) => update((d) => ({ ...d, houses })),
      setLakes: (lakes) => update((d) => ({ ...d, lakes })),
      reset: () => update(() => seedData()),
    }),
    [data, ready, update],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
