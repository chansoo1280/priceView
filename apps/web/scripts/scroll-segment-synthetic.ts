import{chromium,expect}from"@playwright/test";
import sharp from"sharp";
import{scrollPlan,geometryAnchor,assertScrollGeometry}from"../visual/scroll-segment-plan.mjs";
import{trackVisualNetwork,observeVisualFrame,nextRenderBoundary}from"../visual/frame-readiness.ts";
const browser=await chromium.launch({args:["--disable-gpu","--font-render-hinting=none"]});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:568},deviceScaleFactor:1,reducedMotion:"reduce"});
 const page=await ctx.newPage();trackVisualNetwork(page);
 await page.setContent('<html><body style="margin:0;height:1500px;background:red"><header style="position:sticky;top:0;height:60px;background:black"></header><div style="position:absolute;top:1400px;height:100px;width:100%;background:lime"></div></body></html>');
 await page.evaluate(()=>scrollTo(0,100));await nextRenderBoundary(page);
 const initial=await observeVisualFrame(page),g=initial.details as {viewport:number[];document:number[]};
 const p=scrollPlan(g.viewport[0],g.viewport[1],g.document[0],g.document[1]),anchor=geometryAnchor(g);
 expect(p.offsets).toEqual([0,284,568,852,932]);
 let bottom=false;
 for(const y of p.offsets){
  await page.evaluate(y=>scrollTo({top:y,behavior:"instant" as ScrollBehavior}),y);await nextRenderBoundary(page);
  const a=await observeVisualFrame(page);assertScrollGeometry(a.details,p,y,anchor);
  const b=await page.screenshot({fullPage:false,scale:"css",animations:"disabled",caret:"hide"});
  expect((await sharp(b).metadata()).height).toBe(568);
  const c=await observeVisualFrame(page);expect(c.fingerprint).toBe(a.fingerprint);
  if(y===p.max){const px=await sharp(b).extract({left:100,top:520,width:1,height:1}).removeAlpha().raw().toBuffer();expect([...px]).toEqual([0,255,0]);bottom=true;}
 }
 expect(bottom).toBe(true);await page.evaluate(()=>scrollTo(0,100));await nextRenderBoundary(page);expect((await observeVisualFrame(page)).fingerprint).toBe(initial.fingerprint);
 console.log("Synthetic viewport coverage, true sticky header, bottom pixels, and exact initial restoration PASS");
}finally{await browser.close();}
