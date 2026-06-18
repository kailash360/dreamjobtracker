import OpenAI from "openai";
import { CANDIDATE_PROFILE_PARSE_PROMPT, JOB_NORMALIZATION_PROMPT, RESUME_PARSE_PROMPT } from "@/lib/openai/prompts";
import {
  candidateProfileSchema,
  type CandidateProfileJson,
  type NormalizedJobJson,
  type ResumeJson,
  normalizedJobSchema,
  resumeSchema,
} from "./schemas";
import { getRuntimeConfig } from "@/lib/runtime/config";
import { classifyRoleTitle } from "@/lib/roles/RoleClassifier";

type NormalizeQueueItem = {
  text: string;
  resolve: (value: NormalizedJobJson) => void;
  reject: (reason?: unknown) => void;
};

const normalizeQueue: NormalizeQueueItem[] = [];
let normalizeQueueTimer: ReturnType<typeof setTimeout> | null = null;

function extractJsonFromText(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(raw.slice(start, end + 1));
    }
    throw new Error("Model response did not contain valid JSON.");
  }
}

async function callChatJson(prompt: string, content: string): Promise<unknown> {
  const runtime = getRuntimeConfig();
  if (!runtime.integrations.llmParser) {
    return {};
  }

  if (runtime.llmParserProvider === "cerebras") {
    const endpoint = getCerebrasEndpoint(process.env.CEREBRAS_API_URL);
    const apiKey = process.env.CEREBRAS_API_KEY;
    const model = process.env.CEREBRAS_MODEL ?? "llama-3.3-70b";
    if (!apiKey) return {};
    let response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          { role: "system", content: prompt },
          { role: "user", content },
        ],
      }),
    });
    if (response.status === 404 && endpoint !== "https://api.cerebras.ai/v1/chat/completions") {
      response = await fetch("https://api.cerebras.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          messages: [
            { role: "system", content: prompt },
            { role: "user", content },
          ],
        }),
      });
    }
    if (response.status === 404) {
      // Cerebras endpoint can intermittently return 404 for chat route;
      // callers already handle schema defaults, so return an empty payload.
      return {};
    }
    if (!response.ok) {
      throw new Error(`Cerebras parser failed (${response.status})`);
    }
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload.choices?.[0]?.message?.content ?? "";
    return extractJsonFromText(text);
  }

  if (!runtime.integrations.openai) {
    return {};
  }
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const response = await client.responses.create({
    model: "gpt-4.1-mini",
    input: [
      { role: "system", content: prompt },
      { role: "user", content },
    ],
    temperature: 0.1,
  });

  const text = response.output_text ?? "";
  return extractJsonFromText(text);
}

function getCerebrasEndpoint(raw: string | undefined) {
  const fallback = "https://api.cerebras.ai/v1/chat/completions";
  if (!raw || !raw.trim()) return fallback;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  if (trimmed.endsWith("/v1")) return `${trimmed}/chat/completions`;
  return `${trimmed}/v1/chat/completions`;
}

async function withRetries<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  throw lastError;
}

function isQuotaOrRateLimitError(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const normalized = message.toLowerCase();
  return (
    normalized.includes("429") ||
    normalized.includes("quota") ||
    normalized.includes("rate limit") ||
    normalized.includes("billing")
  );
}

function isNotFoundParserError(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  return message.toLowerCase().includes("404");
}

