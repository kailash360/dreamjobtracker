import { getDbClient } from "@/lib/db/client";

type FeatureFlagRecord = {
  id: string;
  key: string;
  description: string | null;
  enabled: boolean;
};

const mockFlags = new Map<string, FeatureFlagRecord>([
  [
    "ai_matching",
    { id: "f1", key: "ai_matching", description: "Enable AI matching", enabled: true },
  ],
  [
    "resume_upload",
    { id: "f2", key: "resume_upload", description: "Enable resume uploads", enabled: true },
  ],
]);

export async function getAdminMetrics() {
  const db = getDbClient();
  if (!db) {
    return {
      users: 100,
      jobs: 1200,
      notifications: 540,
      companies: 42,
      aiProcessing: {
        parsedResumes: 32,
        parsedJobs: 410,
        resumeEmbeddings: 30,
        jobEmbeddings: 390,
        failedParses: 2,
        failedEmbeddings: 1,
      },
    };
  }

  const [
    { count: users },
    { count: jobs },
    { count: notifications },
    { count: companies },
    { count: parsedResumes },
    { count: parsedJobs },
    { count: resumeEmbeddings },
    { count: jobEmbeddings },
    { count: failedParses },
    { count: failedEmbeddings },
  ] =
    await Promise.all([
      db.from("users").select("*", { count: "exact", head: true }),
      db.from("jobs").select("*", { count: "exact", head: true }),
      db.from("notifications").select("*", { count: "exact", head: true }),
      db.from("companies").select("*", { count: "exact", head: true }),
      db.from("profiles").select("*", { count: "exact", head: true }).eq("resume_parse_status", "completed"),
      db.from("jobs").select("*", { count: "exact", head: true }).eq("normalization_status", "completed"),
      db.from("profile_embeddings").select("*", { count: "exact", head: true }),
      db.from("job_embeddings").select("*", { count: "exact", head: true }),
      db.from("parsing_failures").select("*", { count: "exact", head: true }),
      db.from("embedding_failures").select("*", { count: "exact", head: true }),
    ]);

  return {
    users: users ?? 0,
    jobs: jobs ?? 0,
    notifications: notifications ?? 0,
    companies: companies ?? 0,
    aiProcessing: {
      parsedResumes: parsedResumes ?? 0,
      parsedJobs: parsedJobs ?? 0,
      resumeEmbeddings: resumeEmbeddings ?? 0,
      jobEmbeddings: jobEmbeddings ?? 0,
      failedParses: failedParses ?? 0,
      failedEmbeddings: failedEmbeddings ?? 0,
    },
  };
}

export async function getMatchingMetrics() {
  const db = getDbClient();
  if (!db) {
    return {
      totalMatches: 0,
      averageMatchScore: 0,
      matchesToday: 0,
      notificationsSent: 0,
      failedMatches: 0,
    };
  }

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const startIso = startOfDay.toISOString();

  const [{ count: totalMatches }, { data: avgRows }, { count: matchesToday }, { count: notificationsSent }, { count: failedMatches }] =
    await Promise.all([
      db.from("job_matches").select("*", { count: "exact", head: true }),
      db.from("job_matches").select("match_score"),
      db.from("job_matches").select("*", { count: "exact", head: true }).gte("created_at", startIso),
      db.from("notifications").select("*", { count: "exact", head: true }).eq("status", "sent"),
      db.from("system_logs").select("*", { count: "exact", head: true }).eq("event_type", "matching_failed"),
    ]);

  const averageMatchScore =
    avgRows && avgRows.length > 0
      ? Math.round(
          avgRows.reduce((sum, row) => sum + Number((row as { match_score?: number }).match_score ?? 0), 0) / avgRows.length,
        )
      : 0;

  return {
    totalMatches: totalMatches ?? 0,
    averageMatchScore,
    matchesToday: matchesToday ?? 0,
    notificationsSent: notificationsSent ?? 0,
    failedMatches: failedMatches ?? 0,
  };
}

export async function listFeatureFlags() {
  const db = getDbClient();
  if (!db) {
    return Array.from(mockFlags.values());
  }
  const { data, error } = await db.from("feature_flags").select("*").order("key");
  if (error) throw error;
  return data ?? [];
}

export async function setFeatureFlag(
  key: string,
  enabled: boolean,
  actorUserId: string | null,
) {
  const db = getDbClient();
  if (!db) {
    const existing = mockFlags.get(key);
    if (existing) {
      existing.enabled = enabled;
      return existing;
    }
    const created = { id: crypto.randomUUID(), key, description: null, enabled };
    mockFlags.set(key, created);
    return created;
  }

  const { data, error } = await db
    .from("feature_flags")
    .upsert({ key, enabled, updated_at: new Date().toISOString() }, { onConflict: "key" })
    .select("*")
    .single();
  if (error) throw error;

  await db.from("feature_flag_audit").insert({
    feature_flag_id: data.id,
    actor_user_id: actorUserId,
    previous_enabled: !enabled,
    next_enabled: enabled,
  });
  return data;
}

export async function writeAuditLog(
  action: string,
  entityType: string,
  entityId: string | null,
  actorUserId: string | null,
  metadata: Record<string, unknown> = {},
) {
  const db = getDbClient();
  if (!db) return;
  await db.from("audit_logs").insert({
    action,
    entity_type: entityType,
    entity_id: entityId,
    actor_user_id: actorUserId,
    metadata,
  });
}
