import { getAuthContext } from "@/lib/auth/session";
import { syncCompanyJobs } from "@/lib/ats";

export async function POST(request: Request) {
  const { isAdmin } = await getAuthContext();
  if (!isAdmin) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const payload = (await request.json()) as {
    companyId?: string;
    companyName?: string;
    careerUrl?: string;
    provider?: "greenhouse" | "lever" | "ashby" | "workday" | "custom";
    adapterKey?: string;
  };

  if (!payload.companyId || !payload.companyName || !payload.careerUrl || !payload.provider) {
    return Response.json(
      { success: false, error: "companyId, companyName, careerUrl and provider are required" },
      { status: 400 },
    );
  }
  if (payload.provider === "custom" && !payload.adapterKey?.trim()) {
    return Response.json({ success: false, error: "adapterKey is required when provider is custom" }, { status: 400 });
  }

  const result = await syncCompanyJobs({
    companyId: payload.companyId,
    companyName: payload.companyName,
    careerUrl: payload.careerUrl,
    provider: payload.provider,
    adapterKey: payload.adapterKey,
  });
  return Response.json({ success: true, result });
}
