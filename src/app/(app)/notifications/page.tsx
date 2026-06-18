import { PageHeader } from "@/components/layout/app-shell";
import { NotificationsTable } from "@/components/notifications/notifications-table";
import { getAuthContext } from "@/lib/auth/session";
import { getUserNotifications } from "@/lib/notifications/service";
import { listUserMatchesForJobs } from "@/lib/db/repositories/job-repo";

type NotificationsPageProps = {
  searchParams: Promise<{
    notificationId?: string;
  }>;
};

export default async function NotificationsPage({ searchParams }: NotificationsPageProps) {
  const params = await searchParams;
  const { user } = await getAuthContext();
  const notifications = user ? await getUserNotifications(user.id, 20) : [];
  const jobIds = [...new Set(notifications.map((item) => item.job_id).filter((id): id is string => Boolean(id)))];
  const matches = user ? await listUserMatchesForJobs(user.id, jobIds) : [];

  return (
    <>
      <PageHeader title="Notifications" subtitle="Understand why each role matched and when alerts were sent." />
      <NotificationsTable
        notifications={notifications}
        matches={matches}
        initialSelectedNotificationId={params.notificationId}
      />
    </>
  );
}
