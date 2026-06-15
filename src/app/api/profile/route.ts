import { getAuthContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensurePublicUser } from "@/lib/db/repositories/user-repo";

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
    preferredWorkModes?: string[];
    preferredLocations?: string[];
    skills?: string[];
  };

  const supabase = await createSupabaseServerClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .upsert(
      {
        user_id: user.id,
        full_name: payload.fullName ?? null,
        current_role: payload.currentRole ?? null,
        years_of_experience: payload.yearsOfExperience ?? null,
        preferred_roles: payload.preferredRoles ?? [],
        preferred_work_modes: payload.preferredWorkModes ?? [],
        preferred_locations: payload.preferredLocations ?? [],
        skills: payload.skills ?? [],
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single();
  if (error) {
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }

  return Response.json({ success: true, profile });
}
