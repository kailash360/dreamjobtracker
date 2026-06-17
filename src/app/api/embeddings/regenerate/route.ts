import { getAuthContext } from "@/lib/auth/session";
import { getDbClient } from "@/lib/db/client";
import { generateEmbedding } from "@/lib/ai/openai-service";
import { FASTEMBED_DIMENSION, LEGACY_VECTOR_DIMENSION, padEmbeddingToLegacyDimension } from "@/lib/embeddings/EmbeddingService";

export async function POST(request: Request) {
  const { isAdmin } = await getAuthContext();
  if (!isAdmin) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const payload = (await request.json()) as {
    target?: "profile" | "job";
    id?: string;
    text?: string;
  };

  if (!payload.target || !payload.id || !payload.text) {
    return Response.json({ success: false, error: "target, id, and text are required" }, { status: 400 });
  }

  const embedding = await generateEmbedding(payload.text);
  const db = getDbClient();

  if (db) {
    if (payload.target === "profile") {
      await db.from("profile_embeddings").upsert({
        user_id: payload.id,
        embedding: padEmbeddingToLegacyDimension(embedding),
        source_text: payload.text,
        model: "BAAI/bge-small-en-v1.5",
        embedding_dim: LEGACY_VECTOR_DIMENSION,
        generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    } else {
      await db.from("job_embeddings").upsert({
        job_id: payload.id,
        embedding: padEmbeddingToLegacyDimension(embedding),
        model: "BAAI/bge-small-en-v1.5",
        embedding_dim: FASTEMBED_DIMENSION,
        generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  }

  return Response.json({ success: true });
}
