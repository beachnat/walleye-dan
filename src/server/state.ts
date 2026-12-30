/**
 * Reads and writes that back the admin screens. loadState returns the same
 * `Data` shape the prototype kept in the browser, so the screens did not have
 * to change when the storage moved to the database.
 */
import type { Blockout, Booking, Data, Guide, Half, House } from "../lib/types.ts";
import { cleanSettings, DEFAULT_SETTINGS, type Settings } from "../lib/settings.ts";
import { withTx, upsertCustomer, TZ, type Db } from "./repo.ts";

const GUIDES_CHOICE = "Guide's choice";
const isUuid = (s: string | null | undefined): s is string => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** Shelley's settings, or the defaults until she saves her own. A missing table (migration not yet run) also means defaults. */
export async function loadSettings(db: Db): Promise<Settings> {
  try {
    const r = await db.query<{ value: unknown }>("select value from settings where key = 'main'");
    return r.rows[0] ? cleanSettings(r.rows[0].value) : DEFAULT_SETTINGS;
  } catch (e) {
    if (/relation .*settings.* does not exist/i.test(String((e as Error).message))) return DEFAULT_SETTINGS;
    throw e;
  }
}

export async function saveSettings(db: Db, settings: unknown): Promise<void> {
  await db.query(
    "insert into settings (key, value) values ('main', $1::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()",
    [JSON.stringify(cleanSettings(settings))],
  );
}

export async function loadState(db: Db): Promise<Data> {
  const settings = await loadSettings(db);
  const guides = await db.query<Guide>('select id, name, active, requestable_online as requestable, auto_assign as "autoAssign" from guides order by rank');
  const houses = await db.query<House>(
    "select h.id, h.name, h.kind, h.capacity, coalesce(l.name, '') as lake, coalesce(h.location, '') as location, h.active from houses h left join lakes l on l.id = h.lake_id order by h.name",
  );
  const lakes = await db.query<{ name: string }>("select name from lakes order by name");
  const blockouts = await db.query<{ guide_id: string | null; house_id: string | null; day: string; half: Half }>(
    "select guide_id, house_id, to_char(day, 'YYYY-MM-DD') as day, half from blockouts",
  );
  const weeks = await db.query<{ week_start: string; locked: string | null; sent: string | null }>(
    "select to_char(week_start, 'YYYY-MM-DD') as week_start, extract(epoch from locked_at)::text as locked, extract(epoch from sent_at)::text as sent from weeks",
  );
  const bookings = await db.query<Record<string, never>>(
    `select b.id, b.season, to_char(lower(b.during) at time zone '${TZ}', 'YYYY-MM-DD') as date,
            to_char(lower(b.during) at time zone '${TZ}', 'HH24:MI') as start,
            (extract(epoch from upper(b.during) - lower(b.during)) / 3600)::float as hours,
            case when b.status = 'completed' then 'confirmed' else b.status::text end as status, b.source,
            (extract(epoch from b.created_at) * 1000)::float as "createdAt",
            c.name as "customerName", coalesce(c.phone, '') as phone, coalesce(c.email, '') as email,
            b.adults, b.children, coalesce(b.child_ages, '') as "childAges", b.fishing,
            coalesce(b.staying_at, '') as "stayingAt", coalesce(b.species, '') as species, coalesce(b.referral, '') as referral,
            coalesce(b.notes, '') as notes, coalesce(l.name, '${GUIDES_CHOICE.replace("'", "''")}') as lake,
            b.requested_guide_id as "requestedGuideId", b.guide_id as "guideId", b.placed_by_hand as manual, b.pontoon,
            b.requested_house_id as "requestedHouseId", b.house_id as "houseId", b.overnight, b.group_id as "groupId",
            (b.guide_told_at is not null) as "guideTold", b.paid
     from bookings b join customers c on c.id = b.customer_id left join lakes l on l.id = b.lake_id
     order by lower(b.during), b.created_at`,
  );
  return {
    settings,
    guides: guides.rows,
    houses: houses.rows,
    lakes: [GUIDES_CHOICE, ...lakes.rows.map((l) => l.name)],
    blockouts: blockouts.rows.map((x): Blockout => ({ kind: x.guide_id ? "guide" : "house", resourceId: (x.guide_id ?? x.house_id)!, date: x.day, half: x.half })),
    bookings: bookings.rows as unknown as Booking[],
    weeks: Object.fromEntries(weeks.rows.map((w) => [w.week_start, { lockedAt: w.locked ? Number(w.locked) * 1000 : null, sentAt: w.sent ? Number(w.sent) * 1000 : null }])),
  };
}

/**
 * Create or update bookings exactly as the admin form sends them. A booking
 * whose id is not yet a database id is new. Bookings sharing a client-side
 * group id (one party, several boats) get one shared group in the database.
 */
