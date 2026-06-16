import {
  __name,
  init_esm
} from "./chunk-IQEFHCNE.mjs";

// src/lib/embeddings/EmbeddingService.ts
init_esm();
var FASTEMBED_MODEL_NAME = "BAAI/bge-small-en-v1.5";
var FASTEMBED_DIMENSION = 384;
var LEGACY_VECTOR_DIMENSION = 1536;
function buildCandidateProfileEmbeddingText(input) {
  const sections = [
    `Current Role:
${input.currentRole ?? ""}`,
    `Experience:
${input.yearsOfExperience ?? 0} Years`,
    `Skills:
${(input.skills ?? []).join("\n")}`,
    `Technologies:
${(input.technologies ?? []).join("\n")}`,
    `Companies:
${(input.companies ?? []).join("\n")}`,
    `Education:
${(input.education ?? []).join("\n")}`,
    `Preferred Roles:
${(input.preferredRoles ?? []).join("\n")}`,
    `Preferred Locations:
${(input.preferredLocations ?? []).join("\n")}`,
    `Preferred Job Types:
${(input.preferredJobTypes ?? []).join("\n")}`,
    `Tracked Companies:
${(input.trackedCompanies ?? []).join("\n")}`
  ];
  return sections.filter((section) => section.split("\n")[1]?.trim().length).join("\n\n").trim();
}
__name(buildCandidateProfileEmbeddingText, "buildCandidateProfileEmbeddingText");
function padEmbeddingToLegacyDimension(input) {
  if (input.length >= LEGACY_VECTOR_DIMENSION) {
    return input.slice(0, LEGACY_VECTOR_DIMENSION);
  }
  const padded = Array.from({ length: LEGACY_VECTOR_DIMENSION }, (_, idx) => input[idx] ?? 0);
  return padded;
}
__name(padEmbeddingToLegacyDimension, "padEmbeddingToLegacyDimension");

export {
  FASTEMBED_MODEL_NAME,
  FASTEMBED_DIMENSION,
  buildCandidateProfileEmbeddingText,
  padEmbeddingToLegacyDimension
};
//# sourceMappingURL=chunk-OM63PBAJ.mjs.map
