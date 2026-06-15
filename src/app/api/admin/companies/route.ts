import { getAuthContext } from "@/lib/auth/session";
import { updateCompany } from "@/lib/db/repositories/company-repo";

const ALLOWED_ATS_PROVIDERS = new Set(["greenhouse", "lever", "ashby", "workday"]);

export async function PATCH(request: Request) {
  const { isAdmin } = await getAuthContext();
  if (!isAdmin) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const payload = (await request.json()) as {
    id?: string;
    name?: string;
    atsProvider?: string;
    careerUrl?: string;
    isActive?: boolean;
  };

  const id = String(payload.id ?? "").trim();
  const name = String(payload.name ?? "").trim();
  const atsProvider = String(payload.atsProvider ?? "").trim().toLowerCase();
  const careerUrl = String(payload.careerUrl ?? "").trim();

  if (!id || !name || !careerUrl || !ALLOWED_ATS_PROVIDERS.has(atsProvider) || typeof payload.isActive !== "boolean") {
    return Response.json(
      { success: false, error: "id, name, atsProvider, careerUrl and isActive are required" },
      { status: 400 },
    );
  }

  const company = await updateCompany(id, {
    name,
    atsProvider,
    careerUrl,
    isActive: payload.isActive,
  });

  return Response.json({ success: true, company });
}
