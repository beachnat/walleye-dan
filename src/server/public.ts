/**
 * Everything the public booking page may do: list choices, ask which start
 * times are open, and create a booking. No sign-in. These functions return
 * only what a customer needs; no other customer's details ever leave here.
 */
import { type AvailabilityQuery, type BookingOptions, type BookingRequest, type BookingResult } from "../lib/booking-form.ts";
import { boatsNeeded } from "../lib/pricing.ts";
import type { Settings } from "../lib/settings.ts";
import { halfOf, seasonFor } from "../lib/rules.ts";
import type { Half } from "../lib/types.ts";
import { BookingConflict, createBooking, openPlaces, TZ, type Db } from "./repo.ts";
import { loadSettings } from "./state.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PARTY = 24;
const MAX_DAYS_AHEAD = 550;

export async function publicOptions(db: Db): Promise<BookingOptions> {
  const guides = await db.query<{ id: string; name: string }>("select id, name from guides where active and requestable_online order by rank");
  const houses = await db.query<{ id: string; name: string; lake: string; capacity: number }>(
    "select h.id, h.name, coalesce(l.name, '') as lake, h.capacity from houses h left join lakes l on l.id = h.lake_id where h.active order by h.name",
  );
  const lakes = await db.query<{ name: string }>("select name from lakes order by name");
  return { guides: guides.rows, houses: houses.rows, lakes: ["Guide's choice", ...lakes.rows.map((l) => l.name)], settings: await loadSettings(db) };
}

const halfSql = `(extract(hour from lower(b.during) at time zone '${TZ}') < 12) = ($2 = 'AM')`;
const daySql = `(lower(b.during) at time zone '${TZ}')::date = $1::date`;

async function freeHouses(db: Db, date: string, half: Half, party: number): Promise<{ id: string; name: string }[]> {
  const r = await db.query<{ id: string; name: string }>(
    `select h.id, h.name from houses h
     where h.active and h.capacity >= $3
       and not exists (select 1 from blockouts x where x.house_id = h.id and x.day = $1::date and x.half = $2::half_day)
       and not exists (select 1 from bookings b where b.house_id = h.id and b.status in ('hold', 'confirmed') and ${daySql} and ${halfSql})
     order by h.capacity, h.name`,
    [date, half, party],
  );
  return r.rows;
}

async function guideFree(db: Db, guideId: string, date: string, half: Half): Promise<boolean> {
  const r = await db.query<{ ok: boolean }>(
    `select exists (
       select 1 from guides g where g.id = $3 and g.active and g.works_summer and g.requestable_online
         and not exists (select 1 from blockouts x where x.guide_id = g.id and x.day = $1::date and x.half = $2::half_day)
         and not exists (select 1 from bookings b where b.guide_id = g.id and b.status in ('hold', 'confirmed') and ${daySql} and ${halfSql})
     ) as ok`,
    [date, half, guideId],
  );
  return r.rows[0].ok;
}

function validQuery(q: AvailabilityQuery, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(q.date) || Number.isNaN(Date.parse(q.date))) return "Pick a date.";
  if (q.date < today) return "That date has passed.";
  if ((Date.parse(q.date) - Date.parse(today)) / 86_400_000 > MAX_DAYS_AHEAD) return "That date is too far ahead to book online.";
  if (!Number.isInteger(q.adults) || !Number.isInteger(q.children) || q.adults < 1 || q.children < 0) return "At least one adult is needed.";
  if (q.adults + q.children > MAX_PARTY) return `For parties over ${MAX_PARTY}, please call us.`;
  if (q.guideId && !UUID.test(q.guideId)) return "That guide is not available.";
  if (q.houseId && !UUID.test(q.houseId)) return "That house is not available.";
  return null;
}

async function todayIn(db: Db): Promise<string> {
  return (await db.query<{ d: string }>(`select to_char(now() at time zone '${TZ}', 'YYYY-MM-DD') as d`)).rows[0].d;
}

/** Start times a customer may still book. Same-day booking is not offered online. */
export async function openStarts(db: Db, q: AvailabilityQuery, s?: Settings): Promise<string[]> {
  const settings = s ?? (await loadSettings(db));
  const today = await todayIn(db);
  if (validQuery(q, today) || q.date === today) return [];
  const party = q.adults + q.children;
  const open: Record<Half, boolean> = { AM: false, PM: false };
  for (const half of ["AM", "PM"] as Half[]) {
    if (seasonFor(q.date, settings) === "summer") {
      open[half] = (await openPlaces(db, q.date, half)) >= boatsNeeded(party, settings) && (!q.guideId || (await guideFree(db, q.guideId, q.date, half)));
    } else {
      const free = await freeHouses(db, q.date, half, party);
      open[half] = q.houseId ? free.some((h) => h.id === q.houseId) : free.length > 0;
    }
  }
  return settings.startTimes.filter((t) => open[halfOf(t)]);
}

