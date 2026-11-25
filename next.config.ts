import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  /* config options here */
  allowedDevOrigins: [
    "dental-preview-1.synapsystech.com",
    "*.dental-preview-1.synapsystech.com",
  ],
  cacheComponents: true,
  partialPrefetching: false,
  experimental: {
    agentUpgrade: "security",
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
