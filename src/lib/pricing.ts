import { DEFAULT_SETTINGS, type Settings } from "./settings.ts";

export function boatsNeeded(party: number, s: Settings = DEFAULT_SETTINGS): number {
  return Math.max(1, Math.ceil(party / s.maxPerBoat));
}

/** Spread adults and children across boats as evenly as possible. */
export function splitParty(adults: number, children: number, boats: number): { adults: number; children: number }[] {
  return Array.from({ length: boats }, (_, i) => ({
    adults: Math.floor(adults / boats) + (i < adults % boats ? 1 : 0),
    children: Math.floor(children / boats) + (i >= boats - (children % boats) ? 1 : 0),
  }));
}

/** The base price covers a set number of people per boat; each extra guest adds a per-hour charge. */
export function quoteSummer(hours: number, adults: number, children: number, s: Settings = DEFAULT_SETTINGS): number {
  const base = s.summerRates[String(hours)];
  if (base === undefined) return 0;
  return splitParty(adults, children, boatsNeeded(adults + children, s)).reduce(
    (sum, b) => sum + base + Math.max(0, b.adults + b.children - s.guestsIncluded) * s.extraGuestPerHour * hours,
    0,
  );
}

export function quoteWinter(hours: number, s: Settings = DEFAULT_SETTINGS): number {
  return s.winterRates[String(hours)] ?? 0;
}

export const hoursOffered = (rates: Record<string, number>): number[] => Object.keys(rates).map(Number).sort((a, b) => a - b);
