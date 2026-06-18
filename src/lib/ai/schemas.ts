import { z } from "zod";

export const resumeSchema = z.object({
  current_role: z.string().default(""),
  current_role_family: z.string().default(""),
  years_of_experience: z.number().int().nonnegative().default(0),
  skills: z.array(z.string()).default([]),
  technologies: z.array(z.string()).default([]),
  companies: z.array(z.string()).default([]),
  education: z.array(z.string()).default([]),
  locations: z.array(z.string()).default([]),
  summary: z.string().default(""),
});

export const normalizedJobSchema = z.object({
  title: z.string().default(""),
  role: z.string().default(""),
  role_family: z.string().default(""),
  role_subfamily: z.string().default(""),
  department: z.string().default(""),
  location: z.string().default(""),
  seniority: z.string().default(""),
  required_skills: z.array(z.string()).default([]),
  preferred_skills: z.array(z.string()).default([]),
  technologies: z.array(z.string()).default([]),
  languages: z.array(z.string()).default([]),
  education_requirements: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
  locations: z.array(z.string()).default([]),
  experience_required: z.number().int().nonnegative().default(0),
  employment_type: z.string().default(""),
});

export const candidateProfileSchema = z.object({
  current_role: z.string().default(""),
  current_role_family: z.string().default(""),
  years_of_experience: z.number().int().nonnegative().default(0),
  skills: z.array(z.string()).default([]),
  technologies: z.array(z.string()).default([]),
  preferred_roles: z.array(z.string()).default([]),
  preferred_role_families: z.array(z.string()).default([]),
  preferred_locations: z.array(z.string()).default([]),
  preferred_job_types: z.array(z.string()).default([]),
  languages: z.array(z.string()).default([]),
  education: z.array(z.string()).default([]),
});

export type ResumeJson = z.infer<typeof resumeSchema>;
export type NormalizedJobJson = z.infer<typeof normalizedJobSchema>;
export type CandidateProfileJson = z.infer<typeof candidateProfileSchema>;
