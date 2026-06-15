import { logger, task, tasks } from "@trigger.dev/sdk";
import { parseResume, normalizeJob, generateEmbedding } from "../src/lib/ai/openai-service";
import { getDbClientOrThrow } from "../src/lib/db/client";
import { upsertProfile } from "../src/lib/db/repositories/profile-repo";
import { logEmbeddingFailure, logParsingFailure, writeSystemLog } from "../src/lib/db/repositories/ai-repo";
import {
  FASTEMBED_DIMENSION,
  LEGACY_VECTOR_DIMENSION,
  buildJobEmbeddingText,
  buildResumeEmbeddingText,
  padEmbeddingToLegacyDimension,
} from "../src/lib/embeddings/EmbeddingService";
import type { NormalizedJobJson, ResumeJson } from "../src/lib/ai/schemas";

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
  run: async (payload: { userId: string; resumeText: string; parsed: ResumeJson }) => {
    const db = getDbClientOrThrow();
    const embeddingText = buildResumeEmbeddingText({
      currentRole: payload.parsed.current_role,
      yearsOfExperience: payload.parsed.years_of_experience,
      skills: payload.parsed.skills,
      technologies: payload.parsed.technologies,
      locations: payload.parsed.locations,
      summary: payload.parsed.summary,
    });
    try {
      const embedding = await generateEmbedding(embeddingText || payload.resumeText);
      await db.from("profile_embeddings").upsert({
        user_id: payload.userId,
        embedding: padEmbeddingToLegacyDimension(embedding),
        model: "BAAI/bge-small-en-v1.5",
        embedding_dim: FASTEMBED_DIMENSION,
        generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await writeSystemLog(
        "embedding_generated",
        { userId: payload.userId, sourceDimension: FASTEMBED_DIMENSION, storedDimension: LEGACY_VECTOR_DIMENSION },
        "profile",
        payload.userId,
      );
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Resume embedding generation failed";
      await logEmbeddingFailure("profile", payload.userId, "BAAI/bge-small-en-v1.5", message);
      await writeSystemLog("embedding_failed", { userId: payload.userId, error: message }, "profile", payload.userId);
      throw error;
    }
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
      resumeText: payload.resumeText,
      parsed: parseResult.output,
    });
    if (!embeddingResult.ok) {
      throw new Error(getTaskErrorMessage(embeddingResult.error));
    }
    return { parsed: parseResult.output };
  },
});

export const parseJobTask = task({
  id: "parse-job-task",
  retry: { maxAttempts: 3 },
  run: async (payload: { jobId: string; description: string }) => {
    const db = getDbClientOrThrow();
    try {
      const normalized = await normalizeJob(payload.description);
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
  run: async (payload: { jobId: string; description: string; normalized: NormalizedJobJson }) => {
    const db = getDbClientOrThrow();
    try {
      const embeddingText = buildJobEmbeddingText({
        role: payload.normalized.role,
        requiredSkills: payload.normalized.required_skills,
        preferredSkills: payload.normalized.preferred_skills,
        locations: payload.normalized.locations,
        description: payload.description,
      });
      const embedding = await generateEmbedding(embeddingText);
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
    const parseResult = await tasks.triggerAndWait<typeof parseJobTask>(parseJobTask.id, payload);
    if (!parseResult.ok) {
      throw new Error(getTaskErrorMessage(parseResult.error));
    }

    const embeddingResult = await tasks.triggerAndWait<typeof generateJobEmbeddingTask>(generateJobEmbeddingTask.id, {
      jobId: payload.jobId,
      description: payload.description,
      normalized: parseResult.output,
    });
    if (!embeddingResult.ok) {
      throw new Error(getTaskErrorMessage(embeddingResult.error));
    }

    return { success: true };
  },
});
