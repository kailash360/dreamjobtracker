create extension if not exists pgcrypto;
create extension if not exists vector;

create table if not exists users (
  id uuid primary key,
  email text unique not null,
  created_at timestamptz default now()
);

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id),
  full_name text,
  years_of_experience integer,
  preferred_roles text[],
  preferred_locations text[],
  resume_url text,
  resume_json jsonb,
  created_at timestamptz default now()
);

alter table profiles add column if not exists "current_role" text;

create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  monthly_price integer not null,
  yearly_price integer not null,
  max_companies integer not null,
  max_notifications integer not null,
  ai_matching_enabled boolean not null default false,
  is_active boolean default true
);

create table if not exists user_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id),
  plan_id uuid references plans(id)
);

create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  ats_provider text not null,
  career_url text not null,
  is_active boolean default true
);

create table if not exists user_companies (
  user_id uuid references users(id),
  company_id uuid references companies(id),
  primary key (user_id, company_id)
);

create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references companies(id),
  title text not null,
  location text,
  description text,
  apply_url text not null,
  posted_at timestamptz,
  raw_json jsonb,
  normalized_json jsonb
);

create table if not exists job_embeddings (
  job_id uuid primary key references jobs(id),
  embedding vector(1536)
);

create table if not exists profile_embeddings (
  user_id uuid primary key references users(id),
  embedding vector(1536)
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id),
  job_id uuid references jobs(id),
  status text,
  sent_at timestamptz
);
