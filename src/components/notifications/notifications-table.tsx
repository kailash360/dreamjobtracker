"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, BriefcaseBusiness, CalendarClock, MapPin, Sparkles } from "lucide-react";
import type { NotificationListItem } from "@/lib/db/repositories/job-repo";
import { getMatchScoreMeta } from "@/lib/matching/match-score-meta";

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
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(new Date(value))
    .replace(/\bam\b/g, "AM")
    .replace(/\bpm\b/g, "PM");
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "Not available";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(new Date(value))
    .replace(/\bam\b/g, "AM")
    .replace(/\bpm\b/g, "PM");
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
  initialSelectedNotificationId,
}: {
  notifications: NotificationListItem[];
  matches: MatchLike[];
  initialSelectedNotificationId?: string;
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

  useEffect(() => {
    if (!initialSelectedNotificationId || selected) return;
    const notification = notifications.find((item) => item.id === initialSelectedNotificationId) ?? null;
    if (notification) {
      setSelected(notification);
    }
  }, [initialSelectedNotificationId, notifications, selected]);

  return (
    <>
      <section className="card mt-16">
        <div className="grid">
          {notifications.length === 0 ? (
            <article className="card">
              <p className="muted">No notifications yet.</p>
            </article>
          ) : (
            notifications.slice(0, 20).map((notification) => {
              const match = matchByJobId.get(notification.job_id);
              const score = toNumber(notification.match_score) ?? toNumber(match?.match_score) ?? toNumber(match?.score) ?? 0;
              const tone = getMatchScoreMeta(score).tone;
              return (
                <article key={notification.id} className="card top-match-card notifications-item-card">
                  <div className="notifications-item-left">
                    <p className="m-0 flex items-center text-base font-semibold notifications-role">
                      <BriefcaseBusiness size={15} className="notifications-icon" />
                      <span>{notification.job_title ?? "Unknown role"}</span>
                    </p>
                    <p className="muted m-0 flex items-center text-[14px]">
                      <Building2 size={13} className="notifications-icon" />
                      <span>{notification.company_name ?? "Unknown company"}</span>
                    </p>
                    <p className="muted m-0 flex items-center text-[14px]">
                      <MapPin size={13} className="notifications-icon" />
                      <span>{match?.jobs?.location ?? "Location not specified"}</span>
                    </p>
                    <p className="muted m-0 flex items-center text-[14px]">
                      <CalendarClock size={13} className="notifications-icon" />
                      <span>{formatSentTime(notification.sent_at)}</span>
                    </p>
                  </div>
                  <div className="notifications-item-right">
                    <p className="m-0 text-[14px] notifications-score-wrap">
                      <span className={`badge ${tone} notifications-score-chip`}>
                        <Sparkles size={13} style={{ marginRight: 4 }} />
                        {Math.round(score)}% Match
                      </span>
                    </p>
                    <div className="notifications-actions">
                      {match?.jobs?.apply_url ? (
                        <a
                          className="btn btn-secondary notifications-action-btn"
                          href={match.jobs.apply_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Apply
                        </a>
                      ) : null}
                      <button
                        className="btn btn-track-untracked notifications-action-btn"
                        type="button"
                        onClick={() => setSelected(notification)}
                      >
                        View Analysis
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {selected ? (
        <div role="dialog" aria-modal="true" className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="card modal-card" onClick={(event) => event.stopPropagation()} style={{ width: "min(920px, 100%)" }}>
            <div className="actions-row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ marginLeft: 12 }}>
                <h3 style={{ margin: 0 }}>Match Analysis</h3>
                <p className="muted" style={{ margin: "6px 0 0" }}>
                  Full breakdown for this notification.
                </p>
              </div>
              <button className="btn btn-secondary" type="button" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>

            <div className="grid form-grid-2" style={{ marginBottom: 12, gap: 8 }}>
              <article className="card" style={{ paddingTop: 10, paddingBottom: 10 }}>
                <p className="muted" style={{ margin: 0 }}>Role</p>
                <p style={{ margin: "2px 0 0", fontWeight: 600 }}>{selected.job_title ?? selectedMatch?.jobs?.title ?? "Unknown role"}</p>
              </article>
              <article className="card text-[14px]" style={{ paddingTop: 10, paddingBottom: 10 }}>
                <p className="muted" style={{ margin: 0 }}>Company</p>
                <p style={{ margin: "0", fontWeight: 600, fontSize: 16 }}>{selected.company_name ?? "Unknown company"}</p>
              </article>
              <article className="card" style={{ paddingTop: 10, paddingBottom: 10 }}>
                <p className="muted" style={{ margin: 0 }}>Location</p>
                <p style={{ margin: "0", fontWeight: 600 }}>{selectedMatch?.jobs?.location ?? "Not specified"}</p>
              </article>
              <article className="card" style={{ paddingTop: 10, paddingBottom: 10 }}>
                <p className="muted" style={{ margin: 0 }}>Date</p>
                <p style={{ margin: "0", fontWeight: 600 }}>{formatDateTime(selectedMatch?.jobs?.posted_at)}</p>
              </article>
              <article className="card" style={{ paddingTop: 10, paddingBottom: 10 }}>
                <p className="muted" style={{ margin: 0 }}>Apply Link</p>
                <p style={{ margin: "4px 0 0", fontWeight: 600 }}>
                  {selectedMatch?.jobs?.apply_url ? (
                    <a href={selectedMatch.jobs.apply_url} target="_blank" rel="noreferrer">
                      Open job
                    </a>
                  ) : (
                    "Not available"
                  )}
                </p>
              </article>
              <article className="card" style={{ paddingTop: 10, paddingBottom: 10 }}>
                <p className="muted" style={{ margin: 0 }}>Match Score</p>
                <p style={{ margin: "2px 0 0" }}>
                  <span className={`badge ${getMatchScoreMeta(Number(selectedScore ?? 0)).tone}`}>
                    {getMatchScoreMeta(Number(selectedScore ?? 0)).label} {selectedScore != null ? `${Math.round(selectedScore)}%` : "N/A"}
                  </span>
                </p>
              </article>
            </div>

            <h3 style={{ marginTop: 0, marginBottom: 10, marginLeft: 12 }}>Score Breakdown</h3>
            <div className="grid form-grid-2" style={{ marginBottom: 16 }}>
              {getBreakdown(selectedMatch).map((row) => (
                <article className="card" key={row.metric}>
                  <p className="muted" style={{ margin: 0 }}>{row.metric}</p>
                  <p style={{ margin: "4px 0 0", fontWeight: 700 }}>{row.score != null ? `${row.score}/${row.max}` : "N/A"}</p>
                </article>
              ))}
            </div>

            <h4 style={{ marginTop: 0, marginLeft: 12 }}>Why This Matched</h4>
            <p className="muted" style={{ margin: 0, marginLeft: 12, lineHeight: 1.5 }}>
              {selectedMatch?.explanation ?? "Explanation is not available yet for this notification."}
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
