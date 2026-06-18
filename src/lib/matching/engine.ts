import { computeMatchScore } from "@/lib/matching/score";
import type { NormalizedJobJson, ResumeJson } from "@/lib/ai/schemas";
import { classifyRoleTitle } from "@/lib/roles/RoleClassifier";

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

function computeRoleBaselinePercent(candidateRole: string, jobRole: string) {
  const candidateDomains = inferRoleDomains(candidateRole);
  const jobDomains = inferRoleDomains(jobRole);
  if (candidateDomains.size === 0 || jobDomains.size === 0) return 70;
  for (const domain of candidateDomains) {
    if (jobDomains.has(domain)) return 100;
  }
  return 30;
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
  const candidateFamilies = (resume as { preferred_role_families?: string[] }).preferred_role_families ?? [];
  const inferredJobRoleFamily = classifyRoleTitle(job.role ?? job.title ?? "").roleFamily;
  const jobRoleFamily = job.role_family || inferredJobRoleFamily;
  if (candidateFamilies.length > 0 && !candidateFamilies.includes(jobRoleFamily)) {
    return {
      score: 0,
      breakdown: { roleMatch: 0, skillMatch: 0, experienceMatch: 0, locationMatch: 0, embeddingSimilarity: 0 },
      reasons: ["ROLE_FAMILY_MISMATCH"],
    };
  }

  const roleMatch = computeRoleBaselinePercent(resume.current_role ?? "", job.role ?? job.title ?? "");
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
