import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { buildRecord, verifyApproval, trustedInputPath, buildUnchangedRecord, evaluateGate } from "./visual-approval-policy.mjs";
const hash=b=>createHash("sha256").update(b).digest("hex");
const PNG=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZB0AAAAASUVORK5CYII=","base64");
const before=PNG, after=Buffer.concat([PNG,Buffer.from("different")]), diff=Buffer.concat([PNG,Buffer.from("diff")]);
const projects=["desktop-1280","mobile-320","mobile-390"], changed="mobile-390/screen-001.png";
const meta={repository:"owner/priceView",pr:"12",base:"a".repeat(40),head:"b".repeat(40),runId:"123",attempt:"1",captureWorkflowSha:"e".repeat(40)};
function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),"pv-review-policy-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const write=(name,value)=>{
    const file=join(root,name);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,Buffer.isBuffer(value)||typeof value==="string"?value:JSON.stringify(value));
  };
  const expectedHashes={},actualHashes={};
  for(const project of projects) for(let i=1;i<=133;i++){
    const key=project+"/screen-"+String(i).padStart(3,"0")+".png";
    expectedHashes[key]=hash(before);actualHashes[key]=hash(key===changed?after:before);
  }
  const manifest={expected:399,actual:399,missing:[],extra:[],expectedHashes,actualHashes};
  const summary={base:meta.base,head:meta.head,comparison:"failure",complete:true,compared:399,changed:1,changedStates:[changed],captureNoise:0,captureNoiseStates:[]};
  const report=phase=>({errors:[],suites:[{title:"journeys",specs:Array.from({length:19},(_,i)=>({title:"journey "+i,tests:projects.map(projectName=>{
    const failed=phase==="head"&&i===0&&projectName==="mobile-390";
    return {projectName,expectedStatus:"passed",results:[{status:failed?"failed":"passed",errors:failed?[{message:"Error: expect(Buffer).toMatchSnapshot(expected) failed\n    Snapshot: screen-001.png\n"}]:[]}]};
  })}))}]});
  write("manifest.json",manifest);write("changed-gallery/summary.json",summary);
  write("base-report.json",report("base"));write("head-report.json",report("head"));
  write("revisions.txt","base="+meta.base+"\nhead="+meta.head+"\nfixture:\n"+"c".repeat(64)+"  fixture.ts\n");
  write("environment.txt","approval-capture-v3\ntrustedHarnessRevision="+meta.captureWorkflowSha+"\nbuildImage=sha256:"+"d".repeat(64)+"\nisolation=docker-no-host-mounts\nbrowser=Chromium\n");
  for (const [name,data] of Object.entries({before,after,diff}))write("changed-gallery/mobile-390/screen-001/"+name+".png",data);
  const saved=buildRecord(root,meta);write("review-record.json",saved);
  const context={...meta,actor:"owner",owner:"owner",triggeringActor:"owner",trustedRef:"refs/heads/master",defaultBranch:"master",sameRepository:true,prOpen:true,
    prBase:meta.base,prHead:meta.head,currentBase:meta.base,runEvent:"workflow_dispatch",runStatus:"completed",runConclusion:"failure",runHead:meta.captureWorkflowSha,runWorkflow:"visual-approval-capture.yml",captureActor:"owner",captureRef:"refs/heads/master",visualJobFailureOnly:true,
    artifactRunId:meta.runId,artifactName:"priceview-visual-approval-record",artifactExpired:false,artifactSha256:"d".repeat(64),artifactId:"456",
    modifiedPaths:["apps/web/src/pages/home/ui/SomeComponent.tsx"],changedFileCount:1,
    approvalRunId:"789",approvalAttempt:"1",approvedAt:"2027-01-02T00:00:00Z"};
  const modify=(name,fn)=>{const value=JSON.parse(readFileSync(join(root,name),"utf8"));fn(value);write(name,value);};
  return {root,write,modify,saved,context,request:{reviewDigest:saved.reviewDigest}};
}
test("exact owner approval of complete raw screenshot difference returns auditable record",t=>{
  const f=fixture(t);const r=verifyApproval(f.root,f.context,f.request);
  assert.equal(r.decision,"approved-exact-evidence");
  assert.equal(r.base,meta.base);assert.equal(r.head,meta.head);assert.equal(r.rawComparison,"failure");
  assert.deepEqual(r.pairs,[{state:changed,beforeSha256:hash(before),afterSha256:hash(after),diffSha256:hash(diff)}]);
});
const failures=[
 ["wrong actor",c=>c.actor="other",/owner/],
 ["replayed workflow by another actor",c=>c.triggeringActor="other",/owner/],
 ["fork PR",c=>c.sameRepository=false,/Untrusted/],
 ["untrusted workflow ref",c=>c.trustedRef="refs/heads/feature",/Untrusted/],
 ["stale base",c=>c.currentBase="f".repeat(40),/Stale/],
 ["stale head",c=>c.prHead="f".repeat(40),/Stale/],
 ["wrong run",c=>c.runHead="f".repeat(40),/provenance/],
 ["failed functional provenance",c=>c.runStatus="in_progress",/provenance/], ["other CI failure",c=>c.visualJobFailureOnly=false,/provenance/],
 ["wrong artifact",c=>c.artifactRunId="999",/artifact/],
 ["expired artifact",c=>c.artifactExpired=true,/artifact/],
 ["candidate verifier tampering",c=>c.modifiedPaths=["apps/web/scripts/visual-approval-policy.mjs"],/trust boundary/],
 ["candidate workflow tampering",c=>c.modifiedPaths=[".github/workflows/check.yml"],/trust boundary/],
 ["candidate lockfile tampering",c=>c.modifiedPaths=["pnpm-lock.yaml"],/trust boundary/],
 ["truncated changed file inventory",c=>c.changedFileCount=2,/inventory/],
];
for(const [name,mutate,expected] of failures)test(name,t=>{
  const f=fixture(t);mutate(f.context);assert.throws(()=>verifyApproval(f.root,f.context,f.request),expected);
});
test("wrong approval digest is rejected",t=>{
  const f=fixture(t);f.request.reviewDigest="f".repeat(64);assert.throws(()=>verifyApproval(f.root,f.context,f.request),/approval digest/);
});
test("nonconfirmed capture hash is not approved",t=>{
  const f=fixture(t),other="desktop-1280/screen-001.png";
  f.modify("manifest.json",m=>m.actualHashes[other]="f".repeat(64));
  f.modify("changed-gallery/summary.json",s=>{s.captureNoise=1;s.captureNoiseStates=[other];});
  assert.throws(()=>buildRecord(f.root,meta),/Nonconfirmed/);
});
test("missing screenshot inventory is rejected",t=>{
  const f=fixture(t);f.modify("manifest.json",m=>delete m.actualHashes[changed]);
  assert.throws(()=>buildRecord(f.root,meta),/complete screen inventory/);
});
test("additional actual screenshot evidence cannot be approved",t=>{
  const f=fixture(t);f.write("changed-gallery/mobile-390/screen-002/after.png",PNG);
  assert.throws(()=>buildRecord(f.root,meta),/Unexpected screenshot evidence/);
});
test("mixed actual screenshot and logic assertion failures are rejected",t=>{
  const f=fixture(t);f.modify("head-report.json",r=>r.suites[0].specs[0].tests[2].results[0].errors.push({message:"expect visible failed"}));
  assert.throws(()=>buildRecord(f.root,meta),/Non-screenshot/);
});
test("missing journey and skipped journey are rejected",t=>{
  const f=fixture(t);f.modify("head-report.json",r=>r.suites[0].specs.pop());
  assert.throws(()=>buildRecord(f.root,meta),/all visual journeys/);
});
test("extra diff evidence or replaced before/after hash is rejected",t=>{
  const f=fixture(t);f.write("changed-gallery/mobile-390/screen-001/after.png",PNG);
  assert.throws(()=>buildRecord(f.root,meta),/hash mismatch/);
});
test("approval cannot survive even a replacement diff PNG with matching before/after",t=>{
  const f=fixture(t);f.write("changed-gallery/mobile-390/screen-001/diff.png",PNG);
  assert.throws(()=>verifyApproval(f.root,f.context,f.request),/altered/);
});
test("review record cannot be self-authored by candidate",t=>{
  const f=fixture(t);f.modify("review-record.json",r=>r.pairs[0].afterSha256="f".repeat(64));
  assert.throws(()=>verifyApproval(f.root,f.context,f.request),/altered/);
});
test("trust boundary includes workflow, visual config, fixtures and package managers",()=>{
  for(const p of [".github/workflows/check.yml","apps/web/scripts/visual-gallery.mjs","apps/web/visual/page-journeys.spec.ts","apps/web/playwright.visual.config.ts","apps/web/e2e/fixtures.ts","apps/web/package.json","pnpm-lock.yaml"])assert.equal(trustedInputPath(p),true,p);
  assert.equal(trustedInputPath("apps/web/src/pages/home/ui/CategoryBrowser.tsx"),false);
});
test("ordinary candidate-controlled PR run can never be used for approval",t=>{
  const f=fixture(t);f.context.runEvent="pull_request";f.context.runWorkflow="check.yml";assert.throws(()=>verifyApproval(f.root,f.context,f.request),/provenance/);
});
test("untrusted capture actor or ref is rejected",t=>{
  const f=fixture(t);f.context.captureActor="other";assert.throws(()=>verifyApproval(f.root,f.context,f.request),/provenance/);
  f.context.captureActor="owner";f.context.captureRef="refs/heads/feature";assert.throws(()=>verifyApproval(f.root,f.context,f.request),/provenance/);
});
test("missing isolated runtime provenance is rejected",t=>{
  const f=fixture(t);f.write("environment.txt","approval-capture-v3\ntrustedHarnessRevision="+meta.captureWorkflowSha+"\nbuildImage=sha256:"+"d".repeat(64)+"\nisolation=host\n");
  assert.throws(()=>buildRecord(f.root,meta),/isolated capture/);
});
test("presenting old approval on a new workflow commit is rejected",t=>{
  const f=fixture(t);f.context.captureWorkflowSha="f".repeat(40);f.context.runHead=f.context.captureWorkflowSha;
  assert.throws(()=>verifyApproval(f.root,f.context,f.request),/isolated capture provenance/);
});

