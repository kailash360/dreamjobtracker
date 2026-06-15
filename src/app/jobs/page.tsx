import { AppShell } from "@/components/layout/app-shell";
import { JobPostedMeta } from "@/components/jobs/job-posted-meta";
import { getAuthContext } from "@/lib/auth/session";
import { listCompanies } from "@/lib/db/repositories/company-repo";
import { listJobs } from "@/lib/db/repositories/job-repo";

export default async function JobsPage() {
  const { user, isAdmin: admin } = await getAuthContext();
  const jobs = await listJobs({ limit: 12 });
  const companies = await listCompanies(200);
  const companyById = new Map(companies.map((company) => [company.id, company.name]));

  return (
    <AppShell
      title="Jobs"
      subtitle="Main discovery page with fast filtering and one-click apply."
      userName={user?.user_metadata?.full_name}
      userEmail={user?.email}
      isAdmin={admin}
    >
      <section className="card">
        <div className="grid grid-4">
          <input className="input" placeholder="Search role, skill, company..." />
          <select className="select" defaultValue="">
            <option value="" disabled>
              Company
            </option>
            <option>Stripe</option>
            <option>Google</option>
          </select>
          <select className="select" defaultValue="">
            <option value="" disabled>
              Location
            </option>
            <option>Remote</option>
            <option>Bengaluru</option>
          </select>
          <select className="select" defaultValue="">
            <option value="" disabled>
              Match Score
            </option>
            <option>80+</option>
            <option>60-79</option>
            <option>Below 60</option>
          </select>
        </div>
      </section>

      <section className="grid grid-3" style={{ marginTop: 16 }}>
        {jobs.length === 0 ? (
          <article className="card">
            <h3>No matching jobs yet.</h3>
            <p className="muted">
              This is the empty state for active filters. Adjust match score or location filters.
            </p>
          </article>
        ) : (
          jobs.map((job) => (
            <article className="card" key={job.id}>
              <h3>{job.title}</h3>
              <p className="muted" style={{ marginTop: -6 }}>
                {companyById.get(job.company_id) ?? "Unknown Company"}
              </p>
              <JobPostedMeta location={job.location} postedAt={job.posted_at} />
              <p>
                <span className="badge badge-yellow">Match pending</span>
              </p>
              <div style={{ display: "flex", gap: 8 }}>
                <a className="btn btn-primary" href={job.apply_url} target="_blank" rel="noreferrer">
                  Apply For Job
                </a>
                <button className="btn btn-secondary">Save</button>
              </div>
            </article>
          ))
        )}
      </section>
      <p style={{ marginTop: 12 }}>
        <span className="badge badge-dev">Under Development: advanced filters, sorting, and job detail drawer</span>
      </p>
    </AppShell>
  );
}
