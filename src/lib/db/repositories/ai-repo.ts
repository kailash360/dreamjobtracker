import { getDbClient } from "@/lib/db/client";

export async function logParsingFailure(entityType: string, entityId: string, errorMessage: string) {
  const db = getDbClient();
  if (!db) return;
  await db.from("parsing_failures").insert({
    entity_type: entityType,
    entity_id: entityId,
    error_message: errorMessage,
  });
}

export async function logEmbeddingFailure(entityType: string, entityId: string, model: string, errorMessage: string) {
  const db = getDbClient();
  if (!db) return;
  await db.from("embedding_failures").insert({
    entity_type: entityType,
    entity_id: entityId,
    model,
    error_message: errorMessage,
  });
}

export async function writeSystemLog(
  eventType: string,
  payload: Record<string, unknown>,
  entityType?: string,
  entityId?: string,
) {
  const db = getDbClient();
  if (!db) return;
  await db.from("system_logs").insert({
    event_type: eventType,
    entity_type: entityType ?? null,
    entity_id: entityId ?? null,
    payload,
  });
}
