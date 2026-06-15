import { getAuthContext } from "@/lib/auth/session";
import { listFeatureFlags, setFeatureFlag } from "@/lib/db/repositories/admin-repo";

export async function GET() {
  const { isAdmin } = await getAuthContext();
  if (!isAdmin) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }
  const flags = await listFeatureFlags();
  return Response.json({ success: true, flags });
}

export async function POST(request: Request) {
  const { user, isAdmin } = await getAuthContext();
  if (!isAdmin) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }
  const payload = (await request.json()) as { key?: string; enabled?: boolean };
  if (!payload.key || typeof payload.enabled !== "boolean") {
    return Response.json({ success: false, error: "key and enabled are required" }, { status: 400 });
  }
  const flag = await setFeatureFlag(payload.key, payload.enabled, user?.id ?? null);
  return Response.json({ success: true, flag });
}
