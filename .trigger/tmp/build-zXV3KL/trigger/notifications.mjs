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
  const rows = [
    ["Metric", "Weight", "Score"],
    ["Skill Match", "30", `${skillScore ?? "N/A"}/30`],
    ["Role Match", "20", `${roleScore ?? "N/A"}/20`],
    ["Experience Match", "15", `${experienceScore ?? "N/A"}/15`],
    ["Location Match", "10", `${locationScore ?? "N/A"}/10`],
    ["Semantic Match", "25", `${semanticScore ?? "N/A"}/25`]
  ];
  const widths = [0, 0, 0];
  for (const row of rows) {
    widths[0] = Math.max(widths[0], row[0].length);
    widths[1] = Math.max(widths[1], row[1].length);
    widths[2] = Math.max(widths[2], row[2].length);
  }
  const line = `+${"-".repeat(widths[0] + 2)}+${"-".repeat(widths[1] + 2)}+${"-".repeat(widths[2] + 2)}+`;
  const formatted = rows.map(
    (row) => `| ${row[0].padEnd(widths[0], " ")} | ${row[1].padEnd(widths[1], " ")} | ${row[2].padEnd(widths[2], " ")} |`
  );
  return ["Score Breakdown (Weighted):", line, formatted[0], line, ...formatted.slice(1), line].join("\n");
}
__name(formatMetricBreakdown, "formatMetricBreakdown");
function getMetricBreakdownRows(match) {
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
    { metric: "Skill Match", weight: 30, score: skillScore, max: 30 },
    { metric: "Role Match", weight: 20, score: roleScore, max: 20 },
    { metric: "Experience Match", weight: 15, score: experienceScore, max: 15 },
    { metric: "Location Match", weight: 10, score: locationScore, max: 10 },
    { metric: "Semantic Match", weight: 25, score: semanticScore, max: 25 }
  ];
}
__name(getMetricBreakdownRows, "getMetricBreakdownRows");
function escapeHtml(input) {
  return String(input).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
__name(escapeHtml, "escapeHtml");
function buildMatchEmailHtml(input) {
  const { roleTitle, matchScore, postedAtLabel, timezone, breakdownRows, explanation, applyUrl } = input;
  const rowsHtml = breakdownRows.map(
    (row) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">${escapeHtml(row.metric)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;color:#6b7280;text-align:center;">${row.weight}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;color:#111827;text-align:center;">${row.score != null ? `${row.score}/${row.max}` : "N/A"}</td>
      </tr>`
  ).join("");
  return `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      @media only screen and (max-width: 600px) {
        .email-shell {
          padding: 12px !important;
        }
        .email-card {
          border-radius: 10px !important;
        }
        .email-section {
          padding-left: 14px !important;
          padding-right: 14px !important;
        }
        .email-title {
          font-size: 18px !important;
        }
        .email-copy {
          font-size: 13px !important;
        }
        .email-cta {
          display: block !important;
          width: 100% !important;
          text-align: center !important;
          box-sizing: border-box !important;
        }
      }
    </style>
  </head>
  <body class="email-shell" style="margin:0;padding:24px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <table class="email-card" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;">
      <tr>
        <td class="email-section" style="padding:20px 24px;border-bottom:1px solid #e5e7eb;">
          <h2 class="email-title" style="margin:0;font-size:20px;line-height:1.3;">New Job Match</h2>
          <p class="email-copy" style="margin:8px 0 0;color:#6b7280;font-size:14px;">Role: <strong style="color:#111827;">${escapeHtml(roleTitle)}</strong></p>
          <p class="email-copy" style="margin:6px 0 0;color:#6b7280;font-size:14px;">Opening Posted At (${escapeHtml(timezone)}): ${escapeHtml(postedAtLabel)}</p>
        </td>
      </tr>
      <tr>
        <td class="email-section" style="padding:18px 24px;">
          <div style="display:inline-block;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:999px;padding:8px 12px;font-weight:600;font-size:13px;">
            Match Score: ${escapeHtml(matchScore)}
          </div>
        </td>
      </tr>
      <tr>
        <td class="email-section" style="padding:0 24px 18px;">
          <h3 class="email-copy" style="margin:0 0 10px;font-size:15px;">Score Breakdown (Weighted)</h3>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e5e7eb;border-radius:10px;border-collapse:separate;border-spacing:0;overflow:hidden;">
            <tr style="background:#f9fafb;">
              <th style="padding:10px 12px;text-align:left;font-size:12px;color:#6b7280;border-bottom:1px solid #e5e7eb;">Metric</th>
              <th style="padding:10px 12px;text-align:center;font-size:12px;color:#6b7280;border-bottom:1px solid #e5e7eb;">Weight</th>
              <th style="padding:10px 12px;text-align:center;font-size:12px;color:#6b7280;border-bottom:1px solid #e5e7eb;">Score</th>
            </tr>
            ${rowsHtml}
          </table>
        </td>
      </tr>
      <tr>
        <td class="email-section" style="padding:0 24px 20px;">
          <p class="email-copy" style="margin:0;color:#374151;font-size:14px;line-height:1.5;"><strong>Why matched:</strong> ${escapeHtml(explanation)}</p>
        </td>
      </tr>
      <tr>
        <td class="email-section" style="padding:0 24px 24px;">
          <a class="email-cta" href="${escapeHtml(applyUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:11px 16px;border-radius:10px;font-weight:600;font-size:14px;">View Job & Apply</a>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
__name(buildMatchEmailHtml, "buildMatchEmailHtml");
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
      const { data: job } = await supabase.from("jobs").select("title,apply_url,company_id,posted_at").eq("id", notification.job_id).maybeSingle();
      const { data: match } = await supabase.from("job_matches").select(
        "score,match_score,explanation,semantic_similarity,embedding_similarity,skill_score,role_score,experience_score,location_score,score_breakdown"
      ).eq("user_id", notification.user_id).eq("job_id", notification.job_id).maybeSingle();
      if (!user?.email || !job?.title || !job?.apply_url) {
        await supabase.from("notifications").update({ status: "failed", error_message: "Missing user/job data" }).eq("id", notification.id);
        continue;
      }
      const matchScore = toNumber(match?.match_score) ?? toNumber(match?.score) ?? [
        toNumber(match?.skill_score),
        toNumber(match?.role_score),
        toNumber(match?.experience_score),
        toNumber(match?.location_score)
      ].reduce((sum, value) => sum + (value ?? 0), 0);
      const recipientTimezone = guessTimeZoneFromPreferredLocations(profile?.preferred_locations);
      const openingPostedTimestamp = formatRecipientLocalTimestamp(
        job?.posted_at ?? notification.created_at ?? (/* @__PURE__ */ new Date()).toISOString(),
        recipientTimezone
      );
      const metricBreakdown = formatMetricBreakdown(match);
      const breakdownRows = getMetricBreakdownRows(match);
      const prettyMatchScore = matchScore != null ? `${Math.round(matchScore)}/100` : "N/A";
      const plainTextBody = `Role: ${job.title}
Match Score: ${prettyMatchScore}
Opening Posted At (${recipientTimezone}): ${openingPostedTimestamp}
${metricBreakdown}
Explanation: ${match?.explanation ?? "A new opportunity matched your profile."}
Apply: ${job.apply_url}`;
      const htmlBody = buildMatchEmailHtml({
        roleTitle: job.title,
        matchScore: prettyMatchScore,
        postedAtLabel: openingPostedTimestamp,
        timezone: recipientTimezone,
        breakdownRows,
        explanation: match?.explanation ?? "A new opportunity matched your profile.",
        applyUrl: job.apply_url
      });
      if (transporter) {
        const emailResult = await transporter.sendMail({
          from: smtpFrom,
          to: user.email,
          subject: `New Match: ${job.title}`,
          text: plainTextBody,
          html: htmlBody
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
