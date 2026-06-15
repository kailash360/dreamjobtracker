import { signInWithEmail, signInWithGoogle } from "@/actions/auth";
import Link from "next/link";

type LoginPageProps = {
  searchParams: Promise<{
    next?: string;
    error?: string;
    success?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = params.next ?? "/dashboard";

  return (
    <main className="login-shell">
      <section className="card login-card">
        <p className="logo">DreamJobTracker</p>
        <h1 style={{ marginTop: 0, fontSize: 32 }}>Never Miss Openings At Your Dream Companies</h1>
        <p className="muted">No clutter. Just fast and focused opportunity tracking.</p>
        {params.error ? <p className="badge badge-red">{params.error}</p> : null}
        {params.success ? <p className="badge badge-green">{params.success}</p> : null}

        <form action={signInWithGoogle} style={{ marginTop: 16 }}>
          <input type="hidden" name="next" value={next} />
          <button className="btn btn-primary" style={{ width: "100%" }} type="submit">
            Continue with Google
          </button>
        </form>

        <form action={signInWithEmail} style={{ marginTop: 12 }}>
          <input className="input" type="email" name="email" placeholder="you@example.com" />
          <input type="hidden" name="next" value={next} />
          <button className="btn btn-secondary" style={{ width: "100%", marginTop: 8 }} type="submit">
            Continue with Email
          </button>
        </form>
        <p className="muted" style={{ marginTop: 10 }}>
          <Link href="/forgot-password">Forgot password?</Link> · <Link href="/signup">Create account</Link>
        </p>
      </section>
    </main>
  );
}
