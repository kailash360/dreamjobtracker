import Link from "next/link";
import { signUpWithEmail } from "@/actions/auth";

type SignupPageProps = {
  searchParams: Promise<{
    error?: string;
    success?: string;
  }>;
};

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const params = await searchParams;

  return (
    <main className="login-shell">
      <section className="card login-card">
        <p className="logo">DreamJobTracker</p>
        <h1 style={{ marginTop: 0, fontSize: 32 }}>Create your account</h1>
        <p className="muted">Start tracking opportunities, not searching blindly.</p>
        {params.error ? <p className="badge badge-red">{params.error}</p> : null}
        {params.success ? <p className="badge badge-green">{params.success}</p> : null}

        <form action={signUpWithEmail} style={{ display: "grid", gap: 8, marginTop: 12 }}>
          <input className="input" type="text" name="fullName" placeholder="Full name" />
          <input className="input" type="email" name="email" placeholder="you@example.com" required />
          <input type="hidden" name="next" value="/complete-profile" />
          <button className="btn btn-primary" type="submit">
            Continue with Email
          </button>
        </form>
        <p className="muted" style={{ marginTop: 10 }}>
          Already have an account? <Link href="/login">Log in</Link>
        </p>
      </section>
    </main>
  );
}
