import type { ATSConnector, ATSConnectorContext, ConnectorSyncResult } from "../types";

export class AshbyConnector implements ATSConnector {
  provider = "ashby" as const;

  private getBoardToken(careerUrl: string) {
    try {
      const parsed = new URL(careerUrl);
      const segments = parsed.pathname.split("/").filter(Boolean);
      return segments.at(-1)?.trim() || null;
    } catch {
      const parts = careerUrl.split("/").filter(Boolean);
      return parts.at(-1)?.split("?")[0] || null;
    }
  }

  async syncJobs(context: ATSConnectorContext): Promise<ConnectorSyncResult> {
    try {
      const response = await fetch(context.careerUrl, { next: { revalidate: 60 } });
      if (!response.ok) {
        throw new Error(`Ashby board request failed with status ${response.status}`);
      }
      const html = await response.text();
      const jobs: ConnectorSyncResult["jobs"] = [];
      const boardToken = this.getBoardToken(context.careerUrl);
      const jobsById = new Map<string, ConnectorSyncResult["jobs"][number]>();
      const locationByPostingId = new Map<string, string | null>();
      for (const [, locationName, postingId] of html.matchAll(
        /"locationName":"([^"]+)"[\s\S]{0,240}?"jobPostingId":"([^"]+)"/g,
      )) {
        if (!postingId || locationByPostingId.has(postingId)) continue;
        locationByPostingId.set(postingId, locationName || null);
      }

      const objectMatches = [...html.matchAll(/"id":"([^"]+)","title":"([^"]+)","updatedAt":"([^"]+)","suppressDescriptionOpening"/g)];
      for (const [, externalId, title, updatedAt] of objectMatches) {
        if (!externalId || jobsById.has(externalId)) continue;
        const applyUrl = boardToken
          ? `https://jobs.ashbyhq.com/${boardToken}/job/${encodeURIComponent(externalId)}`
          : context.careerUrl;
        jobsById.set(externalId, {
          externalJobId: externalId,
          title,
          location: locationByPostingId.get(externalId) ?? null,
          description: "",
          applyUrl,
          postedAt: updatedAt ? new Date(updatedAt).toISOString() : null,
          rawJson: { externalId, title, parser: "ashby-object" },
        });
      }
      jobs.push(...jobsById.values());
      return { status: jobs.length > 0 ? "success" : "fallback", jobs };
    } catch {
      return { status: "fallback", jobs: [] };
    }
  }
}
