export interface SimilarityService {
  cosineSimilarity(vectorA: number[], vectorB: number[]): number;
}

export class CosineSimilarityService implements SimilarityService {
  cosineSimilarity(vectorA: number[], vectorB: number[]): number {
    const size = Math.min(vectorA.length, vectorB.length);
    if (size === 0) return 0;

    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let idx = 0; idx < size; idx += 1) {
      const left = vectorA[idx] ?? 0;
      const right = vectorB[idx] ?? 0;
      dot += left * right;
      magA += left * left;
      magB += right * right;
    }

    const denominator = Math.sqrt(magA) * Math.sqrt(magB);
    if (denominator === 0) return 0;
    return dot / denominator;
  }
}
