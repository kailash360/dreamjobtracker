import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { NotificationPreferences } from "@/components/settings/notification-preferences";

export default async function SettingsPage() {
  const { profile } = await getAuthContext();

  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your account, notifications, appearance, and privacy." />
      <section className="card">
        <h3 className="m-0 text-xl">Account</h3>
        <div className="grid form-grid-2 mt-3">
          <button className="btn btn-primary" type="button">
            Email Alerts Enabled
          </button>
          <button className="btn btn-secondary" type="button">
            Disable Alerts
          </button>
        </div>
      </section>
      <NotificationPreferences profile={profile ?? null} />
      <section className="card mt-16">
        <h3 className="m-0 text-xl">Appearance</h3>
        <p className="muted mt-3">Use the profile menu in the top-right to toggle theme.</p>
      </section>
      <section className="card mt-16">
        <h3 className="m-0 text-xl">Privacy</h3>
        <p className="muted mt-3">Control what data is used to personalize job matching and recommendations.</p>
      </section>
    </>
  );
}
