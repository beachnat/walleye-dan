import { usingRealDatabase } from "./db.ts";

/**
 * There is no sign-in yet. Until there is, the admin API refuses to serve a
 * real database unless ALLOW_OPEN_ADMIN=1 is set on purpose, so real customer
 * data cannot end up readable by anyone with the address.
 */
export function refusal(): Response | null {
  if (usingRealDatabase() && process.env.ALLOW_OPEN_ADMIN !== "1") {
    return Response.json({ error: "Admin sign-in is not set up yet." }, { status: 403 });
  }
  return null;
}
