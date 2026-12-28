import { createBrowserClient } from "@supabase/ssr";

/** Supabase client for the browser. Only used for signing in and out; all data goes through our own server. */
export function supabaseBrowser() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}

export const signInConfigured = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

/**
 * Go to a page with a full reload. After signing in or out the whole app must
 * start over so no schedule data from the previous session stays on screen.
 */
export function reloadTo(path: string): void {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(path);
}
