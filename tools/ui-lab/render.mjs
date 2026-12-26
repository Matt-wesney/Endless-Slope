import http from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {extname,join,resolve} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('.'),MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.json':'application/json','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.ico':'image/x-icon'};
const virtual=new Map();
const server=http.createServer(async(q,s)=>{const p=decodeURIComponent(new URL(q.url,'http://x').pathname);
 if(virtual.has(p)){s.writeHead(200,{'Content-Type':MIME['.html']});s.end(virtual.get(p));return}
 try{const data=await readFile(join(root,p));s.writeHead(200,{'Content-Type':MIME[extname(p)]||'application/octet-stream'});s.end(data)}catch{s.writeHead(404);s.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const out='artifacts/ui-lab';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try{
 const {pages}=await import('./specimen.mjs');
 await Promise.all(pages().map(async([name,html,width,height])=>{virtual.set('/'+name,html);const page=await browser.newPage({viewport:{width,height}});page.on('console',m=>console.log(name,m.text()));
  await page.goto(url+'/'+name);await page.evaluate(()=>document.fonts.ready);
  if(name==='type')console.log(JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('section')].map(s=>[s.firstElementChild.textContent,'default',...[...s.querySelectorAll('.m')].map(e=>Math.round(e.getBoundingClientRect().width)),'tnum',...[...s.querySelectorAll('.t')].map(e=>Math.round(e.getBoundingClientRect().width))].join(' ')))));
  await page.screenshot({path:join(out,name+'.png')});await page.close()}));
}finally{await browser.close();server.close()}
