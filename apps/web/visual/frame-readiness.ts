import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page, Request } from "@playwright/test";
import type { Observation,FrameSample } from "./stable-frame";
const pending=new WeakMap<Page,Set<Request>>();
export function trackVisualNetwork(page:Page) {
  const set=new Set<Request>();pending.set(page,set);
  page.on("request",request=>set.add(request));
  page.on("requestfinished",request=>set.delete(request));
  page.on("requestfailed",request=>set.delete(request));
}
export async function nextRenderBoundary(page:Page):Promise<void> {
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
}
export async function observeVisualFrame(page:Page):Promise<Observation> {
  const data=await page.evaluate(()=>({
    readyState:document.readyState,fonts:document.fonts.status,
    viewport:[innerWidth,innerHeight],document:[document.documentElement.scrollWidth,document.documentElement.scrollHeight,scrollX,scrollY],
    animations:document.getAnimations().map(a=>({state:a.playState,pending:a.pending,target:(a.effect instanceof KeyframeEffect&&a.effect.target instanceof Element)?a.effect.target.tagName:null})),
    images:[...document.images].filter(el=>el.getClientRects().length&&el.getAttribute("src")).map(el=>({complete:el.complete,w:el.naturalWidth,h:el.naturalHeight})),
    geometry:[...document.querySelectorAll("*")].filter(el=>el.getClientRects().length).map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {tag:el.tagName,role:el.getAttribute("role"),selected:el.getAttribute("aria-selected"),expanded:el.getAttribute("aria-expanded"),rect:[r.x,r.y,r.width,r.height],scroll:[el.scrollLeft,el.scrollTop,el.scrollWidth,el.scrollHeight],style:[s.transform,s.opacity,s.visibility]};})
  }));
  const inFlight=pending.get(page)?.size;
  if(inFlight===undefined)throw Error("Visual network observation must be installed before navigation");
  const ready=data.readyState!=="loading"&&data.fonts==="loaded"&&data.images.every(i=>i.complete&&i.w>0&&i.h>0)&&data.animations.every(a=>!a.pending&&a.state!=="running")&&inFlight===0;
  // Exact geometry including every rendered DOM element; never accept equal pixels from differing DOM geometry.
  const fingerprint=createHash("sha256").update(JSON.stringify({viewport:data.viewport,document:data.document,geometry:data.geometry,images:data.images})).digest("hex");
  return {ready,fingerprint,details:{...data,inFlight}};
}
export function preserveStabilityFailure(root:string,project:string,state:string,samples:FrameSample[],reason:string) {
  const dest=join(root,"stability-failures",project,state);mkdirSync(dest,{recursive:true});
  const records=samples.map(({frame,...data},index)=>{
    const file=frame?`frame-${String(index).padStart(2,"0")}.png`:null;
    if(frame&&file)writeFileSync(join(dest,file),frame);
    return {...data,file};
  });
  writeFileSync(join(dest,"samples.json"),JSON.stringify({project,state,reason,samples:records},null,2)+"\n");
}