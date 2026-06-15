import { getDbClient } from "@/lib/db/client";
import { extractTextFromFile } from "@/lib/ai/extract-text";
import { generateEmbedding, normalizeJob, parseResume } from "@/lib/ai/openai-service";
import { upsertProfile } from "@/lib/db/repositories/profile-repo";
import { upsertJob } from "@/lib/db/repositories/job-repo";
import type { Json } from "@/types/db";

export async function processResumeUpload(userId: string, file: File, resumeUrl?: string) {
  const text = await extractTextFromFile(file);
  const parsed = await parseResume(text);
  const embedding = await generateEmbedding(text);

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
    await db.from("profile_embeddings").upsert({
      user_id: userId,
      embedding,
      model: "text-embedding-3-small",
      generated_at: new Date().toISOString(),
    });
  }

  return {
    profileId: profile.id,
    parsed,
  };
}

export async function processJobNormalization(jobId: string, description: string) {
  const normalized = await normalizeJob(description);
  const embedding = await generateEmbedding(description);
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
    await db.from("job_embeddings").upsert({
      job_id: jobId,
      embedding,
      model: "text-embedding-3-small",
      generated_at: new Date().toISOString(),
    });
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
  const normalized = await normalizeJob(payload.description);
  const embedding = await generateEmbedding(payload.description);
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
    await db.from("job_embeddings").upsert({
      job_id: job.id,
      embedding,
      model: "text-embedding-3-small",
      generated_at: new Date().toISOString(),
    });
  }

  return job;
}
