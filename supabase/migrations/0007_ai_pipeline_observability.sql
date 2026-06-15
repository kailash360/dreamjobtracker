create table if not exists parsing_failures (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  error_message text not null,
  created_at timestamptz not null default now()
);

create table if not exists embedding_failures (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  model text not null,
  error_message text not null,
  created_at timestamptz not null default now()
);

create table if not exists system_logs (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  entity_type text,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table profile_embeddings add column if not exists embedding_dim integer not null default 1536;
alter table profile_embeddings add column if not exists created_at timestamptz not null default now();
alter table profile_embeddings add column if not exists updated_at timestamptz not null default now();

alter table job_embeddings add column if not exists embedding_dim integer not null default 1536;
alter table job_embeddings add column if not exists created_at timestamptz not null default now();
alter table job_embeddings add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_parsing_failures_entity on parsing_failures (entity_type, entity_id, created_at desc);
create index if not exists idx_embedding_failures_entity on embedding_failures (entity_type, entity_id, created_at desc);
create index if not exists idx_system_logs_event_created on system_logs (event_type, created_at desc);
