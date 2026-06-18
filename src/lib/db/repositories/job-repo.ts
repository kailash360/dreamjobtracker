import type { JobMatchRow, JobRow, NotificationRow, SavedJobRow } from "@/types/db";
import { getDbClient } from "@/lib/db/client";
import { formatDisplayCompanyName } from "@/lib/company-display";

const mockJobs: JobRow[] = [];
const mockMatches: JobMatchRow[] = [];
const mockNotifications: NotificationRow[] = [];
const mockSavedJobs: SavedJobRow[] = [];

export interface JobFilters {
  company?: string | null;
  companyIds?: string[] | null;
  location?: string | null;
  score?: number | null;
  experience?: string | null;
  search?: string | null;
  limit?: number;
  offset?: number;
}

export interface NotificationListItem extends NotificationRow {
  job_title: string | null;
  company_name: string | null;
  match_score: number | null;
}

export async function listJobs(filters: JobFilters = {}): Promise<JobRow[]> {
  const result = await listJobsPage(filters);
  return result.jobs;
}

export async function listJobsPage(
  filters: JobFilters = {},
): Promise<{ jobs: JobRow[]; totalCount: number; hasMore: boolean }> {
  const db = getDbClient();
  const limit = Math.max(1, filters.limit ?? 20);
  const offset = Math.max(0, filters.offset ?? 0);
  const companyIds = (filters.companyIds ?? []).filter(Boolean);

  if (!db) {
    const filtered = mockJobs
      .filter((job) => (filters.company ? job.company_id === filters.company : true))
      .filter((job) => (companyIds.length > 0 ? companyIds.includes(job.company_id) : true))
      .filter((job) => (filters.location ? (job.location ?? "").includes(filters.location) : true))
      .filter((job) =>
        filters.search
          ? `${job.title} ${job.description ?? ""} ${job.location ?? ""}`.toLowerCase().includes(filters.search.toLowerCase())
          : true,
      );
    const paginated = filtered.slice(offset, offset + limit);
    return {
      jobs: paginated,
      totalCount: filtered.length,
      hasMore: offset + paginated.length < filtered.length,
    };
  }

  let query = db
    .from("jobs")
    .select("*", { count: "exact" })
    .order("posted_at", { ascending: false, nullsFirst: false })
    .range(offset, offset + limit - 1);
  if (filters.company) query = query.eq("company_id", filters.company);
  if (companyIds.length > 0) query = query.in("company_id", companyIds);
  if (filters.location) query = query.ilike("location", `%${filters.location}%`);
  if (filters.search) {
    const search = filters.search.replaceAll(",", " ").trim();
    query = query.or(
      `title.ilike.%${search}%,description.ilike.%${search}%,location.ilike.%${search}%,normalized_json->>skills.ilike.%${search}%,normalized_json->>technologies.ilike.%${search}%`,
    );
  }
  if (filters.experience) {
    const experienceHintByRange: Record<string, string> = {
      "0-1": "1 year",
      "1-3": "3 year",
      "3-5": "5 year",
      "5-8": "8 year",
      "8+": "8+",
    };
    const hint = experienceHintByRange[filters.experience];
    if (hint) query = query.ilike("description", `%${hint}%`);
  }
  if (filters.score != null) {
    query = query.gte("normalized_json->>match_score", String(filters.score));
  }
  const { data, error, count } = await query;
  if (error) throw error;
  return {
    jobs: (data ?? []) as JobRow[],
    totalCount: count ?? 0,
    hasMore: offset + ((data ?? []).length as number) < (count ?? 0),
  };
}

export async function upsertJob(job: Partial<JobRow> & { company_id: string; title: string; apply_url: string }) {
  const db = getDbClient();
  const payload = {
    ...job,
    updated_at: new Date().toISOString(),
  };
  if (!db) {
    const row: JobRow = {
      id: job.id ?? crypto.randomUUID(),
      company_id: job.company_id,
      title: job.title,
      role_family: job.role_family ?? null,
      role_subfamily: job.role_subfamily ?? null,
      location: job.location ?? null,
      description: job.description ?? null,
      apply_url: job.apply_url,
      posted_at: job.posted_at ?? new Date().toISOString(),
      raw_json: job.raw_json ?? null,
      normalized_json: job.normalized_json ?? null,
      external_job_id: job.external_job_id ?? null,
      source_provider: job.source_provider ?? null,
      status: job.status ?? "active",
      normalization_status: job.normalization_status ?? "pending",
      normalized_at: job.normalized_at ?? null,
      embedding_status: job.embedding_status ?? "pending",
      model_version: job.model_version ?? null,
      updated_at: new Date().toISOString(),
    };
    mockJobs.push(row);
    return row;
  }
  const { data, error } = await db
    .from("jobs")
    .upsert(payload, { onConflict: "company_id,source_provider,external_job_id" })
    .select("*")
    .single();
  if (error) throw error;
  return data as JobRow;
}

