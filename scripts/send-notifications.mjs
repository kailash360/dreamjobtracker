import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const resendKey = process.env.RESEND_API_KEY;

if (!supabaseUrl || !serviceKey) {
  console.log("Skipping notification dispatch: Supabase env missing.");
  process.exit(0);
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const resend = resendKey ? new Resend(resendKey) : null;

const { data: pending, error } = await supabase
  .from("notifications")
  .select("id,user_id,job_id,status,dedup_key")
  .eq("status", "pending")
  .limit(50);

if (error) {
  console.error("Failed to load pending notifications:", error.message);
  process.exit(1);
}

if (!pending || pending.length === 0) {
  console.log("No pending notifications.");
  process.exit(0);
}

for (const notification of pending) {
  try {
    const { data: user } = await supabase
      .from("users")
      .select("email")
      .eq("id", notification.user_id)
      .maybeSingle();
    const { data: job } = await supabase
      .from("jobs")
      .select("title,apply_url,company_id")
      .eq("id", notification.job_id)
      .maybeSingle();
    const { data: match } = await supabase
      .from("job_matches")
      .select("score,explanation")
      .eq("user_id", notification.user_id)
      .eq("job_id", notification.job_id)
      .maybeSingle();

    if (!user?.email || !job?.title || !job?.apply_url) {
      await supabase
        .from("notifications")
        .update({ status: "failed", error_message: "Missing user/job data" })
        .eq("id", notification.id);
      continue;
    }

    if (resend) {
      const emailResult = await resend.emails.send({
        from: "DreamJobTracker <noreply@dreamjobtracker.app>",
        to: [user.email],
        subject: `New Match: ${job.title}`,
        text: `Role: ${job.title}
Match Score: ${match?.score ?? "N/A"}
Explanation: ${match?.explanation ?? "A new opportunity matched your profile."}
Apply: ${job.apply_url}`,
      });

      await supabase
        .from("notifications")
        .update({
          status: emailResult.error ? "failed" : "sent",
          sent_at: emailResult.error ? null : new Date().toISOString(),
          provider_message_id: emailResult.data?.id ?? null,
          error_message: emailResult.error?.message ?? null,
        })
        .eq("id", notification.id);
    } else {
      await supabase
        .from("notifications")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          provider_message_id: `mock-${Date.now()}`,
        })
        .eq("id", notification.id);
    }
  } catch (dispatchError) {
    await supabase
      .from("notifications")
      .update({
        status: "failed",
        error_message: dispatchError instanceof Error ? dispatchError.message : "Unknown dispatch error",
      })
      .eq("id", notification.id);
  }
}

console.log(`Processed ${pending.length} pending notifications.`);
