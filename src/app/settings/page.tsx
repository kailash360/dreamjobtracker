import { AppShell } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";

export default async function SettingsPage() {
  const { user, isAdmin: admin } = await getAuthContext();

  return (
    <AppShell
      title="Settings"
      subtitle="Configure alert behavior and minimum match score threshold."
      userName={user?.user_metadata?.full_name}
      userEmail={user?.email}
      isAdmin={admin}
    >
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
      <section className="card" style={{ marginTop: 16 }}>
        <h3>Minimum Match Score: 70</h3>
        <input type="range" min={0} max={100} defaultValue={70} style={{ width: "100%" }} />
      </section>
    </AppShell>
  );
}
