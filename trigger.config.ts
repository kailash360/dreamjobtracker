import { defineConfig } from "@trigger.dev/sdk";

export default defineConfig({
  project: process.env.TRIGGER_PROJECT_REF ?? "proj_replace_me",
  runtime: "node-22",
  maxDuration: 3600,
  dirs: ["./trigger"],
  build: {
    external: [
      "onnxruntime-node",
      "@anush008/tokenizers",
      "@anush008/tokenizers-linux-x64-gnu",
      "@anush008/tokenizers-darwin-arm64",
      "@anush008/tokenizers-darwin-x64",
      "@anush008/tokenizers-win32-x64-msvc",
      "@anush008/tokenizers-win32-arm64-msvc",
    ],
  },
});
