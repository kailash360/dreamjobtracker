import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getCurrentUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
}

export async function getCurrentProfile(userId: string | undefined) {
  if (!userId) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();
  return data;
}

export async function isAdminUser(
  userId: string | undefined,
  email: string | undefined,
  profileRole?: string | null,
): Promise<boolean> {
  if (profileRole === "admin") {
    return true;
  }

  if (userId && !profileRole) {
    const profile = await getCurrentProfile(userId);
    if (profile?.role === "admin") {
      return true;
    }
  }

  if (!email) {
    return false;
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) {
    return false;
  }

  return email.toLowerCase() === adminEmail.toLowerCase();
}

export async function getAuthContext() {
  const user = await getCurrentUser();
  const profile = user ? await getCurrentProfile(user.id) : null;
  const isAdmin = await isAdminUser(user?.id, user?.email, profile?.role ?? null);

  return {
    user,
    profile,
    isAdmin,
  };
}
