import type { CompanyRow } from "@/types/db";
import { getDbClient } from "@/lib/db/client";

const mockCompanies: CompanyRow[] = [
  {
    id: "c1",
    name: "Stripe",
    ats_provider: "greenhouse",
    career_url: "https://stripe.com/jobs",
    is_active: true,
  },
  {
    id: "c2",
    name: "Databricks",
    ats_provider: "lever",
    career_url: "https://www.databricks.com/company/careers/open-positions",
    is_active: true,
  },
];
const mockUserCompanies = new Map<string, Set<string>>();

export async function searchCompanies(query: string): Promise<CompanyRow[]> {
  const db = getDbClient();
  if (!db) {
    const lowered = query.trim().toLowerCase();
    return mockCompanies.filter((company) => company.name.toLowerCase().includes(lowered));
  }

  const { data, error } = await db
    .from("companies")
    .select("*")
    .ilike("name", `%${query}%`)
    .eq("is_active", true)
    .limit(20);
  if (error) throw error;
  return (data ?? []) as CompanyRow[];
}

export async function getTrackedCompanies(userId: string): Promise<CompanyRow[]> {
  const db = getDbClient();
  if (!db) {
    const tracked = mockUserCompanies.get(userId) ?? new Set<string>();
    return mockCompanies.filter((company) => tracked.has(company.id));
  }

  const { data, error } = await db
    .from("user_companies")
    .select("company_id, companies(*)")
    .eq("user_id", userId);
  if (error) throw error;
  return (data ?? [])
    .map((row) => (row as { companies: CompanyRow[] | CompanyRow | null }).companies)
    .flatMap((companies) => (Array.isArray(companies) ? companies : companies ? [companies] : []));
}

export async function followCompany(userId: string, companyId: string) {
  const db = getDbClient();
  if (!db) {
    const tracked = mockUserCompanies.get(userId) ?? new Set<string>();
    tracked.add(companyId);
    mockUserCompanies.set(userId, tracked);
    return { success: true };
  }

  const { error } = await db.from("user_companies").insert({ user_id: userId, company_id: companyId });
  if (error && !error.message.includes("duplicate")) throw error;
  return { success: true };
}

export async function unfollowCompany(userId: string, companyId: string) {
  const db = getDbClient();
  if (!db) {
    const tracked = mockUserCompanies.get(userId) ?? new Set<string>();
    tracked.delete(companyId);
    mockUserCompanies.set(userId, tracked);
    return { success: true };
  }

  const { error } = await db
    .from("user_companies")
    .delete()
    .eq("user_id", userId)
    .eq("company_id", companyId);
  if (error) throw error;
  return { success: true };
}
