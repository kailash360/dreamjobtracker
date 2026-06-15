import { redirect } from "next/navigation";
import { saveProfile } from "@/actions/profile";
import { getAuthContext } from "@/lib/auth/session";
import { getProfileOptionSets } from "@/lib/db/repositories/options-repo";
import { SubmitButton } from "@/components/ui/submit-button";
import { MultiSelectDropdown } from "@/components/form/multi-select-dropdown";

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
          <MultiSelectDropdown
            name="preferredRoles"
            placeholder="Select preferred roles"
            options={optionSets.roles}
            defaultValues={profile?.preferred_roles ?? []}
          />
          <label htmlFor="preferredWorkModes">Work Mode Preference</label>
          <MultiSelectDropdown
            name="preferredWorkModes"
            placeholder="Select work modes"
            options={optionSets.workModes}
            defaultValues={profile?.preferred_work_modes ?? []}
          />
          <label htmlFor="preferredLocations">Preferred Locations (Major Indian Cities)</label>
          <MultiSelectDropdown
            name="preferredLocations"
            placeholder="Select preferred locations"
            options={optionSets.locations}
            defaultValues={profile?.preferred_locations ?? []}
          />
          <SubmitButton className="btn btn-primary" pendingLabel="Saving...">
            Save and Continue
          </SubmitButton>
        </form>
      </section>
    </main>
  );
}
