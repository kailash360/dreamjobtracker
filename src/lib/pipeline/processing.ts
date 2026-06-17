import { getDbClient } from "@/lib/db/client";
import { extractTextFromFile } from "@/lib/ai/extract-text";
import { generateEmbedding, normalizeJob, parseResume } from "@/lib/ai/openai-service";
import { upsertProfile } from "@/lib/db/repositories/profile-repo";
import { upsertJob } from "@/lib/db/repositories/job-repo";
import type { Json } from "@/types/db";
import {
  FASTEMBED_DIMENSION,
  FASTEMBED_MODEL_NAME,
  LEGACY_VECTOR_DIMENSION,
  buildCandidateProfileEmbeddingText,
  buildJobEmbeddingText,
  padEmbeddingToLegacyDimension,
} from "@/lib/embeddings/EmbeddingService";
import { logEmbeddingFailure, logParsingFailure, writeSystemLog } from "@/lib/db/repositories/ai-repo";

export async function processResumeUpload(userId: string, file: File, resumeUrl?: string) {
  const text = await extractTextFromFile(file);
  let parsed;
  try {
    parsed = await parseResume(text);
    await writeSystemLog("resume_parsed", { userId }, "profile", userId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Resume parse failed";
    await logParsingFailure("profile", userId, message);
    throw error;
  }

  const profile = await upsertProfile({
    user_id: userId,
    current_role: parsed.current_role ?? null,
    years_of_experience: parsed.years_of_experience ?? null,
    preferred_locations: parsed.locations ?? [],
    skills: parsed.skills ?? [],
    resume_url: resumeUrl ?? null,
    resume_text: text,
    resume_json: parsed,
    resume_parse_status: "completed",
    resume_parse_retries: 0,
    last_resume_parsed_at: new Date().toISOString(),
  });

  const db = getDbClient();
  if (db) {
    try {
      const { data: trackedCompanies } = await db
        .from("user_companies")
        .select("companies(name)")
        .eq("user_id", userId);
      const embeddingInput = buildCandidateProfileEmbeddingText({
        currentRole: profile.current_role ?? parsed.current_role,
        yearsOfExperience: profile.years_of_experience ?? parsed.years_of_experience,
        skills: profile.skills ?? parsed.skills,
        technologies: parsed.technologies,
        companies: parsed.companies,
        education: parsed.education,
        preferredRoles: profile.preferred_roles ?? [],
        preferredLocations: profile.preferred_locations ?? [],
        preferredJobTypes: profile.preferred_job_types ?? [],
        trackedCompanies: (trackedCompanies ?? [])
          .map((row) => (row as { companies?: { name?: string } | Array<{ name?: string }> }).companies)
          .flatMap((companyEntry) =>
            Array.isArray(companyEntry)
              ? companyEntry.map((item) => item.name ?? "").filter(Boolean)
              : companyEntry?.name
                ? [companyEntry.name]
                : [],
          ),
      });
      const embedding = await generateEmbedding(embeddingInput);
      await db.from("profile_embeddings").upsert({
        user_id: userId,
        embedding: padEmbeddingToLegacyDimension(embedding),
        source_text: embeddingInput,
        model: FASTEMBED_MODEL_NAME,
        embedding_dim: LEGACY_VECTOR_DIMENSION,
        generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await writeSystemLog(
        "embedding_generated",
        {
          userId,
          sourceDimension: FASTEMBED_DIMENSION,
          storedDimension: LEGACY_VECTOR_DIMENSION,
        },
        "profile",
        userId,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Resume embedding generation failed";
      await logEmbeddingFailure("profile", userId, "BAAI/bge-small-en-v1.5", message);
      await writeSystemLog("embedding_failed", { userId, error: message }, "profile", userId);
      throw error;
    }
  }

  return {
    profileId: profile.id,
    parsed,
  };
}

export async function processJobNormalization(jobId: string, description: string) {
  let normalized;
  try {
    normalized = await normalizeJob(description);
    await writeSystemLog("job_parsed", { jobId }, "job", jobId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Job parsing failed";
    await logParsingFailure("job", jobId, message);
    throw error;
  }
  const embeddingInput = buildJobEmbeddingText({
    role: normalized.role,
    requiredSkills: normalized.required_skills,
    preferredSkills: normalized.preferred_skills,
    locations: normalized.locations,
    description,
  });
  const db = getDbClient();

  if (db) {
    await db
      .from("jobs")
      .update({
        normalized_json: normalized,
        normalization_status: "completed",
        normalized_at: new Date().toISOString(),
      })
      .eq("id", jobId);
    try {
      const embedding = await generateEmbedding(embeddingInput);
      await db.from("job_embeddings").upsert({
        job_id: jobId,
        embedding: padEmbeddingToLegacyDimension(embedding),
        model: "BAAI/bge-small-en-v1.5",
        embedding_dim: FASTEMBED_DIMENSION,
        generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await writeSystemLog(
        "embedding_generated",
        { jobId, sourceDimension: FASTEMBED_DIMENSION, storedDimension: LEGACY_VECTOR_DIMENSION },
        "job",
        jobId,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Job embedding generation failed";
      await logEmbeddingFailure("job", jobId, "BAAI/bge-small-en-v1.5", message);
      await writeSystemLog("embedding_failed", { jobId, error: message }, "job", jobId);
      throw error;
    }
  }

  return normalized;
}

export async function createAndNormalizeJob(payload: {
  companyId: string;
  title: string;
  description: string;
  applyUrl: string;
  location?: string | null;
  postedAt?: string | null;
  sourceProvider?: string | null;
  externalJobId?: string | null;
  rawJson?: Record<string, unknown> | null;
}) {
  let normalized;
  try {
    normalized = await normalizeJob(payload.description);
    await writeSystemLog(
      "job_parsed",
      {
        companyId: payload.companyId,
        title: payload.title,
        sourceProvider: payload.sourceProvider,
      },
      "company",
      payload.companyId,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Job parsing failed";
    await logParsingFailure("company", payload.companyId, message);
    throw error;
  }
  const job = await upsertJob({
    company_id: payload.companyId,
    title: payload.title,
    description: payload.description,
    apply_url: payload.applyUrl,
    location: payload.location ?? null,
    posted_at: payload.postedAt ?? new Date().toISOString(),
    source_provider: payload.sourceProvider ?? null,
    external_job_id: payload.externalJobId ?? null,
    raw_json: (payload.rawJson ?? null) as Json,
    normalized_json: normalized as Json,
    normalization_status: "completed",
    embedding_status: "completed",
    normalized_at: new Date().toISOString(),
    model_version: "text-embedding-3-small",
  });

  const db = getDbClient();
  if (db) {
    const embeddingInput = buildJobEmbeddingText({
      role: normalized.role,
      requiredSkills: normalized.required_skills,
      preferredSkills: normalized.preferred_skills,
      locations: normalized.locations,
      description: payload.description,
    });
    try {
      const embedding = await generateEmbedding(embeddingInput);
      await db.from("job_embeddings").upsert({
        job_id: job.id,
        embedding: padEmbeddingToLegacyDimension(embedding),
        model: "BAAI/bge-small-en-v1.5",
        embedding_dim: FASTEMBED_DIMENSION,
        generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await writeSystemLog("embedding_generated", { jobId: job.id }, "job", job.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Job embedding generation failed";
      await logEmbeddingFailure("job", job.id, "BAAI/bge-small-en-v1.5", message);
      await writeSystemLog("embedding_failed", { jobId: job.id, error: message }, "job", job.id);
      throw error;
    }
  }

  return job;
}
