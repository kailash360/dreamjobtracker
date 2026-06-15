import { requestPasswordReset, updatePassword } from "@/actions/auth";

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
          <button className="btn btn-primary" type="submit">
            Send Reset Link
          </button>
        </form>

        <form action={updatePassword} style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <input className="input" type="password" name="password" placeholder="New password (min 8 chars)" />
          <button className="btn btn-secondary" type="submit">
            Update Password
          </button>
        </form>
      </section>
    </main>
  );
}
