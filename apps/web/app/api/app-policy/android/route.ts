/** Public testing must not read or enforce the production app-update policy. */
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({schemaVersion: 1, minimumVersionCode: 7, latestVersionCode: 7, latestVersionName: "1.0.6", mode: "off"}, {headers: {
    "Cache-Control": "no-store",
    "X-Web-Revision": process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
    "X-Deployment": process.env.VERCEL_DEPLOYMENT_ID ?? "local",
  }});
}
