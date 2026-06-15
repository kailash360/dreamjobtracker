"use server";

import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { upsertProfile } from "@/lib/db/repositories/profile-repo";

export async function saveResumeMetadata(
  userId: string,
  resumeUrl: string,
  resumeJson: Record<string, unknown>,
) {
  return {
    success: true,
    userId,
    resumeUrl,
    resumeJson,
  };
}

export async function saveProfile(formData: FormData) {
  const { user } = await getAuthContext();
  if (!user) {
    redirect("/login");
  }

  const skills = String(formData.get("skills") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const preferredRoles = String(formData.get("preferredRoles") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const preferredLocations = String(formData.get("preferredLocations") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const years = Number(formData.get("yearsOfExperience") ?? 0);

  await upsertProfile({
    user_id: user.id,
    full_name: String(formData.get("fullName") ?? "").trim() || null,
    current_role: String(formData.get("currentRole") ?? "").trim() || null,
    years_of_experience: Number.isFinite(years) ? years : null,
    skills,
    preferred_roles: preferredRoles,
    preferred_locations: preferredLocations,
    updated_at: new Date().toISOString(),
  });

  redirect("/profile?success=Profile%20updated");
}
