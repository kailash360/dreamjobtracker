import Link from "next/link";

export default function HomePage() {
  return (
    <main className="login-shell">
      <section className="card login-card">
        <h1 style={{ margin: 0, fontSize: 48 }}>DreamJobTracker</h1>
        <p className="muted">Track opportunities at dream companies before everyone else.</p>
        <Link className="btn btn-primary" href="/login">
          Get Started
        </Link>
      </section>
    </main>
  );
}
