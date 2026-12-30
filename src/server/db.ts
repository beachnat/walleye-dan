import { readFileSync } from "node:fs";
import path from "node:path";
import type { Db } from "./repo.ts";

/**
 * Where the data lives:
 * - DATABASE_URL set: the real Postgres (Supabase). One connection per request.
 * - not set: a throwaway Postgres inside this process, filled with sample data,
 *   so the app can be developed and tested with no account anywhere.
 */
const g = globalThis as unknown as { __wdLocal?: Promise<Db>; __wdPool?: import("pg").Pool; __wdQueue?: Promise<unknown> };

async function localDb(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { btree_gist } = await import("@electric-sql/pglite/contrib/btree_gist");
  const db = new PGlite({ extensions: { btree_gist } });
  await db.exec("create role authenticated; create role anon;");
  for (const f of ["0001_init.sql", "0002_access.sql", "0003_settings.sql"]) {
    await db.exec(readFileSync(path.join(process.cwd(), "supabase", "migrations", f), "utf8"));
  }
  const { seedDatabase } = await import("./seed.ts");
  await seedDatabase(db as unknown as Db);
  return db as unknown as Db;
}

export const usingRealDatabase = () => Boolean(process.env.DATABASE_URL);

/** Run `fn` with a database connection. Calls are queued in local mode, since it has a single connection. */
export async function withDb<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  if (usingRealDatabase()) {
    const { Pool } = await import("pg");
    g.__wdPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
    const client = await g.__wdPool.connect();
    try {
      return await fn(client as unknown as Db);
    } finally {
      client.release();
    }
  }
  g.__wdLocal ??= localDb();
  const db = await g.__wdLocal;
  const run = (g.__wdQueue ?? Promise.resolve()).then(() => fn(db));
  g.__wdQueue = run.catch(() => undefined);
  return run;
}

export function resetLocal(): void {
  g.__wdLocal = undefined;
}
