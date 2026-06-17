import type { ATSProvider } from "@/types/domain";
import type { ATSConnector } from "./types";
import { AshbyConnector } from "./providers/ashby";
import { GreenhouseConnector } from "./providers/greenhouse";
import { LeverConnector } from "./providers/lever";
import { WorkdayConnector } from "./providers/workday";
import { CustomConnector } from "./providers/custom";
import { getDbClient } from "@/lib/db/client";
import { createAndNormalizeJob } from "@/lib/pipeline/processing";

const registry: Partial<Record<ATSProvider, ATSConnector>> = {
  ashby: new AshbyConnector(),
  greenhouse: new GreenhouseConnector(),
  lever: new LeverConnector(),
  workday: new WorkdayConnector(),
  custom: new CustomConnector(),
};

export function getATSConnector(provider: ATSProvider): ATSConnector {
  const connector = registry[provider];
  if (!connector) {
    throw new Error(`ATS connector not registered for provider: ${provider}`);
  }
  return connector;
}

export async function syncCompanyJobs(input: {
  companyId: string;
  companyName: string;
  careerUrl: string;
  provider: ATSProvider;
  adapterKey?: string;
}) {
  const connector = getATSConnector(input.provider);
  const startedAt = new Date().toISOString();
  const db = getDbClient();

  let connectorRunId: string | null = null;
  if (db) {
    const { data } = await db
      .from("connector_runs")
      .insert({
        company_id: input.companyId,
        provider: input.provider,
        status: "running",
        started_at: startedAt,
      })
      .select("*")
      .single();
    connectorRunId = data?.id ?? null;
  }

  try {
    const syncResult = await connector.syncJobs({
      companyId: input.companyId,
      careerUrl: input.careerUrl,
      companyName: input.companyName,
      adapterKey: input.adapterKey,
    });

    let syncedCount = 0;
    for (const job of syncResult.jobs) {
      await createAndNormalizeJob({
        companyId: input.companyId,
        title: job.title,
        description: job.description,
        applyUrl: job.applyUrl,
        location: job.location,
        postedAt: job.postedAt ?? undefined,
        sourceProvider: input.provider,
        externalJobId: job.externalJobId,
        rawJson: job.rawJson,
      });
      syncedCount += 1;

      if (db) {
        await db.from("job_logs").insert({
          company_id: input.companyId,
          source_provider: input.provider,
          external_job_id: job.externalJobId,
          ingestion_run_id: connectorRunId,
          event_type: "job_synced",
          payload: job.rawJson,
        });
      }
    }

    if (db && connectorRunId) {
      await db
        .from("connector_runs")
        .update({
          status: syncResult.status === "success" ? "success" : "partial",
          synced_count: syncedCount,
          finished_at: new Date().toISOString(),
        })
        .eq("id", connectorRunId);
    }

    return {
      success: true,
      syncedCount,
      status: syncResult.status,
    };
  } catch (error) {
    if (db && connectorRunId) {
      await db.from("connector_errors").insert({
        connector_run_id: connectorRunId,
        company_id: input.companyId,
        provider: input.provider,
        error_type: "sync_failed",
        error_message: error instanceof Error ? error.message : "Unknown connector error",
        is_retryable: true,
      });
      await db
        .from("connector_runs")
        .update({
          status: "failed",
          error_count: 1,
          finished_at: new Date().toISOString(),
        })
        .eq("id", connectorRunId);
    }

    throw error;
  }
}
