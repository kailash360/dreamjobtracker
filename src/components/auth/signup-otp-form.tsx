"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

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

  return (
    <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
      <input
        className="input"
        type="text"
        name="fullName"
        placeholder="Full name"
        value={fullName}
        onChange={(event) => setFullName(event.target.value)}
        disabled={otpSent || loading}
      />
      <input
        className="input"
        type="email"
        name="email"
        placeholder="you@example.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        disabled={otpSent || loading}
      />
      <button
        className="btn btn-primary"
        type="button"
        onClick={sendOtp}
        disabled={otpSent || loading || !email.trim()}
      >
        {loading ? <span className="spinner" aria-hidden /> : null}
        {loading ? "Sending..." : "Sign Up"}
      </button>

      {otpSent ? (
        <>
          <input
            className="input"
            type="text"
            name="otp"
            placeholder="Enter 8-digit OTP"
            maxLength={8}
            value={otp}
            onChange={(event) => setOtp(event.target.value)}
          />
          <button
            className="btn btn-secondary"
            type="button"
            onClick={verifyOtp}
            disabled={loading || otp.trim().length < 8}
          >
            {loading ? <span className="spinner" aria-hidden /> : null}
            {loading ? "Verifying..." : "Submit"}
          </button>
        </>
      ) : null}

      {message ? <p className="badge badge-green">{message}</p> : null}
      {error ? <p className="badge badge-red">{error}</p> : null}
    </div>
  );
}
