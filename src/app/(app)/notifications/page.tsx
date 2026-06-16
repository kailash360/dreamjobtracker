import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { getUserNotifications } from "@/lib/notifications/service";
import { listUserMatches } from "@/lib/db/repositories/job-repo";

function formatSentTime(value: string | null) {
  if (!value) return "Pending";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(value));
}

export default async function NotificationsPage() {
  const { user } = await getAuthContext();
  const [notifications, matches] = user
    ? await Promise.all([getUserNotifications(user.id), listUserMatches(user.id)])
    : [[], []];
  const matchScoreByJobId = new Map(
    (matches ?? []).map((item) => {
      const row = item as { job_id?: string; match_score?: number | string | null; score?: number | string | null };
      const value = row.match_score ?? row.score ?? null;
      if (typeof value === "number") return [row.job_id ?? "", value];
      if (typeof value === "string") {
        const parsed = Number(value);
        return [row.job_id ?? "", Number.isFinite(parsed) ? parsed : null];
      }
      return [row.job_id ?? "", null];
    }),
  );

  return (
    <>
      <PageHeader title="Notifications" subtitle="Understand why each role matched and when alerts were sent." />
      <section className="card">
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-primary" type="button">
            Unread
          </button>
          <button className="btn btn-secondary" type="button">
            Read
          </button>
        </div>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <table className="table">
          <thead>
            <tr>
              <th>Company</th>
              <th>Role</th>
              <th>Match Score</th>
              <th>Sent Time</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {notifications.length === 0 ? (
              <tr>
                <td colSpan={5}>No notifications yet.</td>
              </tr>
            ) : (
              notifications.map((notification) => (
                <tr key={notification.id}>
                  <td>{notification.company_name ?? "Unknown company"}</td>
                  <td>{notification.job_title ?? "Unknown role"}</td>
                  <td>
                    <span className="badge badge-yellow">
                      {(() => {
                        const scoreFromNotification = notification.match_score;
                        const scoreFromMatches = matchScoreByJobId.get(notification.job_id) ?? null;
                        const score = scoreFromNotification ?? scoreFromMatches;
                        return score != null ? `${Math.round(score)}` : "N/A";
                      })()}
                    </span>
                  </td>
                  <td>{formatSentTime(notification.sent_at)}</td>
                  <td>{notification.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
      <p style={{ marginTop: 12 }}>
        <span className="badge badge-dev">Under Development: read/unread filters and detailed notification reasons</span>
      </p>
    </>
  );
}
