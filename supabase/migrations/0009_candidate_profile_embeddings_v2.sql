create table if not exists system_settings (
  key text primary key,
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into system_settings (key, value)
values ('default_notification_threshold', '70'::jsonb)
on conflict (key) do nothing;

alter table profiles add column if not exists preferred_job_types text[] not null default '{}';
alter table profiles add column if not exists minimum_notification_score integer not null default 70;
alter table profiles add column if not exists embedding_status text not null default 'PENDING';
alter table profiles add column if not exists embedding_updated_at timestamptz;

alter table profile_embeddings add column if not exists source_text text;

do $$
begin
  begin
    alter table profile_embeddings
      alter column embedding type vector(384)
      using (subvector(embedding, 1, 384)::vector(384));
  exception when undefined_function then
    null;
  end;
end $$;

alter table profile_embeddings alter column model set default 'BAAI/bge-small-en-v1.5';
alter table profile_embeddings add column if not exists embedding_dim integer not null default 384;
update profile_embeddings set embedding_dim = 384 where embedding_dim <> 384;

alter table job_matches add column if not exists notification_threshold integer;
alter table job_matches add column if not exists email_sent boolean not null default false;
alter table job_matches add column if not exists score_breakdown jsonb not null default '{}'::jsonb;
