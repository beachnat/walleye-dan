import { seedData } from "../lib/seed.ts";
import type { Db } from "./repo.ts";
import { saveBookings } from "./state.ts";

/** Fill an empty database with the prototype's sample data. Used for local development only. */
export async function seedDatabase(db: Db): Promise<void> {
  const seed = seedData();
  const guideIds = new Map<string, string>();
  const houseIds = new Map<string, string>();
  for (const name of seed.lakes.slice(1)) await db.query("insert into lakes (name) values ($1)", [name]);
  for (const [i, g] of seed.guides.entries()) {
    guideIds.set(g.id, (await db.query<{ id: string }>("insert into guides (name, rank, active, requestable_online, auto_assign) values ($1, $2, $3, $4, $5) returning id", [g.name, i + 1, g.active, g.requestable, g.autoAssign])).rows[0].id);
  }
  for (const h of seed.houses) {
    houseIds.set(h.id, (await db.query<{ id: string }>(
      "insert into houses (name, kind, capacity, lake_id, active) values ($1, $2, $3, (select id from lakes where name = $4), $5) returning id",
      [h.name, h.kind, h.capacity, h.lake, h.active],
    )).rows[0].id);
  }
  for (const x of seed.blockouts) {
    await db.query("insert into blockouts (guide_id, day, half) values ($1, $2::date, $3::half_day)", [guideIds.get(x.resourceId), x.date, x.half]);
  }
  const g = (id: string | null) => (id ? (guideIds.get(id) ?? null) : null);
  const h = (id: string | null) => (id ? (houseIds.get(id) ?? null) : null);
  await saveBookings(db, seed.bookings.map((b) => ({ ...b, guideId: g(b.guideId), requestedGuideId: g(b.requestedGuideId), houseId: h(b.houseId), requestedHouseId: h(b.requestedHouseId) })));
}
