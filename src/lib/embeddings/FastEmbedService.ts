import { EmbeddingModel, ExecutionProvider, FlagEmbedding } from "fastembed";
import { FASTEMBED_DIMENSION, type EmbeddingService } from "./EmbeddingService";

let modelPromise: Promise<FlagEmbedding> | null = null;

async function getModel() {
  if (!modelPromise) {
    modelPromise = FlagEmbedding.init({
      model: EmbeddingModel.BGESmallENV15,
      executionProviders: [ExecutionProvider.CPU],
      maxLength: 512,
    });
  }
  return modelPromise;
}

export class FastEmbedService implements EmbeddingService {
  async generateEmbedding(text: string): Promise<number[]> {
    const model = await getModel();
    const sanitized = text.trim().slice(0, 8000);
    if (!sanitized) {
      return Array.from({ length: FASTEMBED_DIMENSION }, () => 0);
    }
    const vector = await model.queryEmbed(sanitized);
    return vector.slice(0, FASTEMBED_DIMENSION);
  }
}
