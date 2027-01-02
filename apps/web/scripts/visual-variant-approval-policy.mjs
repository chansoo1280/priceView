import{readFileSync,writeFileSync}from"node:fs";
import{join,resolve}from"node:path";
import{pathToFileURL}from"node:url";
import{buildRecord,buildUnchangedRecord,evaluateGate,digest,canonical}from"./visual-approval-policy.mjs";
import{verifyVariantEvidence}from"./visual-variant-evidence.mjs";
const requireValue=(c,m)=>{if(!c)throw Error(m);};
const read=(root,f)=>JSON.parse(readFileSync(join(root,f),"utf8")),write=(root,f,x)=>writeFileSync(join(root,f),JSON.stringify(x,null,2)+"\n"),same=(a,b)=>canonical(a)===canonical(b),HASH=/^[a-f0-9]{64}$/;
export async function buildVariantReview(root,input){
 const summary=read(root,"changed-gallery/summary.json");
 const legacy=summary.comparison==="success"&&summary.changed===0&&summary.captureNoise===0?buildUnchangedRecord(root,input):buildRecord(root,input);
 const environment=readFileSync(join(root,"environment.txt"),"utf8");requireValue(environment.includes("variant-capture-v6-scroll-fixed-3\n"),"Missing fixed variant capture provenance");
 const variants=await verifyVariantEvidence(root);
 const {reviewDigest:legacyReviewDigest,...rest}=legacy;
 const record={...rest,schema:3,legacyReviewDigest,variantManifestSha256:variants.manifestSha256,variantEvidenceSha256:variants.evidenceSha256,variantCounts:variants.counts,variantPairs:variants.pairs,approvalRequired:legacy.pairs.length>0||variants.pairs.length>0};
 return{legacy,record:{...record,reviewDigest:digest(record)}};
}
export async function evaluateVariantGate(root,context,request={}){
 const {legacy,record}=await buildVariantReview(root,context);
 requireValue(same(record,read(root,"review-record.json")),"Full variant approval record altered");
 requireValue(same(legacy,read(root,"legacy-review-record.json")),"Legacy representative approval record altered");
 if(record.approvalRequired)requireValue(HASH.test(request.reviewDigest)&&request.reviewDigest===record.reviewDigest,"Exact owner digest required for every observed variant difference");
 else requireValue(!request.reviewDigest,"Unchanged result must not include approval");
 // Only after checking full observed-variant digest, reuse existing protected origin/owner/current refs checks.
 const old=evaluateGate(root,context,legacy.pairs.length?{reviewDigest:legacy.reviewDigest}:{},"legacy-review-record.json");
 requireValue(old.gateDecision==="success"&&old.rawComparison===record.rawComparison,"Legacy raw comparison provenance differs");
 return{...old,schema:3,decision:record.approvalRequired?"approved-all-observed-variants":"unchanged-complete-variant-evidence",approvedBy:record.approvalRequired?context.actor:undefined,approvalRunId:record.approvalRequired?context.approvalRunId:undefined,approvalAttempt:record.approvalRequired?context.approvalAttempt:undefined,approvedAt:record.approvalRequired?context.approvedAt:undefined,reviewDigest:record.reviewDigest,legacyReviewDigest:legacy.reviewDigest,variantManifestSha256:record.variantManifestSha256,variantEvidenceSha256:record.variantEvidenceSha256,variantCounts:record.variantCounts,variantPairs:record.variantPairs,approvalRequired:record.approvalRequired,gateDecision:"success"};
}
async function main(){const[command,rootPath,contextPath,requestPath,outPath]=process.argv.slice(2),root=resolve(rootPath),context=JSON.parse(readFileSync(contextPath,"utf8"));
 if(command==="record")try{const{legacy,record}=await buildVariantReview(root,context);write(root,"legacy-review-record.json",legacy);write(root,"review-record.json",record);console.log("Observed variant review digest:",record.reviewDigest,"pairs",record.variantPairs.length);}catch(e){write(root,"review-record.json",{schema:3,eligible:false,reason:String(e.message).replace(/[\r\n]+/g," ").slice(0,500)});console.log("Variant review ineligible:",e.message);}
 else if(command==="gate"){const decision=await evaluateVariantGate(root,context,JSON.parse(readFileSync(requestPath,"utf8")));writeFileSync(outPath,JSON.stringify(decision,null,2)+"\n");console.log("Observed variant gate evaluated; no merge/status mutation",decision.decision,decision.reviewDigest);}else throw Error("use record or gate");}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();