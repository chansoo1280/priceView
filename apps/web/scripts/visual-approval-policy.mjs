import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

export const SCHEMA = 2;
const SCREENS = 399;
const JOURNEYS = 57;
const STATE = /^(mobile-320|mobile-390|desktop-1280)\/[a-z0-9][a-z0-9-]{0,100}\.png$/;
const SHA40 = /^[0-9a-f]{40}$/;
const SHA64 = /^[0-9a-f]{64}$/;
const PNG = Buffer.from([137,80,78,71,13,10,26,10]);
const fail = msg => { throw new Error(msg); };
const requireValue = (condition, msg) => { if (!condition) fail(msg); };
const readJson = (root, name) => JSON.parse(readFileSync(join(root,name),"utf8"));
const sha = value => createHash("sha256").update(value).digest("hex");
const same = (a,b) => canonical(a) === canonical(b);
export function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(k => JSON.stringify(k)+":"+canonical(value[k])).join(",") + "}";
  }
  return JSON.stringify(value);
}
export const digest = value => sha(canonical(value));
function id(value, name) {
  const s = String(value);
  requireValue(/^[1-9]\d{0,19}$/.test(s), "Invalid "+name);
  return s;
}
function metadata(m) {
  const r = {
    repository: String(m.repository), pr: id(m.pr, "PR"),
    base: String(m.base), head: String(m.head), runId: id(m.runId, "run"),
    attempt: id(m.attempt, "attempt"),
    captureWorkflowSha: String(m.captureWorkflowSha),
  };
  requireValue(/^[\w.-]+\/[\w.-]+$/.test(r.repository), "Invalid repository");
  requireValue(SHA40.test(r.base) && SHA40.test(r.head) && SHA40.test(r.captureWorkflowSha) && r.base !== r.head, "Invalid base/head");
  return r;
}
const sorted = values => [...values].sort();
function stateList(values, name) {
  requireValue(Array.isArray(values) && values.every(v=>typeof v==="string" && STATE.test(v)), "Invalid "+name);
  requireValue(new Set(values).size===values.length, "Duplicate "+name);
  return sorted(values);
}
function hashes(value, name) {
  requireValue(value && typeof value==="object" && !Array.isArray(value), "Missing "+name);
  const keys = stateList(Object.keys(value), name);
  requireValue(keys.length===SCREENS && keys.every(k=>SHA64.test(value[k])), name+" must contain the complete screen inventory");
  return keys;
}
function pngHash(file) {
  const bytes = readFileSync(file);
  requireValue(bytes.length >= PNG.length && bytes.subarray(0,PNG.length).equals(PNG), "Invalid PNG evidence");
  return sha(bytes);
}
function walk(dir) {
  return existsSync(dir) ? readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
    requireValue(!e.isSymbolicLink(), "Symbolic link in approval evidence");
    return e.isDirectory()?walk(join(dir,e.name)):e.isFile()?[join(dir,e.name)]:fail("Unexpected evidence entry");
  }) : [];
}
function inspectReport(report, phase, changed) {
  requireValue(report && Array.isArray(report.suites) && Array.isArray(report.errors) && report.errors.length===0, phase+" report has global errors");
  const journeys = new Set(), screenshotErrors = new Set();
  const visit = (suite, parents) => {
    const title = [...parents, suite.title ?? ""];
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const project = test.projectName;
        requireValue(["mobile-320","mobile-390","desktop-1280"].includes(project), "Invalid visual project");
        const key = canonical([project,...title,spec.title]);
        requireValue(!journeys.has(key), "Duplicate visual journey");
        journeys.add(key);
        requireValue(test.expectedStatus==="passed" && Array.isArray(test.results) && test.results.length===1, "Unexpected skipped/retried visual journey");
        const result = test.results[0], errors = result.errors ?? [];
        requireValue(Array.isArray(errors), "Invalid visual errors");
        if (result.status==="passed") {
          requireValue(errors.length===0 && !result.error, "Passing visual journey includes an error");
          continue;
        }
        requireValue(phase==="head" && result.status==="failed" && errors.length>0, "Non-screenshot visual test failure");
        for (const error of errors) {
          // Only the trusted Playwright screenshot assertion's exact state name is
          // eligible. Geometry, navigation, timeout, missing PNG and global errors fail.
          const message = String(error.message ?? "").replace(/\x1b\[[0-9;]*m/g, "");
          const snapshot = message.match(/(?:^|\n)\s*Snapshot: ([a-z0-9][a-z0-9-]{0,100}\.png)\s*(?:\n|$)/);
          requireValue(/expect\(Buffer\)\.toMatchSnapshot\(expected\) failed/.test(message) && snapshot, "Non-screenshot visual assertion failed");
          const state = project+"/"+snapshot[1];
          requireValue(changed.has(state) && !screenshotErrors.has(state), "Unmatched/duplicate screenshot assertion");
          screenshotErrors.add(state);
        }
      }
    }
    for (const child of suite.suites ?? []) visit(child,title);
  };
  for (const suite of report.suites) visit(suite,[]);
  requireValue(journeys.size===JOURNEYS, phase+" did not complete all visual journeys");
  requireValue(phase==="base" ? screenshotErrors.size===0 : same(sorted(screenshotErrors), sorted(changed)), "Screenshot assertions do not match exact changed screens");
  return sorted(journeys);
}
export function buildRecord(root, input) {
  root=resolve(root);
  const meta=metadata(input);
  const manifest=readJson(root,"manifest.json");
  const summary=readJson(root,"changed-gallery/summary.json");
  const expected=hashes(manifest.expectedHashes,"expected hashes"), actual=hashes(manifest.actualHashes,"actual hashes");
  requireValue(manifest.expected===SCREENS && manifest.actual===SCREENS && same(expected,actual)
    && same(manifest.missing,[]) && same(manifest.extra,[]), "Incomplete/changed screen inventory");
  requireValue(summary.base===meta.base && summary.head===meta.head && summary.complete===true && summary.compared===SCREENS, "Comparison provenance/inventory mismatch");
  const rawStates=stateList(summary.changedStates,"raw changed states");
  const changed=new Set(rawStates);
  requireValue(summary.changed===rawStates.length && rawStates.every(s=>expected.includes(s)), "Changed state count mismatch");
  const hashOnly=expected.filter(s=>manifest.expectedHashes[s]!==manifest.actualHashes[s] && !changed.has(s));
  requireValue(summary.captureNoise===hashOnly.length && same(stateList(summary.captureNoiseStates,"hash-only states"),sorted(hashOnly)), "Nonconfirmed hash classification mismatch");
  requireValue(["success","failure"].includes(summary.comparison) && (summary.comparison==="failure") === (rawStates.length>0), "Raw comparison does not match screenshot assertions");
  const states=sorted([...rawStates,...hashOnly]);
  requireValue(states.length>0, "No exact changes to review");
  const baseReport=readJson(root,"base-report.json"), headReport=readJson(root,"head-report.json");
  requireValue(same(inspectReport(baseReport,"base",changed),inspectReport(headReport,"head",changed)), "Visual journey inventory differs");
  const gallery=join(root,"changed-gallery");
  const pairPaths=new Set(), pairs=states.map(state=>{
    const dir=join(gallery,state.slice(0,-4));
    const pair={state};
    for (const label of ["before","after","diff"]) {
      const file=join(dir,label+".png");
      requireValue(existsSync(file), "Missing "+label+" PNG for "+state);
      pairPaths.add(resolve(file));
      pair[label+"Sha256"]=pngHash(file);
    }
    requireValue(pair.beforeSha256===manifest.expectedHashes[state]
      && pair.afterSha256===manifest.actualHashes[state], "Assertion/manifest PNG hash mismatch for "+state);
    requireValue(pair.beforeSha256!==pair.afterSha256, "Changed screen has identical PNG hashes");
    return pair;
  });
  const galleryPng=walk(gallery).filter(p=>p.endsWith(".png")).map(p=>resolve(p));
  requireValue(same(sorted(galleryPng),sorted(pairPaths)), "Unexpected screenshot evidence file");
  const claimed=summary.captureNoiseDiagnostics ?? [];
  requireValue(Array.isArray(claimed) && claimed.length===hashOnly.length && same(stateList(claimed.map(x=>x.state),"pixel diagnostic states"),sorted(hashOnly)), "Nonconfirmed pixel evidence missing or extra");
  let exactDiagnostics=[];
  if(hashOnly.length) {
    const requests=sorted(hashOnly).map(state=>{
      const dir=join(gallery,state.slice(0,-4));
      return {state,before:join(dir,"before.png"),after:join(dir,"after.png"),diff:join(dir,"diff.png")};
    });
    try {
      const script=fileURLToPath(new URL("./visual-pixel-evidence.mjs",import.meta.url));
      exactDiagnostics=JSON.parse(execFileSync(process.execPath,[script],{input:JSON.stringify(requests),encoding:"utf8",timeout:240_000,maxBuffer:2*1024*1024,windowsHide:true}));
    } catch { fail("Nonconfirmed exact pixel evidence could not be independently verified"); }
    requireValue(same(exactDiagnostics,[...claimed].sort((a,b)=>a.state<b.state?-1:a.state>b.state?1:0)), "Nonconfirmed pixel diagnosis differs from originals");
    for(const entry of exactDiagnostics){
      requireValue(entry.exactChangedPixels>0 || (entry.classification==="encoding-only" && entry.beforePixelHash===entry.afterPixelHash), "Nonconfirmed pixel classification invalid");
      const pair=pairs.find(p=>p.state===entry.state);
      pair.exactPixel=entry;
    }
  }
  const revisions=readFileSync(join(root,"revisions.txt"),"utf8");
  requireValue(revisions.includes("base="+meta.base+"\n") && revisions.includes("head="+meta.head+"\n"), "Build revision provenance mismatch");
  requireValue(/^[a-f0-9]{64}\s+.+$/m.test(revisions), "Fixture hash missing");
  const environment=readFileSync(join(root,"environment.txt"),"utf8");
  requireValue(environment.includes("approval-capture-v3\n") && environment.includes("trustedHarnessRevision="+meta.captureWorkflowSha+"\n") && /^buildImage=sha256:[a-f0-9]{64}$/m.test(environment) && environment.includes("isolation=docker-no-host-mounts\n"), "Trusted isolated capture provenance missing");
  const record={schema:SCHEMA,eligible:true,...meta,compared:SCREENS,journeys:JOURNEYS,rawComparison:summary.comparison,
    manifestSha256:sha(readFileSync(join(root,"manifest.json"))),
    summarySha256:sha(readFileSync(join(root,"changed-gallery/summary.json"))),
    baseReportSha256:sha(readFileSync(join(root,"base-report.json"))),
    headReportSha256:sha(readFileSync(join(root,"head-report.json"))),
    revisionsSha256:sha(readFileSync(join(root,"revisions.txt"))),
    environmentSha256:sha(readFileSync(join(root,"environment.txt"))),
    noiseStates:[], rawChangedStates:rawStates, exactPixelChangedStates:exactDiagnostics.filter(x=>x.classification==="pixel-different").map(x=>x.state), encodingOnlyStates:exactDiagnostics.filter(x=>x.classification==="encoding-only").map(x=>x.state), pairs};
  return {...record,reviewDigest:digest(record)};
}
export function trustedInputPath(file) {
  return typeof file!=="string" || /^(?:\.github\/|apps\/web\/visual\/|apps\/web\/scripts\/|apps\/web\/playwright\.visual\.config\.ts$|apps\/web\/e2e\/fixtures\.ts$|\.npmrc$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|scripts\/visual-approval-)/.test(file)
    || /(^|\/)(?:package\.json|\.dockerignore|Dockerfile(?:\..*)?|\.npmrc)$/.test(file);
}
export function verifyApproval(root, context, request, recordName="review-record.json") {
  const meta=metadata(context);
  requireValue(context.actor===context.owner && context.triggeringActor===context.owner, "Only the verified repository owner can approve");
  requireValue(context.trustedRef===("refs/heads/"+context.defaultBranch) && context.sameRepository===true && context.prOpen===true, "Untrusted invocation or closed/fork PR");
  requireValue(context.prBase===meta.base && context.prHead===meta.head && context.currentBase===meta.base, "Stale PR base/head");
  requireValue(context.runEvent==="workflow_dispatch" && context.runStatus==="completed" && ["failure","success"].includes(context.runConclusion)
    && context.runHead===meta.captureWorkflowSha && context.runWorkflow==="visual-approval-capture.yml"
    && context.captureActor===context.owner && context.captureRef===context.trustedRef && context.visualJobFailureOnly===(context.runConclusion==="failure"), "Comparison run provenance mismatch");
  requireValue(context.artifactRunId===meta.runId && context.artifactName==="priceview-visual-approval-record" && context.artifactExpired===false, "Untrusted comparison artifact");
  requireValue(SHA64.test(context.artifactSha256) && Array.isArray(context.modifiedPaths) && !context.modifiedPaths.some(trustedInputPath), "Candidate changed visual trust boundary");
  requireValue(context.changedFileCount===context.modifiedPaths.length, "Incomplete changed-file inventory");
  const rebuilt=buildRecord(root,meta), saved=readJson(root,recordName);
  requireValue(rebuilt.rawComparison===context.runConclusion, "Raw comparison provenance mismatch");
  requireValue(same(rebuilt,saved), "Stored approval evidence was altered");
  requireValue(SHA64.test(request.reviewDigest) && request.reviewDigest===rebuilt.reviewDigest, "User approval digest does not exactly match the visual evidence");
  return {schema:SCHEMA,decision:"approved-exact-evidence",...meta,approvedBy:context.actor,
    approvalRunId:id(context.approvalRunId,"approval run"),approvalAttempt:id(context.approvalAttempt,"approval attempt"),
    approvedAt:String(context.approvedAt),artifactId:id(context.artifactId,"artifact"),artifactSha256:context.artifactSha256,
    reviewDigest:rebuilt.reviewDigest,rawComparison:rebuilt.rawComparison,pairs:rebuilt.pairs,
    manifestSha256:rebuilt.manifestSha256,rawChangedStates:rebuilt.rawChangedStates,exactPixelChangedStates:rebuilt.exactPixelChangedStates,encodingOnlyStates:rebuilt.encodingOnlyStates,nonconfirmed:0};
}

