import { redirect } from "next/navigation";
import { saveProfile } from "@/actions/profile";
import { getAuthContext } from "@/lib/auth/session";
import { getProfileOptionSets } from "@/lib/db/repositories/options-repo";
import { SubmitButton } from "@/components/ui/submit-button";

export default async function CompleteProfilePage() {
  const { user, profile } = await getAuthContext();
  const optionSets = await getProfileOptionSets();
  if (!user) {
    redirect("/login?next=/complete-profile");
  }

  return (
    <main className="login-shell">
      <section className="card login-card">
        <p className="logo">DreamJobTracker</p>
        <h1 style={{ marginTop: 0, fontSize: 32 }}>Complete your profile</h1>
        <p className="muted">This helps us score jobs accurately for your goals.</p>
        <form action={saveProfile} style={{ display: "grid", gap: 8, marginTop: 12 }}>
          <label htmlFor="fullName">Full Name</label>
          <input
            id="fullName"
            className="input"
            type="text"
            name="fullName"
            defaultValue={profile?.full_name ?? ""}
            placeholder="Enter your full name"
          />
          <label htmlFor="currentRole">Current Role</label>
          <select id="currentRole" className="select" name="currentRole" defaultValue={profile?.current_role ?? ""}>
            <option value="">Select current role</option>
            {optionSets.roles.map((role) => (
              <option key={role.key} value={role.label}>
                {role.label}
              </option>
            ))}
          </select>
          <label htmlFor="yearsOfExperience">Years of Experience</label>
          <input
            id="yearsOfExperience"
            className="input"
            type="number"
            name="yearsOfExperience"
            defaultValue={profile?.years_of_experience ?? 0}
            placeholder="Years of experience"
          />
          <label htmlFor="skills">Skills (comma-separated)</label>
          <input
            id="skills"
            className="input"
            type="text"
            name="skills"
            defaultValue={(profile?.skills ?? []).join(", ")}
            placeholder="e.g. Java, Node.js, Kafka"
          />
          <label htmlFor="preferredRoles">Preferred Roles</label>
          <select
            id="preferredRoles"
            className="select"
            name="preferredRoles"
            defaultValue={profile?.preferred_roles ?? []}
            multiple
            size={6}
          >
            {optionSets.roles.map((role) => (
              <option key={role.key} value={role.label}>
                {role.label}
              </option>
            ))}
          </select>
          <label htmlFor="preferredWorkModes">Work Mode Preference</label>
          <select
            id="preferredWorkModes"
            className="select"
            name="preferredWorkModes"
            defaultValue={profile?.preferred_work_modes ?? []}
            multiple
            size={3}
          >
            {optionSets.workModes.map((mode) => (
              <option key={mode.key} value={mode.label}>
                {mode.label}
              </option>
            ))}
          </select>
          <label htmlFor="preferredLocations">Preferred Locations (Major Indian Cities)</label>
          <select
            id="preferredLocations"
            className="select"
            name="preferredLocations"
            defaultValue={profile?.preferred_locations ?? []}
            multiple
            size={8}
          >
            {optionSets.locations.map((location) => (
              <option key={location.key} value={location.label}>
                {location.label}
              </option>
            ))}
          </select>
          <SubmitButton className="btn btn-primary" pendingLabel="Saving...">
            Save and Continue
          </SubmitButton>
        </form>
      </section>
    </main>
  );
}
