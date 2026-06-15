import { AppShell } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";

export default async function ProfilePage() {
  const { user, profile, isAdmin: admin } = await getAuthContext();

  return (
    <AppShell
      title="Profile"
      subtitle="Manage basic info, resume, skills, roles, and preferred locations."
      userEmail={user?.email}
      isAdmin={admin}
    >
      <section className="grid grid-3">
        <article className="card">
          <h3>Basic Info</h3>
          <p className="muted">
            {profile?.full_name ?? "Add your name"}, {profile?.current_role ?? "add current role"}
          </p>
        </article>
        <article className="card">
          <h3>Skills</h3>
          <p className="muted">{profile?.skills?.join(", ") || "No skills added yet."}</p>
        </article>
        <article className="card">
          <h3>Locations</h3>
          <p className="muted">{profile?.preferred_locations?.join(", ") || "No preferred locations yet."}</p>
        </article>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h3>Resume</h3>
        <p className="muted">Upload your resume to improve matching.</p>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-primary" type="button">
            Upload Resume
          </button>
          <button className="btn btn-secondary" type="button">
            Replace Resume
          </button>
        </div>
      </section>
    </AppShell>
  );
}
