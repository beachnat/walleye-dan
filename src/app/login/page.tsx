"use client";

import { useState } from "react";
import { reloadTo, signInConfigured, supabaseBrowser } from "@/lib/supabase-browser";

const field = "mt-1 w-full rounded border border-ink/25 px-3 py-2 text-base";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!signInConfigured()) return setError("Sign-in is not set up on this site yet.");
    setBusy(true);
    setError("");
    let error: { message: string } | null = null;
    try {
      ({ error } = await supabaseBrowser().auth.signInWithPassword({ email: email.trim(), password }));
    } catch (e) {
      error = { message: e instanceof Error ? e.message : "could not reach the sign-in service" };
    }
    setBusy(false);
    if (error) {
      // Say what actually went wrong; "wrong password" and "site misconfigured" need different fixes.
      const reason = /invalid login credentials/i.test(error.message)
        ? "That email and password did not match. Try again."
        : /not confirmed/i.test(error.message)
          ? "This login has not been confirmed yet. In Supabase, open Authentication, Users and confirm it."
          : `Sign-in could not be completed: ${error.message}`;
      return setError(reason);
    }
    reloadTo("/admin");
  }

  async function sendReset(e: React.FormEvent) {
    e.preventDefault();
    if (!signInConfigured()) return setError("Sign-in is not set up on this site yet.");
    setBusy(true);
    setError("");
    try {
      await supabaseBrowser().auth.resetPasswordForEmail(email.trim());
    } catch {
      /* the same message either way, so this page never reveals which emails have a login */
    }
    setBusy(false);
    setNotice("If that email has a login, a link to set a new password is on its way. It can take a minute or two.");
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-sm place-items-center p-4">
      <form onSubmit={forgot ? sendReset : signIn} className="w-full rounded-lg border border-ink/20 bg-sheet p-6 shadow-sm">
        <p className="text-xs font-semibold tracking-[0.2em] text-rule-red uppercase">Walleyedan&apos;s Guide Service</p>
        <h1 className="mt-1 font-serif text-2xl font-semibold">{forgot ? "Reset your password" : "Sign in to the schedule"}</h1>
        {forgot && <p className="mt-2 text-sm text-pencil">Enter your email and we&apos;ll send a link to choose a new password.</p>}
        <label className="mt-5 block text-sm font-semibold">Email
          <input type="email" autoComplete="username" required className={field} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {!forgot && (
          <label className="mt-3 block text-sm font-semibold">Password
            <input type="password" autoComplete="current-password" required className={field} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {error && <p role="alert" className="mt-3 rounded bg-rule-red/10 px-3 py-2 text-sm text-rule-red">{error}</p>}
        {notice && <p role="status" className="mt-3 rounded bg-lake px-3 py-2 text-sm">{notice}</p>}
        <button type="submit" disabled={busy} className="mt-5 w-full rounded bg-rule-blue px-4 py-2.5 font-semibold text-white disabled:opacity-60">
          {busy ? "One moment…" : forgot ? "Email me a reset link" : "Sign in"}
        </button>
        <button type="button" className="mt-3 w-full text-center text-sm text-rule-blue underline" onClick={() => { setForgot(!forgot); setError(""); setNotice(""); }}>
          {forgot ? "Back to sign in" : "Forgot password?"}
        </button>
      </form>
    </main>
  );
}
