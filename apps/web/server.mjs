import http from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
const mode=readFileSync(new URL('./src/screen-mode.txt',import.meta.url),'utf8').trim();
if(Object.keys(process.env).some(k=>/^(GH_TOKEN|GITHUB_TOKEN|ACTIONS_RUNTIME_TOKEN|GITHUB_ENV|GITHUB_OUTPUT)$/.test(k))||existsSync('/var/run/docker.sock'))process.exit(2);
http.createServer((req,res)=>{
 const p=new URL(req.url,'http://localhost');
 const changed=mode==='changed'&&p.searchParams.get('state')==='screen-001'&&p.searchParams.get('viewport')==='mobile-390';
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.end('<!doctype html><html><body style="margin:0"><main aria-label="Synthetic screen" style="width:32px;height:32px;background:'+(changed?'#111111':'#aaaaaa')+'"></main></body></html>');
}).listen(3231,'0.0.0.0');
