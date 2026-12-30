import { BookingConflict } from "./repo.ts";

/**
 * Turn a server failure into an answer the screen can show. Database errors
 * are described by kind, never by echoing the connection string.
 */
export function failure(e: unknown): Response {
  if (e instanceof BookingConflict) return Response.json({ error: e.message }, { status: 409 });
  console.error(e);
  // A failed connection can arrive as a bundle of errors (one per address tried) with no message of its own.
  const err = e as { code?: string; message?: string; errors?: { code?: string; message?: string }[] };
  const inner = err.errors ?? [];
  const code = String(err.code ?? inner.find((x) => x.code)?.code ?? "");
  const msg = [err.message, ...inner.map((x) => x.message)].filter(Boolean).join("; ");
  let reason = "an unexpected server error";
  if (code === "28P01" || /password authentication failed/i.test(msg)) reason = "the database password in DATABASE_URL was rejected";
  else if (/tenant or user not found/i.test(msg)) reason = "the user or project part of DATABASE_URL is wrong (copy the Transaction pooler string again)";
  else if (code === "ENOTFOUND" || /getaddrinfo/i.test(msg)) reason = "the database host in DATABASE_URL could not be found";
  else if (code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "ENETUNREACH" || code === "EHOSTUNREACH" || /timeout|ECONNREFUSED|ENETUNREACH/i.test(msg)) reason = "the database did not answer (check the host and port in DATABASE_URL)";
  else if (/invalid url|invalid connection string|must be a string/i.test(msg)) reason = "DATABASE_URL is not a valid connection string (check for leftover brackets or special characters in the password)";
  else if (/ssl/i.test(msg)) reason = "the database requires a secure connection that is not configured";
  else if (code === "42P01" || /relation .* does not exist/i.test(msg)) reason = "the database tables are missing (run the migration files)";
  else if (code === "42703" || /column .* does not exist/i.test(msg)) reason = "the database tables are out of date (a migration needs to be rerun)";
  else if (/cannot find module|is not a function/i.test(msg)) reason = "a server component failed to load";
  return Response.json({ error: `The schedule could not be reached: ${reason}.`, code: code || undefined }, { status: 500 });
}
