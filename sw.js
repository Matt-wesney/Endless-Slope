// The app is local-first and contains no external runtime assets.
const CACHE='endless-slope-0.17.2';
const PATHS=['./','./index.html','./styles.css','./favicon.ico','./manifest.webmanifest',
 './assets/icons/apple-touch-icon.png','./assets/icons/maskable-512.png','./src/riding.js',
 './src/resort.js','./src/lift-art.js','./src/ridge-art.js','./src/village-art.js',
 './src/lodge-model.js','./src/lodge-renderer.js','./src/lodge-shaders.js','./src/lodge-light.js','./assets/lodge/lighting.bin',
 './assets/lodge/rough-wood.webp','./assets/lodge/wood-floor.webp','./assets/lodge/rock-boulder-dry.webp','./assets/lodge/brown-leather.webp',
 './assets/lodge/wool-boucle.webp','./assets/lodge/rock-wall-08.webp','./assets/lodge/snow-02.webp',
 './src/boot.js','./src/app.js','./src/thumb.js','./src/assets.js','./src/audio.js','./src/math.js','./src/renderer.js','./src/camera.js','./src/landscape.js','./src/shaders.js','./src/post.js','./src/world.js','./src/scenery.js','./src/alpine-wilds.js','./src/mountain-life.js','./src/sculpt.js','./src/lodge.js','./src/rider.js','./src/rider-model.js','./src/tracks.js','./src/weather.js','./src/terrain.js','./src/terrain.worker.js','./src/chunk-stream.js','./src/challenge.js','./src/park.js','./src/park-progress.js','./src/park-ui.js','./src/trail-map.js','./src/dress.js','./src/hours.js','./src/goals.js','./src/features.js','./assets/icons/icon-192.png','./assets/icons/icon-512.png',
 './assets/audio/music/basecamp.mp3','./assets/audio/music/descent-1.mp3','./assets/audio/music/descent-2.mp3','./assets/audio/music/zen.mp3','./assets/audio/music/park-1.mp3','./assets/audio/music/park-2.mp3',
 './assets/audio/sfx/summit-loop.mp3',
 './assets/audio/sfx/pines-loop.mp3',
 './assets/audio/sfx/blizzard-loop.mp3',
 './assets/audio/sfx/flakes-loop.mp3',
 './assets/audio/sfx/stove-loop.mp3',
 './assets/audio/sfx/cable-loop.mp3',
 './assets/audio/sfx/runners-loop.mp3',
 './assets/audio/sfx/boardrumble-loop.mp3',
 './assets/audio/sfx/flutter-loop.mp3',
 './assets/audio/sfx/soar-loop.mp3',
 './assets/audio/sfx/chatter-loop.mp3',
 './assets/audio/sfx/spectators-loop.mp3',
 './assets/audio/sfx/step-1.mp3',
 './assets/audio/sfx/step-2.mp3',
 './assets/audio/sfx/step-3.mp3',
 './assets/audio/sfx/step-4.mp3',
 './assets/audio/sfx/cat-1.mp3',
 './assets/audio/sfx/cocoa-1.mp3',
 './assets/audio/sfx/fire-1.mp3',
 './assets/audio/sfx/enter-1.mp3',
 './assets/audio/sfx/exit-1.mp3',
 './assets/audio/sfx/ski-1.mp3',
 './assets/audio/sfx/board-1.mp3',
 './assets/audio/sfx/unfold-1.mp3',
 './assets/audio/sfx/fold-1.mp3',
 './assets/audio/sfx/focus-1.mp3',
 './assets/audio/sfx/bell-1.mp3',
 './assets/audio/sfx/slice-1.mp3',
 './assets/audio/sfx/slice-2.mp3',
 './assets/audio/sfx/slice-3.mp3',
 './assets/audio/sfx/frost-1.mp3',
 './assets/audio/sfx/frost-2.mp3',
 './assets/audio/sfx/spray-1.mp3',
 './assets/audio/sfx/tips-1.mp3',
 './assets/audio/sfx/flex-1.mp3',
 './assets/audio/sfx/strain-1.mp3',
 './assets/audio/sfx/cloth-1.mp3',
 './assets/audio/sfx/cloth-2.mp3',
 './assets/audio/sfx/weight-1.mp3',
 './assets/audio/sfx/knock-1.mp3',
 './assets/audio/sfx/slide-1.mp3',
 './assets/audio/sfx/slip-1.mp3',
 './assets/audio/sfx/branch-1.mp3',
 './assets/audio/sfx/branch-2.mp3',
 './assets/audio/sfx/stone-1.mp3',
 './assets/audio/sfx/post-1.mp3',
 './assets/audio/sfx/dive-1.mp3',
 './assets/audio/sfx/shake-1.mp3',
 './assets/audio/sfx/pole-1.mp3',
 './assets/audio/sfx/gate-1.mp3',
 './assets/audio/sfx/cowbell-1.mp3',
 './assets/audio/sfx/raven-1.mp3',
 './assets/audio/sfx/songbird-1.mp3',
 './assets/audio/sfx/glacier-1.mp3',
 './assets/audio/sfx/wind-loop.mp3','./assets/audio/sfx/carve-loop.mp3','./assets/audio/sfx/powder-loop.mp3','./assets/audio/sfx/ice-loop.mp3','./assets/audio/sfx/rush-loop.mp3','./assets/audio/sfx/grind-loop.mp3',
 './assets/audio/sfx/jump-1.mp3','./assets/audio/sfx/jump-2.mp3','./assets/audio/sfx/jump-3.mp3','./assets/audio/sfx/land-1.mp3','./assets/audio/sfx/land-2.mp3','./assets/audio/sfx/land-3.mp3','./assets/audio/sfx/spin-1.mp3','./assets/audio/sfx/spin-2.mp3','./assets/audio/sfx/collect-1.mp3',
 './assets/audio/sfx/near-1.mp3','./assets/audio/sfx/near-2.mp3','./assets/audio/sfx/near-3.mp3','./assets/audio/sfx/brake-1.mp3','./assets/audio/sfx/brake-2.mp3','./assets/audio/sfx/stumble-1.mp3','./assets/audio/sfx/stumble-2.mp3','./assets/audio/sfx/crash-1.mp3','./assets/audio/sfx/crash-2.mp3',
 './assets/audio/sfx/recovered-1.mp3','./assets/audio/sfx/region-1.mp3','./assets/audio/sfx/click-1.mp3','./assets/audio/sfx/start-1.mp3','./assets/audio/sfx/shutter-1.mp3','./assets/audio/sfx/best-1.mp3','./assets/audio/sfx/results-1.mp3','./assets/audio/sfx/launch-1.mp3','./assets/audio/sfx/launch-2.mp3','./assets/audio/sfx/stomp-1.mp3','./assets/audio/sfx/stomp-2.mp3','./assets/audio/sfx/grab-1.mp3','./assets/audio/sfx/grab-2.mp3','./assets/audio/sfx/flip-1.mp3','./assets/audio/sfx/flip-2.mp3','./assets/audio/sfx/railon-1.mp3','./assets/audio/sfx/railon-2.mp3','./assets/audio/sfx/bail-1.mp3','./assets/audio/sfx/cheer-1.mp3','./assets/audio/sfx/cheer-2.mp3','./assets/audio/sfx/medal-1.mp3',
 './assets/ui/banner.webp','./assets/ui/beam.webp','./assets/ui/finn.webp','./assets/ui/gear-board.webp','./assets/ui/gear-ski.webp',
 './assets/ui/key.webp','./assets/ui/knob.webp','./assets/ui/lantern-out.webp','./assets/ui/lantern.webp','./assets/ui/lodge-sign.woff2',
 './assets/ui/logo.webp','./assets/ui/map.webp','./assets/ui/mira.webp','./assets/ui/national-park-license.txt','./assets/ui/national-park.woff2',
 './assets/ui/panel.webp','./assets/ui/paper.webp','./assets/ui/pegs.webp','./assets/ui/pennant.webp','./assets/ui/pin-bronze.webp',
 './assets/ui/pin-gold.webp','./assets/ui/pin-silver.webp','./assets/ui/plank-b.webp','./assets/ui/plank-dark.webp','./assets/ui/plank-log.webp',
 './assets/ui/plank.webp','./assets/ui/post-top.webp','./assets/ui/post.webp','./assets/ui/rack.webp','./assets/ui/lesson.webp','./assets/ui/lesson-tall.webp','./assets/ui/ranchers-license.txt','./assets/ui/ride-daily.webp','./assets/ui/ride-endless.webp',
 './assets/ui/ride-park.webp','./assets/ui/ride-zen.webp','./assets/ui/roof.webp','./assets/ui/rope.webp','./assets/ui/slice.webp',
 './assets/ui/small-daily.webp','./assets/ui/small-endless.webp','./assets/ui/small-park.webp','./assets/ui/small-zen.webp','./assets/ui/snow-b.webp',
 './assets/ui/snow.webp','./assets/ui/tag.webp','./assets/ui/trail-daily.webp','./assets/ui/trail-endless.webp','./assets/ui/trail-park.webp',
 './assets/ui/trail-zen.webp'];
