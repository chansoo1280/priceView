import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @priceview/db ships TypeScript source.
  transpilePackages: ["@priceview/db"],
};

export default nextConfig;
