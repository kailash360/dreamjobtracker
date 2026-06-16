import type { NormalizedJobJson } from "@/lib/ai/schemas";

function section(title: string, values: string[] | string | undefined) {
  if (!values) return "";
  const lines = Array.isArray(values) ? values.filter(Boolean) : [values].filter(Boolean);
  if (lines.length === 0) return "";
  return `${title}:\n${lines.join("\n")}`;
}

export function buildJobEmbeddingDocument(input: NormalizedJobJson) {
  const content = [
    section("Role", input.title || input.role),
    section("Department", input.department),
    section("Location", input.location || input.locations),
    section("Employment Type", input.employment_type),
    section("Required Skills", input.required_skills),
    section("Preferred Skills", input.preferred_skills),
    section("Technologies", input.technologies),
    section("Languages", input.languages),
    section("Education", input.education_requirements),
    section("Responsibilities", input.responsibilities),
    section("Experience Level", input.seniority),
    section("Experience Required", input.experience_required ? [`${input.experience_required} years`] : undefined),
  ]
    .filter(Boolean)
    .join("\n\n")
    .trim();

  return content;
}
