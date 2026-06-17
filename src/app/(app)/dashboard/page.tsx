import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { getTrackedCompanies } from "@/lib/db/repositories/company-repo";
import { listUserMatches } from "@/lib/db/repositories/job-repo";
import { getUserNotifications } from "@/lib/notifications/service";
import { getDbClient } from "@/lib/db/client";
import { TopMatchesGrid } from "@/components/dashboard/top-matches-grid";
import { Building2, CalendarClock, ExternalLink, BriefcaseBusiness } from "lucide-react";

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
  const trackedCompanies = user ? await getTrackedCompanies(user.id) : [];
  const matches = user ? await listUserMatches(user.id) : [];
  const notifications = user ? await getUserNotifications(user.id) : [];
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
    matches.length > 0
      ? Math.round(
          matches.reduce((total, row) => total + Number(("score" in row ? row.score : 0)), 0) / matches.length,
        )
      : 0;
  const applyUrlByJobId = new Map(
    matches
      .map((match) => {
        const item = match as { job_id?: string | null; jobs?: { apply_url?: string | null } | null };
        return [item.job_id ?? "", item.jobs?.apply_url ?? null] as const;
      })
      .filter(([jobId, applyUrl]) => Boolean(jobId) && Boolean(applyUrl)),
  );

  return (
    <>
      <PageHeader
        title={`Good Evening${user?.email ? "" : ""}`}
        subtitle={`${matches.length} new jobs found today. Focus on your strongest matches first.`}
      />
      <section className="grid grid-4">
        <article className="card">
          <p className="muted">Profile Completion</p>
          <h3>{Math.min(100, 40 + (trackedCompanies.length > 0 ? 20 : 0) + (matches.length > 0 ? 20 : 0))}%</h3>
        </article>
        <article className="card">
          <p className="muted">Jobs Today</p>
          <h3>{matches.length}</h3>
        </article>
        <article className="card">
          <p className="muted">Companies Tracked</p>
          <h3>{trackedCompanies.length}</h3>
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

      <section className="card mt-16">
        <h3>Recent Notifications</h3>
        <div className="divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <p className="muted">No notifications yet. Track companies to get curated alerts.</p>
          ) : (
            notifications.slice(0, 5).map((notification) => (
              <article key={notification.id} className="py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="m-0 flex items-center text-base font-semibold">
                      <BriefcaseBusiness size={15} style={{ marginRight: 4 }} />
                      {notification.job_title ?? "New job match"}
                    </p>
                    <p className="muted m-0 mt-1 flex items-center text-[14px] leading-tight">
                      <Building2 size={13} style={{ marginRight: 4 }} />
                      {notification.company_name ?? "Tracked company"}
                    </p>
                    <p className="muted m-0 mt-1 flex items-center text-[14px] leading-tight">
                      <CalendarClock size={13} style={{ marginRight: 4 }} />
                      {notification.sent_at ? formatLocalDateTime(notification.sent_at) : "Just now"}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <p className="m-0 flex items-center text-sm">
                      <ExternalLink size={13} style={{ marginRight: 4 }} />
                      {applyUrlByJobId.get(notification.job_id ?? "") ? (
                        <a href={applyUrlByJobId.get(notification.job_id ?? "") ?? "#"} target="_blank" rel="noreferrer">
                          Apply Link
                        </a>
                      ) : (
                        <span className="muted">Apply link unavailable</span>
                      )}
                    </p>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </>
  );
}
