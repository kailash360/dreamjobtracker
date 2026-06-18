import { getDbClientOrThrow } from "@/lib/db/client";
import { CompanySubscribersRetriever } from "./CandidateRetriever";
import { CosineSimilarityService } from "./SimilarityService";
import { upsertMatch } from "@/lib/db/repositories/job-repo";
import { candidateProfileSchema, normalizedJobSchema, resumeSchema } from "@/lib/ai/schemas";
import { writeSystemLog } from "@/lib/db/repositories/ai-repo";
import { tasks } from "@trigger.dev/sdk";
import { FASTEMBED_DIMENSION } from "@/lib/embeddings/EmbeddingService";
import { classifyRoleTitle, hasEngineeringNegativeKeyword } from "@/lib/roles/RoleClassifier";

type MatchingResult = {
  processedUsers: number;
  matchesCreated: number;
  notificationsQueued: number;
};

function normalizeFamily(value: string) {
  return value.trim().toLowerCase();
}

function isEngineeringFamily(family: string) {
  return (
    family.includes("engineering") ||
    family === "machine_learning" ||
    family === "data_engineering" ||
    family === "devops" ||
    family === "sre" ||
    family === "security" ||
    family === "qa"
  );
}

function parseEmbedding(value: unknown): number[] {
  const normalizeLength = (vector: number[]) => {
    if (vector.length === 0) return vector;
    if (vector.length > FASTEMBED_DIMENSION) return vector.slice(0, FASTEMBED_DIMENSION);
    return vector;
  };
  if (Array.isArray(value)) {
    return normalizeLength(value.filter((entry): entry is number => typeof entry === "number"));
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return normalizeLength(parsed.filter((entry): entry is number => typeof entry === "number"));
      }
    } catch {
      return [];
    }
  }
  return [];
}