/** A normal successful raw comparison is independently verified without an approval.
 * No raw failure, nonconfirmed byte variation, missing state or test may pass. */
export function buildUnchangedRecord(root,input) {
  root=resolve(root);
  const meta=metadata(input);
  const manifest=readJson(root,"manifest.json");
  const summary=readJson(root,"changed-gallery/summary.json");
  const expected=hashes(manifest.expectedHashes,"expected hashes"), actual=hashes(manifest.actualHashes,"actual hashes");
  requireValue(manifest.expected===SCREENS && manifest.actual===SCREENS && same(expected,actual)
    && same(manifest.missing,[]) && same(manifest.extra,[]),"Incomplete/changed screen inventory");
  requireValue(summary.base===meta.base && summary.head===meta.head && summary.complete===true && summary.compared===SCREENS,
    "Comparison provenance/inventory mismatch");
  requireValue(summary.comparison==="success" && summary.changed===0 && same(stateList(summary.changedStates,"changed states"),[])
    && summary.captureNoise===0 && same(stateList(summary.captureNoiseStates,"nonconfirmed hashes"),[]) && same(summary.captureNoiseDiagnostics??[],[]),
    "Unchanged result contains changed or nonconfirmed screens");
  requireValue(expected.every(s=>manifest.expectedHashes[s]===manifest.actualHashes[s]),"Unchanged image hashes differ");
  const baseReport=readJson(root,"base-report.json"),headReport=readJson(root,"head-report.json");
  const none=new Set();
  requireValue(same(inspectReport(baseReport,"base",none),inspectReport(headReport,"head",none)),"Visual journey inventory differs");
  requireValue(walk(join(root,"changed-gallery")).filter(p=>p.endsWith(".png")).length===0,"Unexpected screenshot evidence");
  const revisions=readFileSync(join(root,"revisions.txt"),"utf8"),environment=readFileSync(join(root,"environment.txt"),"utf8");
  requireValue(revisions.includes("base="+meta.base+"\n") && revisions.includes("head="+meta.head+"\n") && /^[a-f0-9]{64}\s+.+$/m.test(revisions),"Build revision provenance mismatch");
  requireValue(environment.includes("approval-capture-v3\n") && environment.includes("trustedHarnessRevision="+meta.captureWorkflowSha+"\n")
    && /^buildImage=sha256:[a-f0-9]{64}$/m.test(environment) && environment.includes("isolation=docker-no-host-mounts\n"),"Trusted isolated capture provenance missing");
  const record={schema:SCHEMA,eligible:true,...meta,compared:SCREENS,journeys:JOURNEYS,rawComparison:"success",
    manifestSha256:sha(readFileSync(join(root,"manifest.json"))),summarySha256:sha(readFileSync(join(root,"changed-gallery/summary.json"))),
    baseReportSha256:sha(readFileSync(join(root,"base-report.json"))),headReportSha256:sha(readFileSync(join(root,"head-report.json"))),
    revisionsSha256:sha(readFileSync(join(root,"revisions.txt"))),environmentSha256:sha(readFileSync(join(root,"environment.txt"))),noiseStates:[],pairs:[]};
  return {...record,reviewDigest:digest(record)};
}

