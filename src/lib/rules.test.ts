import { test } from "node:test";
import assert from "node:assert/strict";
import { assignGuides, guideSchedule, halfOf, openPlaces, weekOf } from "./rules.ts";
import { customersFrom } from "./customers.ts";
import { boatsNeeded, quoteSummer, splitParty } from "./pricing.ts";
import type { Booking, Guide } from "./types.ts";

const guides: Guide[] = ["dan", "dustin", "matt"].map((id) => ({ id, name: id, active: true, requestable: true, autoAssign: true }));

let n = 0;
function bk(over: Partial<Booking>): Booking {
  n += 1;
  return {
    id: `b${n}`, season: "summer", date: "2027-06-29", start: "08:00", hours: 3, status: "confirmed", source: "online",
    createdAt: n, customerName: `c${n}`, phone: "", email: "", adults: 2, children: 0, childAges: "", fishing: null,
    stayingAt: "", species: "", referral: "", notes: "", lake: "", requestedGuideId: null, guideId: null, manual: false,
    pontoon: false, requestedHouseId: null, houseId: null, overnight: false, groupId: null, guideTold: false, paid: false,
    ...over,
  };
}
const guideOf = (list: Booking[], id: string) => list.find((b) => b.id === id)?.guideId;

test("bigger party booked later gets the higher-ranked guide", () => {
  const two = bk({ adults: 2 });
  const four = bk({ adults: 4 });
  const out = assignGuides([two, four], guides, [], ["2027-06-29"]);
  assert.equal(guideOf(out, four.id), "dan");
  assert.equal(guideOf(out, two.id), "dustin");
});

test("requested guide stays put and is not handed to a bigger party", () => {
  const req = bk({ adults: 1, requestedGuideId: "dan", guideId: "dan" });
  const four = bk({ adults: 4 });
  const out = assignGuides([req, four], guides, [], ["2027-06-29"]);
  assert.equal(guideOf(out, req.id), "dan");
  assert.equal(guideOf(out, four.id), "dustin");
});

test("a booking Shelley placed by hand stays put on a rerun", () => {
  const hand = bk({ adults: 1, guideId: "dan", manual: true });
  const four = bk({ adults: 4 });
  const out = assignGuides([hand, four], guides, [], ["2027-06-29"]);
  assert.equal(guideOf(out, hand.id), "dan");
  assert.equal(guideOf(out, four.id), "dustin");
});

test("a guide who is off that half day is skipped", () => {
  const four = bk({ adults: 4 });
  const out = assignGuides([four], guides, [{ kind: "guide", resourceId: "dan", date: "2027-06-29", half: "AM" }], ["2027-06-29"]);
  assert.equal(guideOf(out, four.id), "dustin");
});

test("morning and afternoon are sorted separately", () => {
  const am = bk({ adults: 2 });
  const pm = bk({ adults: 2, start: "13:00" });
  const out = assignGuides([am, pm], guides, [], ["2027-06-29"]);
  assert.equal(guideOf(out, am.id), "dan");
  assert.equal(guideOf(out, pm.id), "dan");
});

test("bookings beyond the number of guides are left unassigned", () => {
  const list = [bk({}), bk({}), bk({}), bk({})];
  const out = assignGuides(list, guides, [], ["2027-06-29"]);
  assert.equal(out.filter((b) => b.guideId === null).length, 1);
});

test("dates outside the run are untouched", () => {
  const other = bk({ date: "2027-07-10" });
  const out = assignGuides([other], guides, [], ["2027-06-29"]);
  assert.equal(guideOf(out, other.id), null);
});

test("open places counts working guides minus bookings", () => {
  assert.equal(openPlaces([bk({}), bk({})], guides, [], "2027-06-29", "AM"), 1);
});

test("helpers", () => {
  assert.equal(halfOf("07:30"), "AM");
  assert.equal(halfOf("13:00"), "PM");
  assert.deepEqual(weekOf("2027-06-30"), ["2027-06-28", "2027-06-29", "2027-06-30", "2027-07-01", "2027-07-02", "2027-07-03", "2027-07-04"]);
});

test("a guide's schedule holds only their own confirmed trips, in order", () => {
  const late = bk({ guideId: "dan", start: "13:00" });
  const early = bk({ guideId: "dan" });
  const hold = bk({ guideId: "dan", date: "2027-06-30", status: "hold" });
  const other = bk({ guideId: "matt" });
  const out = guideSchedule([late, early, hold, other], "dan", ["2027-06-29", "2027-06-30"]);
  assert.deepEqual(out.map((b) => b.id), [early.id, late.id]);
});

test("customer list merges repeat bookings by phone and counts a multi-boat party once", () => {
  const list = customersFrom([
    bk({ customerName: "Ann Lee", phone: "218-555-0101", date: "2027-06-01" }),
    bk({ customerName: "Ann Lee", phone: "(218) 555-0101", date: "2027-06-20", email: "ann@example.com" }),
    bk({ customerName: "Bo Ray", groupId: "g1" }),
    bk({ customerName: "Bo Ray", groupId: "g1" }),
  ]);
  assert.equal(list.length, 2);
  assert.equal(list[0].trips.length, 2);
  assert.equal(list[0].email, "ann@example.com");
  assert.equal(list[1].trips.length, 1);
});

test("summer quote: base rate covers three, extra guests pay by the hour, big parties split across boats", () => {
  assert.equal(quoteSummer(4, 2, 0), 450);
  assert.equal(quoteSummer(4, 4, 0), 450 + 25 * 4);
  assert.equal(boatsNeeded(8), 2);
  assert.equal(quoteSummer(4, 8, 0), 2 * (450 + 25 * 4));
  assert.deepEqual(splitParty(4, 1, 2), [{ adults: 2, children: 0 }, { adults: 2, children: 1 }]);
});

test("a hand-filled guide is skipped by the rules and does not count as an open place", () => {
  const team = guides.map((x) => (x.id === "dan" ? { ...x, autoAssign: false, requestable: false } : x));
  const four = bk({ adults: 4 });
  const placed = bk({ adults: 2, guideId: "dan", manual: true });
  const out = assignGuides([four, placed], team, [], ["2027-06-29"]);
  assert.equal(guideOf(out, four.id), "dustin");
  assert.equal(guideOf(out, placed.id), "dan");
  assert.equal(openPlaces([four, placed], team, [], "2027-06-29", "AM"), 1);
});
