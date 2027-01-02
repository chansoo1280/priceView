import {readdirSync,readFileSync,writeFileSync} from 'node:fs';import {resolve,join} from 'node:path';import {createHash} from 'node:crypto';
const root=resolve(process.argv[2]),sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const map=dir=>Object.fromEntries(readdirSync(join(root,dir)).sort().flatMap(proj=>readdirSync(join(root,dir,proj)).sort().map(file=>[proj+'/'+file,sha(join(root,dir,proj,file))])));
const expectedHashes=map('expected'),actualHashes=map('actual'),expected=Object.keys(expectedHashes),actual=Object.keys(actualHashes);
writeFileSync(join(root,'manifest.json'),JSON.stringify({expected:expected.length,actual:actual.length,missing:expected.filter(x=>!actual.includes(x)),extra:actual.filter(x=>!expected.includes(x)),expectedHashes,actualHashes},null,2));
