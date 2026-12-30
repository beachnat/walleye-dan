import { DEFAULT_SETTINGS } from "./settings.ts";
import type { Booking, Data } from "./types.ts";

/**
 * Placeholder data for the prototype. Guides, rank order and house names come
 * from the scheduling book; customers are invented. Shelley corrects all of it in the app.
 */
let seq = 0;
function bk(over: Partial<Booking>): Booking {
  seq += 1;
  return {
    id: `seed-${seq}`, season: "summer", date: "2027-06-29", start: "07:30", hours: 4, status: "confirmed",
    source: "phone", createdAt: seq, customerName: "", phone: "", email: "", adults: 2, children: 0, childAges: "",
    fishing: null, stayingAt: "", species: "Walleye", referral: "", notes: "", lake: "Guide's choice",
    requestedGuideId: null, guideId: null, manual: false, pontoon: false, requestedHouseId: null, houseId: null,
    overnight: false, groupId: null, guideTold: false, paid: false, ...over,
  };
}

export const SAMPLE_SUMMER_DAY = "2027-06-29";
export const SAMPLE_WINTER_DAY = "2027-01-16";

export function seedData(): Data {
  seq = 0;
  return {
    settings: DEFAULT_SETTINGS,
    weeks: {},
    guides: ["Dan", "Dustin", "Matt", "Alex", "Chuck", "Bruce"].map((name) => ({ id: name.toLowerCase(), name, active: true, requestable: name !== "Dan", autoAssign: name !== "Dan" })),
    houses: [
      { id: "our-castle", name: "Our Castle", kind: "sleeper", capacity: 6, lake: "Gull", location: "", active: true },
      { id: "ice-castle", name: "Ice Castle", kind: "sleeper", capacity: 4, lake: "Gull", location: "", active: true },
      { id: "t-house", name: "T-House", kind: "day", capacity: 4, lake: "Gull", location: "", active: true },
      { id: "big-8x17", name: "8x17", kind: "day", capacity: 6, lake: "North Long", location: "", active: true },
      { id: "snobear", name: "SnoBear", kind: "snobear", capacity: 4, lake: "Gull", location: "", active: true },
    ],
    lakes: ["Guide's choice", "Gull", "Whitefish Chain", "North Long", "Pelican", "Mille Lacs"],
    blockouts: [
      { kind: "guide", resourceId: "chuck", date: "2027-06-28", half: "AM" },
      { kind: "guide", resourceId: "chuck", date: "2027-06-28", half: "PM" },
    ],
    bookings: [
      // Summer sample day. Only requested bookings have a guide until the rules run.
      bk({ customerName: "Harlan Voss", phone: "218-555-0142", email: "harlan@example.com", hours: 3, start: "08:00", adults: 2, lake: "Gull", requestedGuideId: "dan", guideId: "dan", stayingAt: "Resort on Gull", guideTold: true }),
      bk({ customerName: "Priya Lindqvist", phone: "612-555-0177", adults: 2, lake: "Gull", referral: "Friend" }),
      bk({ customerName: "Marcus Oyelaran", hours: 3, start: "08:00", adults: 3, children: 2, childAges: "9, 12", fishing: 3, lake: "North Long", source: "online" }),
      bk({ customerName: "Tessa Brandvold", adults: 3, lake: "Pelican", requestedGuideId: "dustin", guideId: "dustin" }),
      bk({ customerName: "Owen Achterberg", hours: 3, adults: 4, lake: "Gull", source: "online" }),
      bk({ customerName: "Ray Sundquist", phone: "952-555-0118", start: "13:00", adults: 4, lake: "Gull", groupId: "grp-sundquist", notes: "8 people, 2 boats" }),
      bk({ customerName: "Ray Sundquist", phone: "952-555-0118", start: "13:00", adults: 4, lake: "Gull", groupId: "grp-sundquist", notes: "8 people, 2 boats" }),
      bk({ customerName: "Joan Peltier", start: "15:00", hours: 3, adults: 5, lake: "Gull", requestedGuideId: "dan", guideId: "dan", pontoon: true }),
      bk({ customerName: "Felix Nakamura", start: "14:00", hours: 3, adults: 2, status: "hold", notes: "Maybe 4 hours, calling back" }),
      // Earlier trips, so repeat customers show a history.
      bk({ date: "2026-07-14", customerName: "Harlan Voss", phone: "218-555-0142", hours: 4, adults: 2, lake: "Gull", requestedGuideId: "dan", guideId: "dan", guideTold: true, paid: true }),
      bk({ date: "2026-08-22", customerName: "Harlan Voss", phone: "218-555-0142", hours: 3, adults: 3, lake: "Pelican", requestedGuideId: "dan", guideId: "dan", guideTold: true, paid: true }),
      bk({ season: "winter", date: "2026-01-24", start: "08:00", hours: 6, customerName: "Ray Sundquist", phone: "952-555-0118", adults: 4, houseId: "our-castle", lake: "Gull", paid: true }),
      // Day before, with Chuck off.
      bk({ date: "2027-06-28", customerName: "Greta Holmberg", hours: 3, adults: 2, lake: "Whitefish Chain" }),
      bk({ date: "2027-06-28", customerName: "Dale Whitcomb", adults: 4, lake: "Gull", source: "online" }),
      // Winter sample day: booked by house.
      bk({ season: "winter", date: "2027-01-16", start: "06:30", hours: 6, customerName: "Curt Ostlund", adults: 3, houseId: "our-castle", requestedHouseId: "our-castle", lake: "Gull" }),
      bk({ season: "winter", date: "2027-01-16", start: "15:00", hours: 12, customerName: "Nell Fairbanks", adults: 2, children: 2, childAges: "7, 10", houseId: "ice-castle", overnight: true, lake: "Gull" }),
      bk({ season: "winter", date: "2027-01-16", start: "10:00", hours: 3, customerName: "Abe Thorvald", adults: 1, houseId: "t-house", lake: "Gull" }),
      bk({ season: "winter", date: "2027-01-16", start: "07:00", hours: 3, customerName: "Mina Rausch", adults: 6, houseId: "big-8x17", lake: "North Long", requestedGuideId: "dan", guideId: "dan", notes: "3 hr guide" }),
      bk({ season: "winter", date: "2027-01-16", start: "13:00", hours: 3, customerName: "Leo Castellan", adults: 2, houseId: "our-castle", lake: "Gull", status: "hold", notes: "Maybe Our Castle" }),
    ],
  };
}
