import Link from "next/link";
import { redirect } from "next/navigation";

type HomePageProps = {
  searchParams: Promise<{
    code?: string;
    token_hash?: string;
    type?: string;
  }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  if (params.code || params.token_hash) {
    const qp = new URLSearchParams();
    if (params.code) qp.set("code", params.code);
    if (params.token_hash) qp.set("token_hash", params.token_hash);
    if (params.type) qp.set("type", params.type);
    redirect(`/forgot-password?${qp.toString()}`);
  }

  return (
    <main className="login-shell">
      <section className="card login-card">
        <h1 className="hero-title" style={{ margin: 0 }}>DreamJobTracker</h1>
        <p className="muted">Track opportunities at dream companies before everyone else.</p>
        <Link className="btn btn-primary" href="/login">
          Get Started
        </Link>
      </section>
    </main>
  );
}
