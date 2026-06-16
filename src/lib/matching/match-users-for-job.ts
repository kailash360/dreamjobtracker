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

function countOverlap(a: string[], b: string[]): number {
  const left = new Set(a.map((item) => item.toLowerCase()));
  return b.filter((item) => left.has(item.toLowerCase())).length;
}

function isRemoteLocation(input: string) {
  const value = input.toLowerCase();
  return value.includes("remote") || value.includes("anywhere");
}

export async function matchUsersForJob(jobId: string): Promise<MatchingResult> {
  const db = getDbClientOrThrow();
  const retriever = new CompanySubscribersRetriever();
  const similarityService = new CosineSimilarityService();

  await writeSystemLog("matching_started", { jobId }, "job", jobId);

  try {
  const { data: jobRow, error: jobError } = await db
    .from("jobs")
    .select("id,company_id,title,apply_url,normalized_json")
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
      db.from("profile_embeddings").select("embedding").eq("user_id", userId).maybeSingle(),
      db.from("users").select("email").eq("id", userId).maybeSingle(),
    ]);

    if (!profileRow?.resume_json || !profileEmbeddingRow?.embedding) {
      continue;
    }

    const resume = resumeSchema.parse(profileRow.resume_json);
    const candidateProfile = candidateProfileSchema.parse((profileRow.candidate_profile_json ?? {}) as Record<string, unknown>);
    const resumeEmbedding = parseEmbedding(profileEmbeddingRow.embedding);
    const cosine = similarityService.cosineSimilarity(resumeEmbedding, jobEmbedding);
    const semanticSimilarity = Math.max(0, Math.min(1, cosine));

    const requiredSkills = normalizedJob.required_skills ?? [];
    const candidateSkills = [...(candidateProfile.skills ?? []), ...(candidateProfile.technologies ?? [])];
    const matchedSkills = countOverlap(candidateSkills, requiredSkills);
    const skillScore =
      requiredSkills.length === 0
        ? 0
        : Math.round((matchedSkills / requiredSkills.length) * 30);

    const preferredRoles = [...(profileRow?.preferred_roles ?? []), ...(candidateProfile.preferred_roles ?? [])];
    const roleSignal = [...preferredRoles, candidateProfile.current_role ?? resume.current_role ?? ""].filter(Boolean);
    const normalizedRole = (normalizedJob.role ?? "").trim().toLowerCase();
    const roleScore =
      !normalizedRole
        ? 0
        : roleSignal.some((role) => role.toLowerCase() === normalizedRole)
        ? 20
        : roleSignal.some((role) => role.toLowerCase().includes(normalizedRole))
          ? 15
          : 0;

    const requiredExperience = normalizedJob.experience_required ?? 0;
    const userExperience = candidateProfile.years_of_experience ?? resume.years_of_experience ?? 0;
    const experienceScore =
      requiredExperience <= 0
        ? 0
        : userExperience >= requiredExperience
          ? 15
          : Math.max(0, Math.round((userExperience / requiredExperience) * 15));

    const jobLocations = normalizedJob.locations ?? [];
    const resumeLocations = [
      ...(resume.locations ?? []),
      ...(profileRow?.preferred_locations ?? []),
      ...(candidateProfile.preferred_locations ?? []),
    ];
    const locationScore =
      jobLocations.some(isRemoteLocation) || countOverlap(resumeLocations, jobLocations) > 0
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
