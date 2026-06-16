import {
  FASTEMBED_DIMENSION
} from "./chunk-OM63PBAJ.mjs";
import {
  __name,
  init_esm
} from "./chunk-IQEFHCNE.mjs";

// src/lib/embeddings/FastEmbedService.ts
init_esm();
var modelPromise = null;
async function loadFastEmbed() {
  const runtimeImport = new Function("moduleName", "return import(moduleName)");
  return runtimeImport("fastembed");
}
__name(loadFastEmbed, "loadFastEmbed");
async function getModel() {
  if (!modelPromise) {
    const fastembed = await loadFastEmbed();
    modelPromise = fastembed.FlagEmbedding.init({
      model: fastembed.EmbeddingModel.BGESmallENV15,
      executionProviders: [fastembed.ExecutionProvider.CPU],
      maxLength: 512
    });
  }
  return modelPromise;
}
__name(getModel, "getModel");
var FastEmbedService = class {
  static {
    __name(this, "FastEmbedService");
  }
  async generateEmbedding(text) {
    const model = await getModel();
    const sanitized = text.trim().slice(0, 8e3);
    if (!sanitized) {
      return Array.from({ length: FASTEMBED_DIMENSION }, () => 0);
    }
    const vector = await model.queryEmbed(sanitized);
    return vector.slice(0, FASTEMBED_DIMENSION);
  }
};
export {
  FastEmbedService
};
//# sourceMappingURL=FastEmbedService-7IIP6FIC.mjs.map
