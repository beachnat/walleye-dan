"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { reloadTo, signInConfigured, supabaseBrowser } from "@/lib/supabase-browser";

/**
 * Where the links in invitation and password-reset emails land. The link is
 * only used when the person presses the button: email programs that open
 * links automatically to scan them would otherwise use it up first.
 */
function Confirm() {
  const params = useSearchParams();
  const tokenHash = params.get("token_hash") ?? "";
  const type = params.get("type") === "invite" ? "invite" : "recovery";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function go() {
    if (!signInConfigured()) return setError("Sign-in is not set up on this site yet.");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.verifyOtp({ token_hash: tokenHash, type });
    setBusy(false);
    if (error) return setError("This link has expired or was already used. Ask for a new one from the sign-in page.");
    reloadTo("/login/set-password");
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-sm place-items-center p-4">
      <div className="w-full rounded-lg border border-ink/20 bg-sheet p-6 shadow-sm">
        <p className="text-xs font-semibold tracking-[0.2em] text-rule-red uppercase">Walleyedan&apos;s Guide Service</p>
        <h1 className="mt-1 font-serif text-2xl font-semibold">{type === "invite" ? "Welcome to the schedule" : "Reset your password"}</h1>
        <p className="mt-2 text-sm text-pencil">{type === "invite" ? "Press the button to choose your password and get started." : "Press the button to choose a new password."}</p>
        {error && <p role="alert" className="mt-3 rounded bg-rule-red/10 px-3 py-2 text-sm text-rule-red">{error}</p>}
        {tokenHash ? (
          <button type="button" disabled={busy} className="mt-5 w-full rounded bg-rule-blue px-4 py-2.5 font-semibold text-white disabled:opacity-60" onClick={go}>{busy ? "One moment…" : "Continue"}</button>
        ) : (
          <p role="alert" className="mt-3 rounded bg-rule-red/10 px-3 py-2 text-sm text-rule-red">This link is incomplete. Open it again from the email, or ask for a new one.</p>
        )}
        <a href="/login" className="mt-3 block text-center text-sm text-rule-blue underline">Go to sign in</a>
      </div>
    </main>
  );
}

export default function ConfirmPage() {
  return <Suspense fallback={null}><Confirm /></Suspense>;
}
