import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function ensurePublicUser(user: { id: string; email: string | null | undefined }) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("users").upsert(
    {
      id: user.id,
      email: user.email ?? `${user.id}@unknown.local`,
      created_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) {
    throw error;
  }
}
