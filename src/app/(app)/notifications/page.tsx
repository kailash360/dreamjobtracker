import { PageHeader } from "@/components/layout/app-shell";
import { NotificationsTable } from "@/components/notifications/notifications-table";
import { getAuthContext } from "@/lib/auth/session";
import { getUserNotifications } from "@/lib/notifications/service";
import { listUserMatches } from "@/lib/db/repositories/job-repo";

export default async function NotificationsPage() {
  const { user } = await getAuthContext();
  const [notifications, matches] = user
    ? await Promise.all([getUserNotifications(user.id), listUserMatches(user.id)])
    : [[], []];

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

      <NotificationsTable notifications={notifications} matches={matches} />
      <p style={{ marginTop: 12 }}>
        <span className="badge badge-dev">Under Development: read/unread filters and detailed notification reasons</span>
      </p>
    </>
  );
}