function hasEnoughSemanticSignal(sourceText: string | null | undefined, vector: number[]) {
  if (!sourceText) return vector.length > 0;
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

function normalizeRoleText(input: string) {
  return input.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function inferRoleDomains(input: string) {
  const text = normalizeRoleText(input);
  if (!text) return new Set<string>();
  const domains = new Set<string>();
  if (/\b(engineer|engineering|developer|software|sde|swe|backend|frontend|full stack|platform|devops|site reliability|sre)\b/.test(text)) domains.add("technical");
  if (/\b(data scientist|data science|machine learning|ml engineer|ai engineer|analytics|analyst|bi|business intelligence)\b/.test(text)) domains.add("data");
  if (/\b(product manager|product management|program manager|project manager|scrum)\b/.test(text)) domains.add("product");
  if (/\b(designer|design|ux|ui|research)\b/.test(text)) domains.add("design");
  if (/\b(finance|financial|accounting|treasury|audit|tax|banking|investment|operations|business|sales|marketing|compliance|legal|hr|human resources)\b/.test(text)) domains.add("business");
  return domains;
}

function computeRoleBaselineScore(roleSignals: string[], jobRoleSignal: string) {
  const jobDomains = inferRoleDomains(jobRoleSignal);
  const candidateDomains = new Set<string>();
  for (const role of roleSignals) {
    for (const domain of inferRoleDomains(role)) {
      candidateDomains.add(domain);
    }
  }
  if (jobDomains.size === 0 || candidateDomains.size === 0) return 14;
  for (const domain of candidateDomains) {
    if (jobDomains.has(domain)) return 20;
  }
  return 6;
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

function computeSkillScore(matchedSkills: number, requiredSkillsCount: number) {
  if (requiredSkillsCount <= 0) return 0;
  const coverage = matchedSkills / requiredSkillsCount;
  if (coverage >= 0.9) return 30;
  if (coverage >= 0.7) return 27;
  if (coverage >= 0.5) return 22;
  if (coverage >= 0.3) return 16;
  return Math.max(0, Math.round(coverage * 15));
}

function computeExperienceScore(requiredExperience: number, userExperience: number) {
  if (requiredExperience <= 0) return 9;
  if (requiredExperience <= 3) {
    if (userExperience >= 3) return 15; // max
    if (userExperience >= 2) return 11; // upper average
    return 0;
  }
  const gap = requiredExperience - userExperience;
  if (gap <= 0) return 15;
  if (gap === 1) return 14; // score-1
  if (gap === 2) return 11; // upper average
  if (gap === 3) return 8; // low average
  return 5;
}

export async function matchUsersForJob(jobId: string): Promise<MatchingResult> {
  const db = getDbClientOrThrow();
  const retriever = new CompanySubscribersRetriever();
  const similarityService = new CosineSimilarityService();

  await writeSystemLog("matching_started", { jobId }, "job", jobId);

  try {
  const { data: jobRow, error: jobError } = await db
    .from("jobs")
    .select("id,company_id,title,apply_url,location,normalized_json,role_family,role_subfamily")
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
  const inferredJobRole = classifyRoleTitle(normalizedJob.role || normalizedJob.title || jobRow.title || "");
  const jobRoleFamily = normalizeFamily(jobRow.role_family || normalizedJob.role_family || inferredJobRole.roleFamily);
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
        .select("resume_json,candidate_profile_json,current_role,current_role_family,years_of_experience,skills,preferred_roles,preferred_role_families,preferred_locations,minimum_notification_score")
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

    const inferredCandidateRole = classifyRoleTitle(
      candidateProfile.current_role || profileRow?.current_role || resume.current_role || "",
    );
    const preferredRoleFamiliesRaw = dedupeNonEmpty([
      ...(profileRow?.preferred_role_families ?? []),
      ...(candidateProfile.preferred_role_families ?? []),
      profileRow?.current_role_family ?? "",
      candidateProfile.current_role_family ?? "",
      inferredCandidateRole.roleFamily,
    ]);
    const preferredRoleFamilies = preferredRoleFamiliesRaw.map(normalizeFamily);
    const roleFamilyAllowed =
      preferredRoleFamilies.length === 0 || preferredRoleFamilies.includes(jobRoleFamily);
    const candidateHasEngineeringPreference = preferredRoleFamilies.some((family) => isEngineeringFamily(family));
    const negativeKeywordBlocked =
      candidateHasEngineeringPreference &&
      hasEngineeringNegativeKeyword(normalizedJob.role || normalizedJob.title || jobRow.title || "");
    if (!roleFamilyAllowed || negativeKeywordBlocked) {
      const rejectionReason = negativeKeywordBlocked ? "NEGATIVE_KEYWORD_MATCH" : "ROLE_FAMILY_MISMATCH";
      await upsertMatch({
        user_id: userId,
        job_id: jobId,
        score: 0,
        match_score: 0,
        role_match: 0,
        skill_match: 0,
        experience_match: 0,
        location_match: 0,
        embedding_similarity: 0,
        semantic_similarity: 0,
        skill_score: 0,
        role_score: 0,
        experience_score: 0,
        location_score: 0,
        reasons: {
          roleFamily: jobRoleFamily,
          preferredRoleFamilies,
          rejected: true,
        },
        explanation: rejectionReason,
        notification_sent: false,
        notification_threshold: profileRow?.minimum_notification_score ?? 70,
        email_sent: false,
        score_breakdown: {
          skillScore: 0,
          roleScore: 0,
          experienceScore: 0,
          locationScore: 0,
          semanticScore: 0,
        },
        match_rejection_reason: rejectionReason,
      });
      await writeSystemLog(
        "role_family_rejected",
        { jobId, userId, jobRoleFamily, preferredRoleFamilies, rejectionReason },
        "job",
        jobId,
      );
      continue;
    }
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
    const skillScore = computeSkillScore(matchedSkills, requiredSkills.length);

    const preferredRoles = [...(profileRow?.preferred_roles ?? []), ...(candidateProfile.preferred_roles ?? [])];
    const roleSignals = dedupeNonEmpty([
      ...preferredRoles,
      candidateProfile.current_role ?? "",
      profileRow?.current_role ?? "",
      resume.current_role ?? "",
    ]);
    const jobRoleSignal = normalizedJob.role ?? normalizedJob.title ?? jobRow.title ?? "";
    const roleScore = computeRoleBaselineScore(roleSignals, jobRoleSignal);

    const requiredExperience = normalizedJob.experience_required ?? 0;
    const userExperience =
      candidateProfile.years_of_experience ?? profileRow?.years_of_experience ?? resume.years_of_experience ?? 0;
    const experienceScore = computeExperienceScore(requiredExperience, userExperience);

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
      `Role baseline: ${roleScore}/20`,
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
      match_rejection_reason: null,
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
