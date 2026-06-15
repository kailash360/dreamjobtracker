import { createClient } from "@supabase/supabase-js";
import { envKeys, getOptionalEnv } from "@/utils/env";

export function getDbClient() {
  const url = getOptionalEnv(envKeys.nextPublicSupabaseUrl);
  const serviceRole = getOptionalEnv(envKeys.supabaseServiceRoleKey);

  if (!url || !serviceRole) {
    return null;
  }

  return createClient(
    url,
    serviceRole,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}

export function getDbClientOrThrow() {
  const client = getDbClient();
  if (!client) {
    throw new Error("Missing required database configuration for Supabase service client.");
  }
  return client;
}
