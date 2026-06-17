import { getCustomAdapter } from "@/lib/providers/registry";
import type { ATSConnector, ATSConnectorContext, ConnectorSyncResult } from "../types";

export class CustomConnector implements ATSConnector {
  provider = "custom" as const;

  async syncJobs(context: ATSConnectorContext): Promise<ConnectorSyncResult> {
    const adapterKey = context.adapterKey?.trim().toLowerCase();
    if (!adapterKey) {
      return { status: "fallback", jobs: [] };
    }

    try {
      const adapter = getCustomAdapter(adapterKey, context.careerUrl);
      const rawJobs = await adapter.fetchJobs();
      const jobs: ConnectorSyncResult["jobs"] = rawJobs.map((job) => ({
        externalJobId: job.externalId,
        title: job.title,
        location: job.location,
        description: job.description,
        applyUrl: job.applyUrl,
        postedAt: job.postedAt ?? null,
        rawJson: (job.rawJson ?? {}) as Record<string, unknown>,
      }));
      return { status: jobs.length > 0 ? "success" : "fallback", jobs };
    } catch {
      return { status: "fallback", jobs: [] };
    }
  }
}
