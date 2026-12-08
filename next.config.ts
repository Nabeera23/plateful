import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next.js 16 defaults: pages render a static shell instantly and stream
  // user specific parts (inside <Suspense>) on each request.
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      // Profile photos can be up to 2 MB.
      bodySizeLimit: "3mb",
    },
  },
};

export default nextConfig;
