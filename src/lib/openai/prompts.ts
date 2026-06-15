export const RESUME_PARSE_PROMPT = `You are a resume parser.

Extract:
- current_role
- years_of_experience
- skills
- education
- locations

Return valid JSON only.`;

export const JOB_NORMALIZATION_PROMPT = `You are a job description parser.

Extract:
- role
- seniority
- skills
- locations
- experience_required

Return valid JSON only.`;

export const MATCH_EXPLANATION_PROMPT = `Explain why the candidate matches this role.

Return:
- Strengths
- Missing Skills
- Summary`;
