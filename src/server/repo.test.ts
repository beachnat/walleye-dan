import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { BookingConflict, createBooking, lockWeek, openPlaces, runRules, sendWeek, type NewBooking } from "./repo.ts";

const db = new PGlite({ extensions: { btree_gist } });
const g: Record<string, string> = {};
const guideOf = async (id: string) => (await db.query<{ name: string | null }>("select (select name from guides where id = b.guide_id) as name from bookings b where b.id = $1", [id])).rows[0].name;

const base = (over: Partial<NewBooking>): NewBooking => ({
  season: "summer", date: "2027-06-29", start: "08:00", hours: 3, source: "online", adults: 2,
  customer: { name: "Test Person", phone: "218-555-0100" }, ...over,
});

before(async () => {
  await db.exec("create role authenticated; create role anon;");
  for (const f of ["0001_init.sql", "0002_access.sql", "0003_settings.sql"]) {
    await db.exec(readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), "utf8"));
  }
  for (const [i, name] of ["Dan", "Dustin", "Matt"].entries()) {
    g[name] = (await db.query<{ id: string }>("insert into guides (name, rank) values ($1, $2) returning id", [name, i + 1])).rows[0].id;
  }
});

test("a later, bigger party gets the higher-ranked guide when the week locks", async () => {
  const [two] = await createBooking(db, base({ adults: 2, customer: { name: "Two", phone: "218-555-0001" } }));
  const [four] = await createBooking(db, base({ adults: 4, customer: { name: "Four", phone: "218-555-0002" } }));
  assert.equal(await guideOf(two), null, "no guide is assigned at booking");
  await lockWeek(db, "2027-06-29");
  assert.equal(await guideOf(four), "Dan");
  assert.equal(await guideOf(two), "Dustin");
});

test("a rerun leaves a requested guide and a hand-placed trip alone, and can swap the rest", async () => {
  const [req] = await createBooking(db, base({ date: "2027-06-30", adults: 1, requestedGuideId: g.Dan, customer: { name: "Req", phone: "218-555-0003" } }));
  const [hand] = await createBooking(db, base({ date: "2027-06-30", adults: 1, placedGuideId: g.Dustin, customer: { name: "Hand", phone: "218-555-0004" } }));
  const [big] = await createBooking(db, base({ date: "2027-06-30", adults: 4, customer: { name: "Big", phone: "218-555-0005" } }));
  await runRules(db, "2027-06-30");
  assert.equal(await guideOf(req), "Dan");
  assert.equal(await guideOf(hand), "Dustin");
  assert.equal(await guideOf(big), "Matt");
});

test("requesting a guide who is already booked is refused", async () => {
  await assert.rejects(createBooking(db, base({ date: "2027-06-30", start: "08:30", requestedGuideId: g.Dan, customer: { name: "Late", phone: "218-555-0006" } })), BookingConflict);
});

test("a party of eight becomes two linked boats, and a repeat customer is not duplicated", async () => {
  const ids = await createBooking(db, base({ date: "2027-07-01", start: "13:00", adults: 8, customer: { name: "Ray S", phone: "(952) 555-0118" } }));
  assert.equal(ids.length, 2);
  await createBooking(db, base({ date: "2027-07-02", customer: { name: "Ray S", phone: "952-555-0118" } }));
  const r = await db.query<{ customers: number; groups: number }>(
    "select (select count(*)::int from customers where phone_digits = '9525550118') as customers, (select count(distinct group_id)::int from bookings where id = any($1)) as groups", [ids]);
  assert.deepEqual(r.rows[0], { customers: 1, groups: 1 });
});

test("open places counts working guides minus trips in that half day", async () => {
  assert.equal(await openPlaces(db, "2027-07-01", "PM"), 1);
  assert.equal(await openPlaces(db, "2027-07-01", "AM"), 3);
  await db.query("insert into blockouts (guide_id, day, half) values ($1, '2027-07-01', 'AM')", [g.Matt]);
  assert.equal(await openPlaces(db, "2027-07-01", "AM"), 2);
});

