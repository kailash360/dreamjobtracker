import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { getMatchingMetrics } from "@/lib/db/repositories/admin-repo";
import { redirect } from "next/navigation";

export default async function MatchingAdminPage() {
  const { isAdmin } = await getAuthContext();
  if (!isAdmin) {
    redirect("/login?next=/admin/matching&error=Admin access requires email and password login.");
  }

  const metrics = await getMatchingMetrics();

  return (
    <>
      <PageHeader title="Matching Metrics" subtitle="Monitor matching throughput, quality, and notification outcomes." />
      <section className="admin-stats-grid">
        <article className="card admin-card admin-metric-card">
          <p className="muted">Total Matches</p>
          <h3>{metrics.totalMatches}</h3>
        </article>
        <article className="card admin-card admin-metric-card">
          <p className="muted">Average Match Score</p>
          <h3>{metrics.averageMatchScore}</h3>
        </article>
        <article className="card admin-card admin-metric-card">
          <p className="muted">Matches Today</p>
          <h3>{metrics.matchesToday}</h3>
        </article>
        <article className="card admin-card admin-metric-card">
          <p className="muted">Notifications Sent</p>
          <h3>{metrics.notificationsSent}</h3>
        </article>
      </section>
      <section className="card mt-16 admin-section-card">
        <p className="muted">Failed Matches</p>
        <h3>{metrics.failedMatches}</h3>
      </section>
    </>
  );
}
