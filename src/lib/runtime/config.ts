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
  const hasResend = hasRequiredIntegrationEnv([envKeys.resendApiKey]);
  const hasSmtp = hasRequiredIntegrationEnv([
    envKeys.smtpHost,
    envKeys.smtpPort,
    envKeys.smtpUser,
    envKeys.smtpPass,
    envKeys.smtpFrom,
  ]);

  return {
    appUrl: getOptionalEnv(envKeys.appUrl) ?? "http://localhost:3000",
    adminEmail: getOptionalEnv(envKeys.adminEmail),
    integrations: {
      supabase: hasSupabase,
      serviceDb: hasServiceDb,
      openai: hasOpenAI,
      resend: hasResend,
      smtp: hasSmtp,
    },
    fallbackMode: !hasServiceDb,
  };
}
