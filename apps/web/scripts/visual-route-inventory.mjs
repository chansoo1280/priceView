// Deliberate inventory: a new route or locale cannot silently escape visual review.
import { readdirSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
const web = resolve(process.argv[2] ?? ".");
const template = ["", "[gu]", "[gu]/[group]", "items/[itemId]/districts",
  "settings", "settings/intro", "settings/licenses", "privacy"];
const expected = ["(ko)", "en", "ja"].flatMap(lang =>
  template.map(path => [lang, path, "page.tsx"].filter(Boolean).join("/"))).sort();
const app = resolve(web,"app");
const walk = dir => readdirSync(dir, {withFileTypes:true}).flatMap(entry =>
  entry.isDirectory() ? walk(resolve(dir,entry.name)) : entry.name==="page.tsx" ? [resolve(dir,entry.name)] : []);
const actual = walk(app).map(path => relative(app,path).split(sep).join("/")).sort();
const expectedHtml = ["offline.html"];
const actualHtml = readdirSync(resolve(web,"public")).filter(name => name.endsWith(".html")).sort();
console.log("Visual UI route templates:", actual.length, "standalone screens:", actualHtml);
if(JSON.stringify(actual)!==JSON.stringify(expected)||JSON.stringify(actualHtml)!==JSON.stringify(expectedHtml)) {
  console.error("UI routes changed: update visual journeys/coverage before merging", {expected,actual,expectedHtml,actualHtml});
  process.exitCode=1;
}
