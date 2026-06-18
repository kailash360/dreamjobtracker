export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

export interface ProfileRow {
  id: string;
  user_id: string;
  full_name: string | null;
  current_role: string | null;
  current_role_family?: string | null;
  years_of_experience: number | null;
  preferred_roles: string[];
  preferred_locations: string[];
  preferred_job_types: string[];
  preferred_work_modes: string[];
  preferred_role_families?: string[];
  minimum_notification_score: number;
  embedding_status: string;
  embedding_updated_at: string | null;
  resume_url: string | null;
  resume_json: Json | null;
  candidate_profile_json?: Json | null;
  skills: string[];
  role: "user" | "admin";
  resume_text: string | null;
  resume_parse_status: "pending" | "processing" | "completed" | "failed";
  resume_parse_retries: number;
  last_resume_parsed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyRow {
  id: string;
  name: string;
  ats_provider: string;
  provider_type?: string;
  provider_config?: Json;
  sync_interval_minutes?: number;
  last_sync_at?: string | null;
  career_url: string;
  is_active: boolean;
  created_at: string;
}

export interface JobRow {
  id: string;
  company_id: string;
  title: string;
  role_family?: string | null;
  role_subfamily?: string | null;
  location: string | null;
  description: string | null;
  raw_html?: string | null;
  clean_text?: string | null;
  embedding_text?: string | null;
  apply_url: string;
  posted_at: string | null;
  raw_json: Json | null;
  normalized_json: Json | null;
  ai_input_hash?: string | null;
  external_job_id: string | null;
  source_provider: string | null;
  status: string;
  normalization_status: string;
  normalized_at: string | null;
  embedding_status: string;
  model_version: string | null;
  updated_at: string;
}

export interface JobMatchRow {
  id: string;
  user_id: string;
  job_id: string;
  score: number;
  match_score?: number;
  role_match: number;
  skill_match: number;
  experience_match: number;
  location_match: number;
  embedding_similarity: number;
  semantic_similarity?: number;
  skill_score?: number;
  role_score?: number;
  experience_score?: number;
  location_score?: number;
  reasons: Json;
  explanation: string | null;
  notification_sent?: boolean;
  notification_threshold?: number;
  email_sent?: boolean;
  score_breakdown?: Json;
  match_rejection_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  job_id: string;
  status: "pending" | "sent" | "failed" | "read";
  sent_at: string | null;
  dedup_key: string | null;
  error_message: string | null;
  provider_message_id: string | null;
  created_at: string;
}

export interface ProfileEmbeddingRow {
  user_id: string;
  embedding: number[] | string;
  source_text: string | null;
  model: string;
  embedding_dim: number;
  generated_at: string;
  created_at: string;
  updated_at: string;
}

export interface JobEmbeddingRow {
  job_id: string;
  embedding: number[] | string;
  model: string;
  embedding_dim: number;
  generated_at: string;
  created_at: string;
  updated_at: string;
}

export interface ParsingFailureRow {
  id: string;
  entity_type: string;
  entity_id: string;
  error_message: string;
  created_at: string;
}

export interface EmbeddingFailureRow {
  id: string;
  entity_type: string;
  entity_id: string;
  model: string;
  error_message: string;
  created_at: string;
}

export interface SystemLogRow {
  id: string;
  event_type: string;
  entity_type: string | null;
  entity_id: string | null;
  payload: Json;
  created_at: string;
}

export interface SavedJobRow {
  id: string;
  user_id: string;
  job_id: string;
  status: "saved" | "applied" | "interviewing" | "offer" | "rejected";
  created_at: string;
  updated_at: string;
}
