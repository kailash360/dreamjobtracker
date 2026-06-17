import { getDbClientOrThrow } from "@/lib/db/client";
import { CompanySubscribersRetriever } from "./CandidateRetriever";
import { CosineSimilarityService } from "./SimilarityService";
import { upsertMatch } from "@/lib/db/repositories/job-repo";
import { candidateProfileSchema, normalizedJobSchema, resumeSchema } from "@/lib/ai/schemas";
import { writeSystemLog } from "@/lib/db/repositories/ai-repo";
import { tasks } from "@trigger.dev/sdk";

type MatchingResult = {
  processedUsers: number;
  matchesCreated: number;
  notificationsQueued: number;
};

function parseEmbedding(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is number => typeof entry === "number");
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.filter((entry): entry is number => typeof entry === "number");
      }
    } catch {
      return [];
    }
  }
  return [];
}

function hasEnoughSemanticSignal(sourceText: string | null | undefined, vector: number[]) {
  if (!sourceText) return false;
  const normalized = sourceText.replace(/\s+/g, " ").trim();
  if (normalized.length < 80) return false;
  if (normalized.split(" ").length < 12) return false;
  return vector.length > 0;
}

function countOverlap(a: string[], b: string[]): number {
  const left = new Set(a.map((item) => item.toLowerCase()));
  return b.filter((item) => left.has(item.toLowerCase())).length;
}

function isRemoteLocation(input: string) {
  const value = input.toLowerCase();
  return value.includes("remote") || value.includes("anywhere");
}

function isIndiaLocation(input: string) {
  const value = normalizeLocationToken(input);
  if (!value) return false;
  if (value.includes("india")) return true;
  const indianCityTokens = [
    "bengaluru",
    "bangalore",
    "hyderabad",
    "pune",
    "mumbai",
    "delhi",
    "gurugram",
    "noida",
    "chennai",
    "kolkata",
    "ahmedabad",
    "kochi",
    "indore",
  ];
  return indianCityTokens.some((city) => value.includes(city));
}

