import OpenAI from "openai";
import { JOB_NORMALIZATION_PROMPT, RESUME_PARSE_PROMPT } from "@/lib/openai/prompts";
import {
  type NormalizedJobJson,
  type ResumeJson,
  normalizedJobSchema,
  resumeSchema,
} from "./schemas";
import { getRuntimeConfig } from "@/lib/runtime/config";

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

export async function parseResume(text: string): Promise<ResumeJson> {
  const runtime = getRuntimeConfig();
  if (!runtime.integrations.openai) {
    return resumeSchema.parse({
      current_role: "",
      years_of_experience: 0,
      skills: [],
      education: [],
      locations: [],
    });
  }

  const parsed = await withRetries(async () => {
    const raw = await callChatJson(RESUME_PARSE_PROMPT, text);
    return resumeSchema.parse(raw);
  });
  return parsed;
}

export async function normalizeJob(description: string): Promise<NormalizedJobJson> {
  const runtime = getRuntimeConfig();
  if (!runtime.integrations.openai) {
    return normalizedJobSchema.parse({
      role: "",
      seniority: "",
      skills: [],
      locations: [],
      experience_required: 0,
    });
  }

  const parsed = await withRetries(async () => {
    const raw = await callChatJson(JOB_NORMALIZATION_PROMPT, description);
    return normalizedJobSchema.parse(raw);
  });
  return parsed;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const runtime = getRuntimeConfig();
  if (!runtime.integrations.openai) {
    return Array.from({ length: 1536 }, () => 0);
  }

  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const response = await withRetries(async () =>
    client.embeddings.create({
      model: "text-embedding-3-small",
      input: text.slice(0, 8000),
    }),
  );
  return response.data[0]?.embedding ?? [];
}
