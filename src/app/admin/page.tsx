import { getAuthContext } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/app-shell";
import { getAdminMetrics, listFeatureFlags } from "@/lib/db/repositories/admin-repo";
import { listCompanies } from "@/lib/db/repositories/company-repo";
import { createCompanyFromAdmin } from "@/actions/admin";
import { SubmitButton } from "@/components/ui/submit-button";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function AdminPage() {
  const { user, isAdmin: admin } = await getAuthContext();
  if (!admin) {
    redirect("/login?next=/admin&error=Admin access requires email and password login.");
  }

  const metrics = await getAdminMetrics();
  const flags = await listFeatureFlags();
  const companies = await listCompanies(20);

  return (
    <AppShell
      title="Admin Dashboard"
      subtitle="Operational control center for users, companies, connectors, and plans."
      userEmail={user?.email}
      isAdmin={admin}
    >
      <section className="grid grid-4">
        <article className="card">
          <p className="muted">Users</p>
          <h3>{metrics.users}</h3>
        </article>
        <article className="card">
          <p className="muted">Jobs</p>
          <h3>{metrics.jobs}</h3>
        </article>
        <article className="card">
          <p className="muted">Notifications</p>
          <h3>{metrics.notifications}</h3>
        </article>
        <article className="card">
          <p className="muted">Companies</p>
          <h3>{metrics.companies}</h3>
        </article>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Connector Health</h3>
        <div className="grid grid-3">
          <article className="card">
            <h3>Greenhouse</h3>
            <p>
              <span className="badge badge-green">Healthy</span>
            </p>
            <p className="muted">Last Sync: 15m ago</p>
          </article>
          <article className="card">
            <h3>Lever</h3>
            <p>
              <span className="badge badge-green">Healthy</span>
            </p>
            <p className="muted">Last Sync: 11m ago</p>
          </article>
          <article className="card">
            <h3>Ashby</h3>
            <p>
              <span className="badge badge-red">Failed</span>
            </p>
            <p className="muted">Error Count: 4</p>
          </article>
        </div>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h3>Add Company</h3>
        <p className="muted">Add a company source for job ingestion.</p>
        <form action={createCompanyFromAdmin} style={{ display: "grid", gap: 8, maxWidth: 520 }}>
          <label htmlFor="companyName">Company Name</label>
          <input id="companyName" className="input" name="name" type="text" required placeholder="e.g. Precisely" />
          <label htmlFor="companyCareerUrl">Career Site URL</label>
          <input
            id="companyCareerUrl"
            className="input"
            name="careerUrl"
            type="url"
            required
            placeholder="https://boards.greenhouse.io/company"
          />
          <label htmlFor="companyAtsProvider">ATS Provider</label>
          <select id="companyAtsProvider" className="select" name="atsProvider" defaultValue="greenhouse">
            <option value="greenhouse">Greenhouse</option>
            <option value="lever">Lever</option>
            <option value="ashby">Ashby</option>
            <option value="workday">Workday</option>
          </select>
          <SubmitButton pendingLabel="Adding company...">Add Company</SubmitButton>
        </form>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Companies</h3>
        <p className="muted">Showing latest configured companies.</p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Provider</th>
                <th>Career URL</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {companies.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">
                    No companies added yet.
                  </td>
                </tr>
              ) : (
                companies.map((company) => (
                  <tr key={company.id}>
                    <td>{company.name}</td>
                    <td>{company.ats_provider}</td>
                    <td>
                      <a href={company.career_url} target="_blank" rel="noreferrer">
                        {company.career_url}
                      </a>
                    </td>
                    <td>
                      <span className={`badge ${company.is_active ? "badge-green" : "badge-red"}`}>
                        {company.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Feature Flags</h3>
        <p className="muted">{flags.length} flags configured.</p>
        <Link href="/admin/feature-flags">Open Feature Flags</Link>
      </section>
      <p style={{ marginTop: 12 }}>
        <span className="badge badge-dev">
          Under Development: user/company management tables, plan CRUD, and advanced charts
        </span>
      </p>
    </AppShell>
  );
}
