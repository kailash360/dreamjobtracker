import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { ResumeUploader } from "@/components/profile/resume-uploader";
import { ProfileDetailsEditor } from "@/components/profile/profile-details-editor";
import { getProfileOptionSets } from "@/lib/db/repositories/options-repo";
import { getTrackedCompaniesCount } from "@/lib/db/repositories/company-repo";
import { NotificationPreferences } from "@/components/settings/notification-preferences";
import { Mail } from "lucide-react";

function asObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function normalizeLocationLabel(value: string) {
  return value
    .toLowerCase()
    .replace(/\banywhere india\b/g, "anywhere in india")
    .replace(/\bbangalore\b/g, "bengaluru")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default async function ProfilePage() {
  const { profile, user } = await getAuthContext();
  const optionSets = await getProfileOptionSets();
  const trackedCompaniesCount = user ? await getTrackedCompaniesCount(user.id) : 0;
  const resumeJson = asObject(profile?.resume_json ?? null);
  const parsedSkills = asStringArray(resumeJson?.skills);
  const resumeHeadline = typeof resumeJson?.current_role === "string" ? resumeJson.current_role : profile?.current_role;
  const resumeYears =
    typeof resumeJson?.years_of_experience === "number" ? resumeJson.years_of_experience : (profile?.years_of_experience ?? 0);
  const skillTags = (profile?.skills?.length ? profile.skills : parsedSkills).slice(0, 8);
  const allSkills = profile?.skills ?? [];
  const locationLabelByNormalized = new Map(
    optionSets.locations.map((item) => [normalizeLocationLabel(item.label), item.label] as const),
  );
  const preferredLocations = (profile?.preferred_locations ?? [])
    .map((location: unknown) =>
      typeof location === "string" ? locationLabelByNormalized.get(normalizeLocationLabel(location)) : null,
    )
    .filter((location: string | null): location is string => Boolean(location));
  const hasResume = Boolean(profile?.resume_url);
  const hasSkills = (profile?.skills?.length ?? 0) > 0;
  const hasRole = Boolean(profile?.current_role);
  const hasLocations = preferredLocations.length > 0;
  const hasPreferences =
    (profile?.preferred_roles?.length ?? 0) > 0 ||
    (profile?.preferred_work_modes?.length ?? 0) > 0 ||
    (profile?.preferred_job_types?.length ?? 0) > 0;
  const hasTrackedCompanies = trackedCompaniesCount > 0;
  const profileHealthScore = [hasResume, hasSkills, hasRole, hasLocations, hasPreferences, hasTrackedCompanies].filter(Boolean).length;
  const profileHealthLabel = profileHealthScore >= 5 ? "Strong" : profileHealthScore >= 3 ? "Good" : "Needs Improvement";

  return (
    <>
      <PageHeader title="Career Profile" subtitle="Your job matching control center." />

      <ProfileDetailsEditor initialProfile={profile ?? null} optionSets={optionSets} compact />

      <section className="card" style={{ paddingTop: 8, paddingBottom: 8 }}>
        <div className="grid gap-1">
          <h3 className="m-0" style={{ marginBottom: 1 }}>{profile?.full_name ?? "Your Name"}</h3>
          <p className="muted m-0 inline-flex items-center gap-1.5 text-sm leading-tight" style={{lineHeight: 1.25}}>
            <Mail size={14} style={{ marginRight: 4 }} />
            {user?.email ?? ""}
          </p>
        </div>
      </section>

      <section className="grid grid-4 mt-16">
        <article className="card">
          <p className="muted">Experience</p>
          <h3>{profile?.years_of_experience ?? 0} Years</h3>
        </article>
        <article className="card">
          <p className="muted">Skills</p>
          <h3>{profile?.skills?.length ?? 0} Skills</h3>
        </article>
        <article className="card">
          <p className="muted">Companies Tracked</p>
          <h3>{trackedCompaniesCount}</h3>
        </article>
        <article className="card">
          <p className="muted">Match Threshold</p>
          <h3>{profile?.minimum_notification_score ?? 70}%</h3>
        </article>
      </section>

      <section className="card mt-16">
        <h3>Resume Intelligence</h3>
        <div className="actions-row">
          {profile?.resume_url ? (
            <a className="btn btn-secondary" href={profile.resume_url} target="_blank" rel="noreferrer">
              View Resume
            </a>
          ) : null}
        </div>
        <div className="my-4" style={{marginBottom: 16}}>
          <h4 className="m-0 style={{marginBottom: 4}}">Resume Summary</h4>
          <p className="m-0">{resumeHeadline ?? "No resume summary yet"}</p>
          <p className="muted m-0">{resumeYears} Years Experience</p>
          <div className="actions-row mt-3">
            {skillTags.length > 0 ? skillTags.map((tag: string) => <span key={tag} className="badge badge-blue">{tag}</span>) : <p className="muted m-0">Add skills to improve matching accuracy.</p>}
          </div>
        </div>

        <h4 className="m-0" style={{marginTop: 16}}>Upload/Replace Resume</h4>
        <ResumeUploader
          initialResumeUrl={profile?.resume_url ?? null}
          initialLastUploadedAt={profile?.last_resume_parsed_at ?? null}
          showSteps={false}
        />
      </section>

      <section className="card mt-16">
        <h3>Job Preferences</h3>
        <div className="grid form-grid-2">
          <article>
            <p className="muted m-0">Preferred Roles</p>
            <div className="actions-row mt-3">
              {(profile?.preferred_roles ?? []).length > 0 ? (
                (profile?.preferred_roles ?? []).map((role: string) => <span key={role} className="badge badge-blue">{role}</span>)
              ) : (
                <p className="muted m-0">No preferred roles selected.</p>
              )}
            </div>
          </article>
          <article>
            <p className="muted m-0">Preferred Locations</p>
            <div className="actions-row mt-3">
              {preferredLocations.length > 0 ? (
                preferredLocations.map((location: string) => <span key={location} className="badge badge-yellow">{location}</span>)
              ) : (
                <p className="muted m-0">No preferred locations selected.</p>
              )}
            </div>
          </article>
          <article>
            <p className="muted m-0">Work Mode</p>
            <div className="actions-row mt-3">
              {(profile?.preferred_work_modes ?? []).length > 0 ? (
                (profile?.preferred_work_modes ?? []).map((mode: string) => <span key={mode} className="badge badge-green">{mode}</span>)
              ) : (
                <p className="muted m-0">No work mode selected.</p>
              )}
            </div>
          </article>
          <article>
            <p className="muted m-0">Employment Type</p>
            <div className="actions-row mt-3">
              {(profile?.preferred_job_types ?? []).length > 0 ? (
                (profile?.preferred_job_types ?? []).map((type: string) => <span key={type} className="badge badge-gray">{type}</span>)
              ) : (
                <p className="muted m-0">No employment type selected.</p>
              )}
            </div>
          </article>
        </div>
      </section>

      <NotificationPreferences profile={profile ?? null} />

      <section className="card mt-16">
        <h3>Skills</h3>
        <div className="actions-row mt-3">
          {allSkills.length > 0 ? (
            allSkills.map((skill: string) => <span key={skill} className="badge badge-blue">{skill}</span>)
          ) : (
            <p className="muted m-0">Add skills to improve matching accuracy.</p>
          )}
        </div>
      </section>

    </>
  );
}
