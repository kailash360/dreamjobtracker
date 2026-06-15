import { redirect } from "next/navigation";
import { saveProfile } from "@/actions/profile";
import { getAuthContext } from "@/lib/auth/session";

export default async function CompleteProfilePage() {
  const { user, profile } = await getAuthContext();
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
          <input
            className="input"
            type="text"
            name="fullName"
            defaultValue={profile?.full_name ?? ""}
            placeholder="Full name"
          />
          <input
            className="input"
            type="text"
            name="currentRole"
            defaultValue={profile?.current_role ?? ""}
            placeholder="Current role"
          />
          <input
            className="input"
            type="number"
            name="yearsOfExperience"
            defaultValue={profile?.years_of_experience ?? 0}
            placeholder="Years of experience"
          />
          <input
            className="input"
            type="text"
            name="skills"
            defaultValue={(profile?.skills ?? []).join(", ")}
            placeholder="Skills (comma-separated)"
          />
          <input
            className="input"
            type="text"
            name="preferredRoles"
            defaultValue={(profile?.preferred_roles ?? []).join(", ")}
            placeholder="Preferred roles (comma-separated)"
          />
          <input
            className="input"
            type="text"
            name="preferredLocations"
            defaultValue={(profile?.preferred_locations ?? []).join(", ")}
            placeholder="Preferred locations (comma-separated)"
          />
          <button className="btn btn-primary" type="submit">
            Save and Continue
          </button>
        </form>
      </section>
    </main>
  );
}
