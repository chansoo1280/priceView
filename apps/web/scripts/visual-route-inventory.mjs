import {existsSync} from 'node:fs';import {resolve} from 'node:path';if(!existsSync(resolve(process.argv[2],'server.mjs')))throw Error('missing synthetic route');
