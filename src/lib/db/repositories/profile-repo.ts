import type { ProfileRow } from "@/types/db";
import { getDbClient } from "@/lib/db/client";

const mockProfiles = new Map<string, ProfileRow>();

export async function getProfileByUserId(userId: string): Promise<ProfileRow | null> {
  const db = getDbClient();
  if (!db) {
    return mockProfiles.get(userId) ?? null;
  }

  const { data, error } = await db.from("profiles").select("*").eq("user_id", userId).maybeSingle();
  if (error) {
    throw error;
  }
  return data as ProfileRow | null;
}

export async function upsertProfile(
  profile: Partial<ProfileRow> & { user_id: string },
): Promise<ProfileRow> {
  const base: ProfileRow = {
    id: crypto.randomUUID(),
    user_id: profile.user_id,
    full_name: profile.full_name ?? null,
    current_role: profile.current_role ?? null,
    current_role_family: profile.current_role_family ?? null,
    years_of_experience: profile.years_of_experience ?? null,
    preferred_roles: profile.preferred_roles ?? [],
    preferred_locations: profile.preferred_locations ?? [],
    preferred_job_types: profile.preferred_job_types ?? [],
    preferred_work_modes: profile.preferred_work_modes ?? [],
    preferred_role_families: profile.preferred_role_families ?? [],
    minimum_notification_score: profile.minimum_notification_score ?? 70,
    embedding_status: profile.embedding_status ?? "PENDING",
    embedding_updated_at: profile.embedding_updated_at ?? null,
    resume_url: profile.resume_url ?? null,
    resume_json: profile.resume_json ?? null,
    candidate_profile_json: profile.candidate_profile_json ?? null,
    skills: profile.skills ?? [],
    role: profile.role ?? "user",
    resume_text: profile.resume_text ?? null,
    resume_parse_status: profile.resume_parse_status ?? "pending",
    resume_parse_retries: profile.resume_parse_retries ?? 0,
    last_resume_parsed_at: profile.last_resume_parsed_at ?? null,
    created_at: profile.created_at ?? new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const db = getDbClient();
  if (!db) {
    mockProfiles.set(profile.user_id, base);
    return base;
  }

  const { data, error } = await db
    .from("profiles")
    .upsert(
      {
        ...profile,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single();
  if (error) {
    throw error;
  }
  return data as ProfileRow;
}
