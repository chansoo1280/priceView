import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, relative, join, sep } from "node:path";
const artifact = process.argv[2] ?? process.env.VISUAL_ARTIFACTS;
if (!artifact) throw Error("Pass the visual artifact directory");
const root = resolve(artifact);
function pngFiles(base) {
  const out = {};
  function walk(dir) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith(".png")) out[relative(base, path).split(sep).join("/")] =
        createHash("sha256").update(readFileSync(path)).digest("hex");
    }
  }
  walk(base);
  return out;
}
const expected = pngFiles(resolve(root,"expected"));
const actual = pngFiles(resolve(root,"actual"));
const missing = Object.keys(expected).filter(key => !actual[key]);
const extra = Object.keys(actual).filter(key => !expected[key]);
const byteIdentical = Object.keys(expected).filter(key => expected[key] === actual[key]).length;
const summary = { expected: Object.keys(expected).length, actual: Object.keys(actual).length, byteIdentical, missing, extra };
writeFileSync(resolve(root,"manifest.json"), JSON.stringify({ ...summary, expectedHashes: expected, actualHashes: actual },null,2)+"\n");
console.log(JSON.stringify(summary,null,2));
if (summary.expected !== 399 || summary.actual !== 399 || missing.length || extra.length) process.exitCode=1;
