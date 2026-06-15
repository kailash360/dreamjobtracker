const WEIGHTS = {
  roleMatch: 20,
  skillMatch: 30,
  experienceMatch: 15,
  locationMatch: 10,
  embeddingSimilarity: 25,
} as const;

export interface MatchBreakdown {
  roleMatch: number;
  skillMatch: number;
  experienceMatch: number;
  locationMatch: number;
  embeddingSimilarity: number;
}

export function computeMatchScore(input: MatchBreakdown): number {
  const weighted =
    input.roleMatch * (WEIGHTS.roleMatch / 100) +
    input.skillMatch * (WEIGHTS.skillMatch / 100) +
    input.experienceMatch * (WEIGHTS.experienceMatch / 100) +
    input.locationMatch * (WEIGHTS.locationMatch / 100) +
    input.embeddingSimilarity * (WEIGHTS.embeddingSimilarity / 100);

  return Math.max(0, Math.min(100, Math.round(weighted)));
}
