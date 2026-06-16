import {
  EmbeddingModel,
  ExecutionProvider,
  FlagEmbedding,
  type FlagEmbedding as FlagEmbeddingType,
} from "fastembed";

let modelPromise: Promise<FlagEmbeddingType> | null = null;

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

export async function generateFastEmbedEmbedding(text: string): Promise<number[]> {
  const model = await getModel();
  const sanitized = text.trim().slice(0, 8000);
  if (!sanitized) {
    return Array.from({ length: 384 }, () => 0);
  }
  const vector = await model.queryEmbed(sanitized);
  return vector.slice(0, 384);
}
