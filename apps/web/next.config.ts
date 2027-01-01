import type { NextConfig } from "next";

// This deployment-only branch must never be deployed on the existing production project.
if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL !== "price-view-test.vercel.app") {
  throw new Error("Open testing branch requires its dedicated Vercel project");
}
const dev = process.env.NODE_ENV === "development";
const csp = (scriptSrc: string) =>
  `frame-src 'none'; object-src 'none'; base-uri 'self'; script-src 'self' 'unsafe-inline'${scriptSrc}` + (dev ? " 'unsafe-eval'" : "");

/** Public read API (docs/specs/002-openapi FR-13): anyone, including browser-based AI assistants, may GET it. */
const READ_API = "/api/:path(basis|catalog|cpi|openapi\\.json|home/.*|groups/.*|items/.*)";

const nextConfig: NextConfig = {
  async headers() {
    // When two entries set the same key on a path, the later one wins.
    return [
      { source: "/:path*", headers: [{ key: "Content-Security-Policy", value: csp("") }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // Swagger UI comes from jsDelivr (app/api/docs/route.ts).
      { source: "/api/docs", headers: [{ key: "Content-Security-Policy", value: csp(" https://cdn.jsdelivr.net") }] },
      {
        source: READ_API,
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, HEAD, OPTIONS" },
        ],
      },
    ];
  },
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@priceview/db", "@priceview/shared"],
};

export default nextConfig;
