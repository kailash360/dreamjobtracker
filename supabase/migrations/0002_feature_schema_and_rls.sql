create table if not exists saved_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  status text not null default 'saved',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_id)
);

create table if not exists connector_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references companies(id) on delete set null,
  provider text not null,
  status text not null,
  synced_count integer not null default 0,
  error_count integer not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists connector_errors (
  id uuid primary key default gen_random_uuid(),
  connector_run_id uuid not null references connector_runs(id) on delete cascade,
  company_id uuid references companies(id) on delete set null,
  provider text not null,
  error_type text not null,
  error_message text not null,
  is_retryable boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists job_logs (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references jobs(id) on delete set null,
  company_id uuid references companies(id) on delete set null,
  source_provider text not null,
  external_job_id text,
  ingestion_run_id text,
  event_type text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

create table if not exists job_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  score integer not null check (score between 0 and 100),
  role_match integer not null default 0,
  skill_match integer not null default 0,
  experience_match integer not null default 0,
  location_match integer not null default 0,
  embedding_similarity integer not null default 0,
  reasons jsonb not null default '[]'::jsonb,
  explanation text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_id)
);

create table if not exists feature_flags (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  description text,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists feature_flag_audit (
  id uuid primary key default gen_random_uuid(),
  feature_flag_id uuid not null references feature_flags(id) on delete cascade,
  actor_user_id uuid references users(id) on delete set null,
  previous_enabled boolean not null,
  next_enabled boolean not null,
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table profiles add column if not exists role text not null default 'user';
alter table profiles add column if not exists skills text[] not null default '{}';
alter table profiles add column if not exists updated_at timestamptz not null default now();
alter table profiles add column if not exists resume_text text;
alter table profiles add column if not exists resume_parse_status text not null default 'pending';
alter table profiles add column if not exists resume_parse_retries integer not null default 0;
alter table profiles add column if not exists last_resume_parsed_at timestamptz;

alter table jobs add column if not exists external_job_id text;
alter table jobs add column if not exists source_provider text;
alter table jobs add column if not exists status text not null default 'active';
alter table jobs add column if not exists ingestion_run_id text;
alter table jobs add column if not exists normalized_at timestamptz;
alter table jobs add column if not exists normalization_status text not null default 'pending';
alter table jobs add column if not exists normalization_retries integer not null default 0;
alter table jobs add column if not exists embedding_status text not null default 'pending';
alter table jobs add column if not exists embedding_retries integer not null default 0;
alter table jobs add column if not exists model_version text;
alter table jobs add column if not exists updated_at timestamptz not null default now();

alter table job_embeddings add column if not exists model text not null default 'text-embedding-3-small';
alter table job_embeddings add column if not exists generated_at timestamptz not null default now();

alter table profile_embeddings add column if not exists model text not null default 'text-embedding-3-small';
alter table profile_embeddings add column if not exists generated_at timestamptz not null default now();

alter table notifications add column if not exists dedup_key text;
alter table notifications add column if not exists error_message text;
alter table notifications add column if not exists provider_message_id text;
alter table notifications add column if not exists created_at timestamptz not null default now();

create unique index if not exists idx_notifications_dedup on notifications (dedup_key) where dedup_key is not null;
create unique index if not exists idx_jobs_provider_external on jobs (company_id, source_provider, external_job_id) where external_job_id is not null;
create index if not exists idx_jobs_company_posted on jobs (company_id, posted_at desc);
create index if not exists idx_jobs_status on jobs (status);
create index if not exists idx_user_companies_user on user_companies (user_id);
create index if not exists idx_job_matches_user_score on job_matches (user_id, score desc);
create index if not exists idx_notifications_user_sent on notifications (user_id, sent_at desc);
create index if not exists idx_saved_jobs_user_status on saved_jobs (user_id, status);
create index if not exists idx_connector_runs_provider_started on connector_runs (provider, started_at desc);

alter table profiles enable row level security;
alter table user_companies enable row level security;
alter table saved_jobs enable row level security;
alter table job_matches enable row level security;
alter table notifications enable row level security;
alter table feature_flags enable row level security;
alter table feature_flag_audit enable row level security;
alter table audit_logs enable row level security;
alter table connector_runs enable row level security;
alter table connector_errors enable row level security;

drop policy if exists profiles_select_own on profiles;
create policy profiles_select_own on profiles
for select using (auth.uid() = user_id);

drop policy if exists profiles_update_own on profiles;
create policy profiles_update_own on profiles
for update using (auth.uid() = user_id);

drop policy if exists profiles_insert_own on profiles;
create policy profiles_insert_own on profiles
for insert with check (auth.uid() = user_id);

drop policy if exists user_companies_own_all on user_companies;
create policy user_companies_own_all on user_companies
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists saved_jobs_own_all on saved_jobs;
create policy saved_jobs_own_all on saved_jobs
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists job_matches_own_select on job_matches;
create policy job_matches_own_select on job_matches
for select using (auth.uid() = user_id);

drop policy if exists notifications_own_select on notifications;
create policy notifications_own_select on notifications
for select using (auth.uid() = user_id);

drop policy if exists notifications_own_update on notifications;
create policy notifications_own_update on notifications
for update using (auth.uid() = user_id);

drop policy if exists admin_read_feature_flags on feature_flags;
create policy admin_read_feature_flags on feature_flags
for select using (
  exists (
    select 1 from profiles p where p.user_id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists admin_manage_feature_flags on feature_flags;
create policy admin_manage_feature_flags on feature_flags
for all using (
  exists (
    select 1 from profiles p where p.user_id = auth.uid() and p.role = 'admin'
  )
) with check (
  exists (
    select 1 from profiles p where p.user_id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists admin_read_audit_logs on audit_logs;
create policy admin_read_audit_logs on audit_logs
for select using (
  exists (
    select 1 from profiles p where p.user_id = auth.uid() and p.role = 'admin'
  )
);
