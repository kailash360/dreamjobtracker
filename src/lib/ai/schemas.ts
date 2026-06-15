import { z } from "zod";

export const resumeSchema = z.object({
  current_role: z.string().default(""),
  years_of_experience: z.number().int().nonnegative().default(0),
  skills: z.array(z.string()).default([]),
  technologies: z.array(z.string()).default([]),
  companies: z.array(z.string()).default([]),
  education: z.array(z.string()).default([]),
  locations: z.array(z.string()).default([]),
  summary: z.string().default(""),
});

export const normalizedJobSchema = z.object({
  role: z.string().default(""),
  department: z.string().default(""),
  seniority: z.string().default(""),
  required_skills: z.array(z.string()).default([]),
  preferred_skills: z.array(z.string()).default([]),
  locations: z.array(z.string()).default([]),
  experience_required: z.number().int().nonnegative().default(0),
  employment_type: z.string().default(""),
});

export type ResumeJson = z.infer<typeof resumeSchema>;
export type NormalizedJobJson = z.infer<typeof normalizedJobSchema>;
