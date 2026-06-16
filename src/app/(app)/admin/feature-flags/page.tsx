import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { listFeatureFlags } from "@/lib/db/repositories/admin-repo";
import { redirect } from "next/navigation";

export default async function FeatureFlagsPage() {
  const { isAdmin } = await getAuthContext();
  if (!isAdmin) {
    redirect("/login?next=/admin/feature-flags&error=Admin access requires email and password login.");
  }
  const flags = await listFeatureFlags();

  return (
    <>
      <PageHeader title="Feature Flags" subtitle="Enable or disable feature access safely." />
      <section className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Status</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {flags.length === 0 ? (
                <tr>
                  <td colSpan={3}>No flags configured.</td>
                </tr>
              ) : (
                flags.map((flag) => (
                  <tr key={flag.id}>
                    <td>{flag.key}</td>
                    <td>{flag.enabled ? "Enabled" : "Disabled"}</td>
                    <td>{flag.description ?? "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      <p style={{ marginTop: 12 }}>
        <span className="badge badge-dev">Under Development: inline toggle controls and rollout targeting</span>
      </p>
    </>
  );
}
