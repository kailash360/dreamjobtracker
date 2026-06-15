import OpenAI from "openai";
import { MATCH_EXPLANATION_PROMPT } from "@/lib/openai/prompts";
import { getRuntimeConfig } from "@/lib/runtime/config";

export async function generateMatchExplanation(input: {
  score: number;
  reasons: string[];
  missingSkills: string[];
  role: string;
}): Promise<string> {
  const runtime = getRuntimeConfig();
  if (!runtime.integrations.openai) {
    const fallback = `Score ${input.score}. Why matched: ${input.reasons.join(", ") || "Baseline fit"}. Missing: ${
      input.missingSkills.join(", ") || "None identified"
    }.`;
    return fallback.slice(0, 500);
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await client.responses.create({
    model: "gpt-4.1-mini",
    temperature: 0.2,
    input: [
      { role: "system", content: `${MATCH_EXPLANATION_PROMPT}\nLimit response to 500 characters.` },
      {
        role: "user",
        content: JSON.stringify(input),
      },
    ],
  });

  return (response.output_text || "").slice(0, 500);
}
