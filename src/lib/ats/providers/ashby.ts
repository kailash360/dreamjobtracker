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
      const matches = [...html.matchAll(/"jobPostingId":"([^"]+)","title":"([^"]+)"/g)];
      for (const [, externalId, title] of matches) {
        jobs.push({
          externalJobId: externalId,
          title,
          location: null,
          description: "",
          applyUrl: context.careerUrl,
          postedAt: null,
          rawJson: { externalId, title },
        });
      }
      return { status: jobs.length > 0 ? "success" : "fallback", jobs };
    } catch {
      return { status: "fallback", jobs: [] };
    }
  }
}
