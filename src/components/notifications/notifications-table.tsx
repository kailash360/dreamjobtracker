"use client";

import { useMemo, useState } from "react";
import type { NotificationListItem } from "@/lib/db/repositories/job-repo";
import { formatDateTime12Hour } from "@/lib/date-time-format";

type MatchLike = {
  job_id?: string;
  score?: number | string | null;
  match_score?: number | string | null;
  explanation?: string | null;
  skill_score?: number | string | null;
  role_score?: number | string | null;
  experience_score?: number | string | null;
  location_score?: number | string | null;
  score_breakdown?: Record<string, unknown> | null;
  jobs?: {
    title?: string | null;
    location?: string | null;
    apply_url?: string | null;
    posted_at?: string | null;
    description?: string | null;
  } | null;
};

function toNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function formatSentTime(value: string | null) {
  if (!value) return "Pending";
  return formatDateTime12Hour(value, {
    locale: "en-GB",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "Not available";
  return formatDateTime12Hour(value, {
    locale: "en-GB",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getBreakdown(match?: MatchLike | null) {
  const breakdown = (match?.score_breakdown && typeof match.score_breakdown === "object" ? match.score_breakdown : {}) as Record<
    string,
    unknown
  >;
  const skill = toNumber(match?.skill_score) ?? toNumber(breakdown.skillScore);
  const role = toNumber(match?.role_score) ?? toNumber(breakdown.roleScore);
  const experience = toNumber(match?.experience_score) ?? toNumber(breakdown.experienceScore);
  const location = toNumber(match?.location_score) ?? toNumber(breakdown.locationScore);
  const semantic = toNumber(breakdown.semanticScore);
  return [
    { metric: "Skill Match", score: skill, max: 30 },
    { metric: "Role Match", score: role, max: 20 },
    { metric: "Experience Match", score: experience, max: 15 },
    { metric: "Location Match", score: location, max: 10 },
    { metric: "Semantic Match", score: semantic, max: 25 },
  ];
}

export function NotificationsTable({
  notifications,
  matches,
}: {
  notifications: NotificationListItem[];
  matches: MatchLike[];
}) {
  const [selected, setSelected] = useState<NotificationListItem | null>(null);

  const matchByJobId = useMemo(
    () =>
      new Map(
        (matches ?? [])
          .filter((item) => item.job_id)
          .map((item) => [item.job_id as string, item]),
      ),
    [matches],
  );

  const selectedMatch = selected ? matchByJobId.get(selected.job_id) : null;
  const selectedScore =
    toNumber(selected?.match_score) ??
    toNumber(selectedMatch?.match_score) ??
    toNumber(selectedMatch?.score);

  return (
    <>
      <section className="card" style={{ marginTop: 16 }}>
        <table className="table">
          <thead>
            <tr>
              <th>Company</th>
              <th>Role</th>
              <th>Match Score</th>
              <th>Sent Time</th>
              <th>Status</th>
              <th>Analysis</th>
            </tr>
          </thead>
          <tbody>
            {notifications.length === 0 ? (
              <tr>
                <td colSpan={6}>No notifications yet.</td>
              </tr>
            ) : (
              notifications.map((notification) => {
                const match = matchByJobId.get(notification.job_id);
                const score = toNumber(notification.match_score) ?? toNumber(match?.match_score) ?? toNumber(match?.score);
                return (
                  <tr key={notification.id}>
                    <td>{notification.company_name ?? "Unknown company"}</td>
                    <td>{notification.job_title ?? "Unknown role"}</td>
                    <td>
                      <span className="badge badge-yellow">{score != null ? `${Math.round(score)}` : "N/A"}</span>
                    </td>
                    <td>{formatSentTime(notification.sent_at)}</td>
                    <td>{notification.status}</td>
                    <td>
                      <button className="btn btn-secondary" type="button" onClick={() => setSelected(notification)}>
                        View Analysis
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      {selected ? (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            zIndex: 1000,
          }}
          onClick={() => setSelected(null)}
        >
          <div
            className="card"
            style={{ width: "min(760px, 100%)", maxHeight: "85vh", overflowY: "auto", marginTop: 0 }}
            onClick={(event) => event.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Match Analysis</h3>
              <button className="btn btn-secondary" type="button" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>

            <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
              <p style={{ margin: 0 }}>
                <strong>Company:</strong> {selected.company_name ?? "Unknown company"}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Role:</strong> {selected.job_title ?? selectedMatch?.jobs?.title ?? "Unknown role"}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Location:</strong> {selectedMatch?.jobs?.location ?? "Not specified"}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Posted At:</strong> {formatDateTime(selectedMatch?.jobs?.posted_at)}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Match Score:</strong> {selectedScore != null ? `${Math.round(selectedScore)}/100` : "N/A"}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Apply Link:</strong>{" "}
                {selectedMatch?.jobs?.apply_url ? (
                  <a href={selectedMatch.jobs.apply_url} target="_blank" rel="noreferrer">
                    Open job
                  </a>
                ) : (
                  "Not available"
                )}
              </p>
            </div>

            <h4 style={{ marginTop: 0 }}>Score Breakdown</h4>
            <table className="table" style={{ marginBottom: 14 }}>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {getBreakdown(selectedMatch).map((row) => (
                  <tr key={row.metric}>
                    <td>{row.metric}</td>
                    <td>{row.score != null ? `${row.score}/${row.max}` : "N/A"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h4 style={{ marginTop: 0 }}>Why This Matched</h4>
            <p style={{ margin: 0, color: "#525866" }}>
              {selectedMatch?.explanation ?? "Explanation is not available yet for this notification."}
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