function unchangedFixture(t) {
  const f=fixture(t);
  f.modify("manifest.json",m=>{m.actualHashes={...m.expectedHashes};});
  f.modify("changed-gallery/summary.json",s=>Object.assign(s,{comparison:"success",changed:0,changedStates:[],captureNoise:0,captureNoiseStates:[]}));
  f.modify("head-report.json",r=>{for(const spec of r.suites[0].specs)for(const test of spec.tests)test.results[0]={status:"passed",errors:[]};});
  rmSync(join(f.root,"changed-gallery/mobile-390/screen-001"),{recursive:true,force:true});
  const saved=buildUnchangedRecord(f.root,meta);
  f.write("review-record.json",saved);
  Object.assign(f.context,{runConclusion:"success",visualJobFailureOnly:false});
  f.request={};
  return f;
}
test("trusted gate passes complete unchanged raw success without human approval",t=>{
  const f=unchangedFixture(t),r=evaluateGate(f.root,f.context,f.request);
  assert.equal(r.gateDecision,"success");assert.equal(r.decision,"unchanged-complete-evidence");assert.equal(r.rawComparison,"success");assert.deepEqual(r.pairs,[]);
});
test("trusted gate passes raw failure only via exact owner-approved evidence",t=>{
  const f=fixture(t),r=evaluateGate(f.root,f.context,f.request);
  assert.equal(r.gateDecision,"success");assert.equal(r.rawComparison,"failure");assert.equal(r.decision,"approved-exact-evidence");
});
test("raw failure without approval is blocked",t=>{
  const f=fixture(t);assert.throws(()=>evaluateGate(f.root,f.context,{}),/approval digest/);
});
test("candidate cannot claim raw failure as raw success",t=>{
  const f=fixture(t);Object.assign(f.context,{runConclusion:"success",visualJobFailureOnly:false});
  assert.throws(()=>evaluateGate(f.root,f.context,{}),/changed or nonconfirmed/);
});
test("unchanged path rejects nonconfirmed capture differences",t=>{
  const f=unchangedFixture(t);f.modify("manifest.json",m=>m.actualHashes[changed]="f".repeat(64));
  assert.throws(()=>evaluateGate(f.root,f.context,{}),/hashes differ/);
});
test("unchanged path rejects supplied approval and stale metadata",t=>{
  const f=unchangedFixture(t);
  assert.throws(()=>evaluateGate(f.root,f.context,{reviewDigest:"f".repeat(64)}),/must not include approval/);
  f.context.currentBase="f".repeat(40);assert.throws(()=>evaluateGate(f.root,f.context,{}),/Stale/);
});
test("unchanged path rejects candidate workflow and untrusted run",t=>{
  const f=unchangedFixture(t);
  f.context.modifiedPaths=[".github/workflows/check.yml"];
  assert.throws(()=>evaluateGate(f.root,f.context,{}),/trust boundary/);
  f.context.modifiedPaths=["apps/web/src/Example.tsx"];f.context.runEvent="push";
  assert.throws(()=>evaluateGate(f.root,f.context,{}),/provenance/);
});
test("unchanged path rejects missing state and fake stored record",t=>{
  const f=unchangedFixture(t);f.modify("review-record.json",r=>r.rawComparison="failure");
  assert.throws(()=>evaluateGate(f.root,f.context,{}),/altered/);
  f.modify("manifest.json",m=>delete m.actualHashes[changed]);
  assert.throws(()=>evaluateGate(f.root,f.context,{}),/complete screen inventory/);
});
