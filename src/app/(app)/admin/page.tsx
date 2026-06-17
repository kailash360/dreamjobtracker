import { getAuthContext } from "@/lib/auth/session";
import { PageHeader } from "@/components/layout/app-shell";
import { getAdminMetrics, listFeatureFlags } from "@/lib/db/repositories/admin-repo";
import { listCompanies } from "@/lib/db/repositories/company-repo";
import { createCompanyFromAdmin } from "@/actions/admin";
import { SubmitButton } from "@/components/ui/submit-button";
import { CompanyManager } from "@/components/admin/company-manager";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function AdminPage() {
  const { isAdmin: admin } = await getAuthContext();
  if (!admin) {
    redirect("/login?next=/admin&error=Admin access requires email and password login.");
  }

  const metrics = await getAdminMetrics();
  const flags = await listFeatureFlags();
  const companies = await listCompanies(1000);

  return (
    <>
      <PageHeader title="Admin Dashboard" subtitle="Operational control center for users, companies, connectors, and plans." />
      <section className="admin-stats-grid">
        <article className="card admin-card admin-metric-card">
          <p className="muted">Users</p>
          <h3>{metrics.users}</h3>
        </article>
        <article className="card admin-card admin-metric-card">
          <p className="muted">Jobs</p>
          <h3>{metrics.jobs}</h3>
        </article>
        <article className="card admin-card admin-metric-card">
          <p className="muted">Notifications</p>
          <h3>{metrics.notifications}</h3>
        </article>
        <article className="card admin-card admin-metric-card">
          <p className="muted">Companies</p>
          <h3>{metrics.companies}</h3>
        </article>
      </section>

      <section className="card mt-16 admin-section-card">
        <h3>Connector Health</h3>
        <div className="admin-inner-grid">
          <article className="card admin-card admin-health-card">
            <h3>Greenhouse</h3>
            <p>
              <span className="badge badge-green">Healthy</span>
            </p>
            <p className="muted">Last Sync: 15m ago</p>
          </article>
          <article className="card admin-card admin-health-card">
            <h3>Lever</h3>
            <p>
              <span className="badge badge-green">Healthy</span>
            </p>
            <p className="muted">Last Sync: 11m ago</p>
          </article>
          <article className="card admin-card admin-health-card">
            <h3>Ashby</h3>
            <p>
              <span className="badge badge-red">Failed</span>
            </p>
            <p className="muted">Error Count: 4</p>
          </article>
        </div>
      </section>

      <section className="card mt-16 admin-section-card">
        <h3>AI Processing</h3>
        <div className="admin-inner-grid">
          <article className="card admin-card admin-metric-card">
            <p className="muted">Parsed Resumes</p>
            <h3>{metrics.aiProcessing.parsedResumes}</h3>
          </article>
          <article className="card admin-card admin-metric-card">
            <p className="muted">Parsed Jobs</p>
            <h3>{metrics.aiProcessing.parsedJobs}</h3>
          </article>
          <article className="card admin-card admin-metric-card">
            <p className="muted">Resume Embeddings</p>
            <h3>{metrics.aiProcessing.resumeEmbeddings}</h3>
          </article>
          <article className="card admin-card admin-metric-card">
            <p className="muted">Job Embeddings</p>
            <h3>{metrics.aiProcessing.jobEmbeddings}</h3>
          </article>
          <article className="card admin-card admin-metric-card">
            <p className="muted">Failed Parses</p>
            <h3>{metrics.aiProcessing.failedParses}</h3>
          </article>
          <article className="card admin-card admin-metric-card">
            <p className="muted">Failed Embeddings</p>
            <h3>{metrics.aiProcessing.failedEmbeddings}</h3>
          </article>
        </div>
      </section>
      <section className="card mt-16">
        <h3>Add Company</h3>
        <p className="muted">Add a company source for job ingestion.</p>
        <form action={createCompanyFromAdmin} className="form-grid max-w-[520px]">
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
            <option value="custom">Custom Career Site</option>
          </select>
          <label htmlFor="companySyncInterval">Sync Interval (minutes)</label>
          <input id="companySyncInterval" className="input" name="syncIntervalMinutes" type="number" min={1} defaultValue={15} required />
          <label htmlFor="companyAdapterKey" className="flex items-center gap-1.5">
            <span>Custom Adapter Key (optional)</span>
            <span className="tooltip">
              <button type="button" className="tooltip-trigger" aria-label="What is custom adapter key?">
                ?
              </button>
              <span className="tooltip-content">
                Maps this company to a custom scraper/parser adapter. Example values: uber, google, microsoft. Required when ATS
                Provider is Custom Career Site.
              </span>
            </span>
          </label>
          <input id="companyAdapterKey" className="input" name="adapterKey" type="text" placeholder="e.g. uber, google, microsoft" />
          <p className="muted mt-0">
            For custom providers, set adapter key so ingestion selects the correct parser.
          </p>
          <SubmitButton pendingLabel="Adding company...">Add Company</SubmitButton>
        </form>
      </section>

      <CompanyManager initialCompanies={companies} />

      <section className="card mt-16">
        <h3>Feature Flags</h3>
        <p className="muted">{flags.length} flags configured.</p>
        <div className="actions-row">
          <Link href="/admin/feature-flags">Open Feature Flags</Link>
          <Link href="/admin/matching">Open Matching Metrics</Link>
          <Link href="/admin/jobs">Open Jobs Debug</Link>
        </div>
      </section>
      <p className="mt-3">
        <span className="badge badge-dev">Under Development: user/company management tables, plan CRUD, and advanced charts</span>
      </p>
    </>
  );
}
