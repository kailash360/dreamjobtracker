import { logger, task, tasks } from "@trigger.dev/sdk";
import crypto from "node:crypto";
import { parseCandidateProfile, parseResume, normalizeJob } from "../src/lib/ai/openai-service";
import { getDbClientOrThrow } from "../src/lib/db/client";
import { getProfileByUserId, upsertProfile } from "../src/lib/db/repositories/profile-repo";
import { getTrackedCompanies } from "../src/lib/db/repositories/company-repo";
import { logEmbeddingFailure, logParsingFailure, writeSystemLog } from "../src/lib/db/repositories/ai-repo";
import {
  FASTEMBED_DIMENSION,
  FASTEMBED_MODEL_NAME,
  buildCandidateProfileEmbeddingText,
  padEmbeddingToLegacyDimension,
} from "../src/lib/embeddings/EmbeddingService";
import type { NormalizedJobJson, ResumeJson } from "../src/lib/ai/schemas";
import { resumeSchema } from "../src/lib/ai/schemas";
import { matchUsersForJob } from "../src/lib/matching/match-users-for-job";
import { generateFastEmbedEmbedding } from "./fastembed-service";
import { cleanJobContent } from "../src/lib/jobs/job-content-cleaner";
import { buildJobEmbeddingDocument } from "../src/lib/jobs/JobEmbeddingBuilder";

function getTaskErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "Trigger task failed";
}

export const parseResumeTask = task({
  id: "parse-resume-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { userId: string; resumeText: string; resumeUrl?: string | null }) => {
    try {
      if (!payload.resumeText || !payload.resumeText.trim()) {
        await upsertProfile({
          user_id: payload.userId,
          resume_url: payload.resumeUrl ?? null,
          resume_parse_status: "failed",
          embedding_status: "FAILED",
        });
        throw new Error("Resume text is empty; skipping parse and embedding.");
      }
      const parsed = await parseResume(payload.resumeText);
      await upsertProfile({
        user_id: payload.userId,
        current_role: parsed.current_role ?? null,
        years_of_experience: parsed.years_of_experience ?? null,
        preferred_locations: parsed.locations ?? [],
        skills: parsed.skills ?? [],
        resume_url: payload.resumeUrl ?? null,
        resume_text: payload.resumeText,
        resume_json: parsed,
        resume_parse_status: "completed",
        resume_parse_retries: 0,
        embedding_status: "PENDING",
        last_resume_parsed_at: new Date().toISOString(),
      });
      await writeSystemLog("resume_parsed", { userId: payload.userId }, "profile", payload.userId);
      return parsed;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Resume parse failed";
      await logParsingFailure("profile", payload.userId, message);
      throw error;
    }
  },
});

