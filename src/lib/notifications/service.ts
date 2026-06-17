import {
  createNotification,
  findNotificationByDedupKey,
  listNotificationsDetailed,
  updateNotificationStatus,
} from "@/lib/db/repositories/job-repo";
import { sendJobNotification } from "@/lib/email/send";

export async function getUserNotifications(userId: string, limit = 20) {
  return listNotificationsDetailed(userId, limit);
}

export async function notifyUserForMatch(input: {
  userId: string;
  userEmail: string;
  jobId: string;
  company: string;
  role: string;
  score: number;
  explanation: string;
  applyLink: string;
}) {
  const dedupKey = `${input.userId}:${input.jobId}:${new Date().toISOString().slice(0, 10)}`;
  const existing = await findNotificationByDedupKey(dedupKey);
  if (existing) {
    return {
      ...existing,
      deduped: true,
    };
  }

  const notification = await createNotification({
    user_id: input.userId,
    job_id: input.jobId,
    dedup_key: dedupKey,
    status: "pending",
  });

  try {
    const delivery = await sendJobNotification({
      to: input.userEmail,
      company: input.company,
      role: input.role,
      matchScore: input.score,
      explanation: input.explanation,
      applyLink: input.applyLink,
    });

    const status = delivery.status === "mocked" ? "pending" : "sent";
    const updated = await updateNotificationStatus(notification.id, status, {
      providerMessageId: delivery.id,
      errorMessage: null,
    });

    return {
      ...notification,
      status,
      providerMessageId: delivery.id,
      persisted: updated,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Notification failed";
    const updated = await updateNotificationStatus(notification.id, "failed", {
      errorMessage: message,
    });
    return {
      ...notification,
      status: "failed",
      error: message,
      persisted: updated,
    };
  }
}

export async function sendManualNotification(input: {
  userId: string;
  userEmail: string;
  jobId: string;
  company: string;
  role: string;
  score: number;
  explanation: string;
  applyLink: string;
}) {
  const notification = await createNotification({
    user_id: input.userId,
    job_id: input.jobId,
    status: "pending",
  });

  try {
    const delivery = await sendJobNotification({
      to: input.userEmail,
      company: input.company,
      role: input.role,
      matchScore: input.score,
      explanation: input.explanation,
      applyLink: input.applyLink,
    });
    const status = delivery.status === "mocked" ? "pending" : "sent";
    await updateNotificationStatus(notification.id, status, {
      providerMessageId: delivery.id,
    });
    return { ...notification, status };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Notification failed";
    await updateNotificationStatus(notification.id, "failed", {
      errorMessage: message,
    });
    return { ...notification, status: "failed", error: message };
  }
}
