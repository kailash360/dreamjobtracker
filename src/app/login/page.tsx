import { signInAdminWithPassword, signInWithGoogle } from "@/actions/auth";
import Link from "next/link";
import { EmailOtpForm } from "@/components/auth/email-otp-form";
import { SubmitButton } from "@/components/ui/submit-button";

type LoginPageProps = {
  searchParams: Promise<{
    next?: string;
    email?: string;
    error?: string;
    success?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = params.next ?? "/dashboard";
  const email = params.email ?? "";
  const isAdminLogin = next.startsWith("/admin");

  return (
    <main className="login-shell">
      <section className="card login-card">
        <p className="logo">DreamJobTracker</p>
        <h1 style={{ marginTop: 0, fontSize: 32 }}>Never Miss Openings At Your Dream Companies</h1>
        <p className="muted">No clutter. Just fast and focused opportunity tracking.</p>
        {params.error ? <p className="badge badge-red">{params.error}</p> : null}
        {params.success ? <p className="badge badge-green">{params.success}</p> : null}

        {isAdminLogin ? (
          <form action={signInAdminWithPassword} style={{ display: "grid", gap: 8, marginTop: 16 }}>
            <p className="muted" style={{ margin: 0 }}>
              Admin login requires email and password.
            </p>
            <input className="input" name="email" type="email" required defaultValue={email} placeholder="admin email" />
            <input className="input" name="password" type="password" required placeholder="password" />
            <SubmitButton className="btn btn-primary" style={{ width: "100%" }} pendingLabel="Signing in...">
              Sign in to Admin
            </SubmitButton>
          </form>
        ) : (
          <>
            <form action={signInWithGoogle} style={{ marginTop: 16 }}>
              <input type="hidden" name="next" value={next} />
              <SubmitButton className="btn btn-primary" style={{ width: "100%" }} pendingLabel="Redirecting...">
                Continue with Google
              </SubmitButton>
            </form>

            <EmailOtpForm next={next} initialEmail={email} />
          </>
        )}
        <p className="muted" style={{ marginTop: 10 }}>
          <Link href="/forgot-password">Forgot password?</Link> · <Link href="/signup">Create account</Link>
        </p>
      </section>
    </main>
  );
}
