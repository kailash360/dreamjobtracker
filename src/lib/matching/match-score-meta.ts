export type MatchScoreMeta = {
  tone: "badge-green" | "badge-blue" | "badge-yellow" | "badge-gray";
  label: "Strong Match" | "Great Match" | "Good Match" | "Weak Match";
};

export function getMatchScoreMeta(rawScore: number): MatchScoreMeta {
  const score = Number.isFinite(rawScore) ? rawScore : 0;
  if (score >= 90) return { tone: "badge-green", label: "Strong Match" };
  if (score >= 75) return { tone: "badge-blue", label: "Great Match" };
  if (score >= 60) return { tone: "badge-yellow", label: "Good Match" };
  return { tone: "badge-gray", label: "Weak Match" };
}
