import type { NormalizedJob, RawJob } from "@/lib/providers/types";

export class UberNormalizer {
  normalize(raw: RawJob): NormalizedJob {
    return {
      externalId: raw.externalId,
      title: raw.title,
      location: raw.location ?? "Unknown",
      department: raw.department ?? undefined,
      description: raw.description || "",
      applyUrl: raw.applyUrl,
      postedAt: raw.postedAt ? new Date(raw.postedAt) : undefined,
    };
  }
}
