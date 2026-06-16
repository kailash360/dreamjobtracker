alter table job_matches add column if not exists match_score integer;
alter table job_matches add column if not exists semantic_similarity numeric;
alter table job_matches add column if not exists skill_score integer;
alter table job_matches add column if not exists role_score integer;
alter table job_matches add column if not exists experience_score integer;
alter table job_matches add column if not exists location_score integer;
alter table job_matches add column if not exists notification_sent boolean not null default false;

update job_matches
set
  match_score = coalesce(match_score, score),
  semantic_similarity = coalesce(semantic_similarity, embedding_similarity::numeric / 100.0),
  skill_score = coalesce(skill_score, skill_match),
  role_score = coalesce(role_score, role_match),
  experience_score = coalesce(experience_score, experience_match),
  location_score = coalesce(location_score, location_match)
where
  match_score is null
  or semantic_similarity is null
  or skill_score is null
  or role_score is null
  or experience_score is null
  or location_score is null;

alter table job_matches alter column match_score set default 0;
alter table job_matches alter column skill_score set default 0;
alter table job_matches alter column role_score set default 0;
alter table job_matches alter column experience_score set default 0;
alter table job_matches alter column location_score set default 0;

create unique index if not exists unique_job_user_match on job_matches (job_id, user_id);
create index if not exists idx_job_matches_created_at on job_matches (created_at desc);
create index if not exists idx_job_matches_score on job_matches (match_score desc nulls last);
