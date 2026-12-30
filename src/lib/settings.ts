import type { Season } from "./types.ts";

/**
 * Everything about seasons, times and prices that Shelley can change herself.
 * The defaults are the published rates and placeholder times used before she sets her own.
 */
export interface Settings {
  /** Ice season as month-day, e.g. "12-01" to "03-31". Everything else is open water. */
  iceStart: string;
  iceEnd: string;
  /** Start times offered online, 24-hour HH:MM. */
  startTimes: string[];
  /** Price by trip length in hours. */
  summerRates: Record<string, number>;
  winterRates: Record<string, number>;
  /** People covered by the summer base price, per boat. */
  guestsIncluded: number;
  extraGuestPerHour: number;
  maxPerBoat: number;
  cardFeePercent: number;
  phone: string;
}

export const DEFAULT_SETTINGS: Settings = {
  iceStart: "12-01",
  iceEnd: "03-31",
  startTimes: ["07:00", "07:30", "08:00", "13:00", "14:00", "15:00"],
  summerRates: { 3: 375, 4: 450, 5: 550, 6: 650, 7: 750, 8: 850 },
  winterRates: { 3: 300, 6: 400, 12: 500 },
  guestsIncluded: 3,
  extraGuestPerHour: 25,
  maxPerBoat: 4,
  cardFeePercent: 3.5,
  phone: "218-839-5598",
};

/** Fill in anything missing or malformed with the default, so a half-saved setting can never break booking. */
export function cleanSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const d = DEFAULT_SETTINGS;
  const md = (v: unknown, fallback: string) => (typeof v === "string" && /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) ? v : fallback);
  const num = (v: unknown, fallback: number, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : fallback);
  const rates = (v: unknown, fallback: Record<string, number>) => {
    const out: Record<string, number> = {};
    if (v && typeof v === "object") {
      for (const [h, p] of Object.entries(v as Record<string, unknown>)) {
        const hours = Number(h);
        if (Number.isFinite(hours) && hours > 0 && hours <= 24 && typeof p === "number" && p >= 0 && p < 100000) out[String(hours)] = p;
      }
    }
    return Object.keys(out).length ? out : fallback;
  };
  const times = Array.isArray(r.startTimes) ? [...new Set(r.startTimes.filter((t): t is string => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))].sort() : [];
  return {
    iceStart: md(r.iceStart, d.iceStart),
    iceEnd: md(r.iceEnd, d.iceEnd),
    startTimes: times.length ? times : d.startTimes,
    summerRates: rates(r.summerRates, d.summerRates),
    winterRates: rates(r.winterRates, d.winterRates),
    guestsIncluded: num(r.guestsIncluded, d.guestsIncluded, 1, 20),
    extraGuestPerHour: num(r.extraGuestPerHour, d.extraGuestPerHour, 0, 1000),
    maxPerBoat: num(r.maxPerBoat, d.maxPerBoat, 1, 20),
    cardFeePercent: num(r.cardFeePercent, d.cardFeePercent, 0, 10),
    phone: typeof r.phone === "string" && r.phone.trim() ? r.phone.trim().slice(0, 30) : d.phone,
  };
}

/** Ice season can wrap the new year (December to March) or sit inside one year. */
export function seasonOn(date: string, s: Settings = DEFAULT_SETTINGS): Season {
  const md = date.slice(5, 10);
  const inIce = s.iceStart <= s.iceEnd ? md >= s.iceStart && md <= s.iceEnd : md >= s.iceStart || md <= s.iceEnd;
  return inIce ? "winter" : "summer";
}
