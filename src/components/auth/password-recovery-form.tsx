"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function PasswordRecoveryForm() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isRecoveryReady, setIsRecoveryReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function initializeRecoverySession() {
      const supabase = createSupabaseBrowserClient();
      const url = new URL(window.location.href);
      const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
      const hashParams = new URLSearchParams(hash);
      const queryType = url.searchParams.get("type");
      const queryTokenHash = url.searchParams.get("token_hash");
      const queryCode = url.searchParams.get("code");

      const hashAccessToken = hashParams.get("access_token");
      const hashRefreshToken = hashParams.get("refresh_token");
      const hashType = hashParams.get("type");

      const setReady = (value: boolean, nextMessage?: string) => {
        if (!mounted) return;
        setIsRecoveryReady(value);
        if (nextMessage) setMessage(nextMessage);
      };

      try {
        if (hashAccessToken && hashRefreshToken && hashType === "recovery") {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: hashAccessToken,
            refresh_token: hashRefreshToken,
          });
          if (sessionError) throw sessionError;

          url.hash = "";
          window.history.replaceState({}, "", `${url.pathname}${url.search}`);
          setReady(true, "Recovery session verified. Set your new password below.");
          return;
        }

        if (queryTokenHash && queryType === "recovery") {
          const { error: verifyError } = await supabase.auth.verifyOtp({
            token_hash: queryTokenHash,
            type: "recovery",
          });
          if (verifyError) throw verifyError;

          url.searchParams.delete("token_hash");
          url.searchParams.delete("type");
          window.history.replaceState({}, "", `${url.pathname}${url.search}`);
          setReady(true, "Recovery session verified. Set your new password below.");
          return;
        }

        if (queryCode) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(queryCode);
          if (exchangeError) throw exchangeError;
          url.searchParams.delete("code");
          window.history.replaceState({}, "", `${url.pathname}${url.search}`);
          setReady(true, "Recovery session verified. Set your new password below.");
          return;
        }

        const { data } = await supabase.auth.getSession();
        setReady(Boolean(data.session));
      } catch (sessionError) {
        if (!mounted) return;
        setError(sessionError instanceof Error ? sessionError.message : "Unable to validate reset link.");
      }
    }

    initializeRecoverySession();

    return () => {
      mounted = false;
    };
  }, []);

  async function updatePassword() {
    setError(null);
    setMessage(null);

    if (!isRecoveryReady) {
      setError("Open the password reset link from your email first.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }
      window.location.href = "/login?success=Password%20updated";
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
      <input
        className="input"
        type="password"
        placeholder="New password (min 8 chars)"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <input
        className="input"
        type="password"
        placeholder="Confirm new password"
        value={confirmPassword}
        onChange={(event) => setConfirmPassword(event.target.value)}
      />
      <button className="btn btn-secondary" type="button" onClick={updatePassword} disabled={isLoading}>
        {isLoading ? <span className="spinner" aria-hidden /> : null}
        {isLoading ? "Updating..." : "Update Password"}
      </button>
      {!isRecoveryReady ? (
        <p className="muted" style={{ margin: 0 }}>
          Open the reset link sent to your email, then return to this page to set a new password.
        </p>
      ) : null}
      {message ? <p className="badge badge-green">{message}</p> : null}
      {error ? <p className="badge badge-red">{error}</p> : null}
    </div>
  );
}