/** Evaluation only: never mutates checks or merge state. For a failed raw comparison
 * the complete existing owner-approval verifier is the sole accepted route. */
export function evaluateGate(root,context,request={},recordName="review-record.json") {
  const summary=readJson(root,"changed-gallery/summary.json");
  if(context.runConclusion==="failure" || summary.changed>0 || summary.captureNoise>0) {
    return { ...verifyApproval(root,context,request,recordName), gateDecision:"success" };
  }
  const meta=metadata(context);
  requireValue(context.actor===context.owner && context.triggeringActor===context.owner,"Only the verified owner can invoke the trusted evaluation");
  requireValue(context.trustedRef===("refs/heads/"+context.defaultBranch) && context.sameRepository===true && context.prOpen===true,"Untrusted invocation or closed/fork PR");
  requireValue(context.prBase===meta.base && context.prHead===meta.head && context.currentBase===meta.base,"Stale PR base/head");
  requireValue(context.runEvent==="workflow_dispatch" && context.runStatus==="completed" && context.runConclusion==="success"
    && context.runHead===meta.captureWorkflowSha && context.runWorkflow==="visual-approval-capture.yml"
    && context.captureActor===context.owner && context.captureRef===context.trustedRef && context.visualJobFailureOnly===false,"Comparison run provenance mismatch");
  requireValue(context.artifactRunId===meta.runId && context.artifactName==="priceview-visual-approval-record" && context.artifactExpired===false,"Untrusted comparison artifact");
  requireValue(SHA64.test(context.artifactSha256) && Array.isArray(context.modifiedPaths) && !context.modifiedPaths.some(trustedInputPath),"Candidate changed visual trust boundary");
  requireValue(context.changedFileCount===context.modifiedPaths.length,"Incomplete changed-file inventory");
  requireValue(!request.reviewDigest,"Unchanged result must not include approval");
  const rebuilt=buildUnchangedRecord(root,meta),saved=readJson(root,recordName);
  requireValue(same(rebuilt,saved),"Stored unchanged evidence was altered");
  return {schema:SCHEMA,decision:"unchanged-complete-evidence",gateDecision:"success",...meta,rawComparison:"success",
    evaluatedBy:context.actor,evaluationRunId:id(context.approvalRunId,"evaluation run"),evaluationAttempt:id(context.approvalAttempt,"evaluation attempt"),
    evaluatedAt:String(context.approvedAt),artifactId:id(context.artifactId,"artifact"),artifactSha256:context.artifactSha256,
    reviewDigest:rebuilt.reviewDigest,manifestSha256:rebuilt.manifestSha256,pairs:[],nonconfirmed:0};
}

