alter table if exists companies
add column if not exists created_at timestamptz not null default now();
