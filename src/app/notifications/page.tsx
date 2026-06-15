import { AppShell } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { getUserNotifications } from "@/lib/notifications/service";

export default async function NotificationsPage() {
  const { user, isAdmin: admin } = await getAuthContext();
  const notifications = user ? await getUserNotifications(user.id) : [];

  return (
    <AppShell
      title="Notifications"
      subtitle="Understand why each role matched and when alerts were sent."
      userName={user?.user_metadata?.full_name}
      userEmail={user?.email}
      isAdmin={admin}
    >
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
                  <td>Tracked company</td>
                  <td>Matched role</td>
                  <td>
                    <span className="badge badge-yellow">N/A</span>
                  </td>
                  <td>{notification.sent_at ? new Date(notification.sent_at).toLocaleString() : "Pending"}</td>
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
    </AppShell>
  );
}
