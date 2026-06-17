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
      <NotificationsTable notifications={notifications} matches={matches} />
      <p className="mt-3">
        <span className="badge badge-dev">Under Development: read/unread filters and detailed notification reasons</span>
      </p>
    </>
  );
}
