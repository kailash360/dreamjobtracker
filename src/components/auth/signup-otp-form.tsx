"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { OtpInput } from "@/components/auth/otp-input";

export function SignupOtpForm() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function sendOtp() {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const checkResponse = await fetch(`/api/auth/email-exists?email=${encodeURIComponent(email.trim())}`);
      const checkPayload = (await checkResponse.json()) as {
        success?: boolean;
        exists?: boolean | null;
        checked?: boolean;
        error?: string;
      };
      if (!checkResponse.ok || !checkPayload.success) {
        setError(checkPayload.error ?? "Unable to verify email. Try again.");
        return;
      }
      if (checkPayload.checked && checkPayload.exists) {
        setError("Email is already registered. Please log in.");
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: true,
          data: {
            full_name: fullName.trim(),
          },
        },
      });
      if (otpError) {
        setError(otpError.message);
        return;
      }
      setOtpSent(true);
      setMessage("OTP sent. Enter the code to verify your signup.");
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp() {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: otp.trim(),
        type: "email",
      });
      if (verifyError) {
        setError(verifyError.message);
        return;
      }

      await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
        }),
      });

      router.push("/complete-profile");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  function goBackToDetailsEntry() {
    setOtpSent(false);
    setOtp("");
    setMessage(null);
    setError(null);
  }

  return (
    <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
      <input
        className="input login-auth-input"
        type="text"
        name="fullName"
        placeholder="Full name"
        value={fullName}
        onChange={(event) => setFullName(event.target.value)}
        disabled={otpSent || loading}
      />
      <input
        className="input login-auth-input"
        type="email"
        name="email"
        placeholder="you@example.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        disabled={otpSent || loading}
      />
      {!otpSent ? (
        <button
          className="btn btn-track-untracked"
          type="button"
          onClick={sendOtp}
          disabled={loading || !email.trim()}
        >
          {loading ? <span className="spinner" aria-hidden /> : null}
          {loading ? "Sending..." : "Sign Up"}
        </button>
      ) : null}

      {otpSent ? (
        <>
          <p className="muted m-0 text-center" style={{ marginBottom: 8 }}>Enter OTP sent on the above email</p>
          <OtpInput value={otp} onChange={setOtp} length={6} disabled={loading} />
          <button
            className="btn btn-track-untracked"
            type="button"
            onClick={verifyOtp}
            disabled={loading || otp.trim().length < 6}
          >
            {loading ? <span className="spinner" aria-hidden /> : null}
            {loading ? "Verifying..." : "Submit"}
          </button>
          <button
            className="btn btn-secondary"
            type="button"
            onClick={goBackToDetailsEntry}
            disabled={loading}
          >
            Back
          </button>
        </>
      ) : null}

      {message ? <p className="badge badge-green">{message}</p> : null}
      {error ? <p className="badge badge-red">{error}</p> : null}
    </div>
  );
}
