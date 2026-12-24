import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

// Runs the real migrations against an in-memory Postgres.
const db = new PGlite({ extensions: { btree_gist } });
const ids: Record<string, string> = {};

before(async () => {
  await db.exec("create role authenticated; create role anon;");
  for (const f of ["0001_init.sql", "0002_access.sql"]) {
    await db.exec(readFileSync(new URL(`./migrations/${f}`, import.meta.url), "utf8"));
  }
  const one = async (sql: string) => (await db.query<{ id: string }>(sql)).rows[0].id;
  ids.dan = await one("insert into guides (name, rank) values ('Dan', 1) returning id");
  ids.dustin = await one("insert into guides (name, rank) values ('Dustin', 2) returning id");
  ids.castle = await one("insert into houses (name, capacity) values ('Our Castle', 6) returning id");
  ids.cust = await one("insert into customers (name, phone) values ('Ann Lee', '(218) 555-0101') returning id");
});

const trip = (guide: string | null, from: string, to: string, extra = "") =>
  db.query(
    `insert into bookings (season, customer_id, during, source, guide_id ${extra ? ", status" : ""})
     values ('summer', $1, tstzrange($2, $3), 'phone', $4 ${extra ? `, '${extra}'` : ""})`,
    [ids.cust, from, to, guide],
  );

test("a guide cannot be double booked", async () => {
  await trip(ids.dan, "2027-06-29 07:30-05", "2027-06-29 11:30-05");
  await assert.rejects(trip(ids.dan, "2027-06-29 08:00-05", "2027-06-29 11:00-05"), /no_guide_overlap/);
});

test("a hold also blocks the guide, a cancelled trip does not", async () => {
  await trip(ids.dustin, "2027-06-29 07:30-05", "2027-06-29 11:30-05", "hold");
  await assert.rejects(trip(ids.dustin, "2027-06-29 08:00-05", "2027-06-29 10:00-05"), /no_guide_overlap/);
  await trip(ids.dan, "2027-06-29 08:00-05", "2027-06-29 11:00-05", "cancelled");
});

test("back-to-back trips and trips with no guide yet are fine", async () => {
  await trip(ids.dan, "2027-06-29 11:30-05", "2027-06-29 15:30-05");
  await trip(null, "2027-06-29 07:30-05", "2027-06-29 11:30-05");
  await trip(null, "2027-06-29 07:30-05", "2027-06-29 11:30-05");
});

test("a fish house cannot be double booked, and a winter booking needs a house", async () => {
  const house = (h: string | null) =>
    db.query(
      "insert into bookings (season, customer_id, during, source, house_id) values ('winter', $1, tstzrange('2027-01-16 06:30-06', '2027-01-16 12:30-06'), 'phone', $2)",
      [ids.cust, h],
    );
  await house(ids.castle);
  await assert.rejects(house(ids.castle), /no_house_overlap/);
  await assert.rejects(house(null), /check/);
});

test("the same phone number in a different format is the same customer", async () => {
  await assert.rejects(db.query("insert into customers (name, phone) values ('Ann L', '218-555-0101')"), /customers_phone_unique/);
  await db.query("insert into customers (name) values ('No Phone One'), ('No Phone Two')");
});

test("two guides cannot share a rank, but ranks can be swapped in one step", async () => {
  await assert.rejects(db.query("insert into guides (name, rank) values ('Matt', 2)"), /guides_rank_unique/);
  await db.exec(`begin; update guides set rank = 2 where name = 'Dan'; update guides set rank = 1 where name = 'Dustin'; commit;
                 begin; update guides set rank = 1 where name = 'Dan'; update guides set rank = 2 where name = 'Dustin'; commit;`);
});

test("a week must start on a Monday", async () => {
  await db.query("insert into weeks (week_start) values ('2027-06-28')");
  await assert.rejects(db.query("insert into weeks (week_start) values ('2027-06-29')"), /check/);
});

test("row level security is on for every table", async () => {
  const r = await db.query<{ n: number }>("select count(*)::int as n from pg_tables where schemaname = 'public' and not rowsecurity");
  assert.equal(r.rows[0].n, 0);
});