test("sending the week marks trips as told and queues one notice per guide", async () => {
  const guides = await sendWeek(db, "2027-06-29");
  assert.equal(guides, 3);
  const r = await db.query<{ untold: number; queued: number; sent: boolean }>(
    `select (select count(*)::int from bookings where guide_id is not null and status = 'confirmed' and guide_told_at is null and lower(during) < '2027-07-05') as untold,
            (select count(*)::int from notifications where status = 'queued') as queued,
            (select sent_at is not null from weeks where week_start = '2027-06-28') as sent`);
  assert.deepEqual(r.rows[0], { untold: 0, queued: 3, sent: true });
});

test("times are stored in Minnesota time", async () => {
  const r = await db.query<{ t: string }>("select to_char(min(lower(during)) at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as t from bookings where (lower(during) at time zone 'America/Chicago')::date = '2027-06-29'");
  assert.equal(r.rows[0].t, "2027-06-29 13:00"); // 8:00 am Central daylight time
});

test("sample data loads into the database and reads back in the shape the screens use", async () => {
  const fresh = new PGlite({ extensions: { btree_gist } });
  await fresh.exec("create role authenticated; create role anon;");
  for (const f of ["0001_init.sql", "0002_access.sql"]) await fresh.exec(readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), "utf8"));
  const { seedDatabase } = await import("./seed.ts");
  const { loadState, saveBookings, setGuides } = await import("./state.ts");
  await seedDatabase(fresh);
  let state = await loadState(fresh);
  assert.deepEqual(state.guides.map((x) => x.name), ["Dan", "Dustin", "Matt", "Alex", "Chuck", "Bruce"]);
  assert.equal(state.bookings.length, 19);
  const harlan = state.bookings.find((b) => b.customerName === "Harlan Voss" && b.date === "2027-06-29")!;
  assert.equal(harlan.start, "08:00");
  assert.equal(harlan.hours, 3);
  assert.equal(harlan.requestedGuideId, state.guides[0].id);

  // Editing a trip updates it in place; moving it onto a busy guide is refused.
  await saveBookings(fresh, [{ ...harlan, hours: 4, lake: "Pelican" }]);
  state = await loadState(fresh);
  const edited = state.bookings.find((b) => b.id === harlan.id)!;
  assert.equal(edited.hours, 4);
  assert.equal(edited.lake, "Pelican");
  assert.equal(state.bookings.length, 19);
  const other = state.bookings.find((b) => b.date === "2027-06-29" && b.start === "07:30" && !b.guideId)!;
  await assert.rejects(saveBookings(fresh, [{ ...other, guideId: harlan.guideId, manual: true }]), BookingConflict);

  // Reordering keeps ranks unique; removing a guide with trips makes them inactive instead.
  const [dan, dustin, ...rest] = state.guides;
  await setGuides(fresh, [dan, ...rest, { id: "guide-new", name: "Ben", active: true, requestable: true, autoAssign: true }]);
  state = await loadState(fresh);
  assert.deepEqual(state.guides.map((x) => `${x.name}${x.active ? "" : " (off)"}`), ["Dan", "Matt", "Alex", "Chuck", "Bruce", "Ben", "Dustin (off)"]);
  assert.ok(dustin);
});

test("a guide Shelley fills herself is skipped by the rules run and by the open-places count", async () => {
  await db.query("update guides set auto_assign = false, requestable_online = false where name = 'Dan'");
  const [big] = await createBooking(db, base({ date: "2027-07-06", adults: 4, customer: { name: "Skip Dan", phone: "218-555-0050" } }));
  const [hers] = await createBooking(db, base({ date: "2027-07-06", adults: 2, placedGuideId: g.Dan, customer: { name: "Dan Repeat", phone: "218-555-0051" } }));
  await runRules(db, "2027-07-06");
  assert.equal(await guideOf(big), "Dustin");
  assert.equal(await guideOf(hers), "Dan");
  assert.equal(await openPlaces(db, "2027-07-06", "AM"), 1);
  await db.query("update guides set auto_assign = true, requestable_online = true where name = 'Dan'");
});

