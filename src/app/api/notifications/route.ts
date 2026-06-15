import { getAuthContext } from "@/lib/auth/session";
import { getUserNotifications, sendManualNotification } from "@/lib/notifications/service";
import { updateNotificationStatus } from "@/lib/db/repositories/job-repo";

export async function GET() {
  const { user } = await getAuthContext();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const notifications = await getUserNotifications(user.id);

  return Response.json({
    success: true,
    notifications,
  });
}

export async function POST(request: Request) {
  const { user } = await getAuthContext();
  if (!user?.email) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const payload = (await request.json()) as {
    jobId?: string;
    company?: string;
    role?: string;
    score?: number;
    explanation?: string;
    applyLink?: string;
  };
  if (!payload.jobId || !payload.company || !payload.role || !payload.applyLink) {
    return Response.json({ success: false, error: "Missing required fields" }, { status: 400 });
  }

  const result = await sendManualNotification({
    userId: user.id,
    userEmail: user.email,
    jobId: payload.jobId,
    company: payload.company,
    role: payload.role,
    score: payload.score ?? 0,
    explanation: payload.explanation ?? "New role match available.",
    applyLink: payload.applyLink,
  });

  return Response.json({ success: true, notification: result });
}

export async function PATCH(request: Request) {
  const { user } = await getAuthContext();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const payload = (await request.json()) as { notificationId?: string; status?: "read" | "pending" | "sent" | "failed" };
  if (!payload.notificationId || !payload.status) {
    return Response.json({ success: false, error: "notificationId and status are required" }, { status: 400 });
  }
  const updated = await updateNotificationStatus(payload.notificationId, payload.status);
  return Response.json({ success: true, notification: updated });
}
