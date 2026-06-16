import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { NotificationPreferences } from "@/components/settings/notification-preferences";

export default async function SettingsPage() {
  const { profile } = await getAuthContext();

  return (
    <>
      <PageHeader title="Settings" subtitle="Configure alert behavior and minimum match score threshold." />
      <section className="card">
        <h3>Notification Settings</h3>
        <div className="grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))", marginTop: 12 }}>
          <button className="btn btn-primary" type="button">
            Email Alerts Enabled
          </button>
          <button className="btn btn-secondary" type="button">
            Disable Alerts
          </button>
        </div>
      </section>
      <NotificationPreferences profile={profile ?? null} />
    </>
  );
}
