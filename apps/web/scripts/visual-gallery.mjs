import {readdirSync,readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs';import {resolve,join,basename} from 'node:path';
const root=resolve(process.argv[2]),report=JSON.parse(readFileSync(join(root,'head-report.json'),'utf8')),manifest=JSON.parse(readFileSync(join(root,'manifest.json'),'utf8')),changed=new Set();
const allFiles=p=>readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?allFiles(join(p,e.name)):[join(p,e.name)]);
const files=allFiles(join(root,'head-test-results'));
const visit=s=>{for(const sp of s.specs??[])for(const t of sp.tests??[])for(const r of t.results??[])for(const er of r.errors??[]){
 const msg=String(er.message).replace(/\x1b\[[0-9;]*m/g,'');const snap=msg.match(/Snapshot: ([a-z0-9-]+\.png)/);if(!snap)continue;
 const state=t.projectName+'/'+snap[1];changed.add(state);const folder=join(root,'changed-gallery',state.slice(0,-4));mkdirSync(folder,{recursive:true});
 const prefix=snap[1].slice(0,-4);for(const kind of ['expected','actual','diff']){
  const matches=files.filter(x=>basename(x)===prefix+'-'+kind+'.png'&&x.includes(t.projectName));if(matches.length!==1)throw Error('expected one evidence PNG '+state+' '+kind);
  copyFileSync(matches[0],join(folder,kind==='expected'?'before.png':kind==='actual'?'after.png':'diff.png'));
 }
}for(const child of s.suites??[])visit(child);};report.suites.forEach(visit);
const states=[...changed].sort(),noise=Object.keys(manifest.expectedHashes).filter(x=>manifest.expectedHashes[x]!==manifest.actualHashes[x]&&!changed.has(x));
mkdirSync(join(root,'changed-gallery'),{recursive:true});writeFileSync(join(root,'changed-gallery','summary.json'),JSON.stringify({base:process.env.VISUAL_BASE_SHA,head:process.env.VISUAL_HEAD_SHA,comparison:process.env.VISUAL_COMPARE_OUTCOME,complete:manifest.expected===399&&manifest.actual===399&&manifest.missing.length===0&&manifest.extra.length===0,compared:manifest.actual,changed:states.length,changedStates:states,captureNoise:noise.length,captureNoiseStates:noise},null,2));
