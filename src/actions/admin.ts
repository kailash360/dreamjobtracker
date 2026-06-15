"use server";

import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { createCompany } from "@/lib/db/repositories/company-repo";

const ALLOWED_ATS_PROVIDERS = new Set(["greenhouse", "lever", "ashby", "workday"]);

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

  if (!name || !careerUrl || !ALLOWED_ATS_PROVIDERS.has(atsProvider)) {
    redirect("/admin");
  }

  await createCompany({
    name,
    careerUrl,
    atsProvider,
    isActive: true,
  });

  redirect("/admin");
}
