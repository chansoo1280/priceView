import type { Observation,FrameSample } from "./stable-frame";
export const FIXED_VARIANT_SAMPLES=3;
export const PRE_OBSERVATION_MS=750;
export const QUIET_TAIL_MS=150;
export type ReadinessSample={ordinal:number;elapsedMs:number;observation:Observation};
export type VariantSample={ordinal:number;frame:Buffer;before:Observation;after:Observation;elapsedMs:number};
/** A readiness-only barrier, then exactly three render-boundary samples. Never select by image similarity. */
export async function captureFixedVariants(options:{settle:()=>Promise<void>;observe:()=>Promise<Observation>;capture:(ms:number)=>Promise<Buffer>;wait?:(ms:number)=>Promise<void>;onReadiness?:(sample:ReadinessSample)=>void|Promise<void>;onSample?:(sample:VariantSample)=>void|Promise<void>;onFailure?:(samples:FrameSample[],reason:string)=>void|Promise<void>;now?:()=>number;timeoutMs?:number;maxReadinessProbes?:number}):Promise<VariantSample[]> {
  const now=options.now??(()=>performance.now()),start=now(),deadline=start+(options.timeoutMs??5000);
  let previous:Observation|undefined,stable:Observation|undefined,quietSince=0;
  const output:VariantSample[]=[],trace:FrameSample[]=[];
  async function bounded<T>(fn:(ms:number)=>Promise<T>):Promise<T>{
    const ms=Math.floor(deadline-now());if(ms<=0)throw Error("Variant capture deadline expired");
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{const value=await Promise.race([fn(ms),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("Variant capture deadline expired")),ms);})]);if(now()>deadline)throw Error("Variant capture deadline expired");return value;}finally{if(timer)clearTimeout(timer);}
  }
  try{
    for(let i=0;i<(options.maxReadinessProbes??20);i++){
      await bounded(options.settle);const current=await bounded(options.observe);
      const elapsedMs=Math.round(now()-start);
      await options.onReadiness?.({ordinal:i+1,elapsedMs,observation:current});
      if(!current.ready||!previous?.ready||current.fingerprint!==previous.fingerprint)quietSince=elapsedMs;
      if(current.ready&&elapsedMs>=PRE_OBSERVATION_MS&&elapsedMs-quietSince>=QUIET_TAIL_MS){stable=current;break;}
      previous=current.ready?current:undefined;
      await bounded(async remaining=>{const ms=Math.min(100,remaining);await (options.wait??(n=>new Promise<void>(r=>setTimeout(r,n))))(ms);});
    }
    if(!stable)throw Error("DOM and readiness did not settle before fixed variant sampling");
    for(let index=0;index<FIXED_VARIANT_SAMPLES;index++){
      const sample:FrameSample={elapsedMs:Math.round(now()-start)};trace.push(sample);
      await bounded(options.settle);sample.before=await bounded(options.observe);
      // Preserve any observed raw frame even when its geometry causes this state to fail.
      sample.frame=await bounded(options.capture);sample.after=await bounded(options.observe);sample.elapsedMs=Math.round(now()-start);
      const observed={ordinal:index+1,frame:sample.frame,before:sample.before,after:sample.after,elapsedMs:sample.elapsedMs};
      await options.onSample?.(observed);
      if(!sample.before.ready||!sample.after.ready||sample.before.fingerprint!==stable.fingerprint||sample.after.fingerprint!==stable.fingerprint)throw Error("Geometry or readiness drift during fixed variant sampling");
      if(now()>deadline)throw Error("Variant capture deadline expired");
      output.push(observed);
    }
    return output;
  }catch(error){await options.onFailure?.(trace,String(error));throw error;}
}