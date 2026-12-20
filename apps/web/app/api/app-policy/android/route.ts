import { sql } from "drizzle-orm";
import { rows } from "@/shared/api";
import { validPolicy } from "@/shared/lib/app-policy";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = {
    "Cache-Control": "no-store",
    "X-Web-Revision": process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
    "X-Deployment": process.env.VERCEL_DEPLOYMENT_ID ?? "local",
  };
  try {
    const [policy] = await rows(sql`
      SELECT 1 AS "schemaVersion", minimum_version_code AS "minimumVersionCode",
        latest_version_code AS "latestVersionCode", latest_version_name AS "latestVersionName", mode
      FROM android_policies ORDER BY id DESC LIMIT 1
    `);
    if (validPolicy(policy)) return Response.json(policy, { headers });
  } catch {
    console.error("Android policy unavailable");
  }
  return Response.json({ error: "policy unavailable" }, { status: 503, headers });
}
