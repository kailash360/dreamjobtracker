export function getEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

export function getOptionalEnv(name: string): string | null {
  const value = process.env[name];
  return value && value.length > 0 ? value : null;
}

export const envKeys = {
  nextPublicSupabaseUrl: "NEXT_PUBLIC_SUPABASE_URL",
  nextPublicSupabaseAnonKey: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  supabaseServiceRoleKey: "SUPABASE_SERVICE_ROLE_KEY",
  supabaseJwtSecret: "SUPABASE_JWT_SECRET",
  openaiApiKey: "OPENAI_API_KEY",
  llmParserProvider: "LLM_PARSER_PROVIDER",
  cerebrasApiKey: "CEREBRAS_API_KEY",
  cerebrasApiUrl: "CEREBRAS_API_URL",
  cerebrasModel: "CEREBRAS_MODEL",
  resendApiKey: "RESEND_API_KEY",
  smtpHost: "SMTP_HOST",
  smtpPort: "SMTP_PORT",
  smtpUser: "SMTP_USER",
  smtpPass: "SMTP_PASS",
  smtpFrom: "SMTP_FROM",
  googleClientId: "GOOGLE_CLIENT_ID",
  googleClientSecret: "GOOGLE_CLIENT_SECRET",
  nextPublicGaId: "NEXT_PUBLIC_GA_ID",
  nextPublicClarityId: "NEXT_PUBLIC_CLARITY_ID",
  adminEmail: "ADMIN_EMAIL",
  appUrl: "NEXT_PUBLIC_APP_URL",
} as const;

export function hasRequiredIntegrationEnv(keys: string[]): boolean {
  return keys.every((key) => Boolean(getOptionalEnv(key)));
}
