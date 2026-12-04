// Upserts the 품목군 (item groups) and assigns every item by name pattern.
// Usage: pnpm db:seed   (DATABASE_URL from the repo-root .env). Safe to re-run.
import { config } from "dotenv";
import { createPoolDb } from "../src/client.ts";
import { assignItemGroups, upsertItemGroups } from "../src/seed/itemGroups.ts";

config({ path: new URL("../../../.env", import.meta.url), quiet: true });
const { db, close } = createPoolDb();
try {
  const groups = await db.transaction(async (tx) => {
    const g = await upsertItemGroups(tx);
    const i = await assignItemGroups(tx);
    return { g, i };
  });
  console.log(`item groups upserted: ${groups.g}, items (re)assigned: ${groups.i}`);
} finally {
  await close();
}