const PER_ADDRESS_PER_HOUR = 5;
const ALL_ONLINE_PER_HOUR = 40;

/**
 * Slow down junk bookings: a handful per address per hour, and a ceiling on
 * online bookings overall. Returns a message when the limit is reached.
 */
export async function tooMany(db: Db, ipHash: string): Promise<string | null> {
  try {
    const r = await db.query<{ mine: number; everyone: number }>(
      `select (select count(*) from booking_attempts where ip_hash = $1 and at > now() - interval '1 hour')::int as mine,
              (select count(*) from booking_attempts where at > now() - interval '1 hour')::int as everyone`,
      [ipHash],
    );
    if (r.rows[0].mine >= PER_ADDRESS_PER_HOUR || r.rows[0].everyone >= ALL_ONLINE_PER_HOUR) return "Online booking is busy right now. Please call us to book.";
    await db.query("insert into booking_attempts (ip_hash) values ($1)", [ipHash]);
    await db.query("delete from booking_attempts where at < now() - interval '2 days'");
    return null;
  } catch (e) {
    // Before the settings migration has run there is no table; booking still works, just without the limit.
    if (/relation .*booking_attempts.* does not exist/i.test(String((e as Error).message))) return null;
    throw e;
  }
}

const clip = (s: unknown, max: number) => String(s ?? "").trim().slice(0, max);

/** Check everything again on the server, then book. Nothing the browser sends is trusted. */
export async function publicBook(db: Db, raw: BookingRequest, ipHash = "unknown"): Promise<BookingResult> {
  // The hidden field is invisible to people. A filled-in one is a bot; answer as if it worked and save nothing.
  if (clip(raw?.website, 200)) return { ok: true, boats: 1, guideName: null, houseName: null };
  const q: AvailabilityQuery = { date: String(raw?.date ?? ""), adults: Number(raw?.adults), children: Number(raw?.children ?? 0), guideId: String(raw?.guideId ?? ""), houseId: String(raw?.houseId ?? "") };
  const problem = validQuery(q, await todayIn(db));
  if (problem) return { ok: false, error: problem };
  const settings = await loadSettings(db);
  const season = seasonFor(q.date, settings);
  const summer = season === "summer";
  const hours = Number(raw.hours);
  if ((summer ? settings.summerRates : settings.winterRates)[String(hours)] === undefined) return { ok: false, error: "Pick a trip length." };
  const start = String(raw.start ?? "");
  const name = clip(raw.contact?.name, 80);
  const phone = clip(raw.contact?.phone, 30);
  if (!name || phone.replace(/\D/g, "").length < 7) return { ok: false, error: "We need your name and a phone number to confirm the trip." };
  if (!(await openStarts(db, q, settings)).includes(start)) return { ok: false, error: "That time was just taken. Please pick another." };

  const party = q.adults + q.children;
  let houseId: string | null = null;
  let houseName: string | null = null;
  if (!summer) {
    const free = await freeHouses(db, q.date, halfOf(start), party);
    const pick = q.houseId ? free.find((h) => h.id === q.houseId) : free[0];
    if (!pick) return { ok: false, error: "That house was just taken. Please pick another." };
    houseId = pick.id;
    houseName = pick.name;
  }
  const guideId = summer && q.guideId ? q.guideId : null;
  const limited = await tooMany(db, ipHash);
  if (limited) return { ok: false, error: limited };
  try {
    const ids = await createBooking(db, {
      season, date: q.date, start, hours, source: "online", maxPerBoat: settings.maxPerBoat, adults: q.adults, children: q.children, childAges: clip(raw.childAges, 60),
      lake: clip(raw.lake, 40) || null, requestedGuideId: guideId, houseId, houseRequested: Boolean(q.houseId),
      customer: { name, phone, email: clip(raw.contact?.email, 120), stayingAt: clip(raw.contact?.stayingAt, 120) },
      species: clip(raw.contact?.species, 80), referral: clip(raw.contact?.referral, 120),
      notes: [clip(raw.contact?.notes, 600), summer && boatsNeeded(party, settings) > 1 ? `${party} people, ${boatsNeeded(party, settings)} boats` : ""].filter(Boolean).join(" · "),
    });
    const guideName = guideId ? ((await db.query<{ name: string }>("select name from guides where id = $1", [guideId])).rows[0]?.name ?? null) : null;
    return { ok: true, boats: ids.length, guideName, houseName };
  } catch (e) {
    if (e instanceof BookingConflict) return { ok: false, error: "That time was just taken. Please pick another." };
    throw e;
  }
}
