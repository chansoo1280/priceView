// Copies the known synthetic adapter and freezes shared date default arguments in a clean,
// disposable baseline/head checkout. Never use on a user's working tree.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = resolve(process.argv[2] || "");
const harnessRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
if (root === harnessRoot || !existsSync(resolve(root, ".git"))) throw Error("Pass a separate disposable checkout");
const paths = ["apps/web/src/shared/api/db.ts", "packages/shared/src/dates.ts"];
const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
if (git("status", "--porcelain", "--", ...paths)) throw Error("Fixture target files must be clean");
for (const name of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  if (existsSync(resolve(root, name)) || existsSync(resolve(root, "apps/web", name))) throw Error("Fixture checkout must not contain a real env file");
}
const db = resolve(root, paths[0]);
const dates = resolve(root, paths[1]);
const adapter = readFileSync(new URL("./fixtures/synthetic-price-db.ts.txt", import.meta.url), "utf8");
if (!readFileSync(db, "utf8").includes("createWebDb") || !adapter.includes("No DB client is imported")) throw Error("Unexpected DB adapter shape");
const clock = readFileSync(dates, "utf8");
if ((clock.match(/now = Date\.now\(\)/g)||[]).length !== 2) throw Error("Unexpected date helpers; adapt fixture deliberately");
writeFileSync(db, adapter);
writeFileSync(dates, clock.replaceAll("now = Date.now()", 'now = Date.parse("2027-01-01T00:00:00Z")'));
console.log("Synthetic visual fixture prepared:", git("rev-parse", "HEAD"));
