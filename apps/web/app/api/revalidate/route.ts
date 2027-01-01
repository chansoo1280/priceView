/** Public testing never accepts collector/admin mutations. */
export function POST() {
  return Response.json({ error: "not found" }, { status: 404 });
}
