import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";

/**
 * Called by the weekly collection workflow after aggregates are rebuilt (web-plan 2-3):
 *   curl -X POST -H "Authorization: Bearer $REVALIDATE_SECRET" "$SITE_URL/api/revalidate"
 * Every page reads the same weekly data, so the whole site is invalidated at once; each
 * page is rebuilt on its next visit.
 */
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return Response.json({ error: "REVALIDATE_SECRET is not set" }, { status: 500 });

  const given = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "");
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  revalidatePath("/", "layout");
  return Response.json({ revalidated: true, at: new Date().toISOString() });
}
