import type { ATSConnector, ATSConnectorContext, ConnectorSyncResult } from "../types";

export class LeverConnector implements ATSConnector {
  provider = "lever" as const;

  private async fetchDetailHtml(url: string) {
    try {
      const response = await fetch(url, { next: { revalidate: 60 } });
      if (!response.ok) return "";
      return await response.text();
    } catch {
      return "";
    }
  }

  async syncJobs(context: ATSConnectorContext): Promise<ConnectorSyncResult> {
    const boardToken = context.careerUrl.split("/").filter(Boolean).pop();
    if (!boardToken) {
      return { status: "fallback", jobs: [] };
    }

    const endpoint = `https://api.lever.co/v0/postings/${boardToken}?mode=json`;
    try {
      const response = await fetch(endpoint, { next: { revalidate: 60 } });
      if (!response.ok) {
        throw new Error(`Lever request failed with status ${response.status}`);
      }
      const payload = (await response.json()) as Array<{
        id: string;
        text?: string;
        descriptionPlain?: string;
        hostedUrl?: string;
        categories?: { location?: string };
        createdAt?: number;
      }>;
      const jobs = payload.map((job) => ({
        externalJobId: job.id,
        title: job.text ?? "Untitled role",
        location: job.categories?.location ?? null,
        description: job.descriptionPlain ?? "",
        applyUrl: job.hostedUrl ?? context.careerUrl,
        postedAt: job.createdAt ? new Date(job.createdAt).toISOString() : null,
        rawJson: job as Record<string, unknown>,
      }));
      const enrichedJobs = await Promise.all(
        jobs.map(async (job) => {
          const detailHtml = await this.fetchDetailHtml(job.applyUrl);
          if (!detailHtml.trim()) return job;
          return {
            ...job,
            description: detailHtml,
            rawJson: { ...(job.rawJson ?? {}), detail_fetch: "success" },
          };
        }),
      );
      return { status: "success", jobs: enrichedJobs };
    } catch {
      return { status: "fallback", jobs: [] };
    }
  }
}
