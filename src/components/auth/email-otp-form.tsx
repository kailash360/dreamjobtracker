"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { OtpInput } from "@/components/auth/otp-input";

type EmailOtpFormProps = {
  next: string;
  initialEmail?: string;
};

export function EmailOtpForm({ next, initialEmail = "" }: EmailOtpFormProps) {
  const [email, setEmail] = useState(initialEmail);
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
      if (checkPayload.checked && !checkPayload.exists) {
        setError("Email not found. Please sign up first.");
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: false,
        },
      });

      if (otpError) {
        const isUnknownUser =
          otpError.message.toLowerCase().includes("signups not allowed for otp") ||
          otpError.message.toLowerCase().includes("user not found");
        setError(isUnknownUser ? "Email not found. Please sign up first." : otpError.message);
        return;
      }

      setOtpSent(true);
      setMessage("OTP sent to your email.");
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

      router.push(next);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  function goBackToEmailEntry() {
    setOtpSent(false);
    setOtp("");
    setMessage(null);
    setError(null);
  }

  return (
    <div style={{ marginTop: 12 }}>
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
          style={{ width: "100%", marginTop: 8 }}
          type="button"
          onClick={sendOtp}
          disabled={loading || !email.trim()}
        >
          {loading ? <span className="spinner" aria-hidden /> : null}
          {loading ? "Sending..." : "Verify"}
        </button>
      ) : null}

      {otpSent ? (
        <div style={{ marginTop: 12 }}>
          <p className="muted m-0 text-center" style={{ marginBottom: 8 }}>Enter OTP sent on your registered email</p>
          <OtpInput value={otp} onChange={setOtp} length={6} disabled={loading} />
          <button
            className="btn btn-track-untracked"
            style={{ width: "100%", marginTop: 8 }}
            type="button"
            onClick={verifyOtp}
            disabled={loading || otp.trim().length < 6}
          >
            {loading ? <span className="spinner" aria-hidden /> : null}
            {loading ? "Verifying..." : "Submit"}
          </button>
          <button
            className="btn btn-secondary"
            style={{ width: "100%", marginTop: 8 }}
            type="button"
            onClick={goBackToEmailEntry}
            disabled={loading}
          >
            Back
          </button>
        </div>
      ) : null}

      {message ? (
        <p className="badge badge-green" style={{ marginTop: 10 }}>
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="badge badge-red" style={{ marginTop: 10 }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
