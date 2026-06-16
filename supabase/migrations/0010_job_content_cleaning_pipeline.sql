alter table jobs add column if not exists raw_html text;
alter table jobs add column if not exists clean_text text;
alter table jobs add column if not exists embedding_text text;
alter table jobs add column if not exists normalized_json jsonb;
