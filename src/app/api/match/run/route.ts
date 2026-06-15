import { getAuthContext } from "@/lib/auth/session";
import { calculateMatch } from "@/lib/matching/engine";
import { generateMatchExplanation } from "@/lib/ai/explanations";
import { upsertMatch } from "@/lib/db/repositories/job-repo";
import { notifyUserForMatch } from "@/lib/notifications/service";
import { normalizedJobSchema, resumeSchema } from "@/lib/ai/schemas";
import { getDbClient } from "@/lib/db/client";
import { calculateSemanticSimilarityPercent } from "@/lib/matching/semantic";

export async function POST(request: Request) {
  const { user } = await getAuthContext();
  if (!user?.email) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const payload = (await request.json()) as {
    jobId?: string;
    job?: unknown;
    resume?: unknown;
    embeddingSimilarity?: number;
    company?: string;
    applyLink?: string;
  };

  if (!payload.jobId || !payload.job || !payload.resume || !payload.company || !payload.applyLink) {
    return Response.json({ success: false, error: "Missing required fields" }, { status: 400 });
  }

  const job = normalizedJobSchema.parse(payload.job);
  const resume = resumeSchema.parse(payload.resume);
  let embeddingSimilarity = payload.embeddingSimilarity ?? 50;
  const db = getDbClient();
  if (db) {
    const [{ data: profileEmbedding }, { data: jobEmbedding }] = await Promise.all([
      db.from("profile_embeddings").select("embedding").eq("user_id", user.id).maybeSingle(),
      db.from("job_embeddings").select("embedding").eq("job_id", payload.jobId).maybeSingle(),
    ]);
    if (profileEmbedding?.embedding && jobEmbedding?.embedding) {
      embeddingSimilarity = calculateSemanticSimilarityPercent(jobEmbedding.embedding, profileEmbedding.embedding);
    }
  }

  const result = calculateMatch(resume, job, embeddingSimilarity);
  const requiredSkills = job.required_skills ?? [];
  const missingSkills = requiredSkills.filter(
    (skill) => !resume.skills.some((profileSkill) => profileSkill.toLowerCase() === skill.toLowerCase()),
  );

  const explanation = await generateMatchExplanation({
    score: result.score,
    reasons: result.reasons,
    missingSkills,
    role: job.role,
  });

  const match = await upsertMatch({
    user_id: user.id,
    job_id: payload.jobId,
    score: result.score,
    role_match: result.breakdown.roleMatch,
    skill_match: result.breakdown.skillMatch,
    experience_match: result.breakdown.experienceMatch,
    location_match: result.breakdown.locationMatch,
    embedding_similarity: result.breakdown.embeddingSimilarity,
    reasons: result.reasons,
    explanation,
  });

  const notification = await notifyUserForMatch({
    userId: user.id,
    userEmail: user.email,
    jobId: payload.jobId,
    company: payload.company,
    role: job.role,
    score: result.score,
    explanation,
    applyLink: payload.applyLink,
  });

  return Response.json({ success: true, match, notification });
}
