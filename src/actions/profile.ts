"use server";

import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensurePublicUser } from "@/lib/db/repositories/user-repo";
import { tasks } from "@trigger.dev/sdk";
import { classifyRoleTitle } from "@/lib/roles/RoleClassifier";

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
  const preferredRoles = formData
    .getAll("preferredRoles")
    .map((item) => String(item).trim())
    .filter(Boolean);
  const preferredWorkModes = formData
    .getAll("preferredWorkModes")
    .map((item) => String(item).trim())
    .filter(Boolean);
  const preferredLocations = formData
    .getAll("preferredLocations")
    .map((item) => String(item).trim())
    .filter(Boolean);
  const preferredRoleFamilies = formData
    .getAll("preferredRoleFamilies")
    .map((item) => String(item).trim())
    .filter(Boolean);
  const years = Number(formData.get("yearsOfExperience") ?? 0);
  const currentRole = String(formData.get("currentRole") ?? "").trim();
  const currentRoleFamily =
    String(formData.get("currentRoleFamily") ?? "").trim() || classifyRoleTitle(currentRole).roleFamily;
  const effectivePreferredRoleFamilies =
    preferredRoleFamilies.length > 0 ? preferredRoleFamilies : [currentRoleFamily];

  const supabase = await createSupabaseServerClient();
  await ensurePublicUser({ id: user.id, email: user.email ?? null });
  const { error } = await supabase
    .from("profiles")
    .upsert(
      {
        user_id: user.id,
        full_name: String(formData.get("fullName") ?? "").trim() || null,
        current_role: currentRole || null,
        current_role_family: currentRoleFamily || null,
        years_of_experience: Number.isFinite(years) ? years : null,
        skills,
        preferred_roles: preferredRoles,
        preferred_role_families: effectivePreferredRoleFamilies,
        preferred_work_modes: preferredWorkModes,
        preferred_locations: preferredLocations,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  if (error) {
    redirect(`/complete-profile?error=${encodeURIComponent(error.message)}`);
  }

  await tasks.trigger(
    "regenerate-candidate-profile-embedding-task",
    { userId: user.id },
    { idempotencyKey: `profile-embedding-${user.id}` },
  );

  redirect("/profile?success=Profile%20updated");
}
