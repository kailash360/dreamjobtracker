import { signInAdminWithPassword } from "@/actions/auth";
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
        <h1 className="hero-title">Never Miss Openings At Your Dream Companies</h1>
        <p className="muted">No clutter. Just fast and focused opportunity tracking.</p>
        {params.error ? <p className="badge badge-red">{params.error}</p> : null}
        {params.success ? <p className="badge badge-green">{params.success}</p> : null}

        {isAdminLogin ? (
          <form action={signInAdminWithPassword} className="form-grid mt-16">
            <p className="muted m-0">
              Admin login requires email and password.
            </p>
            <input className="input" name="email" type="email" required defaultValue={email} placeholder="admin email" />
            <input className="input" name="password" type="password" required placeholder="password" />
            <SubmitButton className="btn btn-primary w-full" pendingLabel="Signing in...">
              Sign in to Admin
            </SubmitButton>
          </form>
        ) : (
          <>
            <p className="muted mt-16">OAuth login is temporarily disabled. Please use email OTP to sign in.</p>
            <EmailOtpForm next={next} initialEmail={email} />
          </>
        )}
        <p className="muted mt-3">
          <Link href="/forgot-password">Forgot password?</Link> · <Link href="/signup">Create account</Link>
        </p>
      </section>
    </main>
  );
}
