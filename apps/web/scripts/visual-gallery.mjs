import { existsSync, readdirSync, readFileSync, writeFileSync, copyFileSync, mkdirSync, appendFileSync } from "node:fs";
import { join, resolve, basename } from "node:path";

import { exactPixelEvidence } from "./visual-pixel-evidence.mjs";
const root = resolve(process.argv[2] || process.env.VISUAL_ARTIFACTS || "");
if (!process.argv[2] && !process.env.VISUAL_ARTIFACTS) throw Error("Provide visual artifact directory");
const out = resolve(root, "changed-gallery");
mkdirSync(out, { recursive: true });
const manifestPath = join(root, "manifest.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
const valid = /^(mobile-320|mobile-390|desktop-1280)\/[a-z0-9][a-z0-9-]{0,100}\.png$/;
const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const failedDir = join(root, "head-test-results");
const changes = new Map();
const walk = dir => existsSync(dir) ? readdirSync(dir, {withFileTypes:true}).flatMap(entry =>
  entry.isDirectory() ? walk(join(dir,entry.name)) : entry.isFile() ? [join(dir,entry.name)] : []) : [];
// Look at Playwright's assertion attachments, not the independent PNG hash.
// Geometry failures can lack a diff PNG; actual + expected still prove a visual failure.
for (const expected of walk(failedDir).filter(path=>path.endsWith("-expected.png"))) {
  const stem = expected.slice(0,-"-expected.png".length);
  const actual = stem+"-actual.png";
  if (!existsSync(actual)) continue;
  const project = ["mobile-320","mobile-390","desktop-1280"].find(p=>basename(resolve(expected,"..")).endsWith("-"+p));
  const key = project+"/"+basename(stem)+".png";
  if (!valid.test(key)) throw Error("Unexpected visual attachment name");
  if (changes.has(key)) throw Error("Duplicate visual attachment "+key);
  const files = { before: expected, after: actual, diff: stem+"-diff.png" };
  const dest = resolve(out, key.slice(0,-4));
  mkdirSync(dest,{recursive:true});
  for (const [label,source] of Object.entries(files)) if (existsSync(source)) copyFileSync(source,join(dest,label+".png"));
  if (!existsSync(files.diff)) await exactPixelEvidence(join(dest,"before.png"),join(dest,"after.png"),join(dest,"diff.png"));
  changes.set(key,{diff:true});
}
const names = [...changes.keys()].sort();
const byteNoise = Object.keys(manifest.expectedHashes ?? {}).filter(key =>
  valid.test(key) && manifest.actualHashes?.[key] && manifest.expectedHashes[key] !== manifest.actualHashes[key] && !changes.has(key)).sort();
// Preserve exact original PNGs for hash-only states too, without granting eligibility.
const captureNoiseDiagnostics = [];
for (const key of byteNoise) {
  const dest = resolve(out, key.slice(0,-4));
  mkdirSync(dest,{recursive:true});
  const before=join(dest,"before.png"),after=join(dest,"after.png"),diff=join(dest,"diff.png");
  copyFileSync(join(root,"expected",key),before);
  copyFileSync(join(root,"actual",key),after);
  captureNoiseDiagnostics.push({state:key,...await exactPixelEvidence(before,after,diff)});
}
const complete = manifest.expected === 399 && manifest.actual === 399 && (manifest.missing ?? []).length === 0 && (manifest.extra ?? []).length === 0;
const comparison = process.env.VISUAL_COMPARE_OUTCOME || "unknown";
const base = process.env.VISUAL_BASE_SHA || "";
const head = process.env.VISUAL_HEAD_SHA || "";
const sha = s => /^[0-9a-f]{40}$/.test(s) ? s : null;
const summary = { base:sha(base), head:sha(head), comparison, complete, compared: complete ? manifest.expected : (manifest.actual ?? 0),
  changed:names.length, changedStates:names, captureNoise:byteNoise.length, captureNoiseStates:byteNoise, captureNoiseDiagnostics,
  note:"Hash-only states retain original frames and exact pixel diagnostics. They are ineligible for approval, even when the threshold comparison passed." };
writeFileSync(join(out,"summary.json"),JSON.stringify(summary,null,2)+"\n");
const row = (key, diagnostic = false) => {
  const dest = key.slice(0,-4);
  const pictures = ["before","after","diff"].map(label => label==="diff" && !diagnostic && !changes.get(key).diff ? '<div>Diff unavailable (size mismatch or missing attachment)</div>' :
    '<figure><figcaption>'+esc(label)+'</figcaption><a href="'+esc(dest+"/"+label+".png")+'" target="_blank" rel="noopener"><img loading="lazy" alt="'+esc(key+" "+label)+'" src="'+esc(dest+"/"+label+".png")+'"></a></figure>').join("");
  return "<section><h2>"+esc(key)+(diagnostic?" (hash-only; not approved)":"")+"</h2><div class=compare>"+pictures+"</div></section>";
};
const notice = names.length ? names.length+" changed screen(s)" : complete && comparison==="success" && byteNoise.length===0 ? "No changed screens" : byteNoise.length ? "Hash-only difference; approval ineligible" : "No confirmed screenshots; comparison incomplete or failed";
writeFileSync(join(out,"index.html"),'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PriceView changed screens</title><style>body{font:16px system-ui;margin:24px;background:#fafafa;color:#171717}main{max-width:1400px;margin:auto}section{border-top:1px solid #aaa;padding:12px}.compare{display:flex;gap:16px;flex-wrap:wrap}.compare figure{flex:1;min-width:160px;margin:0}.compare img{width:100%;max-height:350px;object-fit:contain;object-position:top;background:white;border:1px solid #ddd}code{overflow-wrap:anywhere}@media(max-width:680px){.compare{display:block}.compare figure{margin:12px 0}}</style><main><h1>'+esc(notice)+'</h1><p>Base: <code>'+esc(summary.base??"unknown")+'</code><br>Head: <code>'+esc(summary.head??"unknown")+'</code></p><p>Compared: '+summary.compared+'; non-confirmed capture differences: '+summary.captureNoise+'; comparison: '+esc(comparison)+'. Click any image to open its original. No regions masked.</p>'+names.map(key=>row(key)).join("")+byteNoise.map(key=>row(key,true)).join("")+'<p>Hash-only diagnostics display exact originals and exact pixel differences; they remain ineligible. See summary.json.</p></main></html>');
if (process.env.GITHUB_OUTPUT) {
  const compact = JSON.stringify(names.slice(0,25));
  appendFileSync(process.env.GITHUB_OUTPUT, "changed="+names.length+"\nnoise="+byteNoise.length+"\ncomplete="+complete+"\ncompared="+summary.compared+"\nstates="+compact+"\n");
}
console.log(JSON.stringify(summary,null,2));
