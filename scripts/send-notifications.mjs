import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

export async function runNotificationDispatch() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT ?? "587");
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpFrom = process.env.SMTP_FROM;

  if (!supabaseUrl || !serviceKey) {
    console.log("Skipping notification dispatch: Supabase env missing.");
    return;
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const transporter =
    smtpHost && smtpUser && smtpPass && smtpFrom
      ? nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: { user: smtpUser, pass: smtpPass },
        })
      : null;

  const { data: pending, error } = await supabase
    .from("notifications")
    .select("id,user_id,job_id,status,dedup_key")
    .eq("status", "pending")
    .limit(50);

  if (error) {
    throw new Error(`Failed to load pending notifications: ${error.message}`);
  }

  if (!pending || pending.length === 0) {
    console.log("No pending notifications.");
    return;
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

      if (transporter) {
        const emailResult = await transporter.sendMail({
          from: smtpFrom,
          to: user.email,
          subject: `New Match: ${job.title}`,
          text: `Role: ${job.title}
Match Score: ${match?.score ?? "N/A"}
Explanation: ${match?.explanation ?? "A new opportunity matched your profile."}
Apply: ${job.apply_url}`,
        });

        await supabase
          .from("notifications")
          .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            provider_message_id: emailResult.messageId ?? null,
            error_message: null,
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
}

const isDirectExecution =
  typeof process.argv[1] === "string" && import.meta.url === new URL(process.argv[1], "file://").href;

if (isDirectExecution) {
  runNotificationDispatch().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
