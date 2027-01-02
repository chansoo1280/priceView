import {test,expect} from '@playwright/test';import {mkdirSync} from 'node:fs';import {resolve} from 'node:path';
const phase=process.env.VISUAL_PHASE!,root=process.env.VISUAL_ARTIFACTS!;
for(let j=0;j<19;j++)test("Synthetic journey "+j,async({page},testInfo)=>{
 const project=testInfo.project.name;
 for(let i=0;i<7;i++){
  const id="screen-"+String(j*7+i+1).padStart(3,"0");
  await page.goto("/?state="+id+"&viewport="+project);
  const surface=page.getByRole("main",{name:"Synthetic screen"});
  await expect(surface).toBeVisible();
  const out=resolve(root,phase==="base"?"base-actual":"actual",project);mkdirSync(out,{recursive:true});
  await surface.screenshot({path:resolve(out,id+".png"),animations:"disabled",caret:"hide",scale:"css"});
  await expect.soft(surface).toHaveScreenshot(id+".png");
 }
});
