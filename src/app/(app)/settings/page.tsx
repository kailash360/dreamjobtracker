import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { AlertsToggle } from "@/components/settings/alerts-toggle";
import { AppearanceToggle } from "@/components/settings/appearance-toggle";

export default async function SettingsPage() {
  await getAuthContext();

  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your account, notifications, appearance, and privacy." />
      <section className="card">
        <h3 className="m-0 text-xl">Account</h3>
        <div className="mt-3">
          <AlertsToggle />
        </div>
      </section>
      <section className="card mt-16">
        <h3 className="m-0 text-xl">Appearance</h3>
        <div className="mt-3">
          <AppearanceToggle />
        </div>
      </section>
      <section className="card mt-16">
        <h3 className="m-0 text-xl">Privacy</h3>
        <p className="muted mt-3">Control what data is used to personalize job matching and recommendations.</p>
      </section>
    </>
  );
}
