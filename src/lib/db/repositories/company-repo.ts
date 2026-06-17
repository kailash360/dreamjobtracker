import type { CompanyRow } from "@/types/db";
import { getDbClient } from "@/lib/db/client";

const mockCompanies: CompanyRow[] = [
  {
    id: "c1",
    name: "Stripe",
    ats_provider: "greenhouse",
    career_url: "https://stripe.com/jobs",
    is_active: true,
    created_at: new Date("2026-01-01T00:00:00.000Z").toISOString(),
  },
  {
    id: "c2",
    name: "Databricks",
    ats_provider: "lever",
    career_url: "https://www.databricks.com/company/careers/open-positions",
    is_active: true,
    created_at: new Date("2026-01-02T00:00:00.000Z").toISOString(),
  },
];
const mockUserCompanies = new Map<string, Set<string>>();

function sortCompaniesByName(companies: CompanyRow[]) {
  return [...companies].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

export async function searchCompanies(query: string): Promise<CompanyRow[]> {
  const db = getDbClient();
  if (!db) {
    const lowered = query.trim().toLowerCase();
    return sortCompaniesByName(mockCompanies.filter((company) => company.name.toLowerCase().includes(lowered)));
  }

  const { data, error } = await db
    .from("companies")
    .select("*")
    .ilike("name", `%${query}%`)
    .eq("is_active", true)
    .order("name", { ascending: true })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as CompanyRow[];
}

export async function getTrackedCompanies(userId: string): Promise<CompanyRow[]> {
  const db = getDbClient();
  if (!db) {
    const tracked = mockUserCompanies.get(userId) ?? new Set<string>();
    return sortCompaniesByName(mockCompanies.filter((company) => tracked.has(company.id)));
  }

  const { data, error } = await db
    .from("user_companies")
    .select("company_id, companies(*)")
    .eq("user_id", userId);
  if (error) throw error;
  const companies = (data ?? [])
    .map((row) => (row as { companies: CompanyRow[] | CompanyRow | null }).companies)
    .flatMap((companies) => (Array.isArray(companies) ? companies : companies ? [companies] : []));
  return sortCompaniesByName(companies);
}

export async function getTrackedCompaniesCount(userId: string): Promise<number> {
  const db = getDbClient();
  if (!db) {
    return (mockUserCompanies.get(userId) ?? new Set<string>()).size;
  }

  const { count, error } = await db
    .from("user_companies")
    .select("company_id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (error) throw error;
  return count ?? 0;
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

export async function createCompany(input: {
  name: string;
  atsProvider: string;
  careerUrl: string;
  providerType?: string;
  providerConfig?: Record<string, unknown>;
  syncIntervalMinutes?: number;
  isActive?: boolean;
}) {
  const db = getDbClient();
  const payload = {
    name: input.name.trim(),
    ats_provider: input.atsProvider.trim().toLowerCase(),
    provider_type: (input.providerType ?? input.atsProvider).trim().toLowerCase(),
    provider_config: (input.providerConfig ?? { career_url: input.careerUrl.trim() }) as CompanyRow["provider_config"],
    sync_interval_minutes: input.syncIntervalMinutes ?? 15,
    last_sync_at: null,
    career_url: input.careerUrl.trim(),
    is_active: input.isActive ?? true,
    created_at: new Date().toISOString(),
  };

  if (!db) {
    const created: CompanyRow = {
      id: crypto.randomUUID(),
      ...payload,
    };
    mockCompanies.push(created);
    return created;
  }

  const { data, error } = await db.from("companies").insert(payload).select("*").single();
  if (error) throw error;
  return data as CompanyRow;
}

export async function listCompanies(limit = 25): Promise<CompanyRow[]> {
  const db = getDbClient();
  if (!db) {
    return sortCompaniesByName(mockCompanies).slice(0, limit);
  }

  const { data, error } = await db
    .from("companies")
    .select("*")
    .order("name", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as CompanyRow[];
}

export async function listRecentlyAddedCompanies(limit = 3): Promise<CompanyRow[]> {
  const db = getDbClient();
  if (!db) {
    return [...mockCompanies].slice(-limit).reverse();
  }

  const { data, error } = await db
    .from("companies")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (!error) {
    return (data ?? []) as CompanyRow[];
  }

  // Some deployments don't have companies.created_at yet.
  if ((error as { code?: string }).code === "42703") {
    const fallback = await db
      .from("companies")
      .select("*")
      .order("id", { ascending: false })
      .limit(limit);
    if (fallback.error) throw fallback.error;
    return (fallback.data ?? []) as CompanyRow[];
  }

  throw error;
}

export async function updateCompany(
  companyId: string,
  input: {
    name: string;
    atsProvider: string;
    providerType?: string;
    providerConfig?: Record<string, unknown>;
    syncIntervalMinutes?: number;
    careerUrl: string;
    isActive: boolean;
  },
) {
  const db = getDbClient();
  const payload = {
    name: input.name.trim(),
    ats_provider: input.atsProvider.trim().toLowerCase(),
    provider_type: (input.providerType ?? input.atsProvider).trim().toLowerCase(),
    provider_config: (input.providerConfig ?? { career_url: input.careerUrl.trim() }) as CompanyRow["provider_config"],
    sync_interval_minutes: input.syncIntervalMinutes ?? 15,
    career_url: input.careerUrl.trim(),
    is_active: input.isActive,
  };

  if (!db) {
    const existing = mockCompanies.find((company) => company.id === companyId);
    if (!existing) {
      throw new Error("Company not found.");
    }
    existing.name = payload.name;
    existing.ats_provider = payload.ats_provider;
    existing.career_url = payload.career_url;
    existing.is_active = payload.is_active;
    return existing;
  }

  const { data, error } = await db.from("companies").update(payload).eq("id", companyId).select("*").single();
  if (error) throw error;
  return data as CompanyRow;
}
