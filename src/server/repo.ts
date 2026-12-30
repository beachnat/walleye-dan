/**
 * Database access for the real app. Every function takes a single Postgres
 * connection, so the same code runs against Supabase in production and against
 * an in-memory Postgres in the tests.
 */
import { splitParty } from "../lib/pricing.ts";
import { assignGuides, weekOf, type RuleBooking } from "../lib/rules.ts";
import type { Blockout, Half, Season } from "../lib/types.ts";

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

/** The business runs on Minnesota time whatever the server's clock says. */
export const TZ = "America/Chicago";

export class BookingConflict extends Error {
  readonly what: "guide" | "house";
  constructor(what: "guide" | "house") {
    super(what === "guide" ? "That guide already has a trip then." : "That house is already booked then.");
    this.what = what;
  }
}

export async function withTx<T>(db: Db, fn: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    const out = await fn();
    await db.query("commit");
    return out;
  } catch (e) {
    await db.query("rollback");
    const msg = String((e as Error).message ?? e);
    if (msg.includes("no_guide_overlap")) throw new BookingConflict("guide");
    if (msg.includes("no_house_overlap")) throw new BookingConflict("house");
    throw e;
  }
}

export interface NewBooking {
  /** Most people per boat; a bigger summer party is split. Defaults to 4. */
  maxPerBoat?: number;
  season: Season;
  date: string; // YYYY-MM-DD, Minnesota local
  start: string; // HH:MM, Minnesota local
  hours: number;
  source: "phone" | "online";
  status?: "hold" | "confirmed";
  customer: { name: string; phone?: string; email?: string; stayingAt?: string };
  adults: number;
  children?: number;
  childAges?: string;
  lake?: string | null; // lake name; null or unknown means guide's choice
  requestedGuideId?: string | null;
  /** Set when Shelley puts the trip on a guide the customer did not ask for. */
  placedGuideId?: string | null;
  houseId?: string | null;
  houseRequested?: boolean;
  species?: string;
  referral?: string;
  notes?: string;
  pontoon?: boolean;
  overnight?: boolean;
}

/** Same phone number means same customer; with no phone, an exact name match does. */
export async function upsertCustomer(db: Db, c: NewBooking["customer"]): Promise<string> {
  const digits = (c.phone ?? "").replace(/\D/g, "");
  const found = digits
    ? await db.query<{ id: string }>("select id from customers where phone_digits = $1", [digits])
    : await db.query<{ id: string }>("select id from customers where phone_digits is null and lower(name) = lower($1) limit 1", [c.name.trim()]);
  if (found.rows[0]) {
    await db.query(
      "update customers set name = $2, email = coalesce(nullif($3, ''), email), staying_at = coalesce(nullif($4, ''), staying_at) where id = $1",
      [found.rows[0].id, c.name.trim(), c.email ?? "", c.stayingAt ?? ""],
    );
    return found.rows[0].id;
  }
  const made = await db.query<{ id: string }>(
    "insert into customers (name, phone, email, staying_at) values ($1, nullif($2, ''), nullif($3, ''), nullif($4, '')) returning id",
    [c.name.trim(), c.phone ?? "", c.email ?? "", c.stayingAt ?? ""],
  );
  return made.rows[0].id;
}

/**
 * Create a booking. A summer party over four becomes one linked booking per
 * boat. Throws BookingConflict if the guide or house is already taken.
 */
export async function createBooking(db: Db, b: NewBooking): Promise<string[]> {
  return withTx(db, async () => {
    const customerId = await upsertCustomer(db, b.customer);
    const lake = b.lake ? await db.query<{ id: string }>("select id from lakes where name = $1", [b.lake]) : { rows: [] };
    const children = b.children ?? 0;
    const boats = b.season === "summer" ? Math.max(1, Math.ceil((b.adults + children) / (b.maxPerBoat ?? 4))) : 1;
    const parts = boats > 1 ? splitParty(b.adults, children, boats) : [{ adults: b.adults, children }];
    const group = boats > 1 ? (await db.query<{ id: string }>("select gen_random_uuid() as id")).rows[0].id : null;
    const ids: string[] = [];
    for (const [i, p] of parts.entries()) {
      // Only the first boat carries a requested or hand-placed guide; the rules fill the rest.
      const guide = i === 0 ? (b.requestedGuideId ?? b.placedGuideId ?? null) : null;
      const row = await db.query<{ id: string }>(
        `insert into bookings (season, customer_id, during, status, source, adults, children, child_ages, lake_id,
           staying_at, species, referral, notes, pontoon, overnight, requested_guide_id, guide_id, placed_by_hand,
           requested_house_id, house_id, group_id)
         values ($1, $2,
           tstzrange(($3 || ' ' || $4)::timestamp at time zone '${TZ}', (($3 || ' ' || $4)::timestamp + $5 * interval '1 hour') at time zone '${TZ}'),
           $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
         returning id`,
        [
          b.season, customerId, b.date, b.start, b.hours, b.status ?? "confirmed", b.source, p.adults, p.children,
          b.childAges ?? null, lake.rows[0]?.id ?? null, b.customer.stayingAt ?? null, b.species ?? null, b.referral ?? null,
          b.notes ?? null, b.pontoon ?? false, b.overnight ?? false, i === 0 ? (b.requestedGuideId ?? null) : null, guide,
          i === 0 && Boolean(b.placedGuideId) && !b.requestedGuideId, b.houseRequested ? (b.houseId ?? null) : null,
          b.houseId ?? null, group,
        ],
      );
      ids.push(row.rows[0].id);
    }
    return ids;
  });
}

