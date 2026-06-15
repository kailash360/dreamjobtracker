import { AppShell } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { ResumeUploader } from "@/components/profile/resume-uploader";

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
        <h3>Work Mode Preference</h3>
        <p className="muted">{profile?.preferred_work_modes?.join(", ") || "No work mode selected yet."}</p>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h3>Resume</h3>
        <p className="muted">PDF only. Uploaded to object storage and processed automatically.</p>
        <ResumeUploader
          initialResumeUrl={profile?.resume_url ?? null}
          initialLastUploadedAt={profile?.last_resume_parsed_at ?? null}
        />
      </section>
    </AppShell>
  );
}
