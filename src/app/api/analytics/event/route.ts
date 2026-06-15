import { getAuthContext } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/db/repositories/admin-repo";

export async function POST(request: Request) {
  const { user } = await getAuthContext();
  const payload = (await request.json()) as {
    event?: string;
    payload?: Record<string, unknown>;
  };
  if (!payload.event) {
    return Response.json({ success: false, error: "event is required" }, { status: 400 });
  }

  await writeAuditLog(
    "analytics_event",
    "analytics",
    payload.event,
    user?.id ?? null,
    payload.payload ?? {},
  );

  return Response.json({ success: true });
}
