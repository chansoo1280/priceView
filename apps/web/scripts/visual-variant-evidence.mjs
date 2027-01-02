import{createHash}from"node:crypto";
import sharp from "sharp";
import {scrollPlan,geometryAnchor,assertScrollGeometry} from "../visual/scroll-segment-plan.mjs";
import{existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,writeFileSync}from"node:fs";
import{join,resolve}from"node:path";
import{pathToFileURL}from"node:url";
import{computeExactPixelEvidence,verifyExactPixelEvidence}from"./visual-pixel-evidence.mjs";
const SCREENS=399,SAMPLES=3,MAX_PAIRS=512,MAX_CORPUS=160*1024*1024,MAX_DIFF_BYTES=64*1024*1024,MAX_FILE=1024*1024;
const PROJECTS=["desktop-1280","mobile-320","mobile-390"],PHASES=["base","head"],STATE=/^(desktop-1280|mobile-320|mobile-390)\/[a-z0-9][a-z0-9-]{0,100}\.png$/,HASH=/^[a-f0-9]{64}$/;
const requireValue=(x,m)=>{if(!x)throw Error(m);};
const sha=x=>createHash("sha256").update(x).digest("hex"),sorted=x=>[...x].sort(),canonical=x=>Array.isArray(x)?"["+x.map(canonical).join(",")+"]":x&&typeof x==="object"?"{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}":JSON.stringify(x),same=(a,b)=>canonical(a)===canonical(b);
const readJson=p=>JSON.parse(readFileSync(p,"utf8"));
const writeJson=(p,x)=>writeFileSync(p,JSON.stringify(x,null,2)+"\n");
const validKeys=x=>{requireValue(x&&typeof x==="object"&&!Array.isArray(x),"Missing inventory");const k=Object.keys(x).sort();requireValue(k.length===SCREENS&&k.every(y=>STATE.test(y)),"Incomplete variant state inventory");return k;};
function files(dir,suffix){requireValue(existsSync(dir),"Missing variant corpus directory");return readdirSync(dir).map(file=>{requireValue(file.endsWith(suffix)&&HASH.test(file.slice(0,-suffix.length))&&lstatSync(join(dir,file)).isFile(),"Unsafe variant corpus path");return file.slice(0,-suffix.length);}).sort();}
function checkFile(path,hash,ext){const b=readFileSync(path);requireValue(b.length<=MAX_FILE&&sha(b)===hash,"Variant byte hash or size mismatch "+ext);return b;}
function readiness(o){requireValue(o&&o.ready===true&&HASH.test(o.hash)&&["interactive","complete"].includes(o.readyState)&&o.fonts==="loaded"&&o.imagesComplete===true&&o.runningAnimations===0&&o.inFlight===0,"Variant readiness invalid");}
function getInventory(root){
 const raw=readJson(join(root,"manifest.json"));const keys=validKeys(raw.expectedHashes);requireValue(same(keys,validKeys(raw.actualHashes))&&raw.expected===SCREENS&&raw.actual===SCREENS&&same(raw.missing,[])&&same(raw.extra,[]),"Incomplete legacy inventory");
 const manifest={schema:2,sampleCount:SAMPLES,states:{base:{},head:{}}};
 for(const phase of PHASES){const folder=join(root,"variant-samples",phase);requireValue(same(sorted(readdirSync(folder)),PROJECTS),"Unexpected project inventory");for(const project of PROJECTS){for(const f of readdirSync(join(folder,project)).sort()){requireValue(f.endsWith(".json")&&lstatSync(join(folder,project,f)).isFile(),"Unsafe variant sample record");const state=project+"/"+f.slice(0,-5)+".png";requireValue(STATE.test(state)&&!manifest.states[phase][state],"Duplicate or unsafe variant state");manifest.states[phase][state]=readJson(join(folder,project,f));}}}
 return manifest;
}
function validateManifest(root,manifest){
 requireValue(!existsSync(join(root,"variant-limit-exceeded")),"Variant corpus limit exceeded");
 const raw=readJson(join(root,"manifest.json"));const keys=validKeys(raw.expectedHashes);requireValue(same(keys,validKeys(raw.actualHashes))&&raw.expected===SCREENS&&raw.actual===SCREENS&&same(raw.missing,[])&&same(raw.extra,[]),"Incomplete legacy inventory");
 requireValue(manifest?.schema===2&&manifest.sampleCount===SAMPLES&&same(sorted(Object.keys(manifest.states??{})),PHASES),"Invalid fixed sample manifest");
 const pngs=new Set(),geometry=new Set(),stableGeometry=new Set(),pairs=[],counts={baseUniqueObservations:0,headUniqueObservations:0,identicalComparisons:0,cohorts:0,segments:0},geometryCache=new Map(),imageSizes=new Map();
 const geomDir=join(root,"variants","geometry");
 const geometryValue=h=>{if(!geometryCache.has(h))geometryCache.set(h,JSON.parse(checkFile(join(geomDir,h+".json"),h,"geometry").toString("utf8")));return geometryCache.get(h);};
 function validateCohort(cohort,plan,offset,anchor){
  requireValue(Array.isArray(cohort.samples)&&cohort.samples.length===SAMPLES,"Incomplete fixed sample order");
  const history=cohort.readinessHistory;requireValue(Array.isArray(history)&&history.length>=2&&history.length<=20,"Missing pre-observation history");
  let last=-1,quietSince=0,previous;
  for(let i=0;i<history.length;i++){const h=history[i];requireValue(h.ordinal===i+1&&Number.isFinite(h.elapsedMs)&&h.elapsedMs>=last&&h.elapsedMs<=5000&&HASH.test(h.hash)&&typeof h.ready==="boolean","Invalid pre-observation order");last=h.elapsedMs;geometry.add(h.hash);if(h.ready)readiness(h);if(!h.ready||!previous?.ready||h.hash!==previous.hash)quietSince=h.elapsedMs;previous=h;}
  requireValue(previous.ready&&last>=750&&last-quietSince>=150,"Incomplete pre-observation quiet tail");
  const hash=previous.hash;assertScrollGeometry(geometryValue(hash),plan,offset,anchor);
  for(let i=0;i<SAMPLES;i++){const x=cohort.samples[i];requireValue(x.ordinal===i+1&&HASH.test(x.pngSha256)&&Number.isFinite(x.elapsedMs)&&x.elapsedMs>=last&&x.elapsedMs<=5000,"Invalid fixed sample order or timing");last=x.elapsedMs;readiness(x.before);readiness(x.after);requireValue(x.before.hash===hash&&x.after.hash===hash,"Geometry drift in variant cohort");pngs.add(x.pngSha256);geometry.add(hash);stableGeometry.add(hash);const size=[plan.width,plan.height];requireValue(!imageSizes.has(x.pngSha256)||same(imageSizes.get(x.pngSha256),size),"PNG reused for differing viewport dimensions");imageSizes.set(x.pngSha256,size);}
  counts.cohorts++;
  return new Set(cohort.samples.map(x=>x.pngSha256)).size;
 }
 const getCohort=(row,offset)=>offset===row.coverage.initialOffset?row:row.segments["y-"+offset];
 for(const phase of PHASES){requireValue(same(validKeys(manifest.states[phase]),keys),"Variant inventory differs from legacy capture");for(const key of keys){const row=manifest.states[phase][key],project=key.split("/")[0],state=key.split("/")[1];requireValue(row.version===3&&row.phase===phase&&row.project===project&&row.state===state,"Incomplete scroll state identity");
  const original=row.samples?.[0]?.before?.hash;requireValue(HASH.test(original),"Missing initial geometry");const g=geometryValue(original);const plan=scrollPlan(g.viewport[0],g.viewport[1],g.document[0],g.document[1]),initialOffset=g.document[3],anchor=geometryAnchor(g);
  requireValue(Number.isSafeInteger(initialOffset)&&initialOffset>=0&&initialOffset<=plan.max&&same(row.coverage,{...plan,initialOffset,anchor}),"Invalid scroll coverage plan");
  const expected=plan.offsets.filter(y=>y!==initialOffset).map(y=>"y-"+y);requireValue(row.segments&&same(sorted(Object.keys(row.segments)),sorted(expected)),"Missing or extra scroll segment");
  counts[phase+"UniqueObservations"]+=validateCohort(row,plan,initialOffset,anchor);
  for(const y of plan.offsets){counts.segments++;if(y!==initialOffset)counts[phase+"UniqueObservations"]+=validateCohort(getCohort(row,y),plan,y,anchor);}
  readiness(row.restore);requireValue(row.restore.hash===original,"Original scroll geometry not restored");geometry.add(row.restore.hash);
  const first=row.samples[0].pngSha256;requireValue(first===(phase==="base"?raw.expectedHashes[key]:raw.actualHashes[key]),"Legacy representative is not fixed sample 1");
 }}
 const pngDir=join(root,"variants","png");requireValue(same(files(pngDir,".png"),sorted(pngs))&&same(files(geomDir,".json"),sorted(geometry)),"Missing or unexpected variant corpus entry");let bytes=0;
 for(const h of pngs){const b=checkFile(join(pngDir,h+".png"),h,"png");requireValue(b.length>=24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.readUInt32BE(16)*b.readUInt32BE(20)<=10_000_000,"Invalid or oversized variant PNG");requireValue(same([b.readUInt32BE(16),b.readUInt32BE(20)],imageSizes.get(h)),"PNG dimensions do not equal actual viewport");bytes+=b.length;}
 for(const h of geometry){const b=checkFile(join(geomDir,h+".json"),h,"json"),g=JSON.parse(b.toString("utf8"));requireValue(Array.isArray(g.viewport)&&g.viewport.length===2&&Array.isArray(g.document)&&Array.isArray(g.geometry)&&g.geometry.every(x=>typeof x.tag==="string"&&Array.isArray(x.rect)&&x.rect.length===4&&x.rect.every(Number.isFinite))&&Array.isArray(g.images)&&g.images.every(i=>typeof i.complete==="boolean"&&Number.isFinite(i.w)&&Number.isFinite(i.h)&&(!stableGeometry.has(h)||(i.complete&&i.w>0&&i.h>0))),"Invalid geometry evidence");bytes+=b.length;}
 requireValue(bytes<=MAX_CORPUS&&pngs.size+geometry.size<=3200,"Variant corpus too large");
 function add(key,segment,relation,a,b){if(a===b){counts.identicalComparisons++;return;}pairs.push({state:key,segment,relation,beforeSha256:a,afterSha256:b,diffId:sha(a+"\n"+b)});}
 function compare(key,segment,b,h){
  const a=b?sorted(new Set(b.samples.map(x=>x.pngSha256))):[],c=h?sorted(new Set(h.samples.map(x=>x.pngSha256))):[];
  for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)add(key,segment,"base-internal",a[i],a[j]);
  for(let i=0;i<c.length;i++)for(let j=i+1;j<c.length;j++)add(key,segment,"head-internal",c[i],c[j]);
  if(a.length&&c.length)for(const x of a)for(const y of c)add(key,segment,"base-to-head",x,y);
  else for(const x of [...a,...c])pairs.push({state:key,segment,relation:a.length?"head-absent":"base-absent",beforeSha256:a.length?x:null,afterSha256:c.length?x:null});
 }
 for(const key of keys){const b=manifest.states.base[key],h=manifest.states.head[key];requireValue(b.coverage.width===h.coverage.width&&b.coverage.height===h.coverage.height,"Base/head viewport mismatch");compare(key,"initial",b,h);
  if(b.coverage.documentHeight!==h.coverage.documentHeight||b.coverage.initialOffset!==h.coverage.initialOffset)pairs.push({state:key,segment:"coverage",relation:"coverage-change",beforeCoverage:b.coverage,afterCoverage:h.coverage});
  for(const y of [...new Set([...b.coverage.offsets,...h.coverage.offsets])].sort((a,b)=>a-b)){if(y===b.coverage.initialOffset&&y===h.coverage.initialOffset)continue;compare(key,"y-"+y,b.coverage.offsets.includes(y)?getCohort(b,y):null,h.coverage.offsets.includes(y)?getCohort(h,y):null);}
 }
 requireValue(pairs.length<=MAX_PAIRS,"Variant pair evidence cap exceeded; approval ineligible");
 return{pairs,counts:{...counts,states:keys.length,samples:SAMPLES*counts.cohorts,uniquePngs:pngs.size,uniqueGeometry:geometry.size,corpusBytes:bytes,differingPairs:pairs.length},pngDir,pngHashes:sorted(pngs)};
}
async function evidence(root,manifest,mode,claimed){
 const v=validateManifest(root,manifest),dir=join(root,"variant-diffs");if(mode==="generate")mkdirSync(dir,{recursive:true});
 // Validate the PNG decoder even for unique images with no differing relationship.
 for(const h of v.pngHashes){const d=await sharp(join(v.pngDir,h+".png"),{limitInputPixels:10_000_000,failOn:"warning"}).ensureAlpha().raw().toBuffer({resolveWithObject:true});requireValue(d.info.channels===4&&d.data.length===d.info.width*d.info.height*4,"Invalid decoded variant PNG");}
 const cache=new Map(),pairs=[];let diffBytes=0;
 for(const pair of v.pairs){if(!pair.diffId){pairs.push({...pair,exactPixel:{classification:pair.relation}});continue;}let proof=cache.get(pair.diffId);if(!proof){const before=join(v.pngDir,pair.beforeSha256+".png"),after=join(v.pngDir,pair.afterSha256+".png"),diff=join(dir,pair.diffId+".png");let diagnostic;
 if(mode==="generate"){const computed=await computeExactPixelEvidence(before,after);requireValue(computed.diffBuffer.length<=MAX_FILE,"Variant diff too large");writeFileSync(diff,computed.diffBuffer);diagnostic=computed.diagnostic;}else{requireValue(existsSync(diff),"Missing variant diff evidence");diagnostic=await verifyExactPixelEvidence(before,after,diff);}
 const bytes=readFileSync(diff);diffBytes+=bytes.length;requireValue(bytes.length<=MAX_FILE&&diffBytes<=MAX_DIFF_BYTES,"Variant diff corpus too large");proof={diffSha256:sha(bytes),exactPixel:diagnostic};cache.set(pair.diffId,proof);}
 pairs.push({...pair,...proof});}
 const actualDiffs=existsSync(dir)?files(dir,".png"):[];requireValue(same(actualDiffs,sorted(cache.keys())),"Unexpected or missing variant diff originals");
 const record={schema:1,counts:{...v.counts,uniqueDiffs:cache.size,diffBytes},pairs};
 if(mode==="verify")requireValue(same(record,claimed),"Variant evidence manifest differs from exhaustive independent comparison");
 return record;
}
export async function generateVariantEvidence(root){root=resolve(root);const manifest=getInventory(root);writeJson(join(root,"variant-manifest.json"),manifest);const record=await evidence(root,manifest,"generate");writeJson(join(root,"variant-evidence.json"),record);
 const rows=record.pairs.map(p=>!p.diffId?`<section><h2>${p.state} · ${p.segment} · ${p.relation}</h2><p>${JSON.stringify(p.beforeCoverage??"")} → ${JSON.stringify(p.afterCoverage??"")}</p>${p.beforeSha256?`<img src="variants/png/${p.beforeSha256}.png">`:""}${p.afterSha256?`<img src="variants/png/${p.afterSha256}.png">`:""}</section>`:`<section><h2>${p.state} · ${p.relation}</h2><p>${p.exactPixel.classification}; ${p.exactPixel.exactChangedPixels} exact pixels</p><div><figure><figcaption>Before</figcaption><img loading="lazy" src="variants/png/${p.beforeSha256}.png"></figure><figure><figcaption>After</figcaption><img loading="lazy" src="variants/png/${p.afterSha256}.png"></figure><figure><figcaption>Exact diff</figcaption><img loading="lazy" src="variant-diffs/${p.diffId}.png"></figure></div></section>`).join("");
 writeFileSync(join(root,"variant-gallery.html"),`<!doctype html><html><meta charset="utf-8"><title>All observed variant differences</title><style>body{font:16px system-ui;margin:24px}section{border-top:1px solid #aaa}section div{display:flex;gap:8px;flex-wrap:wrap}figure{flex:1;min-width:140px}img{max-width:100%;max-height:400px;object-fit:contain;object-position:top}</style><h1>All observed variant differences — explicit review required</h1><p>${record.pairs.length} differing relationships; no selection, no noise waiver.</p>${rows}</html>`);
 console.log("VARIANT_COUNTS",JSON.stringify(record.counts));return record;
}
export async function verifyVariantEvidence(root){root=resolve(root);const mp=join(root,"variant-manifest.json"),ep=join(root,"variant-evidence.json");const manifest=readJson(mp),claimed=readJson(ep);const rebuilt=await evidence(root,manifest,"verify",claimed);return{manifestSha256:sha(readFileSync(mp)),evidenceSha256:sha(readFileSync(ep)),counts:rebuilt.counts,pairs:rebuilt.pairs};}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const[command,root]=process.argv.slice(2);if(command==="generate")await generateVariantEvidence(root);else if(command==="verify")console.log(JSON.stringify(await verifyVariantEvidence(root)));else throw Error("use generate or verify");}