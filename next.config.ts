import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "fastembed",
    "onnxruntime-node",
    "@anush008/tokenizers",
    "@anush008/tokenizers-linux-x64-gnu",
  ],
};

export default nextConfig;
