import assert from "node:assert/strict";
import { test } from "node:test";
import { KEYS } from "@/shared/lib/storage";
import { LANG_REDIRECT_SCRIPT, LANG_STORAGE_KEY } from "./langRedirectScript";

type Store = Record<string, string>;

/** Runs the inline script against a fake page and returns where it redirected (or null). */
function run(pathname: string, saved: string | null): string | null {
  let target: string | null = null;
  const store: Store = saved ? { [LANG_STORAGE_KEY]: saved } : {};
  new Function("localStorage", "location", LANG_REDIRECT_SCRIPT)(
    { getItem: (k: string) => store[k] ?? null },
    { pathname, search: "?q=1", hash: "", replace: (u: string) => (target = u) },
  );
  return target;
}

test("storage key matches the app's language key", () => assert.equal(LANG_STORAGE_KEY, KEYS.lang));

test("saved language wins over the address", () => {
  assert.equal(run("/seoul", "en"), "/en/seoul?q=1");
  assert.equal(run("/", "ja"), "/ja?q=1");
  assert.equal(run("/en/mapo", "ko"), "/mapo?q=1");
  assert.equal(run("/en", "ja"), "/ja?q=1");
  assert.equal(run("/ja/mapo/leafy", "en"), "/en/mapo/leafy?q=1");
});

test("no redirect when it already matches or nothing/garbage is saved", () => {
  assert.equal(run("/en/seoul", "en"), null);
  assert.equal(run("/seoul", "ko"), null);
  assert.equal(run("/seoul", null), null);
  assert.equal(run("/seoul", "xx"), null);
});
