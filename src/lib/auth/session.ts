import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cache } from "react";

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const decoded = Buffer.from(padded, "base64").toString("utf8");
    return JSON.parse(decoded) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function hasPasswordAmrClaim(accessToken: string | undefined): boolean {
  if (!accessToken) return false;
  const payload = decodeJwtPayload(accessToken);
  const amr = payload?.amr;
  if (!Array.isArray(amr)) return false;
  return amr.some((entry) => {
    if (typeof entry === "string") {
      return entry.toLowerCase() === "password";
    }
    if (entry && typeof entry === "object") {
      const method = (entry as { method?: unknown }).method;
      return typeof method === "string" && method.toLowerCase() === "password";
    }
    return false;
  });
}

export const getCurrentUser = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
});

export const getCurrentSession = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session;
});

export const getCurrentProfile = cache(async (userId: string | undefined) => {
  if (!userId) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();
  return data;
});

export async function isAdminUser(
  email: string | undefined,
  accessToken: string | undefined,
): Promise<boolean> {
  if (!email) {
    return false;
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) {
    return false;
  }

  const isAdminEmail = email.toLowerCase() === adminEmail.toLowerCase();
  if (!isAdminEmail) return false;

  // Admin dashboard access is restricted to password-authenticated sessions.
  return hasPasswordAmrClaim(accessToken);
}

export const getAuthContext = cache(async () => {
  const user = await getCurrentUser();
  const session = await getCurrentSession();
  const profile = user ? await getCurrentProfile(user.id) : null;
  const isAdmin = await isAdminUser(user?.email, session?.access_token);

  return {
    user,
    session,
    profile,
    isAdmin,
  };
});
