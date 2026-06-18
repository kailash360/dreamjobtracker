import { logger, schedules } from "@trigger.dev/sdk";
import { runNotificationDispatch } from "../scripts/send-notifications.mjs";

export const scheduledNotificationDispatch = schedules.task({
  id: "scheduled-notification-dispatch",
  cron: "*/30 * * * *",
  run: async (payload) => {
    logger.info("Starting scheduled notification dispatch", {
      timestamp: payload.timestamp.toISOString(),
      timezone: payload.timezone,
    });

    await runNotificationDispatch();

    logger.info("Scheduled notification dispatch completed");
  },
});
