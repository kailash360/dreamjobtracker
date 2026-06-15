function parseEmbedding(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is number => typeof entry === "number");
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.filter((entry): entry is number => typeof entry === "number");
      }
    } catch {
      return [];
    }
  }
  return [];
}

function cosineSimilarity(a: number[], b: number[]) {
  const size = Math.min(a.length, b.length);
  if (size === 0) return 0;

  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let idx = 0; idx < size; idx += 1) {
    const left = a[idx] ?? 0;
    const right = b[idx] ?? 0;
    dot += left * right;
    magA += left * left;
    magB += right * right;
  }
  const denominator = Math.sqrt(magA) * Math.sqrt(magB);
  if (denominator === 0) return 0;
  return dot / denominator;
}

export function calculateSemanticSimilarityPercent(jobEmbedding: unknown, profileEmbedding: unknown) {
  const left = parseEmbedding(jobEmbedding);
  const right = parseEmbedding(profileEmbedding);
  const cosine = cosineSimilarity(left, right);
  const normalized = Math.max(0, Math.min(1, (cosine + 1) / 2));
  return Math.round(normalized * 100);
}
