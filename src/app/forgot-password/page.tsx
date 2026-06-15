import { requestPasswordReset, updatePassword } from "@/actions/auth";
import { SubmitButton } from "@/components/ui/submit-button";

type ForgotPasswordProps = {
  searchParams: Promise<{
    error?: string;
    success?: string;
  }>;
};

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordProps) {
  const params = await searchParams;

  return (
    <main className="login-shell">
      <section className="card login-card">
        <p className="logo">DreamJobTracker</p>
        <h1 style={{ marginTop: 0, fontSize: 32 }}>Forgot Password</h1>
        <p className="muted">Request a reset link or update password if authenticated.</p>
        {params.error ? <p className="badge badge-red">{params.error}</p> : null}
        {params.success ? <p className="badge badge-green">{params.success}</p> : null}

        <form action={requestPasswordReset} style={{ display: "grid", gap: 8, marginTop: 12 }}>
          <input className="input" type="email" name="email" placeholder="you@example.com" required />
          <SubmitButton className="btn btn-primary" pendingLabel="Sending...">
            Send Reset Link
          </SubmitButton>
        </form>

        <form action={updatePassword} style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <input className="input" type="password" name="password" placeholder="New password (min 8 chars)" />
          <SubmitButton className="btn btn-secondary" pendingLabel="Updating...">
            Update Password
          </SubmitButton>
        </form>
      </section>
    </main>
  );
}
