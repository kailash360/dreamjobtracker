import { FASTEMBED_DIMENSION, type EmbeddingService } from "./EmbeddingService";

type FastEmbedModule = typeof import("fastembed");
type FlagEmbeddingInstance = Awaited<ReturnType<FastEmbedModule["FlagEmbedding"]["init"]>>;

let modelPromise: Promise<FlagEmbeddingInstance> | null = null;

async function loadFastEmbed() {
  const runtimeImport = new Function("moduleName", "return import(moduleName)");
  return runtimeImport("fastembed") as Promise<FastEmbedModule>;
}

async function getModel() {
  if (!modelPromise) {
    const fastembed = await loadFastEmbed();
    modelPromise = fastembed.FlagEmbedding.init({
      model: fastembed.EmbeddingModel.BGESmallENV15,
      executionProviders: [fastembed.ExecutionProvider.CPU],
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
