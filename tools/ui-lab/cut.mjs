// Temporary: the phone and recovery half of tests/browser-smoke.mjs on its own.
import {readFile,writeFile} from 'node:fs/promises';
const t=await readFile('tests/browser-smoke.mjs','utf8'),a=t.indexOf(' const desktop=await browser.newContext('),b=t.indexOf(' const mobile=await browser.newContext(');
if(a<0||b<a)throw Error('The suite has changed shape');
const helper=t.match(/^ const chosen=.*$/m)[0];
await writeFile('tests/phone-only.mjs',t.slice(0,a)+helper+'\n'+t.slice(b));
