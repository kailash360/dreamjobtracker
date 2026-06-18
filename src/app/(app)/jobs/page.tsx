import { PageHeader } from "@/components/layout/app-shell";
import { listCompanies } from "@/lib/db/repositories/company-repo";
import { listJobs } from "@/lib/db/repositories/job-repo";
import { formatDateTime12Hour } from "@/lib/date-time-format";
import { Building2, CalendarClock, MapPin } from "lucide-react";
import { formatDisplayCompanyName } from "@/lib/company-display";

export default async function JobsPage() {
  const jobs = await listJobs({ limit: 12 });
  const companies = await listCompanies(200);
  const companyById = new Map(companies.map((company) => [company.id, company.name]));

  return (
    <>
      <PageHeader title="Jobs" subtitle="Main discovery page with fast filtering and one-click apply." />
      <section className="card">
        <div className="grid jobs-filters-grid">
          <input className="input jobs-filter-input" placeholder="Search role, skill, company..." />
          <select className="select jobs-filter-input" defaultValue="">
            <option value="" disabled>
              Company
            </option>
            <option>Stripe</option>
            <option>Google</option>
          </select>
          <select className="select jobs-filter-input" defaultValue="">
            <option value="" disabled>
              Location
            </option>
            <option>Remote</option>
            <option>Bengaluru</option>
          </select>
          <select className="select jobs-filter-input" defaultValue="">
            <option value="" disabled>
              Match Score
            </option>
            <option>80+</option>
            <option>60-79</option>
            <option>Below 60</option>
          </select>
        </div>
      </section>

      <section className="grid grid-3 mt-16">
        {jobs.length === 0 ? (
          <article className="card">
            <h3>No jobs yet</h3>
            <p className="muted">No matching jobs found. Try adjusting company or location filters.</p>
          </article>
        ) : (
          jobs.map((job) => (
            <article className="card top-match-card jobs-result-card" key={job.id}>
              <div className="jobs-result-body">
                <div className="jobs-result-info">
                    <span className="badge badge-blue w-fit" style={{marginTop: "6px" ,marginBottom: "6px"}}>Match Pending</span>
                  <h4 className="jobs-result-title">{job.title}</h4>
                  <div className="jobs-result-details">
                    <p className="muted jobs-result-meta jobs-result-meta-row">
                      <Building2 size={12} style={{ marginRight: 4 }} />
                      {formatDisplayCompanyName(
                        companyById.get(job.company_id) ?? "Unknown Company",
                        job.raw_json ?? null,
                        job.source_provider ?? null,
                      )}
                    </p>
                    <p className="muted jobs-result-meta jobs-result-meta-row">
                      <MapPin size={12} style={{ marginRight: 4 }} />
                      {job.location ?? "Remote"}
                    </p>
                    <p className="muted jobs-result-meta jobs-result-meta-row">
                      <CalendarClock size={12} style={{ marginRight: 4 }} />
                      {job.posted_at
                        ? formatDateTime12Hour(job.posted_at, {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "Recently"}
                    </p>
                  </div>
                </div>
                <div className="jobs-result-actions">
                  <button className="btn btn-track-untracked jobs-action-btn">Save</button>
                  <a className="btn btn-primary jobs-action-btn" href={job.apply_url} target="_blank" rel="noreferrer">
                    Apply
                  </a>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </>
  );
}
