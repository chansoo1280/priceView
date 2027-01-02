import sharp from "sharp";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const MAX_PIXELS = 10_000_000;
const sha = value => createHash("sha256").update(value).digest("hex");
async function decode(path) {
  const {data,info} = await sharp(path, { limitInputPixels: MAX_PIXELS, failOn: "warning" }).toColourspace("srgb").ensureAlpha().raw().toBuffer({resolveWithObject:true});
  if (info.channels !== 4 || !info.width || !info.height || data.length !== info.width * info.height * 4) throw Error("Invalid canonical RGBA image");
  return { data, width:info.width, height:info.height, hash:sha(Buffer.concat([Buffer.from(`${info.width}x${info.height}:rgba8\n`),data])) };
}
/** Exact decoded evidence. No threshold or approval is evaluated here. */
export async function computeExactPixelEvidence(before, after) {
  const a=await decode(before),b=await decode(after);
  const width=Math.max(a.width,b.width),height=Math.max(a.height,b.height);
  if (width*height>MAX_PIXELS) throw Error("Exact diff exceeds bounded image size");
  const image=Buffer.alloc(width*height*4);
  let changed=0;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const ai=(y*a.width+x)*4,bi=(y*b.width+x)*4,oi=(y*width+x)*4;
    const av=x<a.width&&y<a.height,bv=x<b.width&&y<b.height;
    const same=(!av&&!bv)||av&&bv&&a.data[ai]===b.data[bi]&&a.data[ai+1]===b.data[bi+1]&&a.data[ai+2]===b.data[bi+2]&&a.data[ai+3]===b.data[bi+3];
    if (!same) { changed++; image[oi]=255; image[oi+1]=0; image[oi+2]=0; }
    else { const grey=av?Math.round((a.data[ai]+a.data[ai+1]+a.data[ai+2])/3):255; image[oi]=image[oi+1]=image[oi+2]=Math.round(grey*.3+178); }
    image[oi+3]=255;
  }
  const diffBuffer=await sharp(image,{raw:{width,height,channels:4}}).png().toBuffer();
  return { diagnostic:{ beforePixelHash:a.hash,afterPixelHash:b.hash, beforeSize:[a.width,a.height],afterSize:[b.width,b.height],exactChangedPixels:changed,classification:changed===0?"encoding-only":"pixel-different" }, diffBuffer };
}
export async function exactPixelEvidence(before, after, diff) {
  const {diagnostic,diffBuffer}=await computeExactPixelEvidence(before,after);
  writeFileSync(diff,diffBuffer);
  return diagnostic;
}
/** Verifier recomputes from original bytes, never trusts claimed pixel counts or classification. */
export async function verifyExactPixelEvidence(before,after,diff) {
  const {diagnostic,diffBuffer}=await computeExactPixelEvidence(before,after);
  const expectedDiff=await decode(diffBuffer), suppliedDiff=await decode(diff);
  if (expectedDiff.hash!==suppliedDiff.hash) throw Error("Exact diff pixel evidence does not match original frames");
  return diagnostic;
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const rows=JSON.parse(readFileSync(0,"utf8"));
  if (!Array.isArray(rows)||rows.length>399) throw Error("Invalid pixel verification inventory");
  const output=[];
  for(const row of rows) output.push({state:row.state,...await verifyExactPixelEvidence(row.before,row.after,row.diff)});
  console.log(JSON.stringify(output));
}