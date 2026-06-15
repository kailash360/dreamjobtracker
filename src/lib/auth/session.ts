import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getProfileByUserId } from "@/lib/db/repositories/profile-repo";

export async function getCurrentUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
}

export async function isAdminUser(userId: string | undefined, email: string | undefined): Promise<boolean> {
  if (userId) {
    const profile = await getProfileByUserId(userId);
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
  const profile = user ? await getProfileByUserId(user.id) : null;
  const isAdmin = await isAdminUser(user?.id, user?.email);

  return {
    user,
    profile,
    isAdmin,
  };
}
