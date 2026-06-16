export interface EmbeddingService {
  generateEmbedding(text: string): Promise<number[]>;
}

export const FASTEMBED_MODEL_NAME = "BAAI/bge-small-en-v1.5";
export const FASTEMBED_DIMENSION = 384;
export const LEGACY_VECTOR_DIMENSION = 1536;

export function buildResumeEmbeddingText(input: {
  currentRole?: string;
  yearsOfExperience?: number;
  skills?: string[];
  technologies?: string[];
  locations?: string[];
  summary?: string;
}) {
  return [
    input.currentRole ?? "",
    `${input.yearsOfExperience ?? 0} years experience`,
    ...(input.skills ?? []),
    ...(input.technologies ?? []),
    ...(input.locations ?? []),
    input.summary ?? "",
  ]
    .filter((part) => part && part.trim().length > 0)
    .join("\n");
}

export function buildCandidateProfileEmbeddingText(input: {
  currentRole?: string;
  yearsOfExperience?: number;
  skills?: string[];
  technologies?: string[];
  companies?: string[];
  education?: string[];
  preferredRoles?: string[];
  preferredLocations?: string[];
  preferredJobTypes?: string[];
  trackedCompanies?: string[];
}) {
  const sections = [
    `Current Role:\n${input.currentRole ?? ""}`,
    `Experience:\n${input.yearsOfExperience ?? 0} Years`,
    `Skills:\n${(input.skills ?? []).join("\n")}`,
    `Technologies:\n${(input.technologies ?? []).join("\n")}`,
    `Companies:\n${(input.companies ?? []).join("\n")}`,
    `Education:\n${(input.education ?? []).join("\n")}`,
    `Preferred Roles:\n${(input.preferredRoles ?? []).join("\n")}`,
    `Preferred Locations:\n${(input.preferredLocations ?? []).join("\n")}`,
    `Preferred Job Types:\n${(input.preferredJobTypes ?? []).join("\n")}`,
    `Tracked Companies:\n${(input.trackedCompanies ?? []).join("\n")}`,
  ];

  return sections.filter((section) => section.split("\n")[1]?.trim().length).join("\n\n").trim();
}

export function buildJobEmbeddingText(input: {
  role?: string;
  requiredSkills?: string[];
  preferredSkills?: string[];
  locations?: string[];
  description?: string;
}) {
  return [
    input.role ?? "",
    ...(input.requiredSkills ?? []),
    ...(input.preferredSkills ?? []),
    ...(input.locations ?? []),
    input.description ?? "",
  ]
    .filter((part) => part && part.trim().length > 0)
    .join("\n");
}

export function padEmbeddingToLegacyDimension(input: number[]) {
  if (input.length >= LEGACY_VECTOR_DIMENSION) {
    return input.slice(0, LEGACY_VECTOR_DIMENSION);
  }
  const padded = Array.from({ length: LEGACY_VECTOR_DIMENSION }, (_, idx) => input[idx] ?? 0);
  return padded;
}
