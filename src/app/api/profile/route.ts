import { getAuthContext } from "@/lib/auth/session";
import { getProfileByUserId, upsertProfile } from "@/lib/db/repositories/profile-repo";

export async function GET() {
  const { user } = await getAuthContext();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const profile = await getProfileByUserId(user.id);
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
    preferredLocations?: string[];
    skills?: string[];
  };

  const profile = await upsertProfile({
    user_id: user.id,
    full_name: payload.fullName ?? null,
    current_role: payload.currentRole ?? null,
    years_of_experience: payload.yearsOfExperience ?? null,
    preferred_roles: payload.preferredRoles ?? [],
    preferred_locations: payload.preferredLocations ?? [],
    skills: payload.skills ?? [],
  });

  return Response.json({ success: true, profile });
}