const scope=self.registration.scope;
const index=new URL('./index.html',scope).href,root=new URL('./',scope).href;
const allowed=new Set(PATHS.map(p=>new URL(p,scope).href));
const ours=async()=>(await caches.keys()).filter(k=>k.startsWith('endless-slope-')&&k!==CACHE);
const pages=async()=>new Set((await self.clients.matchAll({type:'window',includeUncontrolled:true})).map(c=>c.id));
// A page that has only just opened may still be loading its modules, and must not get half of them from
// another release. Wait until no page is younger than a few seconds.
const SETTLE=3000;
async function settled(){
 let before=await pages();
 for(let i=0;i<10;i++){
  await new Promise(done=>setTimeout(done,SETTLE));
  const now=await pages();if([...now].every(id=>before.has(id)))return;
  before=now;
 }
}
// Install the entire revision before it can serve any file, then take over: the next refresh shows it.
// Bypass fresh HTTP-cache entries so a new shell cannot freeze older release bytes.
self.addEventListener('install',e=>{e.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(PATHS.map(path=>new Request(new URL(path,scope),{cache:'reload'})));
 if(self.registration.active)await settled();
 await self.skipWaiting();
})())});
// Up to 0.17.1 the "Update ready" button sends this and waits for a change of worker that has already happened.
self.addEventListener('message',e=>{if(e.data!=='activate')return;if(self.registration.active?.state==='activated'&&!self.registration.waiting)e.waitUntil(Promise.resolve(e.source?.navigate?.(e.source.url)).catch(()=>{}));else self.skipWaiting()});
// The release before this one stays, for a page that is still open on it. Older ones go.
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
 for(const k of (await ours()).slice(0,-1))await caches.delete(k);
 await self.clients.claim();
})())});
async function fromLastRelease(url){for(const k of await ours()){const found=await (await caches.open(k)).match(url);if(found)return found}}
// Media elements stream music with byte-range requests; answer them from the cached file.
async function partial(response,range){
 const blob=await response.blob(),size=blob.size,m=/^bytes=(\d*)-(\d*)$/.exec(range.trim());
 let start=m&&m[1]!==''?Number(m[1]):m&&m[2]!==''?Math.max(0,size-Number(m[2])):NaN,end=m&&m[1]!==''&&m[2]!==''?Math.min(Number(m[2]),size-1):size-1;
 if(!(start>=0&&start<=end))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 return new Response(blob.slice(start,end+1),{status:206,statusText:'Partial Content',headers:{'Content-Type':response.headers.get('Content-Type')||'audio/mpeg','Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
}
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 if(url.origin!==self.location.origin)return;
 const path=new URL(url.pathname,url.origin).href;
 const key=e.request.mode==='navigate'&&(path===root||path===index)?index:url.href;
 if(!url.href.startsWith(scope))return;
 // Once installed, keep the versioned app graph coherent instead of mixing
 // a freshly fetched module with an older cached dependency.
 e.respondWith((async()=>{const cached=allowed.has(key)?await (await caches.open(CACHE)).match(key):await fromLastRelease(key);const range=e.request.headers.get('range');if(cached&&range)return partial(cached,range);return cached||fetch(e.request)})());
});
