"use server";

import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import {
  followCompany as followCompanyRepo,
  searchCompanies,
  unfollowCompany as unfollowCompanyRepo,
} from "@/lib/db/repositories/company-repo";

export async function followCompany(companyId: string) {
  const { user } = await getAuthContext();
  if (!user) {
    redirect("/login?next=/companies");
  }

  await followCompanyRepo(user.id, companyId);
  return { success: true, companyId };
}

export async function unfollowCompany(companyId: string) {
  const { user } = await getAuthContext();
  if (!user) {
    redirect("/login?next=/companies");
  }

  await unfollowCompanyRepo(user.id, companyId);
  return { success: true, companyId };
}

export async function searchCompaniesAction(query: string) {
  return searchCompanies(query);
}
