import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import {nextRenderBoundary} from "../visual/frame-readiness";
type Network = { pending:number; started:number; finished:number; failed:number };
const counters=new WeakMap<Page,Network>();
export function observeFrameNetwork(page:Page) {
  const value={pending:0,started:0,finished:0,failed:0};
  counters.set(page,value);
  page.on("request",()=>{value.pending++;value.started++;});
  page.on("requestfinished",()=>{value.pending--;value.finished++;});
  page.on("requestfailed",()=>{value.pending--;value.failed++;});
}
export function isFrameDiagnosticTarget(project:string,state:string) {
  return project==="mobile-320" && /^en-group-market-[012]$/.test(state) || project==="desktop-1280" && /^(en|ja)-intro-to-home$/.test(state);
}
async function geometry(page:Page) {
  return page.evaluate(()=>({
    fonts:document.fonts.status, ready:document.readyState,
    viewport:[innerWidth,innerHeight],document:[document.documentElement.scrollWidth,document.documentElement.scrollHeight,scrollX,scrollY],
    animations:document.getAnimations().map(a=>({state:a.playState,time:a.currentTime, target:(a.effect instanceof KeyframeEffect&&a.effect.target instanceof Element)?a.effect.target.tagName:null})),
    images:[...document.images].filter(el=>el.getClientRects().length).map(el=>({complete:el.complete,w:el.naturalWidth,h:el.naturalHeight})),
    geometry:[...document.querySelectorAll("body, main, header, section, article, button, input, select, a, svg, [role=tab], [role=tabpanel], [role=list]")].filter(el=>el.getClientRects().length).slice(0,250).map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {tag:el.tagName,role:el.getAttribute("role"),selected:el.getAttribute("aria-selected"),rect:[r.x,r.y,r.width,r.height],scroll:[el.scrollLeft,el.scrollTop,el.scrollWidth,el.scrollHeight],style:[s.transform,s.opacity,s.borderRadius,s.boxShadow,s.visibility]};})
  }));
}
/** Diagnostic-only: record every sample. Never use this frame set to approve a PR. */
export async function collectFrameEvidence(page:Page, root:string, project:string, state:string,fullPage:boolean) {
  const dest=join(root,"diagnostics",project,state);mkdirSync(dest,{recursive:true});
  const start=performance.now(),samples:unknown[]=[];let previous:Buffer|undefined,consecutiveIdentical=false;
  let stopReason="sample-limit";
  for(let i=0;i<20;i++) {
    const remaining=Math.floor(5000-(performance.now()-start));if(remaining<=0){stopReason="deadline";break;}
    await nextRenderBoundary(page);
    const before=await geometry(page), networkBefore={...counters.get(page)};
    try {
      const time=Math.floor(5000-(performance.now()-start));if(time<=0){stopReason="deadline-before-capture";break;}
      const frame=await page.screenshot({fullPage,animations:"disabled",caret:"hide",scale:"css",timeout:time});
      const file=`frame-${String(i).padStart(2,"0")}.png`;writeFileSync(join(dest,file),frame);
      const after=await geometry(page),networkAfter={...counters.get(page)};
      const identical=previous?.equals(frame)??false;consecutiveIdentical ||= identical;
      samples.push({file,elapsedMs:Math.round(performance.now()-start),identicalToPrevious:identical,before,after,networkBefore,networkAfter});previous=frame;
    } catch(error) { stopReason="screenshot-error";samples.push({error:String(error),before,networkBefore}); break; }
  }
  writeFileSync(join(dest,"samples.json"),JSON.stringify({project,state,fullPage,consecutiveIdentical,stopReason,samples},null,2)+"\n");
  console.log("FRAME_DIAGNOSTIC",project,state,"samples",samples.length,"consecutive-identical",consecutiveIdentical,"stop",stopReason);
}