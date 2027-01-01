import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

// This data-only UPDATE uses portable SQL; run the actual migration in an isolated
// in-memory fixture so CI never writes to Neon. The canonical name is unique in Postgres.
const migration = readFileSync(new URL("../drizzle/0009_item_120_translation.sql", import.meta.url), "utf8");
const canonical = "복숭아(황도) 1개";
const en = "Peach (yellow-fleshed), each";
const ja = "桃（黄桃）1個";

function verify(existingEn: string | null, existingJa: string | null) {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`CREATE TABLE items(id integer PRIMARY KEY, name text NOT NULL UNIQUE, name_en text, name_ja text);`);
    const insert = db.prepare(`INSERT INTO items VALUES (?, ?, ?, ?)`);
    // Deliberately use a different ID for the target and the production ID for another item.
    insert.run(501, canonical, existingEn, existingJa);
    insert.run(120, "복숭아(백도) 1개", null, null);
    const names = db.prepare(`SELECT name_en, name_ja FROM items WHERE id = ?`);
    for (let pass = 0; pass < 2; pass++) {
      db.exec(migration);
      assert.deepEqual({ ...names.get(501) }, { name_en: existingEn ?? en, name_ja: existingJa ?? ja });
      assert.deepEqual({ ...names.get(120) }, { name_en: null, name_ja: null });
    }
  } finally {
    db.close();
  }
}

test("issue #95 translation migration fills both missing names and is idempotent", () => verify(null, null));
test("issue #95 translation migration preserves an existing English or Japanese name", () => {
  verify("Reviewed English name", null);
  verify(null, "確認済みの日本語名");
  verify("Reviewed English name", "確認済みの日本語名");
});
