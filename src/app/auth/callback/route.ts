import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { upsertProfile } from "@/lib/db/repositories/profile-repo";
import { ensurePublicUser } from "@/lib/db/repositories/user-repo";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.exchangeCodeForSession(code);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      await ensurePublicUser({ id: user.id, email: user.email ?? null });
      await upsertProfile({
        user_id: user.id,
        full_name: (user.user_metadata?.full_name as string | undefined) ?? null,
        role: "user",
      });
    }
  }

  const redirectUrl = new URL(next, requestUrl.origin);
  return NextResponse.redirect(redirectUrl);
}
