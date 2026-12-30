"use client";

import { useState } from "react";
import { reloadTo, signInConfigured, supabaseBrowser } from "@/lib/supabase-browser";

const field = "mt-1 w-full rounded border border-ink/25 px-3 py-2 text-base";

/** Reached from an invitation or reset link, already signed in by that link. */
export default function SetPassword() {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!signInConfigured()) return setError("Sign-in is not set up on this site yet.");
    if (password.length < 10) return setError("Use at least 10 characters.");
    if (password !== again) return setError("The two passwords do not match.");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    setBusy(false);
    if (error) {
      return setError(/session/i.test(error.message) ? "This page was opened without a valid link. Ask for a new one from the sign-in page." : `The password could not be saved: ${error.message}`);
    }
    reloadTo("/admin");
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-sm place-items-center p-4">
      <form onSubmit={save} className="w-full rounded-lg border border-ink/20 bg-sheet p-6 shadow-sm">
        <p className="text-xs font-semibold tracking-[0.2em] text-rule-red uppercase">Walleyedan&apos;s Guide Service</p>
        <h1 className="mt-1 font-serif text-2xl font-semibold">Choose your password</h1>
        <label className="mt-5 block text-sm font-semibold">New password
          <input type="password" autoComplete="new-password" required className={field} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="mt-3 block text-sm font-semibold">Type it again
          <input type="password" autoComplete="new-password" required className={field} value={again} onChange={(e) => setAgain(e.target.value)} />
        </label>
        <p className="mt-2 text-xs text-pencil">At least 10 characters.</p>
        {error && <p role="alert" className="mt-3 rounded bg-rule-red/10 px-3 py-2 text-sm text-rule-red">{error}</p>}
        <button type="submit" disabled={busy} className="mt-5 w-full rounded bg-rule-blue px-4 py-2.5 font-semibold text-white disabled:opacity-60">{busy ? "Saving…" : "Save and open the schedule"}</button>
      </form>
    </main>
  );
}
