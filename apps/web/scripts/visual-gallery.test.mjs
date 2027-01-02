import { test } from "node:test";
import sharp from "sharp";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const script = fileURLToPath(new URL("./visual-gallery.mjs",import.meta.url));
const png = (color, compressionLevel = 6) => sharp({create:{width:3,height:3,channels:4,background:color}}).png({compressionLevel}).toBuffer();
const fixture = () => mkdtempSync(join(tmpdir(),"pv-gallery-test-"));
const put = (root,name,body="test-png") => {
  const path=join(root,name);
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,body);
};
function run(root, outcome) {
  const r=spawnSync(process.execPath,[script,root],{env:{...process.env,GITHUB_OUTPUT:"",VISUAL_COMPARE_OUTCOME:outcome},encoding:"utf8"});
  assert.equal(r.status,0,r.stderr);
  return JSON.parse(readFileSync(join(root,"changed-gallery","summary.json"),"utf8"));
}
test("passing comparison preserves encoding-only hash difference for exact review",async()=>{
  const root=fixture();
  put(root,"manifest.json",JSON.stringify({expected:399,actual:399,missing:[],extra:[],expectedHashes:{"mobile-390/ko-home.png":"a"},actualHashes:{"mobile-390/ko-home.png":"b"}}));
  const before=await png("red",0), after=await png("red",9);
  assert.notDeepEqual(before,after);
  put(root,"expected/mobile-390/ko-home.png",before); put(root,"actual/mobile-390/ko-home.png",after);
  const result=run(root,"success");
  assert.equal(result.changed,0);
  assert.equal(result.captureNoise,1);
  assert.equal(result.complete,true);
  assert.match(readFileSync(join(root,"changed-gallery/index.html"),"utf8"),/Hash-only difference; exact review required/);
  assert.equal(result.captureNoiseDiagnostics[0].classification,"encoding-only");
  assert.equal(result.captureNoiseDiagnostics[0].exactChangedPixels,0);
  assert.deepEqual(readFileSync(join(root,"changed-gallery/mobile-390/ko-home/before.png")),before);
  assert.deepEqual(readFileSync(join(root,"changed-gallery/mobile-390/ko-home/after.png")),after);
  assert.equal(existsSync(join(root,"changed-gallery/mobile-390/ko-home/diff.png")),true);
});
test("failing screenshot creates three-image gallery, with distinct hash-only pixel evidence",async()=>{
  const root=fixture();
  put(root,"manifest.json",JSON.stringify({expected:399,actual:399,missing:[],extra:[],expectedHashes:{"mobile-390/ko-home.png":"a","mobile-390/ko-settings.png":"a"},actualHashes:{"mobile-390/ko-home.png":"b","mobile-390/ko-settings.png":"b"}}));
  for (const label of ["expected","actual","diff"]) put(root,"head-test-results/journey-mobile-390/ko-home-"+label+".png",label);
  put(root,"expected/mobile-390/ko-settings.png",await png("red")); put(root,"actual/mobile-390/ko-settings.png",await png("blue"));
  const result=run(root,"failure");
  assert.deepEqual(result.changedStates,["mobile-390/ko-home.png"]);
  assert.deepEqual(result.captureNoiseStates,["mobile-390/ko-settings.png"]);
  for (const [label,source] of Object.entries({before:"expected",after:"actual",diff:"diff"}))
    assert.equal(readFileSync(join(root,"changed-gallery/mobile-390/ko-home",label+".png"),"utf8"),source);
  assert.equal(result.captureNoiseDiagnostics[0].classification,"pixel-different");
  assert.equal(result.captureNoiseDiagnostics[0].exactChangedPixels,9);
  assert.equal(existsSync(join(root,"changed-gallery/mobile-390/ko-settings/diff.png")),true);
});
test("incomplete comparison never says no changed screens passed",()=>{
  const root=fixture();
  const result=run(root,"failure");
  assert.equal(result.complete,false);
  assert.match(readFileSync(join(root,"changed-gallery/index.html"),"utf8"),/comparison incomplete or failed/);
});

test("size mismatch without Playwright diff retains original pair and diagnostic image", async()=>{
  const root=fixture(), key="mobile-390/ko-home.png";
  put(root,"manifest.json",JSON.stringify({expected:399,actual:399,missing:[],extra:[],expectedHashes:{[key]:"a"},actualHashes:{[key]:"b"}}));
  const before=await png("red"),after=await sharp({create:{width:3,height:4,channels:4,background:"red"}}).png().toBuffer();
  put(root,"head-test-results/journey-mobile-390/ko-home-expected.png",before);
  put(root,"head-test-results/journey-mobile-390/ko-home-actual.png",after);
  assert.deepEqual(run(root,"failure").changedStates,[key]);
  assert.deepEqual(readFileSync(join(root,"changed-gallery/mobile-390/ko-home/before.png")),before);
  assert.deepEqual(readFileSync(join(root,"changed-gallery/mobile-390/ko-home/after.png")),after);
  assert.equal(existsSync(join(root,"changed-gallery/mobile-390/ko-home/diff.png")),true);
});