import { PageHeader } from "@/components/layout/app-shell";
import { SubscriptionManager } from "@/components/companies/subscription-manager";
import { getAuthContext } from "@/lib/auth/session";
import { getTrackedCompanies, listCompanies } from "@/lib/db/repositories/company-repo";

export default async function CompaniesPage() {
  const { user } = await getAuthContext();
  const trackedCompanies = user ? await getTrackedCompanies(user.id) : [];
  const allCompanies = await listCompanies(500);

  return (
    <>
      <PageHeader title="Dream Companies" subtitle="Manage tracked companies and monitor ATS sources." />
      <SubscriptionManager initialTrackedCompanies={trackedCompanies} initialAllCompanies={allCompanies} />
    </>
  );
}
