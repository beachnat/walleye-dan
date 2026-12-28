import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { usingRealDatabase } from "./db.ts";

/**
 * Who may use the admin API.
 * - Local sample database: anyone (development only; there is no real data).
 * - Real database: a signed-in Supabase user whose email is listed in ADMIN_EMAILS.
 *   The session is checked with Supabase on every request, not just read from the cookie.
 * Returns a refusal to send back, or null when the caller is allowed.
 */
export async function refusal(): Promise<Response | null> {
  if (!usingRealDatabase()) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!url || !key || admins.length === 0) {
    return Response.json({ error: "Admin sign-in is not set up yet." }, { status: 503 });
  }

  const jar = await cookies();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const c of list) jar.set(c.name, c.value, c.options);
        } catch {
          // Cookies cannot always be written here; the browser client keeps the session fresh.
        }
      },
    },
  });
  const { data, error } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase();
  if (error || !email) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (!admins.includes(email)) return Response.json({ error: "This account does not have access to the schedule." }, { status: 403 });
  return null;
}
