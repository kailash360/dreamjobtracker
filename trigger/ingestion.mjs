import { logger, schedules } from "@trigger.dev/sdk";
import { runIngestionJob } from "../scripts/ingest-jobs.mjs";

export const scheduledIngestion = schedules.task({
  id: "scheduled-ingestion",
  cron: "*/30 * * * *",
  run: async (payload) => {
    logger.info("Starting scheduled ingestion", {
      timestamp: payload.timestamp.toISOString(),
      timezone: payload.timezone,
    });

    await runIngestionJob();

    logger.info("Scheduled ingestion completed");
  },
});
