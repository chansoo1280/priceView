import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @priceview/db ships TypeScript source.
  transpilePackages: ["@priceview/db"],
  // `@use "tokens"` in any module resolves to styles/_tokens.scss.
  sassOptions: { loadPaths: [path.join(import.meta.dirname, "styles")] },
};

export default nextConfig;
