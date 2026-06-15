export type AnalyticsEventName =
  | "signup"
  | "resume_upload"
  | "company_follow"
  | "job_click"
  | "apply_click";

export async function trackEvent(
  event: AnalyticsEventName,
  payload: Record<string, unknown> = {},
) {
  try {
    await fetch("/api/analytics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, payload }),
    });
  } catch {
    // No-op in MVP fallback.
  }
}
