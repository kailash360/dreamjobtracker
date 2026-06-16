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
      const { data: thresholdSetting } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "default_notification_threshold")
        .maybeSingle();
      const minimumNotificationScore =
        typeof thresholdSetting?.value === "number"
          ? thresholdSetting.value
          : typeof thresholdSetting?.value === "string"
            ? Number(thresholdSetting.value)
            : 70;
      await upsertProfile({
        user_id: user.id,
        full_name: (user.user_metadata?.full_name as string | undefined) ?? null,
        role: "user",
        minimum_notification_score: Number.isFinite(minimumNotificationScore) ? minimumNotificationScore : 70,
      });
    }
  }

  const redirectUrl = new URL(next, requestUrl.origin);
  return NextResponse.redirect(redirectUrl);
}
