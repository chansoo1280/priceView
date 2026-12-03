import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@priceview/db", "@priceview/shared"],
};

export default nextConfig;
