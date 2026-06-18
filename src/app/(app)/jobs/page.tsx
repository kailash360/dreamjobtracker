import { PageHeader } from "@/components/layout/app-shell";
import { listCompanies } from "@/lib/db/repositories/company-repo";
import { listJobs } from "@/lib/db/repositories/job-repo";
import { JobsExplorer } from "@/components/jobs/jobs-explorer";

export default async function JobsPage() {
  const jobs = await listJobs({ limit: 6, offset: 0 });
  const companies = await listCompanies(200);
  const companyOptions = companies.map((company) => ({ id: company.id, name: company.name }));

  return (
    <>
      <PageHeader title="Jobs" subtitle="Main discovery page with fast filtering and one-click apply." />
      <JobsExplorer initialJobs={jobs} initialCompanyOptions={companyOptions} />
    </>
  );
}
