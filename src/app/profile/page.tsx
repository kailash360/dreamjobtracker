import { AppShell } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { ResumeUploader } from "@/components/profile/resume-uploader";
import { ProfileDetailsEditor } from "@/components/profile/profile-details-editor";
import { getProfileOptionSets } from "@/lib/db/repositories/options-repo";

export default async function ProfilePage() {
  const { user, profile, isAdmin: admin } = await getAuthContext();
  const optionSets = await getProfileOptionSets();

  return (
    <AppShell
      title="Profile"
      subtitle="Manage basic info, resume, skills, roles, and preferred locations."
      userName={profile?.full_name ?? user?.user_metadata?.full_name}
      userEmail={user?.email}
      isAdmin={admin}
    >
      <ProfileDetailsEditor initialProfile={profile ?? null} optionSets={optionSets} />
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
