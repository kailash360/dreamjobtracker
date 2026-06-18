"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ProfileRow } from "@/types/db";
import { MultiSelectDropdown } from "@/components/form/multi-select-dropdown";
import { classifyRoleTitle, toRoleFamilyLabel } from "@/lib/roles/RoleClassifier";
import { withDomainSupportHint } from "@/lib/roles/role-family-ui";

type Option = {
  key: string;
  label: string;
};

type ProfileDetailsEditorProps = {
  initialProfile: ProfileRow | null;
  optionSets: {
    roles: Option[];
    locations: Option[];
    workModes: Option[];
    roleFamilies?: Option[];
  };
  compact?: boolean;
};

type EditState = {
  fullName: string;
  currentRole: string;
  currentRoleFamily: string;
  yearsOfExperience: string;
  skills: string;
  preferredRoles: string[];
  preferredRoleFamilies: string[];
  preferredJobTypes: string[];
  preferredLocations: string[];
  preferredWorkModes: string[];
};

const jobTypeOptions: Option[] = [
  { key: "full_time", label: "Full Time" },
  { key: "part_time", label: "Part Time" },
  { key: "contract", label: "Contract" },
  { key: "internship", label: "Internship" },
  { key: "freelance", label: "Freelance" },
];

function toEditState(profile: ProfileRow | null): EditState {
  const inferredRoleFamily = classifyRoleTitle(profile?.current_role ?? "").roleFamily;
  return {
    fullName: profile?.full_name ?? "",
    currentRole: profile?.current_role ?? "",
    currentRoleFamily: profile?.current_role_family ?? inferredRoleFamily,
    yearsOfExperience: profile?.years_of_experience != null ? String(profile.years_of_experience) : "",
    skills: (profile?.skills ?? []).join(", "),
    preferredRoles: profile?.preferred_roles ?? [],
    preferredRoleFamilies:
      profile?.preferred_role_families && profile.preferred_role_families.length > 0
        ? profile.preferred_role_families
        : [profile?.current_role_family ?? inferredRoleFamily],
    preferredJobTypes: profile?.preferred_job_types ?? [],
    preferredLocations: profile?.preferred_locations ?? [],
    preferredWorkModes: profile?.preferred_work_modes ?? [],
  };
}

