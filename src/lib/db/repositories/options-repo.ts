import { getDbClient } from "@/lib/db/client";

type Option = {
  key: string;
  label: string;
};

const fallbackRoles: Option[] = [
  { key: "sde_1", label: "SDE 1" },
  { key: "sde_2", label: "SDE 2" },
  { key: "senior_sde", label: "Senior Software Engineer" },
  { key: "staff_engineer", label: "Staff Engineer" },
  { key: "backend_engineer", label: "Backend Engineer" },
  { key: "frontend_engineer", label: "Frontend Engineer" },
  { key: "fullstack_engineer", label: "Fullstack Engineer" },
  { key: "platform_engineer", label: "Platform Engineer" },
  { key: "mobile_engineer", label: "Mobile Engineer" },
];

const fallbackLocations: Option[] = [
  { key: "bengaluru", label: "Bengaluru" },
  { key: "hyderabad", label: "Hyderabad" },
  { key: "pune", label: "Pune" },
  { key: "mumbai", label: "Mumbai" },
  { key: "delhi_ncr", label: "Delhi NCR" },
  { key: "chennai", label: "Chennai" },
  { key: "kolkata", label: "Kolkata" },
  { key: "ahmedabad", label: "Ahmedabad" },
  { key: "noida", label: "Noida" },
  { key: "gurugram", label: "Gurugram" },
  { key: "kochi", label: "Kochi" },
  { key: "indore", label: "Indore" },
];

const fallbackWorkModes: Option[] = [
  { key: "remote", label: "Remote" },
  { key: "hybrid", label: "Hybrid" },
  { key: "onsite", label: "On-site" },
];

export async function getProfileOptionSets() {
  const db = getDbClient();
  if (!db) {
    return {
      roles: fallbackRoles,
      locations: fallbackLocations,
      workModes: fallbackWorkModes,
    };
  }

  const [rolesResult, locationsResult, workModesResult] = await Promise.all([
    db.from("role_options").select("key,label").eq("is_active", true).order("label"),
    db.from("location_options").select("key,label").eq("is_active", true).order("label"),
    db.from("work_mode_options").select("key,label").eq("is_active", true).order("label"),
  ]);

  return {
    roles: (rolesResult.data as Option[] | null) ?? fallbackRoles,
    locations: (locationsResult.data as Option[] | null) ?? fallbackLocations,
    workModes: (workModesResult.data as Option[] | null) ?? fallbackWorkModes,
  };
}
