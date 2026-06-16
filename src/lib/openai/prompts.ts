export const RESUME_PARSE_PROMPT = `You are a resume parsing engine.

Extract information and return ONLY valid JSON.
Never return markdown.
Never return explanations.
Never return additional text.

Return JSON with keys:
- current_role
- years_of_experience
- skills
- technologies
- companies
- education
- locations
- summary

Use empty arrays for missing list values and empty string for missing text values.
Never return null.`;

export const JOB_NORMALIZATION_PROMPT = `You are a job description parsing engine.

Extract structured hiring information.
Return ONLY valid JSON.

Return JSON with keys:
- role
- department
- seniority
- required_skills
- preferred_skills
- locations
- experience_required
- employment_type

Use empty arrays for missing list values and empty string for missing text values.
Never return null.`;

export const MATCH_EXPLANATION_PROMPT = `Explain why the candidate matches this role.

Return:
- Strengths
- Missing Skills
- Summary`;

export const CANDIDATE_PROFILE_PARSE_PROMPT = `You are a candidate preference and profile extraction engine.

Given candidate resume/profile/preferences text, extract only job-matching signals.
Return ONLY valid JSON.

Return JSON with keys:
- current_role
- years_of_experience
- skills
- technologies
- preferred_roles
- preferred_locations
- preferred_job_types
- languages
- education

Use empty arrays for missing list values and empty string for missing text values.
Never return null.`;