export const generateResumeEmbeddingTask = task({
  id: "generate-resume-embedding-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { userId: string }) => {
    const profile = await getProfileByUserId(payload.userId);
    if (!profile) {
      throw new Error("Profile not found for embedding regeneration");
    }
    const parsed = resumeSchema.parse((profile.resume_json ?? {}) as ResumeJson);
    const trackedCompanies = await getTrackedCompanies(payload.userId);
    const db = getDbClientOrThrow();
    const embeddingText = buildCandidateProfileEmbeddingText({
      currentRole: profile.current_role ?? parsed.current_role,
      yearsOfExperience: profile.years_of_experience ?? parsed.years_of_experience,
      skills: profile.skills ?? parsed.skills,
      technologies: parsed.technologies,
      companies: parsed.companies,
      education: parsed.education,
      preferredRoles: profile.preferred_roles ?? [],
      preferredLocations: profile.preferred_locations ?? [],
      preferredJobTypes: profile.preferred_job_types ?? [],
      trackedCompanies: trackedCompanies.map((company) => company.name),
    });
    try {
      const candidateProfile = await parseCandidateProfile(embeddingText);
      const embedding = await generateFastEmbedEmbedding(embeddingText);
      await db.from("profile_embeddings").upsert({
        user_id: payload.userId,
        embedding,
        source_text: embeddingText,
        model: FASTEMBED_MODEL_NAME,
        embedding_dim: FASTEMBED_DIMENSION,
        generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await upsertProfile({
        user_id: payload.userId,
        candidate_profile_json: candidateProfile,
        embedding_status: "COMPLETED",
        embedding_updated_at: new Date().toISOString(),
      });
      await writeSystemLog(
        "embedding_generated",
        { userId: payload.userId, sourceDimension: FASTEMBED_DIMENSION },
        "profile",
        payload.userId,
      );
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Resume embedding generation failed";
      await logEmbeddingFailure("profile", payload.userId, FASTEMBED_MODEL_NAME, message);
      await writeSystemLog("embedding_failed", { userId: payload.userId, error: message }, "profile", payload.userId);
      await upsertProfile({
        user_id: payload.userId,
        embedding_status: "FAILED",
      });
      throw error;
    }
  },
});

export const regenerateCandidateProfileEmbeddingTask = task({
  id: "regenerate-candidate-profile-embedding-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { userId: string }) => {
    const embeddingResult = await tasks.triggerAndWait<typeof generateResumeEmbeddingTask>(generateResumeEmbeddingTask.id, {
      userId: payload.userId,
    });
    if (!embeddingResult.ok) {
      throw new Error(getTaskErrorMessage(embeddingResult.error));
    }
    return { success: true };
  },
});

export const processResumeTask = task({
  id: "process-resume-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { userId: string; resumeText: string; resumeUrl?: string | null }) => {
    logger.info("Processing resume", { userId: payload.userId });
    const parseResult = await tasks.triggerAndWait<typeof parseResumeTask>(parseResumeTask.id, payload);
    if (!parseResult.ok) {
      throw new Error(getTaskErrorMessage(parseResult.error));
    }
    const embeddingResult = await tasks.triggerAndWait<typeof generateResumeEmbeddingTask>(generateResumeEmbeddingTask.id, {
      userId: payload.userId,
    });
    if (!embeddingResult.ok) {
      throw new Error(getTaskErrorMessage(embeddingResult.error));
    }
    return { parsed: parseResult.output };
  },
});

export const cleanJobContentTask = task({
  id: "clean-job-content-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { jobId: string; rawHtml: string }) => {
    const db = getDbClientOrThrow();
    try {
      const cleanText = cleanJobContent(payload.rawHtml);
      await db
        .from("jobs")
        .update({
          raw_html: payload.rawHtml,
          clean_text: cleanText,
          updated_at: new Date().toISOString(),
        })
        .eq("id", payload.jobId);
      await writeSystemLog("job_content_cleaned", { jobId: payload.jobId }, "job", payload.jobId);
      return { cleanText };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Job content cleaning failed";
      await writeSystemLog("job_content_cleaning_failed", { jobId: payload.jobId, error: message }, "job", payload.jobId);
      throw error;
    }
  },
});

