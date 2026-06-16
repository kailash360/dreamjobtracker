"use server";

import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensurePublicUser } from "@/lib/db/repositories/user-repo";
import { tasks } from "@trigger.dev/sdk";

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
  const years = Number(formData.get("yearsOfExperience") ?? 0);

  const supabase = await createSupabaseServerClient();
  await ensurePublicUser({ id: user.id, email: user.email ?? null });
  const { error } = await supabase
    .from("profiles")
    .upsert(
      {
        user_id: user.id,
        full_name: String(formData.get("fullName") ?? "").trim() || null,
        current_role: String(formData.get("currentRole") ?? "").trim() || null,
        years_of_experience: Number.isFinite(years) ? years : null,
        skills,
        preferred_roles: preferredRoles,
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
