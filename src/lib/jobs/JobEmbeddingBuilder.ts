import type { NormalizedJobJson } from "@/lib/ai/schemas";

const NOISE_PATTERNS = [
  /about goldman sachs/i,
  /equal opportunity employer/i,
  /salary range/i,
  /benefits/i,
  /location_on/i,
  /\bapply\b/i,
  /learn more about our culture/i,
];

function sanitizeText(value: string, maxLength = 220) {
  const normalized = value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  if (normalized.length > maxLength) return "";
  if (NOISE_PATTERNS.some((pattern) => pattern.test(normalized))) return "";
  return normalized;
}

function section(title: string, values: string[] | string | undefined, options?: { lineLimit?: number; maxLength?: number }) {
  if (!values) return "";
  const maxLength = options?.maxLength ?? 220;
  const lineLimit = options?.lineLimit ?? 8;
  const lines = (Array.isArray(values) ? values : [values])
    .map((entry) => sanitizeText(String(entry ?? ""), maxLength))
    .filter(Boolean)
    .slice(0, lineLimit);
  if (lines.length === 0) return "";
  return `${title}:\n${lines.join("\n")}`;
}

export function buildJobEmbeddingDocument(input: NormalizedJobJson) {
  const roleOrTitle = sanitizeText(input.title || input.role || "", 140) || sanitizeText(input.role || "", 140);
  const content = [
    section("Role", roleOrTitle, { lineLimit: 1, maxLength: 140 }),
    section("Department", input.department, { lineLimit: 1, maxLength: 100 }),
    section("Location", input.location || input.locations, { lineLimit: 3, maxLength: 100 }),
    section("Employment Type", input.employment_type, { lineLimit: 1, maxLength: 60 }),
    section("Required Skills", input.required_skills, { lineLimit: 20, maxLength: 80 }),
    section("Preferred Skills", input.preferred_skills, { lineLimit: 12, maxLength: 80 }),
    section("Technologies", input.technologies, { lineLimit: 20, maxLength: 80 }),
    section("Languages", input.languages, { lineLimit: 10, maxLength: 60 }),
    section("Education", input.education_requirements, { lineLimit: 6, maxLength: 120 }),
    section("Responsibilities", input.responsibilities, { lineLimit: 8, maxLength: 180 }),
    section("Experience Level", input.seniority, { lineLimit: 1, maxLength: 80 }),
    section("Experience Required", input.experience_required ? [`${input.experience_required} years`] : undefined),
  ]
    .filter(Boolean)
    .join("\n\n")
    .trim();

  return content;
}
