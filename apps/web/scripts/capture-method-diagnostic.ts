import{chromium,expect,type Browser,type Page}from"@playwright/test";
import{mkdirSync,writeFileSync}from"node:fs";
import{join}from"node:path";
import{createHash}from"node:crypto";
import sharp from"sharp";
import{trackVisualNetwork,observeVisualFrame,nextRenderBoundary}from"../visual/frame-readiness.ts";
const methods=["playwright-full","cdp-full","viewport"] as const;
type Method=typeof methods[number];
const root=process.env.VISUAL_ARTIFACTS??"";
const sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
async function acquire(page:Page,method:Method){
 if(method!=="cdp-full")return page.screenshot({fullPage:method==="playwright-full",animations:"disabled",caret:"hide",scale:"css",timeout:5000});
 const session=await page.context().newCDPSession(page);
 try{
  const m=await session.send("Page.getLayoutMetrics"),d=m.cssContentSize;
  if(d.x!==0||d.y!==0||d.width<=0||d.height<=0||d.width*d.height>10_000_000)throw Error("Invalid document CSS bounds");
  const clip={x:0,y:0,width:Math.ceil(d.width),height:Math.ceil(d.height),scale:1};
  const result=await session.send("Page.captureScreenshot",{format:"png",clip,fromSurface:true,captureBeyondViewport:true});
  return Buffer.from(result.data,"base64");
 }finally{await session.detach();}
}
async function dimensions(png:Buffer){
 const data=await sharp(png,{limitInputPixels:10_000_000}).metadata();
 if(!data.width||!data.height)throw Error("Invalid PNG dimensions");
 return[data.width,data.height];
}
async function synthetic(browser:Browser){
 const ctx=await browser.newContext({viewport:{width:390,height:568},deviceScaleFactor:1});
 try{
  const page=await ctx.newPage();
  await page.setContent('<html><body style="margin:0;height:1400px;background:rgb(255,0,0)"><div style="position:absolute;top:1300px;height:100px;width:100%;background:rgb(0,255,0)"></div></body></html>');
  const geometry=await page.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight,scrollX,scrollY]);
  const b=await acquire(page,"cdp-full"),dim=await dimensions(b),after=await page.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight,scrollX,scrollY]);
  expect(dim).toEqual([390,1400]);expect(after).toEqual(geometry);
  const pixel=await sharp(b).extract({left:100,top:1350,width:1,height:1}).removeAlpha().raw().toBuffer();
  expect([...pixel]).toEqual([0,255,0]);console.log("Synthetic exact full document including bottom pixel PASS");
 }finally{await ctx.close();}
}
const cases=[{lang:"en",width:1280,height:844,heading:"Seoul Prices"},{lang:"ja",width:1280,height:844,heading:""},{lang:"ko",width:1280,height:844,heading:""},{lang:"ja",width:390,height:844,heading:""},{lang:"ko",width:390,height:844,heading:""}] as const;
async function main(){
 const browser=await chromium.launch({args:["--disable-gpu","--font-render-hinting=none"]});
 try{
  await synthetic(browser);if(process.argv.includes("--synthetic"))return;
  if(!root)throw Error("Explicit diagnostic artifact root required");
  const target="http://127.0.0.1:3231",results=[];
  for(const [caseIndex,c] of cases.entries())for(const method of [...methods.slice(caseIndex%3),...methods.slice(0,caseIndex%3)]){
   const ctx=await browser.newContext({viewport:{width:c.width,height:c.height},deviceScaleFactor:1,isMobile:c.width===390,hasTouch:c.width===390,locale:c.lang==="ko"?"ko-KR":c.lang==="ja"?"ja-JP":"en-US",timezoneId:"Asia/Seoul",reducedMotion:"reduce",colorScheme:"light"});
   const dir=join(root,`${c.lang}-${c.width}`,method);mkdirSync(dir,{recursive:true});
   try{
    const page=await ctx.newPage();trackVisualNetwork(page);
    const blocked:string[]=[],errors:string[]=[];page.on("pageerror",e=>errors.push(String(e)));
    await page.route("**/*",route=>{const u=new URL(route.request().url());if(u.origin===target||["data:","blob:"].includes(u.protocol))return route.continue();blocked.push(u.origin);return route.abort()});
    await page.clock.setFixedTime(new Date("2027-01-01T00:00:00Z"));
    await page.goto(target+(c.lang==="ko"?"":"/"+c.lang)+"/mapo");
    await expect(page.getByRole("combobox").first()).toHaveValue("mapo");
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.getClientRects().length&&i.getAttribute("src")).map(i=>i.decode()))});
    const start=performance.now(),pre=[];
    for(let n=0;n<20;n++){await nextRenderBoundary(page);const o=await observeVisualFrame(page);pre.push({elapsedMs:Math.round(performance.now()-start),observation:o});if(performance.now()-start>=750&&pre.length>=2)break;await new Promise(r=>setTimeout(r,100))}
    const frames=[];
    for(let n=0;n<3;n++){
     await nextRenderBoundary(page);const before=await observeVisualFrame(page);
     const png=await acquire(page,method),after=await observeVisualFrame(page),dim=await dimensions(png);
     writeFileSync(join(dir,`frame-${n+1}.png`),png);
     const document=(before.details as {document:number[]}).document;
     const expected=method==="viewport"?[c.width,c.height]:[document[0],document[1]];
     frames.push({ordinal:n+1,before,after,pngSha256:sha(png),dim,expected,coverageOk:JSON.stringify(dim)===JSON.stringify(expected),drift:before.fingerprint!==after.fingerprint});
    }
    const result={case:c,method,pre,frames,blocked,errors};writeFileSync(join(dir,"observations.json"),JSON.stringify(result,null,2));
    results.push({case:`${c.lang}-${c.width}`,method,preHashes:[...new Set(pre.map(p=>p.observation.fingerprint))].length,drifts:frames.map(f=>f.drift),coverage:frames.map(f=>f.coverageOk),dimensions:frames.map(f=>f.dim),errors,blocked});
   }finally{await ctx.close();}
  }
  writeFileSync(join(root,"summary.json"),JSON.stringify(results,null,2));console.log(JSON.stringify(results));
  if(results.some(r=>r.errors.length||r.blocked.length||r.coverage.some(x=>!x)))throw Error("Diagnostic coverage or runtime failure; evidence retained");
 }finally{await browser.close();}
}
await main();
