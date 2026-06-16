import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { getTrackedCompanies } from "@/lib/db/repositories/company-repo";
import { listUserMatches } from "@/lib/db/repositories/job-repo";
import { getUserNotifications } from "@/lib/notifications/service";
import { getDbClient } from "@/lib/db/client";
import { formatDateTime12Hour } from "@/lib/date-time-format";

function formatLocalDateTime(value: string) {
  return formatDateTime12Hour(value, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function DashboardPage() {
  const { user } = await getAuthContext();
  const trackedCompanies = user ? await getTrackedCompanies(user.id) : [];
  const matches = user ? await listUserMatches(user.id) : [];
  const notifications = user ? await getUserNotifications(user.id) : [];
  const companyIds = [
    ...new Set(
      matches
        .map((match) => (match as { jobs?: { company_id?: string | null } }).jobs?.company_id)
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  let companyNameById = new Map<string, string>();
  if (companyIds.length > 0) {
    const db = getDbClient();
    if (db) {
      const { data: companies } = await db.from("companies").select("id,name").in("id", companyIds);
      companyNameById = new Map((companies ?? []).map((company) => [company.id as string, company.name as string]));
    }
  }
  const avgScore =
    matches.length > 0
      ? Math.round(
          matches.reduce((total, row) => total + Number(("score" in row ? row.score : 0)), 0) / matches.length,
        )
      : 0;

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Primary landing page for tracked opportunities and recent matches." />
      <section className="grid grid-4">
        <article className="card">
          <p className="muted">Tracked Companies</p>
          <h3>{trackedCompanies.length}</h3>
        </article>
        <article className="card">
          <p className="muted">Jobs Found This Week</p>
          <h3>{matches.length}</h3>
        </article>
        <article className="card">
          <p className="muted">Notifications Sent</p>
          <h3>{notifications.length}</h3>
        </article>
        <article className="card">
          <p className="muted">Average Match Score</p>
          <h3>{avgScore}%</h3>
        </article>
      </section>

      <section className="card mt-16">
        <h3>Recent Matches</h3>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Role</th>
                <th>Location</th>
                <th>Match Score</th>
                <th>Posted Time</th>
                <th>Apply</th>
              </tr>
            </thead>
            <tbody>
              {matches.length === 0 ? (
                <tr>
                  <td colSpan={6}>No matching jobs yet.</td>
                </tr>
              ) : (
                matches.slice(0, 5).map((match) => (
                  <tr key={match.id}>
                    <td>
                      {(() => {
                        const companyId = (match as { jobs?: { company_id?: string | null } }).jobs?.company_id ?? null;
                        if (!companyId) return "Tracked company";
                        return companyNameById.get(companyId) ?? "Tracked company";
                      })()}
                    </td>
                    <td>{(match as { jobs?: { title?: string } }).jobs?.title ?? "Role"}</td>
                    <td>{(match as { jobs?: { location?: string } }).jobs?.location ?? "Unknown"}</td>
                    <td>
                      <span className={`badge ${match.score >= 80 ? "badge-green" : match.score >= 60 ? "badge-yellow" : "badge-red"}`}>
                        {match.score}
                      </span>
                    </td>
                    <td>{formatLocalDateTime(match.updated_at)}</td>
                    <td>
                      <button className="btn btn-primary" type="button">
                        Apply
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p style={{ marginTop: 10 }}>
          <span className="badge badge-dev">Under Development: advanced ranking insights</span>
        </p>
      </section>

      <section className="grid grid-3 mt-16">
        <article className="card">
          <h3>Tracked Companies</h3>
          <p className="muted">{trackedCompanies.map((company) => company.name).join(", ") || "No companies tracked yet."}</p>
        </article>
        <article className="card">
          <h3>Recent Notifications</h3>
          <p className="muted">{notifications.length} alerts recorded.</p>
        </article>
        <article className="card">
          <h3>Job Discovery Time</h3>
          <p className="muted">Baseline KPI tracking active.</p>
          <span className="badge badge-dev">Under Development</span>
        </article>
      </section>
    </>
  );
}
