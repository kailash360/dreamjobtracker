import { getAuthContext } from "@/lib/auth/session";
import { updateCompany } from "@/lib/db/repositories/company-repo";

const ALLOWED_ATS_PROVIDERS = new Set(["greenhouse", "lever", "ashby", "workday", "custom"]);

export async function PATCH(request: Request) {
  const { isAdmin } = await getAuthContext();
  if (!isAdmin) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const payload = (await request.json()) as {
    id?: string;
    name?: string;
    atsProvider?: string;
    providerType?: string;
    providerConfig?: Record<string, unknown>;
    syncIntervalMinutes?: number;
    careerUrl?: string;
    isActive?: boolean;
  };

  const id = String(payload.id ?? "").trim();
  const name = String(payload.name ?? "").trim();
  const atsProvider = String(payload.atsProvider ?? "").trim().toLowerCase();
  const providerType = String(payload.providerType ?? atsProvider).trim().toLowerCase();
  const careerUrl = String(payload.careerUrl ?? "").trim();
  const syncIntervalMinutes = Number(payload.syncIntervalMinutes ?? 15);

  if (
    !id ||
    !name ||
    !careerUrl ||
    !ALLOWED_ATS_PROVIDERS.has(atsProvider) ||
    !ALLOWED_ATS_PROVIDERS.has(providerType) ||
    !Number.isFinite(syncIntervalMinutes) ||
    syncIntervalMinutes <= 0 ||
    typeof payload.isActive !== "boolean"
  ) {
    return Response.json(
      {
        success: false,
        error:
          "id, name, atsProvider, providerType, careerUrl, positive syncIntervalMinutes and isActive are required",
      },
      { status: 400 },
    );
  }

  const company = await updateCompany(id, {
    name,
    atsProvider,
    providerType,
    providerConfig: payload.providerConfig ?? { career_url: careerUrl },
    syncIntervalMinutes,
    careerUrl,
    isActive: payload.isActive,
  });

  return Response.json({ success: true, company });
}
