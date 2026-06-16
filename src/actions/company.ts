"use server";

import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import {
  followCompany as followCompanyRepo,
  searchCompanies,
  unfollowCompany as unfollowCompanyRepo,
} from "@/lib/db/repositories/company-repo";
import { tasks } from "@trigger.dev/sdk";

export async function followCompany(companyId: string) {
  const { user } = await getAuthContext();
  if (!user) {
    redirect("/login?next=/companies");
  }

  await followCompanyRepo(user.id, companyId);
  await tasks.trigger(
    "regenerate-candidate-profile-embedding-task",
    { userId: user.id },
    { idempotencyKey: `profile-embedding-${user.id}` },
  );
  return { success: true, companyId };
}

export async function unfollowCompany(companyId: string) {
  const { user } = await getAuthContext();
  if (!user) {
    redirect("/login?next=/companies");
  }

  await unfollowCompanyRepo(user.id, companyId);
  await tasks.trigger(
    "regenerate-candidate-profile-embedding-task",
    { userId: user.id },
    { idempotencyKey: `profile-embedding-${user.id}` },
  );
  return { success: true, companyId };
}

export async function searchCompaniesAction(query: string) {
  return searchCompanies(query);
}
