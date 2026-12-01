import {readFileSync,writeFileSync} from 'node:fs';
import {manifest} from '../dist/index.js';
const p=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
p.queqiao={apiVersion:1,module:'./dist/index.js',manifest};
writeFileSync(new URL('../package.json',import.meta.url),JSON.stringify(p,null,2)+'\n');