export function ProfileDetailsEditor({ initialProfile, optionSets, compact = false }: ProfileDetailsEditorProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileRow | null>(initialProfile);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditState>(() => toEditState(initialProfile));
  const roleFamilyOptions =
    optionSets.roleFamilies && optionSets.roleFamilies.length > 0
      ? optionSets.roleFamilies
      : [{ key: classifyRoleTitle(draft.currentRole).roleFamily, label: toRoleFamilyLabel(classifyRoleTitle(draft.currentRole).roleFamily) }];
  const roleFamilyOptionsWithHint = withDomainSupportHint(roleFamilyOptions);

  const skillsLabel = useMemo(() => profile?.skills?.join(", ") || "No skills added yet.", [profile?.skills]);
  const locationsLabel = useMemo(
    () => profile?.preferred_locations?.join(", ") || "No preferred locations yet.",
    [profile?.preferred_locations],
  );
  const workModesLabel = useMemo(
    () => profile?.preferred_work_modes?.join(", ") || "No work mode selected yet.",
    [profile?.preferred_work_modes],
  );

  function openModal() {
    setDraft(toEditState(profile));
    setError(null);
    setIsOpen(true);
  }

  function toggleSelection(field: "preferredLocations" | "preferredWorkModes", value: string) {
    setDraft((previous) => {
      const current = new Set(previous[field]);
      if (current.has(value)) current.delete(value);
      else current.add(value);
      return { ...previous, [field]: Array.from(current) };
    });
  }

  async function saveProfile() {
    setError(null);
    setIsSaving(true);
    try {
      const years = Number(draft.yearsOfExperience);
      const payload = {
        fullName: draft.fullName.trim() || null,
        currentRole: draft.currentRole.trim() || null,
        currentRoleFamily: draft.currentRoleFamily,
        yearsOfExperience: Number.isFinite(years) ? years : null,
        skills: draft.skills
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        preferredRoles: draft.preferredRoles,
        preferredRoleFamilies: draft.preferredRoleFamilies,
        preferredJobTypes: draft.preferredJobTypes,
        preferredLocations: draft.preferredLocations,
        preferredWorkModes: draft.preferredWorkModes,
      };

      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { success?: boolean; error?: string; profile?: ProfileRow };
      if (!response.ok || !result.success || !result.profile) {
        setError(result.error ?? "Failed to update profile.");
        return;
      }

      setProfile(result.profile);
      setIsOpen(false);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to update profile.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <section className={compact ? "flex justify-end" : "actions-row"} style={compact ? undefined : { justifyContent: "flex-end", marginBottom: 12 }}>
        <button className="btn btn-secondary" type="button" onClick={openModal}>
          Edit Details
        </button>
      </section>
      {!compact ? (
        <>
          <section className="grid grid-3">
            <article className="card">
              <h3>About</h3>
              <p className="muted" style={{ marginTop: 12 }}>
                {profile?.full_name ?? "Add your name"}, {profile?.current_role ?? "add current role"}
              </p>
            </article>
            <article className="card">
              <h3>Skills</h3>
              <div className="actions-row">
                {(profile?.skills ?? []).length === 0 ? (
                  <p className="muted">{skillsLabel}</p>
                ) : (
                  (profile?.skills ?? []).map((skill) => (
                    <span key={skill} className="badge badge-blue">
                      {skill}
                    </span>
                  ))
                )}
              </div>
            </article>
            <article className="card">
              <h3>Preferences</h3>
              <p className="muted">{locationsLabel}</p>
            </article>
          </section>
          <section className="card mt-16">
            <h3>Work Mode Preference</h3>
            <p className="muted">{workModesLabel}</p>
          </section>
        </>
      ) : null}

      {isOpen ? (
        <div className="modal-overlay">
          <div className="card modal-card profile-edit-modal" style={{ width: "min(760px, 96vw)", maxHeight: "90vh" }}>
            <div className="profile-edit-header">
              <h3 className="m-0">Edit Profile</h3>
              <p className="muted m-0 mt-1">Update your profile and preference settings.</p>
            </div>

            <div className="profile-edit-layout profile-edit-layout-tight">
              <section className="profile-edit-section">
                <h4 className="m-0 profile-edit-section-title">Basic Information</h4>
                <div className="form-grid mt-3">
                  <div className="profile-edit-field">
                    <label className="profile-edit-label" htmlFor="profile-full-name">Full Name</label>
                    <input
                      id="profile-full-name"
                      className="input"
                      value={draft.fullName}
                      onChange={(event) => setDraft((previous) => ({ ...previous, fullName: event.target.value }))}
                    />
                  </div>

                  <div className="profile-edit-field">
                    <label className="profile-edit-label" htmlFor="profile-current-role">Current Role</label>
                    <select
                      id="profile-current-role"
                      className="select"
                      value={draft.currentRole}
                      onChange={(event) => setDraft((previous) => ({ ...previous, currentRole: event.target.value }))}
                    >
                      <option value="">Select current role</option>
                      {optionSets.roles.map((role) => (
                        <option key={role.key} value={role.label}>
                          {role.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="profile-edit-field">
                    <label className="profile-edit-label" htmlFor="profile-current-role-family">Current Role Family</label>
                    <select
                      id="profile-current-role-family"
                      className="select"
                      value={draft.currentRoleFamily}
                      onChange={(event) => setDraft((previous) => ({ ...previous, currentRoleFamily: event.target.value }))}
                    >
                      {roleFamilyOptionsWithHint.map((family) => (
                        <option key={family.key} value={family.key}>
                          {family.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="profile-edit-field">
                    <label className="profile-edit-label" htmlFor="profile-years">Years of Experience</label>
                    <input
                      id="profile-years"
                      className="input"
                      type="number"
                      min={0}
                      value={draft.yearsOfExperience}
                      onChange={(event) => setDraft((previous) => ({ ...previous, yearsOfExperience: event.target.value }))}
                    />
                  </div>

                  <div className="profile-edit-field">
                    <label className="profile-edit-label" htmlFor="profile-skills">Skills (comma-separated)</label>
                    <textarea
                      id="profile-skills"
                      className="input profile-edit-textarea"
                      rows={3}
                      value={draft.skills}
                      onChange={(event) => setDraft((previous) => ({ ...previous, skills: event.target.value }))}
                    />
                  </div>
                </div>
              </section>

              <section className="profile-edit-section">
                <h4 className="m-0 profile-edit-section-title">Job Preferences</h4>
                <div className="form-grid mt-3">
                  <div className="profile-edit-field">
                    <label className="profile-edit-label">Preferred Roles</label>
                    <MultiSelectDropdown
                      placeholder="Select preferred roles"
                      options={optionSets.roles}
                      selectedValues={draft.preferredRoles}
                      onChange={(values) => setDraft((previous) => ({ ...previous, preferredRoles: values }))}
                    />
                  </div>

                  <div className="profile-edit-field">
                    <label className="profile-edit-label">Preferred Role Families</label>
                    <MultiSelectDropdown
                      placeholder="Select preferred role families"
                      options={roleFamilyOptionsWithHint}
                      selectedValues={draft.preferredRoleFamilies}
                      onChange={(values) => setDraft((previous) => ({ ...previous, preferredRoleFamilies: values }))}
                    />
                  </div>

                  <div className="profile-edit-field">
                    <label className="profile-edit-label">Preferred Job Types</label>
                    <MultiSelectDropdown
                      placeholder="Select preferred job types"
                      options={jobTypeOptions}
                      selectedValues={draft.preferredJobTypes}
                      onChange={(values) => setDraft((previous) => ({ ...previous, preferredJobTypes: values }))}
                    />
                  </div>

                  <div className="profile-edit-field">
                    <label className="profile-edit-label">Preferred Locations</label>
                    <div className="profile-edit-checkbox-panel">
                      {optionSets.locations.map((location) => (
                        <label key={location.key} className="profile-edit-checkbox-row">
                          <input
                            type="checkbox"
                            checked={draft.preferredLocations.includes(location.label)}
                            onChange={() => toggleSelection("preferredLocations", location.label)}
                          />
                          <span>{location.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="profile-edit-field">
                    <label className="profile-edit-label">Preferred Work Modes</label>
                    <div className="profile-edit-checkbox-panel">
                      {optionSets.workModes.map((mode) => (
                        <label key={mode.key} className="profile-edit-checkbox-row">
                          <input
                            type="checkbox"
                            checked={draft.preferredWorkModes.includes(mode.label)}
                            onChange={() => toggleSelection("preferredWorkModes", mode.label)}
                          />
                          <span>{mode.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {error ? <p className="badge badge-red">{error}</p> : null}

            <div className="actions-row profile-edit-actions">
              <button className="btn btn-track-untracked" type="button" onClick={saveProfile} disabled={isSaving}>
                {isSaving ? "Saving..." : "Save"}
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => setIsOpen(false)} disabled={isSaving}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
