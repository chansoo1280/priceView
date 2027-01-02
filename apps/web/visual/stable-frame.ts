export type Observation = { ready:boolean; fingerprint:string; details?:unknown };
export type FrameSample = { elapsedMs:number; before?:Observation; after?:Observation; frame?:Buffer; error?:string };
class CaptureDeadline extends Error {}
/** Every pair must span real render boundaries and agree in pixels AND rendered geometry. */
export async function stableFrame(capture: (remainingMs: number) => Promise<Buffer>, options: {
  timeoutMs?:number; now?:()=>number; maxSamples?:number;
  settle?:(remainingMs:number)=>Promise<void>; observe?:()=>Promise<Observation>;
  onFailure?:(samples:FrameSample[],reason:string)=>void|Promise<void>;
} = {}): Promise<Buffer> {
  const now=options.now??(()=>performance.now());
  const start=now(),deadline=start+(options.timeoutMs??5000),maxSamples=options.maxSamples??20;
  const defaultObservation:Observation={ready:true,fingerprint:""};
  const observe=options.observe??(async()=>defaultObservation);
  const samples:FrameSample[]=[];
  let previous:{frame:Buffer;fingerprint:string}|undefined;
  const bounded=async<T>(operation:(remaining:number)=>Promise<T>):Promise<T>=>{
    const remaining=Math.floor(deadline-now());
    if(remaining<=0)throw new CaptureDeadline("Visual capture deadline expired");
    let timer:ReturnType<typeof setTimeout>|undefined;
    try {
      const result=await Promise.race([operation(remaining),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new CaptureDeadline("Visual capture deadline expired")),remaining);})]);
      if(now()>deadline)throw new CaptureDeadline("Visual capture deadline expired");
      return result;
    } finally {if(timer!==undefined)clearTimeout(timer);}
  };
  try {
    for(let i=0;i<maxSamples;i++){
      const sample:FrameSample={elapsedMs:Math.round(now()-start)};samples.push(sample);
      try {
        if(options.settle)await bounded(options.settle);
        sample.before=await bounded(observe);
        sample.frame=await bounded(capture);
        sample.after=await bounded(observe);
        sample.elapsedMs=Math.round(now()-start);
      } catch(error){sample.error=String(error);throw error;}
      const stable=sample.before.ready&&sample.after.ready&&sample.before.fingerprint===sample.after.fingerprint;
      if(stable&&previous?.fingerprint===sample.after.fingerprint&&previous.frame.equals(sample.frame))return sample.frame;
      previous=stable?{frame:sample.frame,fingerprint:sample.after.fingerprint}:undefined;
    }
    throw new CaptureDeadline("Visual capture sample limit exhausted");
  } catch(error){
    const reason=error instanceof CaptureDeadline?"Visual capture did not reach two consecutive identical frames within the bounded timeout":String(error);
    await options.onFailure?.(samples,reason);
    if(error instanceof CaptureDeadline)throw new Error(reason);
    throw error;
  }
}