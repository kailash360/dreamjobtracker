"use server";

import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { createCompany } from "@/lib/db/repositories/company-repo";

const ALLOWED_ATS_PROVIDERS = new Set(["greenhouse", "lever", "ashby", "workday", "custom"]);

export async function createCompanyFromAdmin(formData: FormData) {
  const { user, isAdmin } = await getAuthContext();
  if (!user) {
    redirect("/login?next=/admin");
  }
  if (!isAdmin) {
    redirect("/dashboard");
  }

  const name = String(formData.get("name") ?? "").trim();
  const careerUrl = String(formData.get("careerUrl") ?? "").trim();
  const atsProvider = String(formData.get("atsProvider") ?? "greenhouse").trim().toLowerCase();
  const providerType = atsProvider;
  const adapterKey = String(formData.get("adapterKey") ?? "").trim().toLowerCase();
  const syncIntervalMinutes = Number(formData.get("syncIntervalMinutes") ?? 15);

  if (
    !name ||
    !careerUrl ||
    !ALLOWED_ATS_PROVIDERS.has(atsProvider) ||
    !Number.isFinite(syncIntervalMinutes) ||
    syncIntervalMinutes <= 0
  ) {
    redirect("/admin");
  }

  const providerConfig: Record<string, unknown> = { career_url: careerUrl };
  if (providerType === "custom" && adapterKey) {
    providerConfig.adapter = adapterKey;
  }

  await createCompany({
    name,
    careerUrl,
    atsProvider,
    providerType,
    providerConfig,
    syncIntervalMinutes,
    isActive: true,
  });

  redirect("/admin");
}