test("public booking: open times, server-side checks, and no double booking", async () => {
  const { openStarts, publicBook, publicOptions } = await import("./public.ts");
  const day = (await db.query<{ d: string }>("select to_char((now() at time zone 'America/Chicago')::date + 40 + (case when extract(month from (now() at time zone 'America/Chicago')::date + 40) in (12,1,2,3) then 150 else 0 end), 'YYYY-MM-DD') as d")).rows[0].d;
  const q = { date: day, adults: 2, children: 0, guideId: "", houseId: "" };
  await db.query("update guides set requestable_online = false, auto_assign = false where name = 'Dan'");

  const options = await publicOptions(db);
  assert.deepEqual(options.guides.map((x) => x.name), ["Dustin", "Matt"], "Dan is not offered to customers");
  assert.equal((await openStarts(db, q)).length, 6);
  assert.deepEqual(await openStarts(db, { ...q, guideId: g.Dan }), [], "a guide who is not bookable online cannot be requested");
  assert.deepEqual(await openStarts(db, { ...q, date: "2020-01-01" }), [], "past dates are closed");

  const req = { ...q, start: "08:00", hours: 4, childAges: "", lake: "Guide's choice", contact: { name: "Web Customer", phone: "218-555-0900", email: "", stayingAt: "", species: "", referral: "", notes: "Fished with Dan before" } };
  assert.deepEqual(await publicBook(db, { ...req, contact: { ...req.contact, phone: "" } }), { ok: false, error: "We need your name and a phone number to confirm the trip." });
  assert.equal((await publicBook(db, { ...req, hours: 99 })).ok, false);
  assert.deepEqual(await publicBook(db, { ...req, guideId: g.Dustin }), { ok: true, boats: 1, guideName: "Dustin", houseName: null });
  assert.equal((await publicBook(db, { ...req, guideId: g.Dustin, contact: { ...req.contact, phone: "218-555-0901" } })).ok, false, "Dustin is taken that morning");
  assert.deepEqual(await publicBook(db, { ...req, contact: { ...req.contact, phone: "218-555-0902" } }), { ok: true, boats: 1, guideName: null, houseName: null });
  // Two guides the rules can assign, two morning trips booked: the morning is now full online.
  assert.deepEqual(await openStarts(db, q), ["13:00", "14:00", "15:00"]);
  await db.query("update guides set requestable_online = true, auto_assign = true where name = 'Dan'");
});

test("settings: Shelley's season dates, start times and rates drive the public page; junk is ignored and bots are slowed", async () => {
  const { openStarts, publicBook, publicOptions, tooMany } = await import("./public.ts");
  const { loadSettings, saveSettings } = await import("./state.ts");
  const { seasonOn, DEFAULT_SETTINGS } = await import("../lib/settings.ts");
  assert.deepEqual(await loadSettings(db), DEFAULT_SETTINGS);
  await saveSettings(db, { ...DEFAULT_SETTINGS, startTimes: ["06:30", "bad", "13:30"], summerRates: { 4: 500 }, iceStart: "12-15", iceEnd: "03-10", maxPerBoat: 99 });
  const s = await loadSettings(db);
  assert.deepEqual(s.startTimes, ["06:30", "13:30"]);
  assert.deepEqual(s.summerRates, { 4: 500 });
  assert.equal(s.maxPerBoat, 4, "an out-of-range value falls back to the default");
  assert.equal(seasonOn("2027-12-10", s), "summer");
  assert.equal(seasonOn("2028-01-05", s), "winter");
  assert.deepEqual((await publicOptions(db)).settings.startTimes, ["06:30", "13:30"]);

  const day = (await db.query<{ d: string }>("select to_char(make_date(extract(year from now())::int + 1, 8, 3), 'YYYY-MM-DD') as d")).rows[0].d;
  const q = { date: day, adults: 2, children: 0, guideId: "", houseId: "" };
  assert.deepEqual(await openStarts(db, q), ["06:30", "13:30"]);
  const req = { ...q, start: "06:30", hours: 3, childAges: "", lake: "", contact: { name: "Rate Check", phone: "218-555-0444", email: "", stayingAt: "", species: "", referral: "", notes: "" } };
  assert.equal((await publicBook(db, req)).ok, false, "3 hours is no longer offered");
  assert.equal((await publicBook(db, { ...req, hours: 4, website: "http://spam.example" })).ok, true, "a bot is told it worked");
  assert.equal((await db.query("select 1 from customers where name = 'Rate Check'")).rows.length, 0, "but nothing was saved");
  assert.equal((await publicBook(db, { ...req, hours: 4 }, "addr1")).ok, true);

  for (let i = 0; i < 4; i++) assert.equal(await tooMany(db, "addr1"), null);
  assert.match((await tooMany(db, "addr1")) ?? "", /busy/);
  assert.equal(await tooMany(db, "addr2"), null, "another address is unaffected");
  await db.query("delete from settings");
});
