import { computeMatchScore } from "@/lib/matching/score";
import type { NormalizedJobJson, ResumeJson } from "@/lib/ai/schemas";

function overlapCount(a: string[], b: string[]): number {
  const left = new Set(a.map((item) => item.toLowerCase()));
  return b.filter((item) => left.has(item.toLowerCase())).length;
}

function computeSkillMatchPercent(matchedSkills: number, requiredSkillsCount: number) {
  if (requiredSkillsCount <= 0) return 50;
  const coverage = matchedSkills / requiredSkillsCount;
  if (coverage >= 0.9) return 100;
  if (coverage >= 0.7) return 90;
  if (coverage >= 0.5) return 75;
  if (coverage >= 0.3) return 60;
  return Math.max(20, Math.round(coverage * 60));
}

function computeExperienceMatchPercent(requiredExperience: number, userExperience: number) {
  if (requiredExperience <= 0) return 60;
  if (requiredExperience <= 3) {
    if (userExperience >= 3) return 100;
    if (userExperience >= 2) return 73;
    return 0;
  }
  const gap = requiredExperience - userExperience;
  if (gap <= 0) return 100;
  if (gap === 1) return 99; // score-1
  if (gap === 2) return 73; // upper average
  if (gap === 3) return 53; // low average
  return 33;
}

export function calculateMatch(
  resume: ResumeJson,
  job: NormalizedJobJson,
  embeddingSimilarity: number,
) {
  // Role naming varies by company; neutralize role factor for everyone.
  const roleMatch = 100;
  const requiredSkills = job.required_skills ?? [];
  const skillOverlap = overlapCount(resume.skills, requiredSkills);
  const skillMatch = computeSkillMatchPercent(skillOverlap, requiredSkills.length);
  const experienceMatch = computeExperienceMatchPercent(job.experience_required, resume.years_of_experience);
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
