import { AppShell } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { listSavedJobs } from "@/lib/db/repositories/job-repo";

export default async function SavedJobsPage() {
  const { user, isAdmin } = await getAuthContext();
  const savedJobs = user ? await listSavedJobs(user.id) : [];

  return (
    <AppShell
      title="Saved Jobs"
      subtitle="Track your application pipeline from saved to offer."
      userName={user?.user_metadata?.full_name}
      userEmail={user?.email}
      isAdmin={isAdmin}
    >
      <section className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Role</th>
              <th>Status</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {savedJobs.length === 0 ? (
              <tr>
                <td colSpan={3}>No saved jobs yet.</td>
              </tr>
            ) : (
              savedJobs.map((entry) => (
                <tr key={(entry as { id: string }).id}>
                  <td>{(entry as { jobs?: { title?: string } }).jobs?.title ?? "Saved role"}</td>
                  <td>{(entry as { status?: string }).status ?? "saved"}</td>
                  <td>{new Date((entry as { updated_at?: string }).updated_at ?? Date.now()).toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
      <p style={{ marginTop: 12 }}>
        <span className="badge badge-dev">Under Development: drag-and-drop status board</span>
      </p>
    </AppShell>
  );
}