function main() {
  const [command,root,contextPath,requestPath,outPath]=process.argv.slice(2);
  if (command==="record") {
    const input=JSON.parse(readFileSync(resolve(contextPath),"utf8"));
    try {
      const summary=readJson(root,"changed-gallery/summary.json");
      const record=summary.comparison==="success" && summary.changed===0 && summary.captureNoise===0 ? buildUnchangedRecord(root,input):buildRecord(root,input);
      writeFileSync(join(root,"review-record.json"),JSON.stringify(record,null,2)+"\n");
      console.log("Review evidence digest:",record.reviewDigest);
    } catch (error) {
      // This is evidence generation, not the raw comparison's status or an approval.
      // Explicitly record ineligibility; the independent verifier can never approve it.
      const record={schema:SCHEMA,eligible:false,reason:String(error.message).replace(/[\r\n]+/g," ").slice(0,500)};
      writeFileSync(join(root,"review-record.json"),JSON.stringify(record,null,2)+"\n");
      console.log("Review evidence ineligible:",record.reason);
    }
  } else if (command==="gate") {
    const decision=evaluateGate(root,JSON.parse(readFileSync(resolve(contextPath),"utf8")),JSON.parse(readFileSync(resolve(requestPath),"utf8")));
    writeFileSync(outPath,JSON.stringify(decision,null,2)+"\n");
    console.log("Trusted gate evaluated; no check mutation:",decision.decision,decision.reviewDigest);
  } else if (command==="verify") {
    const decision=verifyApproval(root,JSON.parse(readFileSync(resolve(contextPath),"utf8")),JSON.parse(readFileSync(resolve(requestPath),"utf8")));
    writeFileSync(outPath,JSON.stringify(decision,null,2)+"\n");
    console.log("Exact visual evidence verified; no merge or status mutation:",decision.reviewDigest);
  } else fail("Use record, verify or gate");
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) main();