export async function upsertMatch(match: Omit<JobMatchRow, "id" | "created_at" | "updated_at">) {
  const db = getDbClient();
  if (!db) {
    const row: JobMatchRow = {
      ...match,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    mockMatches.push(row);
    return row;
  }
  const { data, error } = await db
    .from("job_matches")
    .upsert({ ...match, updated_at: new Date().toISOString() }, { onConflict: "user_id,job_id" })
    .select("*")
    .single();
  if (error) throw error;
  return data as JobMatchRow;
}

export async function listUserMatches(userId: string, minScore?: number) {
  const db = getDbClient();
  if (!db) {
    return mockMatches
      .filter((row) => row.user_id === userId)
      .filter((row) => !row.match_rejection_reason)
      .filter((row) => (minScore ? row.score >= minScore : true))
      .sort((a, b) => b.score - a.score);
  }

  let query = db.from("job_matches").select("*, jobs(*)").eq("user_id", userId).order("score", { ascending: false });
  query = query.is("match_rejection_reason", null);
  if (minScore) query = query.gte("score", minScore);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function listTopUserMatches(userId: string, limit = 6) {
  const db = getDbClient();
  if (!db) {
    return mockMatches
      .filter((row) => row.user_id === userId)
      .filter((row) => !row.match_rejection_reason)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  const { data, error } = await db
    .from("job_matches")
    .select("*, jobs(*)")
    .eq("user_id", userId)
    .is("match_rejection_reason", null)
    .order("score", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}

export async function listUserMatchScores(userId: string) {
  const db = getDbClient();
  if (!db) {
    return mockMatches.filter((row) => row.user_id === userId).map((row) => row.score);
  }

  const { data, error } = await db
    .from("job_matches")
    .select("score")
    .eq("user_id", userId);
  if (error) throw error;
  return (data ?? [])
    .map((row) => Number((row as { score?: number | string | null }).score ?? 0))
    .filter((value) => Number.isFinite(value));
}

export async function listUserMatchesForJobs(userId: string, jobIds: string[]) {
  const db = getDbClient();
  if (!db) {
    return mockMatches
      .filter((row) => row.user_id === userId)
      .filter((row) => !row.match_rejection_reason)
      .filter((row) => jobIds.includes(row.job_id));
  }

  if (jobIds.length === 0) return [];

  const { data, error } = await db
    .from("job_matches")
    .select("*, jobs(*)")
    .eq("user_id", userId)
    .is("match_rejection_reason", null)
    .in("job_id", jobIds);
  if (error) throw error;
  return data ?? [];
}

export async function listNotifications(userId: string): Promise<NotificationRow[]> {
  const db = getDbClient();
  if (!db) {
    return mockNotifications.filter((row) => row.user_id === userId);
  }
  const { data, error } = await db
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as NotificationRow[];
}

export async function listNotificationsDetailed(userId: string, limit = 20): Promise<NotificationListItem[]> {
  const db = getDbClient();
  if (!db) {
    return mockNotifications
      .filter((row) => row.user_id === userId)
      .slice(0, limit)
      .map((row) => ({
        ...row,
        job_title: null,
        company_name: null,
        match_score: null,
      }));
  }

  const { data, error } = await db
    .from("notifications")
    .select("id,user_id,job_id,status,sent_at,dedup_key,error_message,provider_message_id,created_at,jobs(title,company_id,raw_json,source_provider)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;

  const rows = (data ?? []) as Array<
    NotificationRow & {
      jobs?: {
        title?: string | null;
        company_id?: string | null;
        raw_json?: JobRow["raw_json"];
        source_provider?: string | null;
      } | null;
    }
  >;

  const jobIds = [...new Set(rows.map((row) => row.job_id).filter((id): id is string => Boolean(id)))];
  let matchScoreByJobId = new Map<string, number | null>();
  if (jobIds.length > 0) {
    const { data: matchRows, error: matchError } = await db
      .from("job_matches")
      .select("job_id,match_score,score")
      .eq("user_id", userId)
      .is("match_rejection_reason", null)
      .in("job_id", jobIds);
    if (matchError) throw matchError;
    matchScoreByJobId = new Map(
      (matchRows ?? []).map((row) => {
        const value = (row as { match_score?: number | string | null; score?: number | string | null }).match_score
          ?? (row as { score?: number | string | null }).score
          ?? null;
        if (typeof value === "number") return [(row as { job_id: string }).job_id, value];
        if (typeof value === "string") {
          const parsed = Number(value);
          return [(row as { job_id: string }).job_id, Number.isFinite(parsed) ? parsed : null];
        }
        return [(row as { job_id: string }).job_id, null];
      }),
    );
  }

  const companyIds = [...new Set(rows.map((row) => row.jobs?.company_id).filter((id): id is string => Boolean(id)))];
  let companyNameById = new Map<string, string>();

  if (companyIds.length > 0) {
    const { data: companies, error: companyError } = await db.from("companies").select("id,name").in("id", companyIds);
    if (companyError) throw companyError;
    companyNameById = new Map((companies ?? []).map((company) => [company.id as string, company.name as string]));
  }

  return rows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    job_id: row.job_id,
    status: row.status,
    sent_at: row.sent_at,
    dedup_key: row.dedup_key,
    error_message: row.error_message,
    provider_message_id: row.provider_message_id,
    created_at: row.created_at,
    job_title: row.jobs?.title ?? null,
    company_name:
      row.jobs?.company_id
        ? formatDisplayCompanyName(
            companyNameById.get(row.jobs.company_id) ?? null,
            row.jobs.raw_json ?? null,
            row.jobs.source_provider ?? null,
          )
        : null,
    match_score: matchScoreByJobId.get(row.job_id) ?? null,
  }));
}

export async function createNotification(notification: Partial<NotificationRow> & { user_id: string; job_id: string }) {
  const db = getDbClient();
  const payload = {
    status: "pending",
    ...notification,
  };
  if (!db) {
    const row: NotificationRow = {
      id: crypto.randomUUID(),
      user_id: notification.user_id,
      job_id: notification.job_id,
      status: (notification.status as NotificationRow["status"]) ?? "pending",
      sent_at: notification.sent_at ?? null,
      dedup_key: notification.dedup_key ?? null,
      error_message: notification.error_message ?? null,
      provider_message_id: notification.provider_message_id ?? null,
      created_at: new Date().toISOString(),
    };
    mockNotifications.push(row);
    return row;
  }
  const { data, error } = await db
    .from("notifications")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw error;
  return data as NotificationRow;
}

export async function findNotificationByDedupKey(dedupKey: string) {
  const db = getDbClient();
  if (!db) {
    return mockNotifications.find((row) => row.dedup_key === dedupKey) ?? null;
  }

  const { data, error } = await db
    .from("notifications")
    .select("*")
    .eq("dedup_key", dedupKey)
    .maybeSingle();
  if (error) throw error;
  return (data as NotificationRow | null) ?? null;
}

export async function updateNotificationStatus(
  notificationId: string,
  status: NotificationRow["status"],
  options?: { providerMessageId?: string | null; errorMessage?: string | null },
) {
  const db = getDbClient();
  const sentAt = status === "sent" ? new Date().toISOString() : null;
  if (!db) {
    const row = mockNotifications.find((item) => item.id === notificationId);
    if (!row) return null;
    row.status = status;
    row.sent_at = sentAt;
    row.provider_message_id = options?.providerMessageId ?? row.provider_message_id;
    row.error_message = options?.errorMessage ?? row.error_message;
    return row;
  }

  const { data, error } = await db
    .from("notifications")
    .update({
      status,
      sent_at: sentAt,
      provider_message_id: options?.providerMessageId ?? null,
      error_message: options?.errorMessage ?? null,
    })
    .eq("id", notificationId)
    .select("*")
    .single();
  if (error) throw error;
  return data as NotificationRow;
}

export async function listPendingNotifications() {
  const db = getDbClient();
  if (!db) {
    return mockNotifications.filter((row) => row.status === "pending");
  }

  const { data, error } = await db
    .from("notifications")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as NotificationRow[];
}

export async function saveJob(userId: string, jobId: string, status: SavedJobRow["status"] = "saved") {
  const db = getDbClient();
  if (!db) {
    const existing = mockSavedJobs.find((row) => row.user_id === userId && row.job_id === jobId);
    if (existing) {
      existing.status = status;
      existing.updated_at = new Date().toISOString();
      return existing;
    }
    const created: SavedJobRow = {
      id: crypto.randomUUID(),
      user_id: userId,
      job_id: jobId,
      status,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    mockSavedJobs.push(created);
    return created;
  }
  const { data, error } = await db
    .from("saved_jobs")
    .upsert({ user_id: userId, job_id: jobId, status }, { onConflict: "user_id,job_id" })
    .select("*")
    .single();
  if (error) throw error;
  return data as SavedJobRow;
}

export async function listSavedJobs(userId: string) {
  const db = getDbClient();
  if (!db) {
    return mockSavedJobs.filter((row) => row.user_id === userId);
  }

  const { data, error } = await db
    .from("saved_jobs")
    .select("*, jobs(*)")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
