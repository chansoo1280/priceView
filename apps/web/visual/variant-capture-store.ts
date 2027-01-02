import{createHash,randomUUID}from"node:crypto";
import{existsSync,mkdirSync,readFileSync,writeFileSync,readdirSync,statSync,linkSync,unlinkSync}from"node:fs";
import{join}from"node:path";
import type{Observation}from"./stable-frame";
import type{VariantSample,ReadinessSample}from"./variant-capture";
const sha=(x:Buffer|string)=>createHash("sha256").update(x).digest("hex");
const MAX_IMAGE=1024*1024,MAX_GEOMETRY=1024*1024,MAX_CORPUS=160*1024*1024;
const statePattern=/^[a-z0-9][a-z0-9-]{0,100}$/;
function putUnique(dir:string,name:string,bytes:Buffer){
  mkdirSync(dir,{recursive:true});const path=join(dir,name);
  if(existsSync(path)){if(!readFileSync(path).equals(bytes))throw Error("Variant content-address collision");return false;}
  // Atomic hardlink of completely written bytes; parallel journeys never read a partial PNG.
  const tempDir=join(dir,"..","..","variant-write-tmp");mkdirSync(tempDir,{recursive:true});const temp=join(tempDir,randomUUID());
  writeFileSync(temp,bytes,{flag:"wx"});
  try{linkSync(temp,path);return true;}catch(error){if((error as NodeJS.ErrnoException).code!=="EEXIST")throw error;if(!readFileSync(path).equals(bytes))throw Error("Variant content-address collision");return false;}finally{unlinkSync(temp);}
}
export function checkVariantBudget(root:string){if(existsSync(join(root,"variant-limit-exceeded")))throw Error("Variant corpus limit exceeded; no approval");}
function enforceCorpus(root:string){
  let total=0,files=0;
  for(const folder of["png","geometry"]){const dir=join(root,"variants",folder);if(existsSync(dir))for(const f of readdirSync(dir)){files++;total+=statSync(join(dir,f)).size;}}
  if(total>MAX_CORPUS||files>3200){writeFileSync(join(root,"variant-limit-exceeded"),`${total} bytes; ${files} files\n`);throw Error("Variant corpus limit exceeded; no approval");}
}
function geometry(o:Observation,root:string){
  const d=o.details as {viewport:unknown;document:unknown;geometry:unknown;images:unknown;readyState:string;fonts:string;animations:{state:string;pending:boolean}[];inFlight:number};
  const bytes=Buffer.from(JSON.stringify({viewport:d.viewport,document:d.document,geometry:d.geometry,images:d.images}));
  if(bytes.length>MAX_GEOMETRY)throw Error("Variant geometry exceeds bounded size");
  const hash=sha(bytes);if(hash!==o.fingerprint)throw Error("Variant geometry fingerprint mismatch");
  if(putUnique(join(root,"variants","geometry"),hash+".json",bytes))enforceCorpus(root);
  return {hash,ready:o.ready,readyState:d.readyState,fonts:d.fonts,imagesComplete:(d.images as {complete:boolean;w:number;h:number}[]).every(i=>i.complete&&i.w>0&&i.h>0),runningAnimations:d.animations.filter(a=>a.pending||a.state==="running").length,inFlight:d.inFlight};
}
export function createVariantStateRecorder(root:string,phase:string,project:string,state:string){
  if(!["base","head"].includes(phase)||!["mobile-320","mobile-390","desktop-1280"].includes(project)||!statePattern.test(state))throw Error("Invalid variant state identity");
  checkVariantBudget(root);
  const cohorts=new Map<string,{samples:unknown[];readinessHistory:unknown[]}>();
  let active='initial';const current=()=>{let item=cohorts.get(active);if(!item){item={samples:[],readinessHistory:[]};cohorts.set(active,item);}return item;};
  const record=(name:string,data:unknown)=>{const dir=join(root,name,phase,project);mkdirSync(dir,{recursive:true});writeFileSync(join(dir,state+'.json'),JSON.stringify(data)+'\n');};
  const diagnostic=()=>record('variant-readiness',{version:3,phase,project,state:state+'.png',cohorts:Object.fromEntries(cohorts)});
  return {
    begin(key:string){if(cohorts.has(key))throw Error('Repeated segment cohort');active=key;current();},
    readiness(sample:ReadinessSample){
      checkVariantBudget(root);
      current().readinessHistory.push({ordinal:sample.ordinal,elapsedMs:sample.elapsedMs,...geometry(sample.observation,root)});diagnostic();
    },
    observe(sample:VariantSample){
      checkVariantBudget(root);
      const raw=sample.frame, hash=sha(raw);
      if(raw.length>MAX_IMAGE||raw.length<24||raw.readUInt32BE(16)*raw.readUInt32BE(20)>10_000_000)throw Error("Variant PNG exceeds bounded byte or pixel size");
      if(putUnique(join(root,"variants","png"),hash+".png",raw))enforceCorpus(root);
      const before=geometry(sample.before,root),after=geometry(sample.after,root);
      current().samples.push({ordinal:sample.ordinal,pngSha256:hash,before,after,elapsedMs:sample.elapsedMs});diagnostic();
    },
    finish(coverage:unknown,restore:Observation){
      const initial=cohorts.get("initial");if(!initial)throw Error("Missing initial cohort");
      const dir=join(root,"variant-samples",phase,project);mkdirSync(dir,{recursive:true});
      writeFileSync(join(dir,state+".json"),JSON.stringify({version:3,phase,project,state:state+".png",...initial,coverage,segments:Object.fromEntries([...cohorts].filter(([key])=>key!=="initial")),restore:geometry(restore,root)})+"\n",{flag:"wx"});
    }
  };
}