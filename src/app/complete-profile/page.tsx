import { redirect } from "next/navigation";
import { saveProfile } from "@/actions/profile";
import { getAuthContext } from "@/lib/auth/session";
import { getProfileOptionSets } from "@/lib/db/repositories/options-repo";
import { SubmitButton } from "@/components/ui/submit-button";
import { MultiSelectDropdown } from "@/components/form/multi-select-dropdown";
import { classifyRoleTitle, toRoleFamilyLabel } from "@/lib/roles/RoleClassifier";
import { withDomainSupportHint } from "@/lib/roles/role-family-ui";

export default async function CompleteProfilePage() {
  const { user, profile } = await getAuthContext();
  const optionSets = await getProfileOptionSets();
  const inferredRoleFamily = classifyRoleTitle(profile?.current_role ?? "").roleFamily;
  const currentRoleFamily = profile?.current_role_family ?? inferredRoleFamily;
  const preferredRoleFamilies = profile?.preferred_role_families?.length
    ? profile.preferred_role_families
    : [currentRoleFamily];
  const roleFamilyOptions = optionSets.roleFamilies?.length
    ? optionSets.roleFamilies
    : [{ key: inferredRoleFamily, label: toRoleFamilyLabel(inferredRoleFamily) }];
  const roleFamilyOptionsWithHint = withDomainSupportHint(roleFamilyOptions);
  if (!user) {
    redirect("/login?next=/complete-profile");
  }

  return (
    <main className="login-shell">
      <section className="card login-card">
        <p className="logo">DreamJobTracker</p>
        <h1 className="hero-title">Complete your profile</h1>
        <p className="muted">This helps us score jobs accurately for your goals.</p>
        <form action={saveProfile} className="form-grid complete-profile-form" style={{ marginTop: 12 }}>
          <label htmlFor="fullName">Full Name</label>
          <input
            id="fullName"
            className="input complete-profile-input"
            type="text"
            name="fullName"
            defaultValue={profile?.full_name ?? ""}
            placeholder="Enter your full name"
          />
          <label htmlFor="currentRole">Current Role</label>
          <select
            id="currentRole"
            className="select complete-profile-input complete-profile-native-select"
            name="currentRole"
            defaultValue={profile?.current_role ?? ""}
          >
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
            className="input complete-profile-input"
            type="number"
            name="yearsOfExperience"
            defaultValue={profile?.years_of_experience ?? 0}
            placeholder="Years of experience"
          />
          <label htmlFor="skills">Skills (comma-separated)</label>
          <input
            id="skills"
            className="input complete-profile-input"
            type="text"
            name="skills"
            defaultValue={(profile?.skills ?? []).join(", ")}
            placeholder="e.g. Java, Node.js, Kafka"
          />
          <p className="muted m-0 text-[11px] leading-tight" style={{ marginTop: -4 }}>
            Add as many relevant skills as possible for better matching results.
          </p>
          <label htmlFor="currentRoleFamily">Current Role Family</label>
          <select
            id="currentRoleFamily"
            className="select complete-profile-input complete-profile-native-select"
            name="currentRoleFamily"
            defaultValue={currentRoleFamily}
          >
            {roleFamilyOptionsWithHint.map((family) => (
              <option key={family.key} value={family.key}>
                {family.label}
              </option>
            ))}
          </select>
          <label htmlFor="preferredRoleFamilies">Preferred Role Families</label>
          <MultiSelectDropdown
            name="preferredRoleFamilies"
            placeholder="Select preferred role families"
            options={roleFamilyOptionsWithHint}
            defaultValues={preferredRoleFamilies}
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
          <label htmlFor="preferredLocations">Preferred Locations</label>
          <MultiSelectDropdown
            name="preferredLocations"
            placeholder="Select preferred locations"
            options={optionSets.locations}
            defaultValues={profile?.preferred_locations ?? []}
          />
          <SubmitButton className="btn btn-track-untracked" pendingLabel="Saving...">
            Save and Continue
          </SubmitButton>
        </form>
      </section>
    </main>
  );
}
