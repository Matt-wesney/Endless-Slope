// Type trial: every candidate on the lodge's own wood, at the sizes the game uses.
import {readdir,readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const names=(await readdir('fonts')).filter(f=>f.endsWith('.ttf')&&f!=='display.ttf').map(f=>f.slice(0,-4)).sort();
await mkdir('artifacts/workshop',{recursive:true});
const wood='data:image/png;base64,'+(await readFile('tools/ui-lab/scenes/lodge-desktop.png')).toString('base64');
const face=async n=>'@font-face{font-family:"'+n+'";src:url(data:font/ttf;base64,'+(await readFile('fonts/'+n+'.ttf')).toString('base64')+')}';
const browser=await chromium.launch({channel:'chrome'}),page=await browser.newPage({viewport:{width:1800,height:1200}}),per=16;
for(let i=0;i<names.length;i+=per){
 const set=names.slice(i,i+per);
 await page.setContent('<style>'+(await Promise.all(set.map(face))).join('')+'body{margin:0;display:grid;grid-template-columns:1fr 1fr;background:#170200;color:#ffe9c4}section{position:relative;height:236px;padding:12px 22px;overflow:hidden;background:url('+wood+') -640px -120px;box-shadow:inset 0 0 0 1px #0006;text-shadow:0 2px 0 #1a0500}h1{margin:0;font-size:58px;font-weight:400;line-height:1.05}h2{margin:4px 0;font-size:31px;font-weight:400}p{margin:6px 0 0;font-size:18px}i{position:absolute;right:10px;top:8px;font:12px sans-serif;opacity:.8}b{font-weight:400;position:absolute;right:22px;top:36px;padding:8px 20px;font-size:27px;background:#c98d4c;color:#2a0c04;border-radius:4px;text-shadow:0 1px 0 #e9bd85}</style>'+set.map(n=>'<section style="font-family:\''+n+'\'"><i>'+n+'</i><h1>Endless Slope</h1><h2>1,284 m &nbsp; ×3.4 &nbsp; Backflip +450</h2><b>Back to the lodge</b><p>Ride 300 m without a hit to win one back. Best 4,310 m, 76 km/h.</p><p style="font-size:15px">Link turns, take flags, skim past trees and land tricks: 0123456789</p></section>').join(''));
 await page.evaluate(()=>document.fonts.ready);await page.setViewportSize({width:1800,height:Math.ceil(set.length/2)*236});await page.screenshot({path:'artifacts/workshop/type-'+(i/per+1)+'.png'});
}
await browser.close();
