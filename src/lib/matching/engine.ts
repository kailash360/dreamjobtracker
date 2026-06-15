import { computeMatchScore } from "@/lib/matching/score";
import type { NormalizedJobJson, ResumeJson } from "@/lib/ai/schemas";

function overlapCount(a: string[], b: string[]): number {
  const left = new Set(a.map((item) => item.toLowerCase()));
  return b.filter((item) => left.has(item.toLowerCase())).length;
}

export function calculateMatch(
  resume: ResumeJson,
  job: NormalizedJobJson,
  embeddingSimilarity: number,
) {
  const roleMatch = resume.current_role && job.role
    ? (resume.current_role.toLowerCase().includes(job.role.toLowerCase()) ? 100 : 40)
    : 50;
  const requiredSkills = job.required_skills ?? [];
  const skillOverlap = overlapCount(resume.skills, requiredSkills);
  const skillMatch = requiredSkills.length > 0 ? Math.min(100, Math.round((skillOverlap / requiredSkills.length) * 100)) : 50;
  const experienceMatch =
    resume.years_of_experience >= job.experience_required
      ? 100
      : Math.max(30, Math.round((resume.years_of_experience / Math.max(1, job.experience_required)) * 100));
  const locationMatch = overlapCount(resume.locations, job.locations) > 0 ? 100 : 40;
  const embedding = Math.max(0, Math.min(100, embeddingSimilarity));

  const score = computeMatchScore({
    roleMatch,
    skillMatch,
    experienceMatch,
    locationMatch,
    embeddingSimilarity: embedding,
  });

  const reasons: string[] = [];
  if (skillOverlap > 0) reasons.push(`Matched ${skillOverlap} required skills`);
  if (experienceMatch >= 80) reasons.push("Experience level is aligned");
  if (locationMatch >= 80) reasons.push("Preferred location matched");

  return {
    score,
    breakdown: { roleMatch, skillMatch, experienceMatch, locationMatch, embeddingSimilarity: embedding },
    reasons,
  };
}
