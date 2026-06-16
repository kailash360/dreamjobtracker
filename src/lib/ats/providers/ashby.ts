import type { ATSConnector, ATSConnectorContext, ConnectorSyncResult } from "../types";

export class AshbyConnector implements ATSConnector {
  provider = "ashby" as const;

  async syncJobs(context: ATSConnectorContext): Promise<ConnectorSyncResult> {
    try {
      const response = await fetch(context.careerUrl, { next: { revalidate: 60 } });
      if (!response.ok) {
        throw new Error(`Ashby board request failed with status ${response.status}`);
      }
      const html = await response.text();
      const jobs: ConnectorSyncResult["jobs"] = [];
      const jobsById = new Map<string, ConnectorSyncResult["jobs"][number]>();

      const anchorMatches = [...html.matchAll(/<a[^>]*href=["']([^"']*\/job\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
      for (const [, href, body] of anchorMatches) {
        const applyUrl = (() => {
          try {
            return new URL(href, context.careerUrl).toString();
          } catch {
            return context.careerUrl;
          }
        })();
        const externalId = /\/job\/([^/?#]+)/i.exec(applyUrl)?.[1] ?? "";
        if (!externalId || jobsById.has(externalId)) continue;
        const title = body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        jobsById.set(externalId, {
          externalJobId: externalId,
          title,
          location: null,
          description: "",
          applyUrl,
          postedAt: null,
          rawJson: { externalId, parser: "ashby-anchor" },
        });
      }

      const matches = [...html.matchAll(/"jobPostingId":"([^"]+)","title":"([^"]+)"/g)];
      for (const [, externalId, title] of matches) {
        if (jobsById.has(externalId)) continue;
        jobsById.set(externalId, {
          externalJobId: externalId,
          title,
          location: null,
          description: "",
          applyUrl: context.careerUrl,
          postedAt: null,
          rawJson: { externalId, title, parser: "ashby-basic" },
        });
      }
      jobs.push(...jobsById.values());
      return { status: jobs.length > 0 ? "success" : "fallback", jobs };
    } catch {
      return { status: "fallback", jobs: [] };
    }
  }
}
