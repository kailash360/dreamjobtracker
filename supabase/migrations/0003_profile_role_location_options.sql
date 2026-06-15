alter table profiles add column if not exists preferred_work_modes text[] not null default '{}';

create table if not exists role_options (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  label text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists location_options (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  label text not null,
  country text not null default 'India',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists work_mode_options (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  label text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into role_options (key, label) values
('sde_1', 'SDE 1'),
('sde_2', 'SDE 2'),
('senior_sde', 'Senior Software Engineer'),
('staff_engineer', 'Staff Engineer'),
('backend_engineer', 'Backend Engineer'),
('frontend_engineer', 'Frontend Engineer'),
('fullstack_engineer', 'Fullstack Engineer'),
('platform_engineer', 'Platform Engineer'),
('mobile_engineer', 'Mobile Engineer')
on conflict (key) do nothing;

insert into location_options (key, label) values
('bengaluru', 'Bengaluru'),
('hyderabad', 'Hyderabad'),
('pune', 'Pune'),
('mumbai', 'Mumbai'),
('delhi_ncr', 'Delhi NCR'),
('chennai', 'Chennai'),
('kolkata', 'Kolkata'),
('ahmedabad', 'Ahmedabad'),
('noida', 'Noida'),
('gurugram', 'Gurugram'),
('kochi', 'Kochi'),
('indore', 'Indore')
on conflict (key) do nothing;

insert into work_mode_options (key, label) values
('remote', 'Remote'),
('hybrid', 'Hybrid'),
('onsite', 'On-site')
on conflict (key) do nothing;