function normalizeLocationToken(input: string) {
  return input
    .toLowerCase()
    .replace(/\banywhere in india\b/g, "anywhere india")
    .replace(/\bbangalore\b/g, "bengaluru")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function dedupeNonEmpty(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function hasLocationOverlap(candidateLocations: string[], jobLocations: string[]) {
  const normalizedCandidates = dedupeNonEmpty(candidateLocations.map(normalizeLocationToken));
  const normalizedJobs = dedupeNonEmpty(jobLocations.map(normalizeLocationToken));
  for (const candidateLocation of normalizedCandidates) {
    if (candidateLocation === "anywhere") return true;
    for (const jobLocation of normalizedJobs) {
      if (!candidateLocation || !jobLocation) continue;
      if (candidateLocation === "anywhere india" && isIndiaLocation(jobLocation)) {
        return true;
      }
      if (
        candidateLocation === jobLocation ||
        candidateLocation.includes(jobLocation) ||
        jobLocation.includes(candidateLocation)
      ) {
        return true;
      }
    }
  }
  return false;
}

function normalizeTextToken(input: string) {
  return input
    .toLowerCase()
    .replace(/\b(mts|sde|swe)\s*[- ]?(\d+)\b/g, "software engineer $2")
    .replace(/\b(mts|sde|swe)\b/g, "software engineer")
    .replace(/\bsoftware development engineer\b/g, "software engineer")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toTokenSet(input: string) {
  return new Set(
    normalizeTextToken(input)
      .split(" ")
      .map((token) => token.trim())
      .filter((token) => token.length >= 2),
  );
}

function chooseJobRoleSignal(jobRole: string, normalizedTitle: string, jobTitle: string) {
  const candidates = [jobRole, normalizedTitle, jobTitle].map((item) => item.trim()).filter(Boolean);
  for (const candidate of candidates) {
    if (candidate.length <= 120) return candidate;
  }
  return candidates[0] ?? "";
}

function computeRoleScore(roleSignal: string[], jobRoleSignal: string) {
  if (!jobRoleSignal) return 0;
  const normalizedJobRole = normalizeTextToken(jobRoleSignal);
  for (const role of roleSignal) {
    const normalizedCandidateRole = normalizeTextToken(role);
    if (!normalizedCandidateRole) continue;
    if (normalizedCandidateRole === normalizedJobRole) return 20;
    if (
      normalizedCandidateRole.includes(normalizedJobRole) ||
      normalizedJobRole.includes(normalizedCandidateRole)
    ) {
      return 15;
    }
    const candidateTokens = toTokenSet(normalizedCandidateRole);
    const jobTokens = toTokenSet(normalizedJobRole);
    if (candidateTokens.size === 0 || jobTokens.size === 0) continue;
    let overlap = 0;
    for (const token of candidateTokens) {
      if (jobTokens.has(token)) overlap += 1;
    }
    const overlapRatio = overlap / Math.max(1, Math.min(candidateTokens.size, jobTokens.size));
    if (overlapRatio >= 0.6) return 12;
  }
  return 0;
}

export async function matchUsersForJob(jobId: string): Promise<MatchingResult> {
  const db = getDbClientOrThrow();
  const retriever = new CompanySubscribersRetriever();
  const similarityService = new CosineSimilarityService();

  await writeSystemLog("matching_started", { jobId }, "job", jobId);

  try {
  const { data: jobRow, error: jobError } = await db
    .from("jobs")
    .select("id,company_id,title,apply_url,location,normalized_json")
    .eq("id", jobId)
    .maybeSingle();
  if (jobError) throw jobError;
  if (!jobRow) {
    return { processedUsers: 0, matchesCreated: 0, notificationsQueued: 0 };
  }

  const { data: jobEmbeddingRow, error: jobEmbeddingError } = await db
    .from("job_embeddings")
    .select("embedding")
    .eq("job_id", jobId)
    .maybeSingle();
  if (jobEmbeddingError) throw jobEmbeddingError;

  const normalizedJob = normalizedJobSchema.parse(jobRow.normalized_json ?? {});
  const jobEmbedding = parseEmbedding(jobEmbeddingRow?.embedding);
  const candidateUserIds = await retriever.getCandidates(jobRow.company_id);

  const { data: companyRow } = await db.from("companies").select("name").eq("id", jobRow.company_id).maybeSingle();
  const companyName = companyRow?.name ?? "Tracked company";

  let matchesCreated = 0;
  let notificationsQueued = 0;

  for (const userId of candidateUserIds) {
    const [{ data: profileRow }, { data: profileEmbeddingRow }, { data: userRow }] = await Promise.all([
      db
        .from("profiles")
        .select("resume_json,candidate_profile_json,current_role,years_of_experience,skills,preferred_roles,preferred_locations,minimum_notification_score")
        .eq("user_id", userId)
        .maybeSingle(),
      db.from("profile_embeddings").select("embedding,source_text").eq("user_id", userId).maybeSingle(),
      db.from("users").select("email").eq("id", userId).maybeSingle(),
    ]);

    if (!profileRow?.resume_json || !profileEmbeddingRow?.embedding) {
      continue;
    }

    const resume = resumeSchema.parse(profileRow.resume_json);
    const candidateProfile = candidateProfileSchema.parse((profileRow.candidate_profile_json ?? {}) as Record<string, unknown>);
    const resumeEmbedding = parseEmbedding(profileEmbeddingRow.embedding);
    const canUseSemanticScore =
      hasEnoughSemanticSignal(profileEmbeddingRow.source_text, resumeEmbedding) && jobEmbedding.length > 0;
    const cosine = canUseSemanticScore ? similarityService.cosineSimilarity(resumeEmbedding, jobEmbedding) : 0;
    const semanticSimilarity = Number.isFinite(cosine) ? Math.max(0, Math.min(1, cosine)) : 0;

    const requiredSkills = dedupeNonEmpty([...(normalizedJob.required_skills ?? []), ...(normalizedJob.technologies ?? [])]);
    const candidateSkills = dedupeNonEmpty([
      ...(profileRow?.skills ?? []),
      ...(resume.skills ?? []),
      ...(resume.technologies ?? []),
      ...(candidateProfile.skills ?? []),
      ...(candidateProfile.technologies ?? []),
    ]);
    const matchedSkills = countOverlap(candidateSkills, requiredSkills);
    const skillScore =
      requiredSkills.length === 0
        ? 0
        : Math.round((matchedSkills / requiredSkills.length) * 30);

    const preferredRoles = [...(profileRow?.preferred_roles ?? []), ...(candidateProfile.preferred_roles ?? [])];
    const roleSignal = dedupeNonEmpty([
      ...preferredRoles,
      candidateProfile.current_role ?? "",
      profileRow?.current_role ?? "",
      resume.current_role ?? "",
    ]);
    const jobRoleSignal = chooseJobRoleSignal(normalizedJob.role ?? "", normalizedJob.title ?? "", jobRow.title ?? "");
    const roleScore = computeRoleScore(roleSignal, jobRoleSignal);

    const requiredExperience = normalizedJob.experience_required ?? 0;
    const userExperience =
      candidateProfile.years_of_experience ?? profileRow?.years_of_experience ?? resume.years_of_experience ?? 0;
    const experienceScore =
      requiredExperience <= 0
        ? 0
        : userExperience + 1 >= requiredExperience
          ? 15
          : Math.max(0, Math.round((userExperience / requiredExperience) * 15));

    const jobLocations = dedupeNonEmpty([
      ...(normalizedJob.locations ?? []),
      normalizedJob.location ?? "",
      jobRow.location ?? "",
    ]);
    const resumeLocations = [
      ...(resume.locations ?? []),
      ...(profileRow?.preferred_locations ?? []),
      ...(candidateProfile.preferred_locations ?? []),
    ];
    const locationScore =
      jobLocations.some(isRemoteLocation) || hasLocationOverlap(resumeLocations, jobLocations)
        ? 10
        : 0;

    const semanticScore = Math.round(semanticSimilarity * 25);
    const finalScore = skillScore + roleScore + experienceScore + locationScore + semanticScore;

    const explanation = [
      `Skill match: ${matchedSkills}/${requiredSkills.length || 0}`,
      `Role score: ${roleScore}/20`,
      `Experience score: ${experienceScore}/15`,
      `Location score: ${locationScore}/10`,
      `Semantic score: ${semanticScore}/25`,
    ].join(" | ");

    await upsertMatch({
      user_id: userId,
      job_id: jobId,
      score: finalScore,
      match_score: finalScore,
      role_match: roleScore,
      skill_match: skillScore,
      experience_match: experienceScore,
      location_match: locationScore,
      embedding_similarity: Math.round(semanticSimilarity * 100),
      semantic_similarity: semanticSimilarity,
      skill_score: skillScore,
      role_score: roleScore,
      experience_score: experienceScore,
      location_score: locationScore,
      reasons: {
        matchedSkills,
        requiredSkills: requiredSkills.length,
        semanticSimilarity,
        semanticEnabled: canUseSemanticScore,
      },
      explanation,
      notification_sent: false,
      notification_threshold: profileRow?.minimum_notification_score ?? 70,
      email_sent: false,
      score_breakdown: {
        skillScore,
        roleScore,
        experienceScore,
        locationScore,
        semanticScore,
      },
    });
    matchesCreated += 1;

    const minimumNotificationScore = profileRow?.minimum_notification_score ?? 70;
    const shouldEmail = finalScore >= minimumNotificationScore;
    if (shouldEmail && userRow?.email) {
      await tasks.trigger("send-notification-task", { userId, jobId });
      notificationsQueued += 1;
      await writeSystemLog(
        "notification_triggered",
        { jobId, userId, score: finalScore, threshold: minimumNotificationScore },
        "job",
        jobId,
      );
    }

    await db
      .from("job_matches")
      .update({ notification_sent: shouldEmail, email_sent: false })
      .eq("job_id", jobId)
      .eq("user_id", userId);
  }

    await writeSystemLog(
    "matching_completed",
    {
      jobId,
      processedUsers: candidateUserIds.length,
      matchesCreated,
      notificationsQueued,
    },
    "job",
    jobId,
  );

    return {
      processedUsers: candidateUserIds.length,
      matchesCreated,
      notificationsQueued,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Matching failed";
    await writeSystemLog("matching_failed", { jobId, error: message }, "job", jobId);
    throw error;
  }
}
