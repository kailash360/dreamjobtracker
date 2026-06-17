import { PageHeader } from "@/components/layout/app-shell";
import Link from "next/link";
import { getAuthContext } from "@/lib/auth/session";
import { getTrackedCompaniesCount } from "@/lib/db/repositories/company-repo";
import { listTopUserMatches, listUserMatchScores } from "@/lib/db/repositories/job-repo";
import { getUserNotifications } from "@/lib/notifications/service";
import { getDbClient } from "@/lib/db/client";
import { TopMatchesGrid } from "@/components/dashboard/top-matches-grid";
import { ScoreCalculationHelp } from "@/components/dashboard/score-calculation-help";
import { Building2, CalendarClock, ExternalLink, BriefcaseBusiness, Sparkles } from "lucide-react";
import { getMatchScoreMeta } from "@/lib/matching/match-score-meta";

function formatLocalDateTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default async function DashboardPage() {
  const { user } = await getAuthContext();
  const [trackedCompaniesCount, matches, matchScores, notifications] = user
    ? await Promise.all([
        getTrackedCompaniesCount(user.id),
        listTopUserMatches(user.id, 6),
        listUserMatchScores(user.id),
        getUserNotifications(user.id, 3),
      ])
    : [0, [], [], []];
  const companyIds = [
    ...new Set(
      matches
        .map((match) => (match as { jobs?: { company_id?: string | null } }).jobs?.company_id)
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  let companyNameById = new Map<string, string>();
  if (companyIds.length > 0) {
    const db = getDbClient();
    if (db) {
      const { data: companies } = await db.from("companies").select("id,name").in("id", companyIds);
      companyNameById = new Map((companies ?? []).map((company) => [company.id as string, company.name as string]));
    }
  }
  const avgScore =
    matchScores.length > 0
      ? Math.round(
          matchScores.reduce((total, score) => total + Number(score), 0) / matchScores.length,
        )
      : 0;
  const notificationJobIds = [...new Set(notifications.map((notification) => notification.job_id).filter(Boolean))] as string[];
  const applyUrlByJobId = new Map<string, string>();
  if (notificationJobIds.length > 0) {
    const db = getDbClient();
    if (db) {
      const { data: jobs } = await db.from("jobs").select("id,apply_url").in("id", notificationJobIds);
      for (const row of jobs ?? []) {
        const job = row as { id?: string | null; apply_url?: string | null };
        if (job.id && job.apply_url) applyUrlByJobId.set(job.id, job.apply_url);
      }
    }
  }

  return (
    <>
      <PageHeader
        title={`Good Evening${user?.email ? "" : ""}`}
        subtitle={`${matchScores.length} new jobs found today. Focus on your strongest matches first.`}
      />

      <div className="mt-16" style={{marginTop: 16}}>
        <ScoreCalculationHelp />
      </div>


      <section className="grid grid-4">
        <article className="card">
          <p className="muted">Profile Completion</p>
          <h3>{Math.min(100, 40 + (trackedCompaniesCount > 0 ? 20 : 0) + (matchScores.length > 0 ? 20 : 0))}%</h3>
        </article>
        <article className="card">
          <p className="muted">Jobs Today</p>
          <h3>{matchScores.length}</h3>
        </article>
        <article className="card">
          <p className="muted">Companies Tracked</p>
          <h3>{trackedCompaniesCount}</h3>
        </article>
        <article className="card">
          <p className="muted">Average Match</p>
          <h3>{avgScore}%</h3>
        </article>
      </section>

      <TopMatchesGrid
        matches={matches as Array<{
          id: string;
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
            company_id?: string | null;
          } | null;
        }>}
        companyNameById={Object.fromEntries(companyNameById.entries())}
      />

      <section className="card mt-16" style={{marginBottom: 16}}>
        <h3>Recent Notifications</h3>
        <div className="grid">
          {notifications.length === 0 ? (
            <article className="card">
              <p className="muted">No notifications yet. Track companies to get curated alerts.</p>
            </article>
          ) : (
            notifications.slice(0, 3).map((notification) => {
              const score = Math.round(notification.match_score ?? 0);
              const tone = getMatchScoreMeta(score).tone;
              return (
                <article key={notification.id} className="card top-match-card notifications-item-card dashboard-notification-card">
                  <div className="notifications-item-left">
                    <p className="m-0 flex items-center text-base font-semibold notifications-role">
                      <BriefcaseBusiness size={15} className="notifications-icon" />
                      <span>{notification.job_title ?? "New job match"}</span>
                    </p>
                    <p className="muted m-0 flex items-center text-[14px]">
                      <Building2 size={13} className="notifications-icon" />
                      <span>{notification.company_name ?? "Tracked company"}</span>
                    </p>
                    <p className="muted m-0 flex items-center text-[14px]">
                      <CalendarClock size={13} className="notifications-icon" />
                      <span>{notification.sent_at ? formatLocalDateTime(notification.sent_at) : "Just now"}</span>
                    </p>
                  </div>
                  <div className="notifications-item-right">
                    <p className="m-0 text-[14px] notifications-score-wrap">
                      <span className={`badge ${tone} notifications-score-chip`}>
                        <Sparkles size={13} style={{ marginRight: 4 }} />
                        {score}% Match
                      </span>
                    </p>
                    <div className="notifications-actions">
                      {applyUrlByJobId.get(notification.job_id ?? "") ? (
                        <a
                          className="btn btn-track-untracked notifications-action-btn dashboard-notification-apply-btn"
                          href={applyUrlByJobId.get(notification.job_id ?? "") ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <ExternalLink size={13} />
                          Apply
                        </a>
                      ) : (
                        <span className="muted text-sm">Apply link unavailable</span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
        {notifications.length > 0 ? (
          <div className="actions-row mt-3" style={{marginTop: 16}}>
            <Link href="/notifications" className="btn btn-track-untracked dashboard-see-all-btn">
              See All Notifications
            </Link>
          </div>
        ) : null}
      </section>
    </>
  );
}
