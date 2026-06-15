import { getDbClient } from "@/lib/db/client";

export async function isRegisteredEmail(email: string): Promise<boolean | null> {
  const client = getDbClient();
  if (!client) {
    return null;
  }

  let page = 1;
  const perPage = 200;
  while (page <= 10) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw error;
    }
    const users = data?.users ?? [];
    if (users.some((user) => user.email?.toLowerCase() === email.toLowerCase())) {
      return true;
    }
    if (users.length < perPage) {
      return false;
    }
    page += 1;
  }

  return false;
}
