import type { Json } from "@/types/db";

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function formatDisplayCompanyName(
  companyName: string | null | undefined,
  jobRawJson: Json | null | undefined,
  sourceProvider: string | null | undefined,
) {
  const fallback = companyName?.trim() || "Tracked company";
  if ((sourceProvider ?? "").toLowerCase() !== "custom") return fallback;
  const raw = asObject(jobRawJson);
  if (!raw) return fallback;

  const ycCompany = asText(raw.yc_company_name);
  const ycSeason = asText(raw.yc_season);
  if (!ycCompany) return fallback;
  if (ycSeason) return `${ycCompany} - Y Combinator (${ycSeason})`;
  return `${ycCompany} - Y Combinator`;
}

