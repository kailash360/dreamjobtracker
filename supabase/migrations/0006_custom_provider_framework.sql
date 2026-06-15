alter table companies add column if not exists provider_type text;
alter table companies add column if not exists provider_config jsonb not null default '{}'::jsonb;
alter table companies add column if not exists sync_interval_minutes integer not null default 15;
alter table companies add column if not exists last_sync_at timestamptz;

update companies
set provider_type = coalesce(provider_type, ats_provider, 'custom')
where provider_type is null;

alter table companies alter column provider_type set default 'custom';
alter table companies alter column provider_type set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'companies_provider_type_check'
  ) then
    alter table companies
      add constraint companies_provider_type_check
      check (provider_type in ('greenhouse', 'lever', 'ashby', 'workday', 'custom'));
  end if;
end $$;

create table if not exists custom_provider_errors (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references companies(id) on delete cascade,
  provider text not null,
  error_message text not null,
  created_at timestamptz not null default now()
);

create table if not exists provider_sync_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references companies(id) on delete cascade,
  provider text not null,
  status text not null,
  jobs_found integer not null default 0,
  jobs_added integer not null default 0,
  jobs_updated integer not null default 0,
  jobs_removed integer not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error_message text
);

create index if not exists idx_companies_provider_type on companies(provider_type);
create index if not exists idx_companies_sync_due on companies(last_sync_at, sync_interval_minutes);
create index if not exists idx_provider_sync_logs_company_started on provider_sync_logs(company_id, started_at desc);
create index if not exists idx_custom_provider_errors_company_created on custom_provider_errors(company_id, created_at desc);
