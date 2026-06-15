import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getEnv, envKeys } from "@/utils/env";

export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  return createServerClient(
    getEnv(envKeys.nextPublicSupabaseUrl),
    getEnv(envKeys.nextPublicSupabaseAnonKey),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // In Server Components, Next.js disallows cookie mutation.
            // Middleware and Route Handlers will refresh/write cookies instead.
          }
        },
      },
    },
  );
}
