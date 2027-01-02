import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
const root=process.argv[2];if(!root)throw Error("diagnostic root required");
const diagRoot=join(root,"diagnostics");
const equivalent=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function decode(p){ return sharp(p,{limitInputPixels:10_000_000}).toColourspace("srgb").ensureAlpha().raw().toBuffer({resolveWithObject:true}); }
async function difference(before,after){
  const a=await decode(before),b=await decode(after);
  if(a.info.width!==b.info.width||a.info.height!==b.info.height)return {sizeChanged:true,before:[a.info.width,a.info.height],after:[b.info.width,b.info.height]};
  let count=0,maxDelta=0,minX=Infinity,minY=Infinity,maxX=-1,maxY=-1;
  for(let i=0;i<a.data.length;i+=4){let d=0;for(let j=0;j<4;j++)d=Math.max(d,Math.abs(a.data[i+j]-b.data[i+j]));if(d){count++;maxDelta=Math.max(maxDelta,d);const x=(i/4)%a.info.width,y=Math.floor(i/4/a.info.width);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}}
  return {sizeChanged:false,changedPixels:count,maxChannelDelta:maxDelta,bbox:count?[minX,minY,maxX,maxY]:null};
}
function geom(g){return {viewport:g.viewport,document:g.document,geometry:g.geometry};}
const output=[];
for(const project of readdirSync(diagRoot))for(const state of readdirSync(join(diagRoot,project))){
  const dir=join(diagRoot,project,state),record=JSON.parse(readFileSync(join(dir,"samples.json"),"utf8")),frames=record.samples.filter(x=>x.file),pairs=[];
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i],p=await difference(join(dir,a.file),join(dir,b.file));
    pairs.push({from:a.file,to:b.file,identicalBytes:b.identicalToPrevious,...p,geometryStable:equivalent(geom(a.after),geom(b.before)),duringCaptureGeometryStable:equivalent(geom(b.before),geom(b.after)),fonts:[a.after.fonts,b.before.fonts,b.after.fonts],animations:[a.after.animations,b.before.animations,b.after.animations],network:[a.networkAfter,b.networkBefore,b.networkAfter],imagesComplete:b.after.images.every(x=>x.complete&&x.w>0)});
  }
  output.push({project,state,frameCount:frames.length,consecutiveIdentical:record.consecutiveIdentical,stopReason:record.stopReason,pairs});
}
writeFileSync(join(root,"diagnosis-summary.json"),JSON.stringify(output,null,2)+"\n");
for(const s of output){ console.log(JSON.stringify({project:s.project,state:s.state,frameCount:s.frameCount,consecutiveIdentical:s.consecutiveIdentical,stopReason:s.stopReason,distinctBytePairs:s.pairs.filter(x=>!x.identicalBytes).length,pixels:s.pairs.map(x=>x.changedPixels),maxDelta:Math.max(0,...s.pairs.map(x=>x.maxChannelDelta??0)),geometryChanges:s.pairs.filter(x=>!x.geometryStable||!x.duringCaptureGeometryStable).length,animations:s.pairs.map(x=>x.animations.map(a=>a.filter(y=>y.state==="running").length)),networkPending:s.pairs.map(x=>x.network.map(n=>n.pending))})); }