export async function saveBookings(db: Db, list: Booking[]): Promise<void> {
  await withTx(db, async () => {
    const groups = new Map<string, string>();
    for (const b of list) {
      const customerId = await upsertCustomer(db, { name: b.customerName, phone: b.phone, email: b.email, stayingAt: b.stayingAt });
      const lake = await db.query<{ id: string }>("select id from lakes where name = $1", [b.lake]);
      let groupId: string | null = null;
      if (b.groupId) {
        if (isUuid(b.groupId)) groupId = b.groupId;
        else {
          if (!groups.has(b.groupId)) groups.set(b.groupId, (await db.query<{ id: string }>("select gen_random_uuid() as id")).rows[0].id);
          groupId = groups.get(b.groupId)!;
        }
      }
      const values = [
        b.season, customerId, b.date, b.start, b.hours, b.status, b.source, b.adults, b.children, b.childAges || null, b.fishing,
        lake.rows[0]?.id ?? null, b.stayingAt || null, b.species || null, b.referral || null, b.notes || null, b.pontoon, b.overnight,
        b.requestedGuideId, b.guideId, b.manual, b.requestedHouseId, b.houseId, groupId, b.guideTold, b.paid,
      ];
      const during = `tstzrange(($3 || ' ' || $4)::timestamp at time zone '${TZ}', (($3 || ' ' || $4)::timestamp + $5 * interval '1 hour') at time zone '${TZ}')`;
      if (isUuid(b.id)) {
        await db.query(
          `update bookings set season = $1, customer_id = $2, during = ${during}, status = $6, source = $7, adults = $8, children = $9,
             child_ages = $10, fishing = $11, lake_id = $12, staying_at = $13, species = $14, referral = $15, notes = $16, pontoon = $17,
             overnight = $18, requested_guide_id = $19, guide_id = $20, placed_by_hand = $21, requested_house_id = $22, house_id = $23,
             group_id = $24, guide_told_at = case when $25 then coalesce(guide_told_at, now()) else null end, paid = $26
           where id = $27`,
          [...values, b.id],
        );
      } else {
        await db.query(
          `insert into bookings (season, customer_id, during, status, source, adults, children, child_ages, fishing, lake_id, staying_at,
             species, referral, notes, pontoon, overnight, requested_guide_id, guide_id, placed_by_hand, requested_house_id, house_id,
             group_id, guide_told_at, paid)
           values ($1, $2, ${during}, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24,
             case when $25 then now() else null end, $26)`,
          values,
        );
      }
    }
  });
}

export async function removeBooking(db: Db, id: string): Promise<void> {
  if (isUuid(id)) await db.query("delete from bookings where id = $1", [id]);
}

export async function toggleBlockout(db: Db, kind: Blockout["kind"], resourceId: string, date: string, half: Half): Promise<void> {
  const col = kind === "guide" ? "guide_id" : "house_id";
  const gone = await db.query(`delete from blockouts where ${col} = $1 and day = $2::date and half = $3::half_day returning id`, [resourceId, date, half]);
  if (gone.rows.length === 0) await db.query(`insert into blockouts (${col}, day, half) values ($1, $2::date, $3::half_day)`, [resourceId, date, half]);
}

export async function reopenWeek(db: Db, weekStart: string): Promise<void> {
  await db.query("delete from weeks where week_start = $1::date", [weekStart]);
}

/** Replace the guide list: order in the array is the rank. A removed guide with trips on record is made inactive instead. */
export async function setGuides(db: Db, guides: Guide[]): Promise<void> {
  await withTx(db, async () => {
    const keep = guides.filter((g) => isUuid(g.id)).map((g) => g.id);
    const gone = await db.query<{ id: string; used: boolean }>(
      "select id, exists (select 1 from bookings b where b.guide_id = g.id or b.requested_guide_id = g.id) as used from guides g where not (id = any($1::uuid[]))",
      [keep],
    );
    // Park every rank out of the way first so reordering never trips the unique rank rule.
    await db.query("update guides set rank = rank + 100000");
    for (const g of gone.rows) {
      if (g.used) await db.query("update guides set active = false where id = $1", [g.id]);
      else await db.query("delete from guides where id = $1", [g.id]);
    }
    for (const [i, g] of guides.entries()) {
      if (isUuid(g.id)) await db.query("update guides set name = $2, active = $3, rank = $4, requestable_online = $5, auto_assign = $6 where id = $1", [g.id, g.name, g.active, i + 1, g.requestable, g.autoAssign]);
      else await db.query("insert into guides (name, active, rank, requestable_online, auto_assign) values ($1, $2, $3, $4, $5)", [g.name, g.active, i + 1, g.requestable, g.autoAssign]);
    }
    // Inactive leftovers keep a rank after everyone on the list.
    await db.query("update guides set rank = sub.r from (select id, $1 + row_number() over (order by rank) as r from guides where rank > 100000) sub where guides.id = sub.id", [guides.length]);
  });
}

export async function setHouses(db: Db, houses: House[]): Promise<void> {
  await withTx(db, async () => {
    const keep = houses.filter((h) => isUuid(h.id)).map((h) => h.id);
    const gone = await db.query<{ id: string; used: boolean }>(
      "select id, exists (select 1 from bookings b where b.house_id = h.id or b.requested_house_id = h.id) as used from houses h where not (id = any($1::uuid[]))",
      [keep],
    );
    for (const h of gone.rows) {
      if (h.used) await db.query("update houses set active = false where id = $1", [h.id]);
      else await db.query("delete from houses where id = $1", [h.id]);
    }
    for (const h of houses) {
      const lake = await db.query<{ id: string }>("select id from lakes where name = $1", [h.lake]);
      const v = [h.name, h.kind, h.capacity, lake.rows[0]?.id ?? null, h.location || null, h.active];
      if (isUuid(h.id)) await db.query("update houses set name = $1, kind = $2, capacity = $3, lake_id = $4, location = $5, active = $6 where id = $7", [...v, h.id]);
      else await db.query("insert into houses (name, kind, capacity, lake_id, location, active) values ($1, $2, $3, $4, $5, $6)", v);
    }
  });
}
