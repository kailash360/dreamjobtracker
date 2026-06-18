import { getAuthContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensurePublicUser } from "@/lib/db/repositories/user-repo";
import { tasks } from "@trigger.dev/sdk";
import { classifyRoleTitle } from "@/lib/roles/RoleClassifier";

const MIN_NOTIFICATION_SCORE = 5;

export async function GET() {
  const { user } = await getAuthContext();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const supabase = await createSupabaseServerClient();
  await ensurePublicUser({ id: user.id, email: user.email ?? null });
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
  return Response.json({ success: true, profile });
}

export async function POST(request: Request) {
  const { user } = await getAuthContext();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const payload = (await request.json()) as {
    fullName?: string;
    currentRole?: string;
    yearsOfExperience?: number;
    preferredRoles?: string[];
    preferredRoleFamilies?: string[];
    currentRoleFamily?: string;
    preferredWorkModes?: string[];
    preferredLocations?: string[];
    preferredJobTypes?: string[];
    skills?: string[];
    minimumNotificationScore?: number;
  };

  const supabase = await createSupabaseServerClient();
  const requestedNotificationScore = payload.minimumNotificationScore;
  const normalizedNotificationScore =
    typeof requestedNotificationScore === "number" && Number.isFinite(requestedNotificationScore)
      ? Math.max(Math.round(requestedNotificationScore), MIN_NOTIFICATION_SCORE)
      : undefined;
  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  const { data: profile, error } = await supabase
    .from("profiles")
    .upsert(
      {
        user_id: user.id,
        full_name: payload.fullName ?? existingProfile?.full_name ?? null,
        current_role: payload.currentRole ?? existingProfile?.current_role ?? null,
        current_role_family:
          payload.currentRoleFamily
          ?? existingProfile?.current_role_family
          ?? classifyRoleTitle(payload.currentRole ?? existingProfile?.current_role ?? "").roleFamily,
        years_of_experience: payload.yearsOfExperience ?? existingProfile?.years_of_experience ?? null,
        preferred_roles: payload.preferredRoles ?? existingProfile?.preferred_roles ?? [],
        preferred_role_families:
          payload.preferredRoleFamilies
          ?? existingProfile?.preferred_role_families
          ?? [classifyRoleTitle(payload.currentRole ?? existingProfile?.current_role ?? "").roleFamily],
        preferred_work_modes: payload.preferredWorkModes ?? existingProfile?.preferred_work_modes ?? [],
        preferred_locations: payload.preferredLocations ?? existingProfile?.preferred_locations ?? [],
        preferred_job_types: payload.preferredJobTypes ?? existingProfile?.preferred_job_types ?? [],
        skills: payload.skills ?? existingProfile?.skills ?? [],
        minimum_notification_score:
          normalizedNotificationScore ?? existingProfile?.minimum_notification_score ?? 70,
        embedding_status: "PENDING",
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single();
  if (error) {
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }

  await tasks.trigger(
    "regenerate-candidate-profile-embedding-task",
    { userId: user.id },
    { idempotencyKey: `profile-embedding-${user.id}` },
  );

  return Response.json({ success: true, profile });
}
