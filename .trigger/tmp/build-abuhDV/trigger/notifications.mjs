import {
  require_nodemailer
} from "../chunk-75LTUUIH.mjs";
import {
  createClient,
  dist_exports
} from "../chunk-YLGAXYIY.mjs";
import {
  schedules_exports
} from "../chunk-HIKB5TGB.mjs";
import "../chunk-KFWUORR2.mjs";
import "../chunk-SFS4VZXY.mjs";
import {
  logger
} from "../chunk-GVOEL42O.mjs";
import "../chunk-63VEDX44.mjs";
import {
  __name,
  __toESM,
  init_esm
} from "../chunk-IQEFHCNE.mjs";

// trigger/notifications.mjs
init_esm();

// scripts/send-notifications.mjs
init_esm();
var import_nodemailer = __toESM(require_nodemailer(), 1);
function guessTimeZoneFromPreferredLocations(preferredLocations) {
  if (!Array.isArray(preferredLocations) || preferredLocations.length === 0) {
    return "UTC";
  }
  const location = preferredLocations.map((entry) => String(entry ?? "").toLowerCase()).join(" | ");
  const cityToTimezone = {
    bangalore: "Asia/Kolkata",
    bengaluru: "Asia/Kolkata",
    mumbai: "Asia/Kolkata",
    pune: "Asia/Kolkata",
    delhi: "Asia/Kolkata",
    gurgaon: "Asia/Kolkata",
    noida: "Asia/Kolkata",
    hyderabad: "Asia/Kolkata",
    chennai: "Asia/Kolkata",
    kolkata: "Asia/Kolkata",
    singapore: "Asia/Singapore",
    london: "Europe/London",
    berlin: "Europe/Berlin",
    amsterdam: "Europe/Amsterdam",
    dubai: "Asia/Dubai",
    toronto: "America/Toronto",
    vancouver: "America/Vancouver",
    newyork: "America/New_York",
    "new york": "America/New_York",
    seattle: "America/Los_Angeles",
    austin: "America/Chicago",
    "san francisco": "America/Los_Angeles"
  };
  for (const [city, timezone] of Object.entries(cityToTimezone)) {
    if (location.includes(city)) {
      return timezone;
    }
  }
  return "UTC";
}
__name(guessTimeZoneFromPreferredLocations, "guessTimeZoneFromPreferredLocations");
function formatRecipientLocalTimestamp(timestampIso, timezone) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
      weekday: "short",
      timeZone: timezone,
      timeZoneName: "short"
    }).format(new Date(timestampIso));
  } catch {
    return new Date(timestampIso).toISOString();
  }
}
__name(formatRecipientLocalTimestamp, "formatRecipientLocalTimestamp");
function toNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}
__name(toNumber, "toNumber");
function formatMetricBreakdown(match) {
  const scoreBreakdown = match?.score_breakdown;
  const breakdown = scoreBreakdown && typeof scoreBreakdown === "object" ? scoreBreakdown : {};
  const skillScore = toNumber(match?.skill_score) ?? toNumber(breakdown.skillScore);
  const roleScore = toNumber(match?.role_score) ?? toNumber(breakdown.roleScore);
  const experienceScore = toNumber(match?.experience_score) ?? toNumber(breakdown.experienceScore);
  const locationScore = toNumber(match?.location_score) ?? toNumber(breakdown.locationScore);
  const semanticScore = toNumber(breakdown.semanticScore) ?? (() => {
    const semantic = toNumber(match?.semantic_similarity);
    return semantic == null ? null : Math.round(semantic * 25);
  })();
  return [
    "Score Breakdown (Weighted):",
    `- Skill Match (30%): ${skillScore ?? "N/A"}/30`,
    `- Role Match (20%): ${roleScore ?? "N/A"}/20`,
    `- Experience Match (15%): ${experienceScore ?? "N/A"}/15`,
    `- Location Match (10%): ${locationScore ?? "N/A"}/10`,
    `- Semantic Similarity (25%): ${semanticScore ?? "N/A"}/25`
  ].join("\n");
}
__name(formatMetricBreakdown, "formatMetricBreakdown");
async function runNotificationDispatch() {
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
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const transporter = smtpHost && smtpUser && smtpPass && smtpFrom ? import_nodemailer.default.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: { user: smtpUser, pass: smtpPass }
  }) : null;
  const { data: pending, error } = await supabase.from("notifications").select("id,user_id,job_id,status,dedup_key,created_at").eq("status", "pending").limit(50);
  if (error) {
    throw new Error(`Failed to load pending notifications: ${error.message}`);
  }
  if (!pending || pending.length === 0) {
    console.log("No pending notifications.");
    return;
  }
  for (const notification of pending) {
    try {
      const { data: user } = await supabase.from("users").select("email").eq("id", notification.user_id).maybeSingle();
      const { data: profile } = await supabase.from("profiles").select("preferred_locations").eq("user_id", notification.user_id).maybeSingle();
      const { data: job } = await supabase.from("jobs").select("title,apply_url,company_id").eq("id", notification.job_id).maybeSingle();
      const { data: match } = await supabase.from("job_matches").select(
        "score,match_score,explanation,semantic_similarity,embedding_similarity,skill_score,role_score,experience_score,location_score,score_breakdown"
      ).eq("user_id", notification.user_id).eq("job_id", notification.job_id).maybeSingle();
      if (!user?.email || !job?.title || !job?.apply_url) {
        await supabase.from("notifications").update({ status: "failed", error_message: "Missing user/job data" }).eq("id", notification.id);
        continue;
      }
      const semanticSimilarity = toNumber(match?.semantic_similarity);
      const similarityPercent = semanticSimilarity != null ? Math.round(semanticSimilarity * 100) : toNumber(match?.embedding_similarity);
      const matchScore = toNumber(match?.match_score) ?? toNumber(match?.score) ?? [
        toNumber(match?.skill_score),
        toNumber(match?.role_score),
        toNumber(match?.experience_score),
        toNumber(match?.location_score)
      ].reduce((sum, value) => sum + (value ?? 0), 0);
      const recipientTimezone = guessTimeZoneFromPreferredLocations(profile?.preferred_locations);
      const recipientLocalTimestamp = formatRecipientLocalTimestamp((/* @__PURE__ */ new Date()).toISOString(), recipientTimezone);
      const metricBreakdown = formatMetricBreakdown(match);
      if (transporter) {
        const emailResult = await transporter.sendMail({
          from: smtpFrom,
          to: user.email,
          subject: `New Match: ${job.title}`,
          text: `Role: ${job.title}
Match Score: ${matchScore != null ? Math.round(matchScore) : "N/A"}
Similarity: ${similarityPercent != null ? `${similarityPercent}%` : "N/A"}
Sent At (Your Time - ${recipientTimezone}): ${recipientLocalTimestamp}
${metricBreakdown}
Explanation: ${match?.explanation ?? "A new opportunity matched your profile."}
Apply: ${job.apply_url}`
        });
        await supabase.from("notifications").update({
          status: "sent",
          sent_at: (/* @__PURE__ */ new Date()).toISOString(),
          provider_message_id: emailResult.messageId ?? null,
          error_message: null
        }).eq("id", notification.id);
        await supabase.from("job_matches").update({ email_sent: true, notification_sent: true }).eq("user_id", notification.user_id).eq("job_id", notification.job_id);
      } else {
        await supabase.from("notifications").update({
          status: "sent",
          sent_at: (/* @__PURE__ */ new Date()).toISOString(),
          provider_message_id: `mock-${Date.now()}`
        }).eq("id", notification.id);
        await supabase.from("job_matches").update({ email_sent: true, notification_sent: true }).eq("user_id", notification.user_id).eq("job_id", notification.job_id);
      }
    } catch (dispatchError) {
      await supabase.from("notifications").update({
        status: "failed",
        error_message: dispatchError instanceof Error ? dispatchError.message : "Unknown dispatch error"
      }).eq("id", notification.id);
    }
  }
  console.log(`Processed ${pending.length} pending notifications.`);
}
__name(runNotificationDispatch, "runNotificationDispatch");
var isDirectExecution = typeof process.argv[1] === "string" && import.meta.url === new URL(process.argv[1], "file://").href;
if (isDirectExecution) {
  runNotificationDispatch().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

// trigger/notifications.mjs
var scheduledNotificationDispatch = schedules_exports.task({
  id: "scheduled-notification-dispatch",
  cron: "*/5 * * * *",
  run: /* @__PURE__ */ __name(async (payload) => {
    logger.info("Starting scheduled notification dispatch", {
      timestamp: payload.timestamp.toISOString(),
      timezone: payload.timezone
    });
    await runNotificationDispatch();
    logger.info("Scheduled notification dispatch completed");
  }, "run")
});
export {
  scheduledNotificationDispatch
};
//# sourceMappingURL=notifications.mjs.map
