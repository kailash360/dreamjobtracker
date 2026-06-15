import type { ATSConnector, ATSConnectorContext, ConnectorSyncResult } from "../types";

export class WorkdayConnector implements ATSConnector {
  provider = "workday" as const;

  async syncJobs(context: ATSConnectorContext): Promise<ConnectorSyncResult> {
    try {
      const response = await fetch(context.careerUrl, { next: { revalidate: 60 } });
      if (!response.ok) {
        throw new Error(`Workday request failed with status ${response.status}`);
      }
      const text = await response.text();
      const jobs: ConnectorSyncResult["jobs"] = [];
      const matches = [...text.matchAll(/"title":"([^"]+)".*?"externalPath":"([^"]+)"/g)];
      for (const [, title, externalPath] of matches) {
        jobs.push({
          externalJobId: externalPath,
          title,
          location: null,
          description: "",
          applyUrl: `${context.careerUrl.replace(/\/$/, "")}/${externalPath}`,
          postedAt: null,
          rawJson: { title, externalPath },
        });
      }
      return { status: jobs.length > 0 ? "success" : "fallback", jobs };
    } catch {
      return { status: "fallback", jobs: [] };
    }
  }
}
