import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const script = fileURLToPath(new URL("./visual-gallery.mjs",import.meta.url));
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
test("passing comparison excludes capture hash variation",()=>{
  const root=fixture();
  put(root,"manifest.json",JSON.stringify({expected:399,actual:399,missing:[],extra:[],expectedHashes:{"mobile-390/ko-home.png":"a"},actualHashes:{"mobile-390/ko-home.png":"b"}}));
  const result=run(root,"success");
  assert.equal(result.changed,0);
  assert.equal(result.captureNoise,1);
  assert.equal(result.complete,true);
  assert.match(readFileSync(join(root,"changed-gallery/index.html"),"utf8"),/No changed screens/);
  assert.equal(existsSync(join(root,"changed-gallery/mobile-390")),false);
});
test("failing screenshot creates three-image gallery, excluding unrelated captures",()=>{
  const root=fixture();
  put(root,"manifest.json",JSON.stringify({expected:399,actual:399,missing:[],extra:[],expectedHashes:{"mobile-390/ko-home.png":"a","mobile-390/ko-settings.png":"a"},actualHashes:{"mobile-390/ko-home.png":"b","mobile-390/ko-settings.png":"b"}}));
  for (const label of ["expected","actual","diff"]) put(root,"head-test-results/journey-mobile-390/ko-home-"+label+".png",label);
  const result=run(root,"failure");
  assert.deepEqual(result.changedStates,["mobile-390/ko-home.png"]);
  assert.deepEqual(result.captureNoiseStates,["mobile-390/ko-settings.png"]);
  for (const [label,source] of Object.entries({before:"expected",after:"actual",diff:"diff"}))
    assert.equal(readFileSync(join(root,"changed-gallery/mobile-390/ko-home",label+".png"),"utf8"),source);
  assert.equal(existsSync(join(root,"changed-gallery/mobile-390/ko-settings")),false);
});
test("incomplete comparison never says no changed screens passed",()=>{
  const root=fixture();
  const result=run(root,"failure");
  assert.equal(result.complete,false);
  assert.match(readFileSync(join(root,"changed-gallery/index.html"),"utf8"),/comparison incomplete or failed/);
});
