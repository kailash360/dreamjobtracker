import { getAuthContext } from "@/lib/auth/session";
import { unfollowCompany } from "@/lib/db/repositories/company-repo";

export async function POST(request: Request) {
  const { user } = await getAuthContext();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const payload = (await request.json()) as { companyId?: string };
  if (!payload.companyId) {
    return Response.json({ success: false, error: "companyId is required" }, { status: 400 });
  }

  await unfollowCompany(user.id, payload.companyId);
  return Response.json({ success: true });
}
