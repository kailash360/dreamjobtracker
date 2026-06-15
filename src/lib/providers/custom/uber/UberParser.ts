import type { RawJob } from "@/lib/providers/types";

export class UberParser {
  parseFromHtml(html: string, fallbackCareerUrl: string): RawJob[] {
    const matches = [...html.matchAll(/"title":"([^"]+)".*?"url":"([^"]+)".*?"datePosted":"([^"]+)"/g)];
    return matches.map(([, title, url, datePosted], index) => ({
      externalId: `uber-${index}-${Buffer.from(`${title}${url}`).toString("base64").slice(0, 10)}`,
      title,
      location: null,
      description: "",
      applyUrl: url || fallbackCareerUrl,
      postedAt: datePosted || null,
      rawJson: { title, url, datePosted, parser: "uber-heuristic" },
    }));
  }
}
