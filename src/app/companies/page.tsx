import { AppShell } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { getTrackedCompanies } from "@/lib/db/repositories/company-repo";

export default async function CompaniesPage() {
  const { user, isAdmin: admin } = await getAuthContext();
  const trackedCompanies = user ? await getTrackedCompanies(user.id) : [];

  return (
    <AppShell
      title="Dream Companies"
      subtitle="Manage tracked companies and monitor ATS sources."
      userEmail={user?.email}
      isAdmin={admin}
    >
      <section className="card">
        <div className="grid" style={{ gridTemplateColumns: "1fr auto" }}>
          <input className="input" placeholder="Search companies..." />
          <button className="btn btn-primary" type="button">
            Add Company
          </button>
        </div>
      </section>

      <section className="grid grid-3" style={{ marginTop: 16 }}>
        {trackedCompanies.length === 0 ? (
          <article className="card">
            <h3>Start tracking companies.</h3>
            <p className="muted">Empty state shown when no companies are tracked.</p>
          </article>
        ) : (
          trackedCompanies.map((company) => (
            <article className="card" key={company.id}>
              <h3>{company.name}</h3>
              <p className="muted">Provider: {company.ats_provider}</p>
              <p className="muted">Jobs Found: In sync</p>
              <p className="muted">Tracked Since: Active</p>
              <button className="btn btn-secondary" type="button">
                Remove
              </button>
            </article>
          ))
        )}
      </section>
      <p style={{ marginTop: 12 }}>
        <span className="badge badge-dev">Under Development: instant follow/unfollow and live search sync</span>
      </p>
    </AppShell>
  );
}
