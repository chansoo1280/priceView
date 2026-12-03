import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@priceview/db", "@priceview/shared"],
  // `@use "tokens"` in any module resolves to styles/_tokens.scss.
  sassOptions: { loadPaths: [path.join(import.meta.dirname, "styles")] },
};

export default nextConfig;