function heuristicParseResume(text: string): ResumeJson {
  const compact = (text ?? "").replace(/\s+/g, " ").trim();
  const lines = (text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const lowered = compact.toLowerCase();

  const knownSkills = [
    "java",
    "typescript",
    "javascript",
    "python",
    "c++",
    "sql",
    "spring boot",
    "node.js",
    "react",
    "graphql",
    "grpc",
    "microservices",
    "aws",
    "docker",
    "kubernetes",
    "kafka",
    "postgresql",
    "redis",
    "mongodb",
    "elasticsearch",
  ];
  const matchedSkills = knownSkills.filter((skill) => lowered.includes(skill));

  const roleHints = [
    "software development engineer",
    "software engineer",
    "backend engineer",
    "full stack engineer",
    "developer",
    "intern",
  ];
  const currentRole =
    lines.find((line) => roleHints.some((roleHint) => line.toLowerCase().includes(roleHint))) ?? "";
  const currentRoleClassification = classifyRoleTitle(currentRole);

  const companyHints = ["amazon", "servicenow", "goldman sachs", "microsoft", "google", "meta"];
  const companies = companyHints.filter((company) => lowered.includes(company));

  const locationMatches = compact.match(/\b(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s*,\s*India\b/g) ?? [];
  const locations = Array.from(new Set(locationMatches.map((value) => value.replace(/\s+/g, " ").trim())));
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const monthIndex: Record<string, number> = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11,
  };
  const rangeRegex =
    /\b(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+)?(\d{4})\s*[–-]\s*(?:(Present)|(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+)?(\d{4}))\b/gi;
  let totalMonths = 0;
  for (const match of compact.matchAll(rangeRegex)) {
    const startMonthToken = match[1]?.toLowerCase();
    const startYear = Number(match[2]);
    const isPresent = Boolean(match[3]);
    const endMonthToken = match[4]?.toLowerCase();
    const endYearRaw = match[5];
    const endYear = isPresent ? currentYear : Number(endYearRaw);
    if (!Number.isFinite(startYear) || !Number.isFinite(endYear)) continue;
    if (startYear < 1990 || startYear > currentYear + 1) continue;
    if (endYear < startYear || endYear > currentYear + 1) continue;

    const startMonth = startMonthToken ? monthIndex[startMonthToken.slice(0, 3)] ?? 0 : 0;
    const endMonth = isPresent
      ? currentMonth
      : endMonthToken
        ? monthIndex[endMonthToken.slice(0, 3)] ?? 11
        : 11;

    const diff = endYear * 12 + endMonth - (startYear * 12 + startMonth) + 1;
    if (diff > 0 && diff < 12 * 25) {
      totalMonths += diff;
    }
  }
  const yearsOfExperience = totalMonths > 0 ? Math.max(0, Math.floor(totalMonths / 12)) : 0;

  return resumeSchema.parse({
    current_role: currentRole,
    current_role_family: currentRoleClassification.roleFamily,
    years_of_experience: yearsOfExperience,
    skills: matchedSkills,
    technologies: matchedSkills,
    companies,
    education: lines.filter((line) => /university|institute|college|b\.e\.|b\.tech|m\.tech|bachelor|master/i.test(line)),
    locations,
    summary: compact.slice(0, 400),
  });
}

function isEmptyResumeResult(parsed: ResumeJson): boolean {
  return (
    !parsed.current_role?.trim() &&
    !parsed.summary?.trim() &&
    (parsed.years_of_experience ?? 0) === 0 &&
    (parsed.skills?.length ?? 0) === 0 &&
    (parsed.technologies?.length ?? 0) === 0 &&
    (parsed.companies?.length ?? 0) === 0 &&
    (parsed.education?.length ?? 0) === 0 &&
    (parsed.locations?.length ?? 0) === 0
  );
}

function isLowSignalResumeResult(parsed: ResumeJson, sourceText: string): boolean {
  const source = (sourceText ?? "").trim();
  if (source.length < 120) return false;

  const structuredSignalCount =
    (parsed.current_role?.trim() ? 1 : 0) +
    ((parsed.skills?.length ?? 0) > 0 ? 1 : 0) +
    ((parsed.technologies?.length ?? 0) > 0 ? 1 : 0) +
    ((parsed.companies?.length ?? 0) > 0 ? 1 : 0) +
    ((parsed.education?.length ?? 0) > 0 ? 1 : 0) +
    ((parsed.locations?.length ?? 0) > 0 ? 1 : 0) +
    ((parsed.years_of_experience ?? 0) > 0 ? 1 : 0);

  // If the source has substantial content but parser only filled summary
  // (or nearly nothing else), prefer deterministic heuristic extraction.
  return structuredSignalCount <= 1;
}

function heuristicNormalizeJob(description: string): NormalizedJobJson {
  const text = description ?? "";
  const compact = text.replace(/\s+/g, " ").trim();
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const lowered = text.toLowerCase();

  const pickTitleFromPatterns = () => {
    const patterns = [
      /we are looking for (?:an?|the)\s+([^.,\n]{3,120})/i,
      /position[:\s]+([^.,\n]{3,120})/i,
      /role[:\s]+([^.,\n]{3,120})/i,
      /job title[:\s]+([^.,\n]{3,120})/i,
      /title[:\s]+([^.,\n]{3,120})/i,
    ];
    for (const pattern of patterns) {
      const match = pattern.exec(text);
      if (match?.[1]) {
        return match[1].replace(/\s+/g, " ").trim();
      }
    }
    return "";
  };

  const roleKeywords = [
    "engineer",
    "developer",
    "manager",
    "director",
    "architect",
    "analyst",
    "scientist",
    "consultant",
    "intern",
    "specialist",
    "lead",
  ];
  const pickTitleFromLines = () => {
    for (const line of lines) {
      const cleaned = line.replace(/^[•\-*]\s*/, "").trim();
      if (cleaned.length < 4 || cleaned.length > 120) continue;
      if (roleKeywords.some((keyword) => new RegExp(`\\b${keyword}\\b`, "i").test(cleaned))) {
        return cleaned;
      }
    }
    return "";
  };

  const fallbackTitle = lines.find((line) => line.length > 0 && line.length <= 120) ?? "";
  const titleLine = pickTitleFromPatterns() || pickTitleFromLines() || fallbackTitle || compact.slice(0, 80);
  const roleClassification = classifyRoleTitle(titleLine);

  const knownSkills = [
    "java",
    "python",
    "javascript",
    "typescript",
    "react",
    "node",
    "spring",
    "kafka",
    "aws",
    "docker",
    "kubernetes",
    "sql",
    "postgresql",
    "mongodb",
  ];
  const requiredSkills = knownSkills.filter((skill) => lowered.includes(skill));

  let location = "";
  const locationMatch =
    /location\s*[:\-]\s*([^\n.]{2,80})/i.exec(text) ??
    /based in\s+([^\n.]{2,80})/i.exec(text) ??
    /office is located in\s+([^\n.]{2,80})/i.exec(text);
  if (locationMatch?.[1]) {
    location = locationMatch[1].replace(/\s+/g, " ").trim();
  }

  let experienceRequired = 0;
  const experienceMatch = /(\d{1,2})\s*(?:\+)?\s*(?:–|-|to)?\s*(\d{1,2})?\+?\s*years?/i.exec(text);
  if (experienceMatch) {
    const lower = Number(experienceMatch[1]);
    const upper = experienceMatch[2] ? Number(experienceMatch[2]) : null;
    if (Number.isFinite(lower)) {
      experienceRequired = upper && Number.isFinite(upper) ? Math.floor((lower + upper) / 2) : lower;
    }
  }

  let employmentType = "";
  if (lowered.includes("intern")) employmentType = "Internship";
  else if (lowered.includes("contract")) employmentType = "Contract";
  else if (lowered.includes("part-time")) employmentType = "Part Time";
  else if (lowered.includes("full-time") || lowered.includes("full time")) employmentType = "Full Time";

  let seniority = "";
  if (lowered.includes("senior")) seniority = "Senior";
  else if (lowered.includes("staff")) seniority = "Staff";
  else if (lowered.includes("lead")) seniority = "Lead";
  else if (lowered.includes("principal")) seniority = "Principal";
  else if (lowered.includes("intern") || lowered.includes("entry level")) seniority = "Entry";

  return normalizedJobSchema.parse({
    title: titleLine.slice(0, 120),
    role: titleLine.slice(0, 120),
    role_family: roleClassification.roleFamily,
    role_subfamily: roleClassification.roleSubfamily ?? "",
    department: "",
    location,
    seniority,
    required_skills: requiredSkills,
    preferred_skills: [],
    technologies: requiredSkills,
    languages: [],
    education_requirements: [],
    responsibilities: [],
    locations: location ? [location] : [],
    experience_required: experienceRequired,
    employment_type: employmentType,
  });
}

function stripHtmlToPlainText(input: string) {
  return input
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 12000);
}

