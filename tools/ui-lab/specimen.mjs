import {logotype,svg} from './logo.mjs';
export const FONTS=[['Signika','@fontsource-variable/signika','Signika Variable'],['Overpass','@fontsource-variable/overpass','Overpass Variable'],['Barlow Semi Condensed','@fontsource/barlow-semi-condensed','Barlow Semi Condensed'],['Rubik','@fontsource-variable/rubik','Rubik Variable'],['Sofia Sans Semi Condensed','@fontsource-variable/sofia-sans-semi-condensed','Sofia Sans Semi Condensed Variable'],['Jost','@fontsource-variable/jost','Jost Variable'],['Familjen Grotesk','@fontsource-variable/familjen-grotesk','Familjen Grotesk Variable'],['Afacad','@fontsource-variable/afacad','Afacad Variable'],['Asap','@fontsource-variable/asap','Asap Variable'],['Gabarito','@fontsource-variable/gabarito','Gabarito Variable']];
const links=FONTS.map(([,pkg])=>pkg.includes('variable')?`<link rel="stylesheet" href="/node_modules/${pkg}/index.css">`:[400,500,600,700].map(w=>`<link rel="stylesheet" href="/node_modules/${pkg}/${w}.css">`).join('')).join('');
const base=`<!doctype html><meta charset="utf-8">${links}<style>*{box-sizing:border-box}body{margin:0;font-size:16px}svg{display:block}
.sign{--h:56px;--tip:calc(var(--h)/2);--c:#14181b;position:relative;display:flex;align-items:center;gap:14px;height:var(--h);padding:0 calc(var(--tip) + 18px) 0 16px;color:#0e2326;filter:drop-shadow(0 3px 0 #0006)}
.sign:before{content:"";position:absolute;inset:0;z-index:0;border-radius:5px 0 0 5px;clip-path:polygon(0 0,calc(100% - var(--tip)) 0,100% 50%,calc(100% - var(--tip)) 100%,0 100%);
 --e:calc(var(--h)*.35355);background:linear-gradient(45deg,#f6f8f9 calc(100% - var(--e) - 14px),var(--c) 0 calc(100% - var(--e) - 6px),#f6f8f9 0) top/100% 50.5% no-repeat,linear-gradient(135deg,#f6f8f9 calc(100% - var(--e) - 14px),var(--c) 0 calc(100% - var(--e) - 6px),#f6f8f9 0) bottom/100% 50.5% no-repeat}
.sign>*{position:relative}.sign b{font-weight:600}.sign svg{width:22px;height:22px;fill:var(--c)}
.sign small{margin-left:auto;font-size:14px;opacity:.72}
</style>`;
const shape={black:'<path d="M12 0 24 12 12 24 0 12Z"/>',blue:'<path d="M2 2h20v20H2z"/>',green:'<circle cx="12" cy="12" r="11"/>',orange:'<rect x="0" y="5" width="24" height="14" rx="7"/>'};
const icon=k=>`<svg viewBox="0 0 24 24">${shape[k]}</svg>`;
const C={black:'#14181b',blue:'#1f63d0',green:'#1b7f45',orange:'#f0801a'};
export const signs=(big=26,small=19)=>[['black','Endless','Best 12,345 m',72,big],['blue','Daily mountain','Dec 26',50,small],['green','Zen','',50,small],['orange','Tricks course','',50,small]].map(([k,n,s,h,size])=>`<div class="sign" style="--h:${h}px;--c:${C[k]};margin-bottom:8px;font-size:${size}px">${icon(k)}<b>${n}</b>${s?`<small>${s}</small>`:''}</div>`).join('');
export function pages(){
 const twin=logotype(),just=logotype({justify:true}),tail=logotype({tail:120});
 const cell=(bg,fg,inner,label)=>`<figure style="margin:0;padding:34px;background:${bg};color:${fg};font:13px monospace">${inner}<figcaption style="margin-top:18px;opacity:.6">${label}</figcaption></figure>`;
 const logos=base+`<div style="display:grid;grid-template-columns:1fr 1fr">`+
  cell('#0c1b1e','#f6f8f9',svg(twin,{},'width="620"'),'twin, ragged')+cell('#eef2f5','#0e2326',svg(just,{},'width="620"'),'twin, justified')+
  cell('#eef2f5','#0e2326',svg(twin,{triple:true},'width="620"'),'triple, ragged')+cell('#0c1b1e','#f6f8f9',svg(just,{triple:true},'width="620"'),'triple, justified')+
  cell('#9d2b20','#f6f8f9',`<div style="display:flex;gap:40px;align-items:end">${svg(twin,{},'width="340"')}${svg(twin,{track:7,gap:12},'width="180"')}</div>`,'340 / 180 px')+
  cell('#1b5a8c','#f6f8f9',`<div style="display:flex;gap:40px;align-items:end">${svg(just,{track:10,gap:6},'width="340"')}${svg(just,{track:9.5,gap:7},'width="180"')}</div>`,'heavier tracks')+`</div>`;
 const type=base+`<div style="display:grid;grid-template-columns:repeat(5,1fr);background:#37453f">`+FONTS.map(([name,,family])=>`<section style="font-family:'${family}';padding:22px 20px 26px;color:#f6f8f9;border:1px solid #0003">
  <div style="font:12px monospace;opacity:.7;margin-bottom:12px">${name}</div>${signs()}
  <div style="display:flex;align-items:baseline;gap:6px;margin-top:16px;font-weight:600"><span style="font-size:50px;line-height:1">1,240</span><span style="font-size:22px">m</span><span style="margin-left:auto;font-size:28px">62 km/h</span></div>
  <div style="font-size:28px;font-weight:600;line-height:1.05;margin-top:6px"><div class="m" style="width:max-content">111,111</div><div class="m" style="width:max-content">000,000</div></div>
  <div style="font-size:28px;font-weight:600;line-height:1.05;font-feature-settings:'tnum'"><div class="t" style="width:max-content">111,111</div><div class="t" style="width:max-content">000,000</div></div>
  <p style="font-size:16px;line-height:1.4;margin:12px 0 0">Ride 300 m without a hit to win back a chance. Falls never end a Zen run.</p>
  <p style="font-size:14px;line-height:1.35;margin:8px 0 0;opacity:.8">Graphics quality · Back to the lodge · Kick­er, rail, grab</p></section>`).join('')+`</div>`;
 const home=(family,opts,logoOpts={})=>base+`<style>body{font-family:'${family}'}</style><div style="position:relative;width:1280px;height:800px;overflow:hidden;background:url(/tools/ui-lab/scenes/lodge-desktop.png) center/cover"><div style="position:absolute;inset:0;background:linear-gradient(90deg,#070d12e8 0,#070d12b0 22%,#070d1200 40%)"></div>
  <div style="position:absolute;left:48px;top:52px;width:350px;color:#f6f8f9"><div style="overflow:hidden;height:640px;padding:0">${svg(logotype({...opts,tail:900}),logoOpts,'width="350" style="overflow:visible"')}</div>
  <div style="position:absolute;top:196px;left:0;right:0">${signs()}</div></div></div>`;
 return [['logos',logos,1400,1180],['type',type,1700,1120],['home-signika',home('Signika Variable',{}),1280,800],['home-overpass',home('Overpass Variable',{justify:true}),1280,800]];
}
