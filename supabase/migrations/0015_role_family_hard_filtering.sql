alter table if exists jobs
add column if not exists role_family text,
add column if not exists role_subfamily text;

alter table if exists profiles
add column if not exists current_role_family text,
add column if not exists preferred_role_families text[] default '{}'::text[];

alter table if exists job_matches
add column if not exists match_rejection_reason text;

create index if not exists idx_jobs_role_family on jobs(role_family);
create index if not exists idx_profiles_preferred_role_families on profiles using gin(preferred_role_families);
create index if not exists idx_job_matches_rejection_reason on job_matches(match_rejection_reason);