async function normalizeJobsBatch(texts: string[]): Promise<NormalizedJobJson[]> {
  if (texts.length === 0) return [];
  const prompt = `${JOB_NORMALIZATION_PROMPT}

You will receive multiple jobs. Return JSON object with key "items".
Each item must include:
- index (integer matching input order)
- title, role, department, location, seniority, required_skills, preferred_skills, technologies, languages, education_requirements, responsibilities, locations, experience_required, employment_type`;
  const payload = texts.map((text, index) => ({ index, text }));
  const raw = await callChatJson(prompt, JSON.stringify({ jobs: payload }));
  const parsed = raw as { items?: Array<Record<string, unknown>> };
  const items = Array.isArray(parsed?.items) ? parsed.items : [];
  const byIndex = new Map<number, NormalizedJobJson>();
  for (const item of items) {
    const index = typeof item.index === "number" ? item.index : Number(item.index);
    if (!Number.isInteger(index)) continue;
    try {
      byIndex.set(index, normalizedJobSchema.parse(item));
    } catch {
      // Ignore malformed item; fallback will apply.
    }
  }
  return texts.map((text, idx) => byIndex.get(idx) ?? heuristicNormalizeJob(text));
}

async function flushNormalizeQueue() {
  normalizeQueueTimer = null;
  if (normalizeQueue.length === 0) return;
  const batchSize = Math.max(1, Number(process.env.LLM_NORMALIZE_BATCH_SIZE ?? "5"));
  const batch = normalizeQueue.splice(0, batchSize);
  try {
    const results = await normalizeJobsBatch(batch.map((item) => item.text));
    for (let idx = 0; idx < batch.length; idx += 1) {
      batch[idx].resolve(results[idx] ?? heuristicNormalizeJob(batch[idx].text));
    }
  } catch (error) {
    for (const item of batch) {
      item.resolve(heuristicNormalizeJob(item.text));
    }
  }
  if (normalizeQueue.length > 0) {
    normalizeQueueTimer = setTimeout(flushNormalizeQueue, 30);
  }
}

