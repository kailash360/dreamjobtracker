import { envKeys, getOptionalEnv, hasRequiredIntegrationEnv } from "@/utils/env";

export function getRuntimeConfig() {
  const hasSupabase = hasRequiredIntegrationEnv([
    envKeys.nextPublicSupabaseUrl,
    envKeys.nextPublicSupabaseAnonKey,
  ]);
  const hasServiceDb = hasRequiredIntegrationEnv([
    envKeys.nextPublicSupabaseUrl,
    envKeys.supabaseServiceRoleKey,
  ]);
  const hasOpenAI = hasRequiredIntegrationEnv([envKeys.openaiApiKey]);
  const hasCerebras = hasRequiredIntegrationEnv([envKeys.cerebrasApiKey]);
  const hasResend = hasRequiredIntegrationEnv([envKeys.resendApiKey]);
  const hasSmtp = hasRequiredIntegrationEnv([
    envKeys.smtpHost,
    envKeys.smtpPort,
    envKeys.smtpUser,
    envKeys.smtpPass,
    envKeys.smtpFrom,
  ]);

  const llmParserProvider =
    (getOptionalEnv(envKeys.llmParserProvider)?.toLowerCase() as "cerebras" | "openai" | null) ?? "cerebras";
  const hasLlmParser = llmParserProvider === "openai" ? hasOpenAI : hasCerebras;

  return {
    appUrl: getOptionalEnv(envKeys.appUrl) ?? "http://localhost:3000",
    adminEmail: getOptionalEnv(envKeys.adminEmail),
    integrations: {
      supabase: hasSupabase,
      serviceDb: hasServiceDb,
      openai: hasOpenAI,
      cerebras: hasCerebras,
      llmParser: hasLlmParser,
      resend: hasResend,
      smtp: hasSmtp,
    },
    llmParserProvider,
    fallbackMode: !hasServiceDb,
  };
}
