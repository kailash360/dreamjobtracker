import type { ATSConnector, ATSConnectorContext, ConnectorSyncResult } from "../types";

export class GreenhouseConnector implements ATSConnector {
  provider = "greenhouse" as const;

  private getBoardToken(careerUrl: string) {
    try {
      const parsed = new URL(careerUrl);
      const host = parsed.hostname.toLowerCase();
      const fromQuery = parsed.searchParams.get("for");
      if (host === "job-boards.greenhouse.io" && fromQuery?.trim()) {
        return fromQuery.trim();
      }

      const segments = parsed.pathname.split("/").filter(Boolean);
      const last = segments.at(-1);
      return last?.trim() || null;
    } catch {
      const parts = careerUrl.split("/").filter(Boolean);
      const last = parts.at(-1);
      return last?.split("?")[0] || null;
    }
  }

  async syncJobs(context: ATSConnectorContext): Promise<ConnectorSyncResult> {
    const boardToken = this.getBoardToken(context.careerUrl);
    if (!boardToken) {
      return { status: "fallback", jobs: [] };
    }

    const endpoint = `https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs?content=true`;
    try {
      const response = await fetch(endpoint, { next: { revalidate: 60 } });
      if (!response.ok) {
        throw new Error(`Greenhouse request failed with status ${response.status}`);
      }
      const payload = (await response.json()) as {
        jobs?: Array<{
          id: number | string;
          title?: string;
          absolute_url?: string;
          updated_at?: string;
          content?: string;
          location?: { name?: string };
        }>;
      };

      const jobs =
        payload.jobs?.map((job) => ({
          externalJobId: String(job.id),
          title: job.title ?? "Untitled role",
          location: job.location?.name ?? null,
          description: job.content ?? "",
          applyUrl: job.absolute_url ?? context.careerUrl,
          postedAt: job.updated_at ?? null,
          rawJson: job as Record<string, unknown>,
        })) ?? [];

      return { status: "success", jobs };
    } catch {
      return { status: "fallback", jobs: [] };
    }
  }
}