export const normalizeJobTask = task({
  id: "normalize-job-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { jobId: string; cleanText: string }) => {
    const db = getDbClientOrThrow();
    try {
      const normalized = await normalizeJob(payload.cleanText);
      await db
        .from("jobs")
        .update({
          normalized_json: normalized,
          normalization_status: "completed",
          normalized_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", payload.jobId);
      await writeSystemLog("job_parsed", { jobId: payload.jobId }, "job", payload.jobId);
      return normalized;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Job parsing failed";
      await logParsingFailure("job", payload.jobId, message);
      throw error;
    }
  },
});

export const generateJobEmbeddingTask = task({
  id: "generate-job-embedding-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { jobId: string; normalized: NormalizedJobJson }) => {
    const db = getDbClientOrThrow();
    try {
      const embeddingText = buildJobEmbeddingDocument(payload.normalized);
      const embedding = await generateFastEmbedEmbedding(embeddingText);
      await db.from("job_embeddings").upsert({
        job_id: payload.jobId,
        embedding: padEmbeddingToLegacyDimension(embedding),
        model: "BAAI/bge-small-en-v1.5",
        embedding_dim: FASTEMBED_DIMENSION,
        generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await db
        .from("jobs")
        .update({
          embedding_status: "completed",
          embedding_text: embeddingText,
          updated_at: new Date().toISOString(),
          model_version: "BAAI/bge-small-en-v1.5",
        })
        .eq("id", payload.jobId);
      await writeSystemLog("embedding_generated", { jobId: payload.jobId }, "job", payload.jobId);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Job embedding generation failed";
      await logEmbeddingFailure("job", payload.jobId, "BAAI/bge-small-en-v1.5", message);
      await writeSystemLog("embedding_failed", { jobId: payload.jobId, error: message }, "job", payload.jobId);
      throw error;
    }
  },
});

export const processJobAiTask = task({
  id: "process-job-ai-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { jobId: string; description: string }) => {
    const db = getDbClientOrThrow();
    const aiInputHash = payload.description
      ? crypto.createHash("sha256").update(payload.description).digest("hex")
      : null;
    if (aiInputHash) {
      const { data: jobRow } = await db
        .from("jobs")
        .select("ai_input_hash,normalization_status,embedding_status")
        .eq("id", payload.jobId)
        .maybeSingle();
      const isCachedComplete =
        jobRow?.ai_input_hash === aiInputHash &&
        jobRow?.normalization_status === "completed" &&
        jobRow?.embedding_status === "completed";
      if (isCachedComplete) {
        await writeSystemLog("job_ai_cache_hit", { jobId: payload.jobId }, "job", payload.jobId);
        await tasks.trigger("match-users-for-job-task", { jobId: payload.jobId });
        return { success: true, cacheHit: true };
      }
    }
    const cleanResult = await tasks.triggerAndWait<typeof cleanJobContentTask>(cleanJobContentTask.id, {
      jobId: payload.jobId,
      rawHtml: payload.description,
    });
    if (!cleanResult.ok) {
      throw new Error(getTaskErrorMessage(cleanResult.error));
    }
    const normalizeResult = await tasks.triggerAndWait<typeof normalizeJobTask>(normalizeJobTask.id, {
      jobId: payload.jobId,
      cleanText: cleanResult.output.cleanText,
    });
    if (!normalizeResult.ok) {
      throw new Error(getTaskErrorMessage(normalizeResult.error));
    }

    const embeddingResult = await tasks.triggerAndWait<typeof generateJobEmbeddingTask>(generateJobEmbeddingTask.id, {
      jobId: payload.jobId,
      normalized: normalizeResult.output,
    });
    if (!embeddingResult.ok) {
      throw new Error(getTaskErrorMessage(embeddingResult.error));
    }

    if (aiInputHash) {
      await db
        .from("jobs")
        .update({
          ai_input_hash: aiInputHash,
          updated_at: new Date().toISOString(),
        })
        .eq("id", payload.jobId);
    }

    await tasks.trigger("match-users-for-job-task", { jobId: payload.jobId });

    return { success: true };
  },
});

export const matchUsersForJobTask = task({
  id: "match-users-for-job-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { jobId: string }) => {
    return matchUsersForJob(payload.jobId);
  },
});

export const sendNotificationTask = task({
  id: "send-notification-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { userId: string; jobId: string }) => {
    const db = getDbClientOrThrow();
    const dedupKey = `match:${payload.jobId}:${payload.userId}`;
    const { data: existingNotification } = await db
      .from("notifications")
      .select("id")
      .eq("dedup_key", dedupKey)
      .maybeSingle();
    if (existingNotification?.id) {
      return { queued: false };
    }

    await db.from("notifications").insert({
      user_id: payload.userId,
      job_id: payload.jobId,
      status: "pending",
      dedup_key: dedupKey,
    });
    return { queued: true };
  },
});
