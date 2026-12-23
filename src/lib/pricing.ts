/**
 * Rates as published on walleyedan.com in late 2026. Placeholders until Shelley
 * confirms them; in the real app these are data she edits.
 */
export const SUMMER_RATES: Record<number, number> = { 3: 375, 4: 450, 5: 550, 6: 650, 7: 750, 8: 850 };
export const WINTER_RATES: Record<number, number> = { 3: 300, 6: 400, 12: 500 };
export const MAX_PER_BOAT = 4;
const INCLUDED_PER_BOAT = 3;
const EXTRA_GUEST_PER_HOUR = 25;

export function boatsNeeded(party: number): number {
  return Math.max(1, Math.ceil(party / MAX_PER_BOAT));
}

/** Spread adults and children across boats as evenly as possible. */
export function splitParty(adults: number, children: number, boats: number): { adults: number; children: number }[] {
  return Array.from({ length: boats }, (_, i) => ({
    adults: Math.floor(adults / boats) + (i < adults % boats ? 1 : 0),
    children: Math.floor(children / boats) + (i >= boats - (children % boats) ? 1 : 0),
  }));
}

/** Price covers 1 to 3 people per boat; each extra guest adds a per-hour charge. */
export function quoteSummer(hours: number, adults: number, children: number): number {
  const base = SUMMER_RATES[hours];
  if (!base) return 0;
  return splitParty(adults, children, boatsNeeded(adults + children)).reduce(
    (sum, b) => sum + base + Math.max(0, b.adults + b.children - INCLUDED_PER_BOAT) * EXTRA_GUEST_PER_HOUR * hours,
    0,
  );
}

export function quoteWinter(hours: number): number {
  return WINTER_RATES[hours] ?? 0;
}
