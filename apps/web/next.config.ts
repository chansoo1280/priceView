import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [{
      source: "/:path*",
      headers: [{ key: "Content-Security-Policy", value: "frame-src 'none'; object-src 'none'; base-uri 'self'; script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "") }],
    }];
  },
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@priceview/db", "@priceview/shared"],
};

export default nextConfig;