function enqueueNormalizeJob(text: string): Promise<NormalizedJobJson> {
  return new Promise((resolve, reject) => {
    normalizeQueue.push({ text, resolve, reject });
    if (!normalizeQueueTimer) {
      const windowMs = Math.max(10, Number(process.env.LLM_NORMALIZE_BATCH_WINDOW_MS ?? "80"));
      normalizeQueueTimer = setTimeout(flushNormalizeQueue, windowMs);
    }
  });
}

export async function parseResume(text: string): Promise<ResumeJson> {
  const runtime = getRuntimeConfig();
  if (!runtime.integrations.llmParser) {
    return resumeSchema.parse({
      current_role: "",
      years_of_experience: 0,
      skills: [],
      technologies: [],
      companies: [],
      education: [],
      locations: [],
      summary: "",
    });
  }

  try {
    const parsed = await withRetries(async () => {
      const raw = await callChatJson(RESUME_PARSE_PROMPT, text);
      return resumeSchema.parse(raw);
    });
    if (
      (isEmptyResumeResult(parsed) || isLowSignalResumeResult(parsed, text)) &&
      (text ?? "").trim().length > 80
    ) {
      return heuristicParseResume(text);
    }
    return parsed;
  } catch (error) {
    if (isQuotaOrRateLimitError(error) || isNotFoundParserError(error)) {
      return heuristicParseResume(text);
    }
    throw error;
  }
}

export async function normalizeJob(description: string): Promise<NormalizedJobJson> {
  const runtime = getRuntimeConfig();
  const preparedDescription = stripHtmlToPlainText(description);
  if (!runtime.integrations.llmParser) {
    return normalizedJobSchema.parse({
      role: "",
      department: "",
      seniority: "",
      required_skills: [],
      preferred_skills: [],
      locations: [],
      experience_required: 0,
      employment_type: "",
    });
  }

  try {
    if (runtime.llmParserProvider === "cerebras") {
      return await enqueueNormalizeJob(preparedDescription);
    }
    const parsed = await withRetries(async () => {
      const raw = await callChatJson(JOB_NORMALIZATION_PROMPT, preparedDescription);
      return normalizedJobSchema.parse(raw);
    });
    return parsed;
  } catch (error) {
    if (isQuotaOrRateLimitError(error)) {
      return heuristicNormalizeJob(preparedDescription);
    }
    throw error;
  }
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const { FastEmbedService } = await import("@/lib/embeddings/FastEmbedService");
  const embedder = new FastEmbedService();
  return embedder.generateEmbedding(text);
}

export async function parseCandidateProfile(text: string): Promise<CandidateProfileJson> {
  const runtime = getRuntimeConfig();
  if (!runtime.integrations.llmParser) {
    return candidateProfileSchema.parse({});
  }

  try {
    const parsed = await withRetries(async () => {
      const raw = await callChatJson(CANDIDATE_PROFILE_PARSE_PROMPT, text);
      return candidateProfileSchema.parse(raw);
    });
    return parsed;
  } catch (error) {
    if (isQuotaOrRateLimitError(error) || isNotFoundParserError(error)) {
      return candidateProfileSchema.parse({});
    }
    throw error;
  }
}