interface WeekRow extends RuleBooking {
  id: string;
}

async function loadWeek(db: Db, dates: string[]): Promise<WeekRow[]> {
  const r = await db.query<{
    id: string; season: Season; status: WeekRow["status"]; day: string; start: string; adults: number; children: number;
    guide_id: string | null; requested_guide_id: string | null; placed_by_hand: boolean; created: string;
  }>(
    `select id, season, status, to_char(lower(during) at time zone '${TZ}', 'YYYY-MM-DD') as day,
            to_char(lower(during) at time zone '${TZ}', 'HH24:MI') as start, adults, children,
            guide_id, requested_guide_id, placed_by_hand, extract(epoch from created_at)::text as created
     from bookings
     where status in ('hold', 'confirmed')
       and (lower(during) at time zone '${TZ}')::date between $1::date and $2::date
     order by created_at, id`,
    [dates[0], dates[6]],
  );
  return r.rows.map((x) => ({
    id: x.id, season: x.season, status: x.status, date: x.day, start: x.start, adults: x.adults, children: x.children,
    guideId: x.guide_id, requestedGuideId: x.requested_guide_id, manual: x.placed_by_hand, createdAt: Number(x.created),
  }));
}

/**
 * Run the assignment rules for the Monday-to-Sunday week containing `date`.
 * Requested and hand-placed bookings stay put. Returns how many trips changed guide.
 */
export async function runRules(db: Db, date: string): Promise<number> {
  const dates = weekOf(date);
  return withTx(db, async () => {
    const before = await loadWeek(db, dates);
    const guides = (await db.query<{ id: string; active: boolean; autoAssign: boolean }>('select id, (active and works_summer) as active, auto_assign as "autoAssign" from guides order by rank')).rows;
    const blockouts = (
      await db.query<{ guide_id: string; day: string; half: Half }>(
        "select guide_id, to_char(day, 'YYYY-MM-DD') as day, half from blockouts where guide_id is not null and day between $1::date and $2::date",
        [dates[0], dates[6]],
      )
    ).rows.map((x): Blockout => ({ kind: "guide", resourceId: x.guide_id, date: x.day, half: x.half }));
    const after = assignGuides(before, guides, blockouts, dates);
    const changed = after.filter((b, i) => b.guideId !== before[i].guideId);
    // Clear first, then set, so two trips swapping guides never collide mid-update.
    for (const b of changed) await db.query("update bookings set guide_id = null, placed_by_hand = false where id = $1", [b.id]);
    for (const b of changed) if (b.guideId) await db.query("update bookings set guide_id = $2 where id = $1", [b.id, b.guideId]);
    return changed.length;
  });
}

/** Sunday noon: lock the week and run the rules. */
export async function lockWeek(db: Db, date: string): Promise<number> {
  const changed = await runRules(db, date);
  await db.query("insert into weeks (week_start, locked_at) values ($1, now()) on conflict (week_start) do update set locked_at = now(), sent_at = null", [weekOf(date)[0]]);
  return changed;
}

/**
 * Sunday 2 pm: mark each confirmed trip as told and queue one schedule
 * notification per guide who has trips. Sending the emails is a separate job.
 */
export async function sendWeek(db: Db, date: string): Promise<number> {
  const dates = weekOf(date);
  return withTx(db, async () => {
    const told = await db.query<{ guide_id: string }>(
      `update bookings set guide_told_at = now()
       where status = 'confirmed' and guide_id is not null
         and (lower(during) at time zone '${TZ}')::date between $1::date and $2::date
       returning guide_id`,
      [dates[0], dates[6]],
    );
    const guideIds = [...new Set(told.rows.map((r) => r.guide_id))];
    for (const g of guideIds) {
      await db.query("insert into notifications (guide_id, trigger, channel, status) values ($1, 'weekly_schedule', 'email', 'queued')", [g]);
    }
    await db.query("insert into weeks (week_start, locked_at, sent_at) values ($1, now(), now()) on conflict (week_start) do update set sent_at = now()", [dates[0]]);
    return guideIds.length;
  });
}

/**
 * How many more unrequested summer trips a half day can take. Only guides the
 * rules may assign count, and a trip on a hand-filled guide does not use a place.
 */
export async function openPlaces(db: Db, date: string, half: Half): Promise<number> {
  const r = await db.query<{ n: number }>(
    `select (
       (select count(*) from guides g where g.active and g.works_summer and g.auto_assign
          and not exists (select 1 from blockouts x where x.guide_id = g.id and x.day = $1::date and x.half = $2::half_day))
       -
       (select count(*) from bookings b where b.season = 'summer' and b.status in ('hold', 'confirmed')
          and (lower(b.during) at time zone '${TZ}')::date = $1::date
          and (extract(hour from lower(b.during) at time zone '${TZ}') < 12) = ($2 = 'AM')
          and (b.guide_id is null or exists (select 1 from guides g where g.id = b.guide_id and g.active and g.works_summer and g.auto_assign)))
     )::int as n`,
    [date, half],
  );
  return r.rows[0].n;
}
