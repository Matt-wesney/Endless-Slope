import {PARK,KICKERS,RAIL,CHAIN_WINDOW,parkFeatures,parkItems,parkChapter,featureName,grabName,landingGrade,local,featureLift,kickerSlope,trickPoints,trickName} from './park.js';
import {WILD_TYPES,wildSupport} from './alpine-wilds.js';
import {mountainLifeItems} from './mountain-life.js';
import {laneItems} from './features.js';
export const CHUNK=48, HALF=96, STEP=1/120;
export const MAX_LIVES=3, RECOVERY_SECONDS=2.6, RECOVERY_DISTANCE=300;

export function clamp(x,a,b){return Math.min(b,Math.max(a,x))}

export function mix(a,b,t){return a+(b-a)*t}

export function hash(x,z,s=1){let n=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^Math.imul(s|0,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296}

export const REGIONS=['Whispering Pines','Alpine Meadows','Glacial Basin','Granite Pass','The Outskirts'];
export function route(z,seed=1){let p=seed%999*.017;return Math.sin(z*.014+p)*13+Math.sin(z*.029+p*.7)*5+Math.sin(z*.0062-p)*4}
export function smooth(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export function noise(x,z,seed=1){const ix=Math.floor(x),iz=Math.floor(z),u=smooth(0,1,x-ix),v=smooth(0,1,z-iz);return mix(mix(hash(ix,iz,seed),hash(ix+1,iz,seed),u),mix(hash(ix,iz+1,seed),hash(ix+1,iz+1,seed),u),v)}
export function biome(z){return Math.floor(Math.max(z,0)/650)%REGIONS.length}
export function biomeBlend(z){const f=Math.max(z,0)/650,i=Math.floor(f),t=smooth(.77,1,f-i);return {a:i%REGIONS.length,b:(i+1)%REGIONS.length,t}}
function regional(z,values){const {a,b,t}=biomeBlend(z);return mix(values[a],values[b],t)}
export function corridor(z,seed=1){
 // Forest trails open naturally into broad meadows and the glacial basin.
 // The blend is continuous, including the transition back to the pine forest.
 return (9.3+2.7*noise(z*.035,seed%29,seed+91)+1.8*Math.sin(z*.047+seed%11))*regional(z,[1,1.85,1.55,.98,1.20]);
}
export function alpineLake(z,seed=1){
 // One small alpine lake in each glacial basin. Absolute world coordinates
 // keep the shoreline identical in neighboring chunks and worker fallbacks.
 const cycle=Math.floor(Math.max(z,0)/(650*REGIONS.length));
 const cz=cycle*650*REGIONS.length+1545+hash(cycle,7,seed+311)*130;
 const side=hash(cycle,11,seed+311)>.5?1:-1;
 return {x:route(cz,seed)+side*(43+hash(cycle,13,seed+311)*4),z:cz,rx:19+hash(cycle,17,seed+311)*4,rz:42+hash(cycle,19,seed+311)*8};
}
function lakeShore(x,z,seed,lake){
 return Math.hypot((x-lake.x)/lake.rx,(z-lake.z)/lake.rz)+(noise(x*.045,z*.032,seed+317)-.5)*.08;
}
export function lakeAt(x,z,seed=1){
 const lake=alpineLake(z,seed);
 if(Math.abs(z-lake.z)>lake.rz*1.08||Math.abs(x-lake.x)>lake.rx*1.08)return 0;
 const shore=lakeShore(x,z,seed,lake);if(shore>=1)return 0;
 const delta=lakeLevel(lake,seed)-naturalHeight(x,z,seed),apron=Math.max(16,Math.abs(delta)*4);
 // Visible ice ends on the level shelf, before the much wider snow apron
 // begins. The trail-side blend is fully level before any ice can appear.
 return (1-smooth(.66,1.0,shore))*smooth(apron,apron+4,Math.abs(x-route(z,seed))-12);
}
function naturalHeight(x,z,seed=1,d=x-route(z,seed)){
 const p=seed%91*.1,edge=smooth(9,34,Math.abs(d));
 const slope=-z*.164+Math.sin(z*.039+p)*1.32+Math.sin(x*.098+z*.032+p)*.69+Math.cos(x*.047-z*.039)*.64;
 const ridge=regional(z,[1.7,1.0,2.5,4.1,1.4])*(noise(x*.046,z*.044,seed+81)-.38);
 const bank=Math.min(5,d*d*.0011)+edge*(ridge+Math.sin(x*.15-z*.087)*.64);
 const drift=.15*Math.sin(x*.26+z*.31+Math.sin(z*.022)*2)+.06*Math.sin(x*.64-z*.38);
 const creek=(1-smooth(1.0,3.8,creekDistance(x,z,seed)))*.65;
 // Broad shoulders make a real valley, with the largest rock ribs in Granite
 // Pass. Their envelope is zero near the trail, preserving its gentle grades.
 const shoulder=smooth(14,66,Math.abs(d));
 const relief=regional(z,[8,3.2,11,25,6]);
 const ribs=.62+noise(x*.021,z*.015,seed+223)*.62+.19*Math.sin(z*.026+x*.031+p);
 const side=1+Math.sign(d)*.13*Math.sin(z*.009+p);
 return slope+bank+drift-creek+shoulder*relief*ribs*side;
}
// Wind-built banks are elongated, asymmetric, and broken into separate lobes
// by two independently seeded longitudinal fields. Their shape belongs to the
// shared heightfield, so the rider, props, normals, shadows and LODs agree.
function windRib(offset,windward,leeward){
 const t=offset<0?-offset/windward:offset/leeward;
 return t>=1?0:(1-t*t)**2;
}
// Only the longitudinal coordinate varies within each bank. Sampling two
// hashes rather than a 2D noise cell keeps the hot height query inexpensive.
function windNoise(side,z,seed){
 const i=Math.floor(z),f=z-i;
 return mix(hash(side,i,seed),hash(side,i+1,seed),f*f*(3-2*f));
}
function snowRelief(x,z,seed,d,lake){
 const distance=Math.abs(d),edge=Math.abs(x);
 // Preserve the established riding line and fade to the original mountain
 // before the coarse outer terrain. The existing lake apron is untouchable.
 if(distance<=19||edge>=HALF)return 0;
 const lakeDistance=Math.max(Math.abs(x-lake.x)/lake.rx,Math.abs(z-lake.z)/lake.rz);
 if(lakeDistance<=2.45)return 0;
 // The creek has an independently authored channel and needs a clear bank.
 const creek=d>0&&distance<43?smooth(4,14,creekDistance(x,z,seed)):1;
 if(creek===0)return 0;
 const side=d<0?-1:1;
 const flow=windNoise(side*13,z*.009,seed+401),gather=windNoise(side*23,z*.014,seed+409);
 const outerFlow=windNoise(side*37,z*.008,seed+419),outerGather=windNoise(side*47,z*.012,seed+431);
 const crest=35+(flow-.5)*20,outerCrest=61+(outerFlow-.5)*24;
 // Some lobes disappear completely, leaving quiet stretches between banks.
 const innerAmp=2.8*smooth(.24,.78,gather),outerAmp=3.6*smooth(.20,.80,outerGather);
 const inner=innerAmp*windRib(distance-crest,21,15);
 const outer=outerAmp*windRib(distance-outerCrest,25,18);
 const lee=.20*innerAmp*windRib(distance-crest-17,12,16)
  +.22*outerAmp*windRib(distance-outerCrest-20,14,18);
 // Smooth union prevents neighbouring crests from stacking into a wall.
 const bank=inner+outer-inner*outer/4.2;
 const region=regional(z,[.90,1.10,.95,.70,.90]);
 return (bank-lee)*region*smooth(19,39,distance)*(1-smooth(72,HALF,edge))*smooth(2.45,3.2,lakeDistance)*creek;
}
// Signed deposition, in metres, is shared by the geometry and snow colour.
// Material classification, lake level, and obstacle placement remain intact.
export function snowLandform(x,z,seed=1){
 const d=x-route(z,seed);
 if(Math.abs(d)<=19||Math.abs(x)>=HALF)return 0;
 return snowRelief(x,z,seed,d,alpineLake(z,seed));
}
// Bedrock belongs to the mountain, not to the trail. Broad, oblique joint
// systems produce interlocking buttresses and snow-filled gullies. Keep the
// wavelength large enough to survive the coarser scenery grid.
function graniteRelief(x,z,seed,d,lake){
 const distance=Math.abs(d),edge=Math.abs(x);
 if(distance<=27||edge>=HALF)return 0;
 const lakeX=smooth(2.45,3.7,Math.abs(x-lake.x)/lake.rx),lakeZ=smooth(2.45,3.7,Math.abs(z-lake.z)/lake.rz);
 const lakeMask=lakeX+lakeZ-lakeX*lakeZ;
 if(lakeMask===0)return 0;
 const region=regional(z,[.30,.13,.38,1,.25]),side=d<0?-1:1;
 const creek=d>0?smooth(4,18,creekDistance(x,z,seed)):1;
 if(creek===0)return 0;
 // The two shoulders have related strike but independent fault offsets.
 const bend=windNoise(side*67,z*.0038,seed+701),strength=windNoise(side*71,z*.0050,seed+709);
 const phase=(edge*.0105+z*.0055*side+(bend-.5)*.32+hash(side,83,seed+719))*Math.PI*2;
 // A broad buttress followed by a shallower trough, rather than a sawtooth.
 const profile=.72*Math.cos(phase)+.14*Math.cos(2*phase+.50)+.20;
 const amplitude=2.8+1.9*smooth(.18,.85,strength);
 const envelope=smooth(27,55,distance)*(1-smooth(68,HALF,edge))*lakeMask*creek;
 return profile*amplitude*region*envelope;
}
export function graniteLandform(x,z,seed=1){
 const d=x-route(z,seed);
 if(Math.abs(d)<=27||Math.abs(x)>=HALF)return 0;
 return graniteRelief(x,z,seed,d,alpineLake(z,seed));
}
function lakeLevel(lake,seed){return naturalHeight(lake.x,lake.z,seed)-1.0}
export function height(x,z,seed=1){
 const d=x-route(z,seed),base=naturalHeight(x,z,seed,d);
 const center=alpineLake(z,seed);
 if(Math.abs(z-center.z)>center.rz*2.45||Math.abs(x-center.x)>center.rx*2.45)return base+snowRelief(x,z,seed,d,center)+graniteRelief(x,z,seed,d,center);
 // The basin recovers across a broad snowy apron, separately from its ice
 // shoreline. This avoids flattening a tall shoulder within a narrow blue
 // material fade, which would create a quarry-like wall around the lake.
 const water=lakeLevel(center,seed),apron=Math.max(16,Math.abs(water-base)*4);
 // A larger elevation difference gets more lateral transition space. The
 // ice mask uses the same limit and only paints the fully level part.
 const basin=(1-smooth(1.06,2.4,lakeShore(x,z,seed,center)))*smooth(0,apron,Math.abs(x-route(z,seed))-12);
 return mix(base,water,basin);
}
export function creekDistance(x,z,seed){const center=route(z,seed)+17.3+5.2*Math.sin(z*.024+seed%39)+2.7*Math.sin(z*.063+seed%7);return Math.abs(x-center)}
export function surfaceWeights(x,z,seed){const d=x-route(z,seed),p=noise(x*.067,z*.046,seed+131),q=noise(x*.15,z*.097,seed+57);const threshold=regional(z,[.84,.90,.80,.83,.86]);
 const creek=(1-smooth(1.1,2.6,creekDistance(x,z,seed)))*regional(z,[.94,.48,1.0,.65,.84])*(.80+.20*Math.sin(z*.055+seed%8));
 const ice=Math.max(smooth(threshold-.06,threshold+.07,p*.82+q*.18),creek,lakeAt(x,z,seed));
 const meadow=regional(z,[0,.68,.08,.06,.13])*smooth(3,12,Math.abs(d))*(.80+.20*q);
 const powder=Math.max((1-smooth(.26,.48,p))*(.60+.40*smooth(5,11,Math.abs(d))),meadow)*(1-ice);
 return {ice,powder};
}
export function surface(x,z,seed){const m=surfaceWeights(x,z,seed);return m.ice>.55?'ice':m.powder>.48?'powder':'packed'}
// The 2m mesh uses a diagonal from the lower-left to the upper-right
// of each cell. For small scenic models, use its interpolated surface
// instead of the analytic height; tiny feet must not hover on the grid.
export function scenicGround(x,z,seed){
 const gx=Math.floor(x/2)*2,gz=Math.floor(z/2)*2,u=(x-gx)/2,v=(z-gz)/2;
 const a=height(gx,gz,seed),c=height(gx+2,gz+2,seed);
 return v>=u?a*(1-v)+height(gx,gz+2,seed)*(v-u)+c*u:a*(1-u)+height(gx+2,gz,seed)*(u-v)+c*v;
}
export function generateChunk(index,seed){
 const z0=index*CHUNK,items=[];let serial=0;
 const put=(type,x,z,scale,variant=0,rotation=null)=>{const radius=(type==='tree'?.68:type==='rock'?.79:type==='cabin'?3.0:type==='log'?2.16:type==='stump'?.43:(WILD_TYPES[type]?.radius||0))*scale;
  if(lakeAt(x,z,seed)>.08)return false;
  if(radius&&Math.abs(x-route(z,seed))-radius<=8.05)return false;
  // A visible starter glade gives a new rider time to learn the controls. It is
  // real cleared terrain: leaving it still uses the ordinary collision rules.
  if(radius&&z>=-8&&z<85&&Math.abs(x-route(0,seed))-radius<=5.2)return false;
  items.push({id:index+':'+serial++,type,x,z,y:height(x,z,seed),scale,variant,rot:rotation??hash(Math.floor(x*100),Math.floor(z*100),seed)*Math.PI*2,radius});return true};
 for(let iz=0;iz<12;iz++)for(let ix=0;ix<48;ix++){
  const a=ix+index*57,b=iz+index*17,x=-HALF+ix*4+hash(a,b,seed)*3.8,z=z0+iz*4+hash(a,b,seed+7)*3.8;
  const dist=Math.abs(x-route(z,seed)),r=hash(a,b,seed+17),width=Math.max(9.6,corridor(z,seed));
  const cluster=.24+.89*noise(x*.055,z*.065,seed+41),gap=noise(x*.021,z*.024,seed+23);
  const density=regional(z,[.79,.19,.29,.31,.56]);
  if(creekDistance(x,z,seed)<2.0&&dist>10)continue;
  if(lakeAt(x,z,seed)>.08)continue;
  if(dist<width){
   if(dist>Math.max(9.2,width*.87)&&r<.16&&gap>.45)put('tree',x,z,.48+hash(a,b,seed+27)*.35,ix%6);
   else if(dist>5.8&&r>.85)put('tuft',x,z,.48+hash(a,b,seed+34)*.72,ix%3);continue;
  }
  if(r<density*cluster){const scale=(.58+Math.pow(hash(a,b,seed+27),1.8)*1.26)*regional(z,[1.04,.86,.86,.74,1.02]);put('tree',x,z,scale,Math.floor(hash(a,b,seed+31)*6))}
  else if(r>.925){const scale=.42+hash(a,b,seed+21)*1.38;put('rock',x,z,scale,ix%4)}
  else if(r>.89&&gap>.42)put('stump',x,z,.70+hash(a,b,seed+21)*.45,ix%2);
  else if(r>.85&&gap>.51)put('log',x,z,.59+hash(a,b,seed+29)*.36,ix%2);
  else if(r>.70)put('tuft',x,z,.43+hash(a,b,seed+38)*.83,ix%3);
 }
 // Scenic clearings: the starting chunk always has a refuge, later ones follow the seed.
 const refuge=index===0||index%7===3||(biome(z0)===4&&index%3===1);
 if(refuge){
  const z=z0+22,x=route(z,seed)+(index===0?-1:index%2?-1:1)*(17.5+hash(index,seed,9)*3.5);
  for(let i=items.length-1;i>=0;i--)if(Math.hypot(items[i].x-x,items[i].z-z)<7.5)items.splice(i,1);
  const rotation=.20+(index%2)*.35;
  const cabinPlaced=put('cabin',x,z,1.05,0,rotation);
  // The refuge door faces local +Z. Its lantern shares the cabin rotation.
  if(cabinPlaced)put('lantern',x+Math.cos(rotation)*1.0+Math.sin(rotation)*2.8,z-Math.sin(rotation)*1.0+Math.cos(rotation)*2.8,1,0,rotation);
  // A stepping-stone path runs from the door toward the trail, with a lantern
  // every few stones. None of it can be collided with.
  if(cabinPlaced){
   const door=[x+Math.sin(rotation)*3.3,z+Math.cos(rotation)*3.3],side=Math.sign(x-route(z,seed))||1;
   for(let k=0;k<10;k++){
    const t=k/9,pz=door[1]+1.2+t*5.5,edge=route(pz,seed)+side*10.4,px=door[0]+(edge-door[0])*t*t+Math.sin(k*1.7+index)*.22;
    put('paver',px,pz,.92+hash(index,k,seed+71)*.3,k%3,hash(index,k,seed+72)*6.283);
    if(k%3===1)put('lantern',px+(k%2?1.15:-1.15)*(k%6===1?1:-1),pz+.2,.80,0,.08);
   }
  }
  // Somebody always builds a snowman out front. It is only there to be liked.
  if(cabinPlaced)put('snowman',x+Math.cos(rotation)*3.1+Math.sin(rotation)*3.7,z-Math.sin(rotation)*3.1+Math.cos(rotation)*3.7,.92+hash(index,seed,19)*.26,0,rotation-.35);
  put('log',x-4,z+3,.72,1,1.45);put('stump',x-4.5,z+.8,.85,0);
  put('rock',x+4.7,z-3,.88,2);
  for(let k=0;k<5;k++){const angle=k*1.26,tx=x+Math.cos(angle)*6.6,tz=z+Math.sin(angle)*6.6;put('tuft',tx,tz,.72,k%3)}
 }
 // Curated groups of stones and small growth at the forest edge.
 if(index%3===1){
  const z=z0+15,x=route(z,seed)+(index%2?1:-1)*13.7;
  for(let j=0;j<4;j++){const dx=(hash(index,j,seed+6)-.5)*3.5,dz=(hash(index,j,seed+9)-.5)*4;put('rock',x+dx,z+dz,.58+hash(index,j,seed+11)*.50,j)}
  put('cairn',x-2.5,z+2.1,.8,0,0);
 }
 // Small, noncolliding landmarks make a line legible after dusk.
 const edgeSide=hash(index,0,seed+177)>.5?1:-1,lanternZ=z0+33;
 put('lantern',route(lanternZ,seed)+edgeSide*(11.5+hash(index,1,seed+177)*2),lanternZ,.82,0,.08);
 // A second lantern across the trail keeps the line lit from both sides.
 put('lantern',route(z0+9,seed)-edgeSide*(11.2+hash(index,2,seed+177)*2),z0+9,.82,0,.08);
 if(index%4===1){const z=z0+6;put('sign',route(z,seed)-edgeSide*10.8,z,.9,0,.12)}
 for(let j=0;j<3;j++){const z=z0+11+j*14,x=route(z,seed)+Math.sin(z*.065+seed%111)*6.6;put('marker',x,z,1.2,j)}
 // A bounded independent stream preserves all original placements and IDs.
 // Reserve an occasional animal sighting near the camera's safe edge, not
 // behind the densest forest. Larger debris remains outside the riding lane.
 const footprint=o=>(WILD_TYPES[o.type]?.extent??({tree:1.88,rock:1.18,log:2.20,stump:.70,cabin:3.8,lantern:.37,snowman:.85,paver:.59,tuft:.40,marker:.55,sign:.75,cairn:.55}[o.type]||.8))*o.scale;
 const woodland=regional(z0+CHUNK/2,[1,.40,.30,.51,.82]);
 const woodTypes=['branch','snag','sapling','rootplate'],woodWeights=[.30+.17*woodland,.22+.08*woodland,.14+.06*woodland,.24+.10*woodland];
 const sum=woodWeights.reduce((n,w)=>n+w,0);
 const choose=(attempt)=>{
  let roll=hash(index,attempt,seed+804)*sum;
  for(let j=0;j<woodTypes.length;j++){roll-=woodWeights[j];if(roll<=0)return woodTypes[j]}
  return 'rootplate';
 };
 const place=(type,attempt,near=false)=>{
  const art=WILD_TYPES[type],animal=!art.radius,grounded=type==='branch'||type==='rootplate'||animal;
  const z=z0+7+hash(index,attempt,seed+801)*34,side=hash(index,attempt,seed+802)<.5?-1:1;
  const variant=hash(index,attempt,seed+808)<.5?0:1;
  const scale=(animal?1.02:.83)+hash(index,attempt,seed+805)*(animal?.32:.30),extent=art.extent*scale;
  // Animals can inhabit an open meadow without being gameplay obstacles.
  // Two woody landmarks favor the visible inner shoulder; the rest scatter outward.
  // All retain a nine-metre clearance measured from the art footprint.
  const offset=animal?9.1+extent+hash(index,attempt,seed+803)*3.8:near?9.08+extent+hash(index,attempt,seed+803)*1.65:Math.max(10,Math.min(corridor(z,seed),14))+extent+1.2+hash(index,attempt,seed+803)*13;
  const x=route(z,seed)+side*offset;
  if(Math.abs(x)+extent>HALF-1||creekDistance(x,z,seed)<2.5+extent||Math.abs(x-route(z,seed))<9+extent||lakeAt(x,z,seed)>.08)return false;
  if(items.some(o=>Math.hypot(o.x-x,o.z-z)<(o.type==='cabin'?7.5+extent:footprint(o)+extent+.35)))return false;
  const gx=scenicGround(x+.7,z,seed)-scenicGround(x-.7,z,seed),gz=scenicGround(x,z+.7,seed)-scenicGround(x,z-.7,seed);
  let rot=hash(index,attempt,seed+806)*Math.PI*2;
  if(grounded&&Math.hypot(gx,gz)>.015)rot=Math.atan2(gz,-gx)+(hash(index,attempt,seed+807)<.5?0:Math.PI);
  const c=Math.cos(rot),s=Math.sin(rot),sample=extent*.78;
  const at=(lx,lz)=>[x+(lx*c+lz*s)*scale,z+(-lx*s+lz*c)*scale];
  const edge=[[s*sample,c*sample],[-s*sample,-c*sample],[c*sample*.70,-s*sample*.70],[-c*sample*.70,s*sample*.70]];
  if(edge.some(([dx,dz])=>lakeAt(x+dx,z+dz,seed)>.05||creekDistance(x+dx,z+dz,seed)<1.8))return false;
  const grounds=wildSupport(type,variant).map(([lx,lz])=>{const [px,pz]=at(lx,lz);return scenicGround(px,pz,seed)});
  const low=Math.min(...grounds),high=Math.max(...grounds);
  if(grounded&&high-low>(animal?.115:.23))return false;
  if(!put(type,x,z,scale,variant,rot))return false;
  // Sink the lowest contact slightly, never float the feet over the surface.
  // Woody scenery uses its actual support samples but keeps the core upright.
  items[items.length-1].y=grounded?low+(animal?.008:.025)*scale:scenicGround(x,z,seed);
  return true;
 };
 let added=0;
 if(hash(index,0,seed+809)<regional(z0+CHUNK/2,[.56,.83,.66,.51,.69])){
  const animal=hash(index,0,seed+810)<regional(z0+CHUNK/2,[.56,.40,.37,.52,.58])?'fox':'hare';
  for(let attempt=0;attempt<24;attempt++)if(place(animal,attempt+100)){added++;break}
 }
 // Avoid repeating the same family within a chunk. This makes a dense forest
 // feel like varied ecology, even when the small saplings fit most easily.
 const seen=new Set();
 for(let attempt=0;attempt<64&&added<4;attempt++){
  const type=choose(attempt);if(seen.has(type))continue;
  if(place(type,attempt,seen.size<2&&attempt<40)){seen.add(type);added++}
 }
 items.push(...mountainLifeItems(index,seed,items));
 return {index,z0,items};
}

export class World{
 constructor(seed=1,stream=null,park=false,solid=true){this.seed=seed;this.chunks=new Map();this.stream=stream;this.park=park;this.solid=solid;this.logs=[]}
 // The lane's own course is laid over the shared mountain: a park run brings its kickers, rails and
 // gates, every other run its flags, lips, logs and (unless the ride is to be calm) things to ride around.
 chunk(i){
  const c=this.stream?.take(i)||generateChunk(i,this.seed);
  if(this.park)return {...c,items:[...c.items.filter(o=>o.type!=='marker'&&!(o.type==='sign'&&o.z<PARK.finish+40)),...parkItems(i,this.seed,CHUNK)]};
  const extra=laneItems(i,this.seed,this.solid);
  return {...c,items:[...c.items.filter(o=>o.type!=='marker'),...extra],flags:extra.filter(o=>o.type==='marker')};
 }
 ensure(z){const n=Math.floor(z/CHUNK);if(n===this.lastCenter)return;this.lastCenter=n;for(let i=n-2;i<=n+3;i++)if(!this.chunks.has(i))this.chunks.set(i,this.chunk(i));for(const k of this.chunks.keys())if(k<n-2||k>n+3)this.chunks.delete(k);this.stream?.prepare(z,this.chunks);
  this.logs=[...this.chunks.values()].flatMap(c=>c.items.filter(o=>o.natural&&o.type==='rail'))}
 nearby(x,z,r){const list=[];for(let k=Math.floor((z-r)/CHUNK);k<=Math.floor((z+r)/CHUNK);k++){const c=this.chunks.get(k);if(c)for(const o of c.items)if(Math.abs(o.x-x)<r+o.radius&&Math.abs(o.z-z)<r+o.radius)list.push(o)}return list}
}

// Collision follows the solid footprint, rather than a log's large bounding
// circle. The same Y rotation is used by the renderer. distance is signed and
// nx/nz point toward the nearest safe position, also used for gentle Zen nudges.
export function obstacleContact(o,x,z){
 const scale=o.scale||1,c=Math.cos(o.rot||0),s=Math.sin(o.rot||0);
 const dx=x-o.x,dz=z-o.z,lx=c*dx-s*dz,lz=s*dx+c*dz;
 let nx=lx,nz=lz,distance,height;
 if(o.type==='log'){
  nz=lz-clamp(lz,-1.755*scale,1.755*scale);
  distance=Math.hypot(nx,nz)-.325*scale;height=.78*scale;
 }else if(WILD_TYPES[o.type]?.radius){
  const art=WILD_TYPES[o.type];
  if(o.type==='branch')nz=lz-clamp(lz,-1.48*scale,1.48*scale);
  else if(o.type==='rootplate')nz=lz-clamp(lz,-.60*scale,.78*scale);
  distance=Math.hypot(nx,nz)-art.contact*scale;height=art.height*scale;
 }else if(o.type==='cabin'){
  const hx=2.24*scale,hz=2.03*scale;
  nx=lx-clamp(lx,-hx,hx);nz=lz-clamp(lz,-hz,hz);
  if(nx||nz)distance=Math.hypot(nx,nz);
  else if(hx-Math.abs(lx)<hz-Math.abs(lz)){distance=Math.abs(lx)-hx;nx=Math.sign(lx)||1;nz=0}
  else{distance=Math.abs(lz)-hz;nx=0;nz=Math.sign(lz)||1}
  height=5*scale;
 }else{
  distance=Math.hypot(lx,lz)-o.radius;
  height=(o.type==='rock'?(o.variant%3===2?1.44:1.32):o.type==='stump'?.80:6.4)*scale;
 }
 const length=Math.hypot(nx,nz);if(length){nx/=length;nz/=length}else{nx=1;nz=0}
 return {distance,nx:c*nx+s*nz,nz:-s*nx+c*nz,height};
}

// How each kind of gear rides. The feel of a turn is in these numbers.
// reach: heading of a fresh edge (rad), deep: what a full load adds to it. rate: how fast the nose
// comes round, bite: how fast the edge takes hold, over: what crossing the fall line costs.
// fill: load stored per second at 20 m/s. snap: push of an unloaded and of a fully loaded edge
// change (m/s). pop: what a full load adds to a jump (m/s).
export const GEAR=Object.freeze({
 ski:Object.freeze({reach:.92,deep:.18,rate:4.6,bite:80,over:.30,fill:1.18,snap:[.7,2.1],pop:1.1}),
 board:Object.freeze({reach:.94,deep:.26,rate:4.4,bite:60,over:.40,fill:.98,snap:[.8,2.8],pop:1.7})
});
export const SNAP_LOAD=.28;
// One step on the edge. Held, it bends the gear and stores load, which tightens the arc. Coming off
// it on to the other edge lets the load go in a snap. Held too long at speed, thrown over on ice or
// braked, the edge breaks loose and skids until it is eased. A key is on or off, so all of this
// hangs on time, and a short gap between keys still counts as one change of edge.
// `e` carries heading, yaw, load, skid, side, rest, strain and rebound. Returns the load released.
export function carve(e,steer,dt,speed,gear='board',ground='packed',brake=false,grip=1){
 const g=GEAR[gear]||GEAR.board,ice=ground==='ice',powder=ground==='powder',hold=Math.abs(steer);
 const side=steer>.2?1:steer<-.2?-1:0;let snap=0;
 if(side){
  if(e.side&&side!==e.side){
   if(ice&&e.load>.2&&e.rest<.12)e.skid=Math.max(e.skid,.85);
   else if(e.load>SNAP_LOAD&&e.skid<.3)e.rebound=snap=e.load*(ice?.6:1);
   e.load=0;e.strain=0;
  }
  e.side=side;e.rest=0;
 }else{e.rest+=dt;if(e.rest>.45)e.side=0}
 if(brake){e.load*=Math.exp(-dt*8);e.skid=Math.min(1,e.skid+dt*5)}
 else if(side&&e.strain<1&&e.skid<.35)e.load=Math.min(1,e.load+dt*g.fill*hold*Math.pow(clamp(speed/20,.3,1.6),1.15)*(ice?.6:powder?.8:1)*(1-.25*e.load));
 else e.load*=Math.exp(-dt*2.6);
 // A full edge holds for about half a second at speed. Broken, it slides until it is let go or slow.
 if(e.strain>=1){if(!side||speed<13)e.strain=0}
 else{
  e.strain=e.load>.97&&side&&speed>15?e.strain+dt*speed/11.5:Math.max(0,e.strain-dt*2);
  if(e.strain>=1){e.strain=1;e.skid=1;e.load=0}
 }
 if(!brake)e.skid=Math.max(e.strain>=1?.7:0,e.skid-dt*2.8);
 e.rebound*=Math.exp(-dt*5.5);
 const target=steer*(g.reach+g.deep*e.load)*(brake?.9:1),across=side?clamp(-e.heading*side*1.6,0,1):0;
 // Let go, a loaded edge comes off with weight, but a quick tap ends at once. Any lag here makes a rider
 // who simply presses toward what they want weave past it, so the edge also lets go faster than it bites.
 const ease=side?1:Math.max(.7,1.25-.9*e.load);
 const rate=g.rate*grip*(ice?.63:powder?.86:1)*ease*(1-g.over*across+.25*e.load+.12*e.rebound-.25*e.skid);
 e.yaw+=(rate*(target-e.heading)-e.yaw)*(1-Math.exp(-dt*g.bite*(side?1:2)));
 e.heading+=e.yaw*dt;
 return snap;
}
// Endless and Daily pick up speed by degrees as the slope tightens, then hold.
export const progress=z=>clamp((z-600)/5400,0,1);
export const TOP_SPEED=31;
// Flags in a row are worth more and more, up to a cap.
export const flagPoints=line=>Math.min(200,40+20*(line-1));
// How near counts: to a flag to take it, and to something solid to be a close pass. Below TOUCH it is a hit.
const FLAG_REACH=1.75,NEAR=1.4,TOUCH=.36;
// Turns and flags bring less the more flow there is, so alone they settle at about .6. The last third
// takes what the mountain offers: lips, logs, tricks and close passes. The same move twice in a row
// brings half. The amounts are tuned together with tools/ride-sim.mjs, which reports how soon full flow
// comes and how long it lasts.
const STEADY=.83,WARM=75;

export class Run{
 constructor(seed=1,gear='board',mode='endless',stream=null){this.seed=seed;this.gear=gear;this.mode=mode;this.park=mode==='park';this.world=new World(seed,stream,this.park,mode!=='zen');this.lift=0;this.flip=0;this.grab=0;this.grind=null;this.railMetres=0;this.airTime=0;this.chain=1;this.tricks=0;this.bails=0;this.bestTrick=0;this.bestTrickName='';this.lastTrickName='';this.bestChain=1;this.finished=false;this.pop=-1;this.feature=null;this.featureZ=0;this.x=route(0,seed);this.z=0;this.heading=0;this.speed=9;this.air=0;this.vy=0;this.time=0;this.distance=0;this.score=0;this.combo=1;this.crashed=false;this.maxLives=MAX_LIVES;this.lives=MAX_LIVES;this.recovery=0;this.recoveryTarget=RECOVERY_DISTANCE;this.cleanDistance=0;this.crashes=0;this.recoverySteer=0;this.contacts=new Set();this.collected=new Set();this.tracks=[];this.trackClock=0;this.land=0;this.turn=0;this.tuck=0;this.edge=0;this.spin=0;this.lastTrick=0;this.nearMisses=new Set();this.events=[];
  this.pendingLanding=false;this.jumpBuffer=0;this.jumpHeld=false;this.popAt=-1;this.launchAt=-10;this.latePop=false;this.spinVelocity=0;this.grabBlend=0;this.grabHeld=false;this.grabStyle='';this.grabCurrent='';this.grabHold=0;this.grabBest=0;this.railBalance=0;this.railStyle='';this.railStyleMetres=0;this.railEntrySpin=0;this.railSlip=false;this.switchRiding=false;this.takeoffSwitch=false;this.takeoffQuality='natural';this.landingQuality='clean';this.chainTime=0;this.comboCount=0;this.trickPreview=null;this.lastTrickDetail=null;this.recentTricks=[];this.trickCatalog=new Set();this.course=this.park?parkFeatures(seed):[];this.featureHint=null;this.parkStats={stomped:0,clean:0,sketchy:0,perfectPops:0,railMetres:0,unique:0,longestCombo:0};
  // The edge (see carve), what it stores, and the flow that good riding builds.
  this.yaw=0;this.load=0;this.skid=0;this.side=0;this.rest=1;this.strain=0;this.rebound=0;this.kick=0;this.lastSnap=0;this.flex=0;this.rise=0;this.flow=0;this.inFlow=false;this.flowFor=0;this.warm=0;this.lastMove='';this.topSpeed=0;
  this.line=0;this.lastFlag=0;this.flagZ=0;this.lastNear=0;this.passing=new Map();this.squeeze=0;this.wedge={time:0,wanted:0,free:1,x:0,z:0};this.launched=false;this.lined=false;this.lastX=this.x;this.lastZ=0;this.cleanFrom=0;
  // The best of this run, for the goals.
  this.feats={snaps:0,flags:0,line:0,nears:0,lips:0,slides:0,pops:0,spin:0,flips:0,grab:0,styled:0,flowTime:0,clean:0};this.world.ensure(0)}
 resolveOverlap(contacts){
  // Project out of solid footprints, including small overlapping clusters.
  // The fixed pass count keeps collision work bounded even in dense scenery.
  for(let pass=0;pass<4;pass++){
   let moved=false;
   for(const o of this.world.nearby(this.x,this.z,4)){
    if(!o.radius)continue;const c=obstacleContact(o,this.x,this.z);
    if(c.distance>=.40||height(this.x,this.z,this.seed)+this.air+.04>o.y+c.height)continue;
    contacts.add(o.id);const push=.42-c.distance;
    this.x=clamp(this.x+c.nx*push,-HALF+6,HALF-6);this.z+=c.nz*push;moved=true;
   }
   if(!moved)break;
  }
  const clear=(x,z)=>this.world.nearby(x,z,4).every(o=>{
   if(!o.radius)return true;const c=obstacleContact(o,x,z);
   return c.distance>=.40||height(x,z,this.seed)+this.air+.04>o.y+c.height;
  });
  if(clear(this.x,this.z))return;
  // Overlapping props can have no local projection solution. Search a small,
  // fixed set of nearby clear points instead of leaving the rider embedded.
  const ox=this.x,oz=this.z,side=Math.sign(route(oz+8,this.seed)-ox)||1;
  const directions=[[side,0],[side,.7],[0,1],[-side,.7],[-side,0],[-side,-.7],[0,-1],[side,-.7]];
  for(const radius of [.8,1.6,3.2,6.4])for(const [dx,dz] of directions){
   const length=Math.hypot(dx,dz),x=clamp(ox+dx/length*radius,-HALF+6,HALF-6),z=oz+dz/length*radius;
   if(clear(x,z)){this.x=x;this.z=z;return}
  }
 }
 // Turned away from whatever they ran into, a rider gets clear of it without touching a key.
 turnAway(contact){
  this.recoverySteer=Math.abs(contact.nx)>.15?Math.sign(contact.nx):Math.sign(route(this.z+8,this.seed)-this.x)||1;
  if(Math.abs(this.x+this.recoverySteer*6)>HALF-6)this.recoverySteer=-this.recoverySteer;
  this.heading=this.recoverySteer*.78;
 }
 // Caught in the notch between two trunks, nothing would ever move the rider on. When they make no
 // headway for a moment while touching something, they squeeze through it, slowly and at no cost.
 freeWedged(dt,wanted,touching){
  const w=this.wedge;this.squeeze=Math.max(0,this.squeeze-dt);w.free=touching?0:w.free+dt;
  if(w.free>.3||this.squeeze){w.time=0;w.wanted=0;w.x=this.x;w.z=this.z;return}
  w.time+=dt;w.wanted+=wanted;if(w.time<.6)return;
  if(Math.hypot(this.x-w.x,this.z-w.z)<w.wanted*.33)this.squeeze=.8;
  w.time=0;w.wanted=0;w.x=this.x;w.z=this.z;
 }
 // In the air, on a log or after a fall there is no edge: nothing stored and nothing sliding.
 settle(){this.yaw=0;this.load=0;this.skid=0;this.side=0;this.rest=1;this.strain=0;this.rebound=0}
 gainFlow(amount){
  this.flow=clamp(this.flow+amount,0,1);
  if(this.flow===1&&!this.inFlow){this.inFlow=true;this.events.push('flow')}
  else if(this.inFlow&&this.flow<.7){this.inFlow=false;this.events.push('flowlost')}
 }
 keepFlow(amount){this.gainFlow(amount*Math.max(0,1-this.flow/STEADY))}
 // Moves are worth more the longer the rider has been up, so full flow is built over a ride and never
 // handed out by the first two jumps. The same move twice in a row counts for half.
 liftFlow(move,amount){const again=move===this.lastMove;this.lastMove=move;this.gainFlow(amount*(again?.5:1)*(.4+.6*this.warm)*(1-this.flow/3))}
 dropFlow(amount){this.gainFlow(-amount);this.warm=amount<1?this.warm*.5:0}
 takeFlag(o){
  this.collected.add(o.id);this.line++;this.lastFlag=flagPoints(this.line);this.score+=this.lastFlag;
  this.feats.flags++;this.feats.line=Math.max(this.feats.line,this.line);
  this.keepFlow(.025+.008*Math.min(this.line,6));this.events.push('collect');
 }
 // A flag left behind ends the line, however far to the side it stood.
 leaveFlags(){
  const behind=this.z-FLAG_REACH;
  for(let k=Math.floor(this.flagZ/CHUNK);k<=Math.floor(behind/CHUNK);k++)for(const o of this.world.chunks.get(k)?.flags||[])
   if(o.z>this.flagZ&&o.z<=behind&&!this.collected.has(o.id)){if(this.line>1)this.events.push('linebreak');this.line=0}
  this.flagZ=Math.max(this.flagZ,behind);
 }
 // A close pass is judged once the obstacle is behind, by how near the rider came and how fast.
 // Clearing it in the air counts too, by the height to spare. One that ends in a hit is no pass.
 passBy(o,distance,over){
  if(this.recovery||this.speed<13||this.nearMisses.has(o.id))return;
  const gap=TOUCH+Math.hypot(Math.max(0,distance-TOUCH),Math.max(0,over));if(gap>NEAR)return;
  const pass=this.passing.get(o.id),hop=distance<TOUCH;
  if(!pass)this.passing.set(o.id,{o,gap,hop,speed:this.speed,seen:this.time});
  else{pass.seen=this.time;pass.hop||=hop;if(gap<pass.gap){pass.gap=gap;pass.speed=this.speed}}
 }
 settlePasses(){
  for(const [id,pass] of this.passing){
   if(pass.seen===this.time&&!this.nearMisses.has(id))continue;
   this.passing.delete(id);if(this.recovery||this.nearMisses.has(id))continue;
   const close=clamp((NEAR-pass.gap)/(NEAR-TOUCH),0,1),pace=clamp(pass.speed/22,.6,1.4);
   this.nearMisses.add(id);this.nearObject=pass.o;this.lastNear=Math.round((20+60*close)*pace);this.score+=this.lastNear;this.feats.nears++;
   this.liftFlow(pass.hop?'hop':'pass',(.07+.13*close)*pace);this.events.push('near');
  }
 }
 tick(dt,input={}){
  if(this.crashed||this.finished)return;
  this.recovery=Math.max(0,this.recovery-dt);
  const rawSteer=clamp(input.steer||0,-1,1);
  // A brief neutral-input assist helps a stumble leave the obstacle. Any
  // deliberate player steering immediately takes precedence.
  const steer=Math.abs(rawSteer)>.08?rawSteer:this.recovery>1.9?this.recoverySteer*.82*smooth(1.9,RECOVERY_SECONDS,this.recovery):rawSteer;
  const s=surface(this.x,this.z,this.seed),ice=s==='ice',powder=s==='powder',ski=this.gear==='ski',gear=GEAR[this.gear]||GEAR.board;
  this.time+=dt;
  this.jumpBuffer=Math.max(0,this.jumpBuffer-dt);
  if(input.jump&&!this.jumpHeld)this.jumpBuffer=.16;
  this.jumpHeld=!!input.jump;
  // Only the park has a chain. Everywhere else flow is the one multiplier.
  if(this.chainTime>0&&this.air===0&&!this.grind){this.chainTime=Math.max(0,this.chainTime-dt);if(this.chainTime===0){const lost=this.chain>1;this.chain=1;this.comboCount=0;if(lost)this.events.push('chainlost')}}
  if(this.air===0&&!this.grind){
   // Set down somewhere new, as after a visit to a cabin, nothing carries over from before.
   if(this.airTime||this.flip)this.beginTrick();
   if(Math.abs(this.x-this.lastX)+Math.abs(this.z-this.lastZ)>5){this.settle();this.kick=0}
   this.spin*=Math.exp(-dt*20);
  }
  this.grabHeld=this.air>0&&!!input.tuck;
  this.grabBlend=mix(this.grabBlend,this.grabHeld?1:0,1-Math.exp(-dt*(this.grabHeld?13:18)));
  this.land=Math.max(0,this.land-dt*3);this.turn=mix(this.turn,steer,1-Math.exp(-dt*9));this.tuck=mix(this.tuck,input.tuck?1:0,1-Math.exp(-dt*7));this.edge=mix(this.edge,input.brake?Math.sign(steer||this.heading)*.9:steer,1-Math.exp(-dt*8));
  // Off the snow there is no edge: steering spins the rider and leaves the line of flight alone.
  const flying=this.air>0,keen=smooth(.6,1,this.flow);
  if(flying||this.grind)this.settle();
  else{
   // The deck of a ramp guides the gear, so a take-off points down the landing and a key held early for
   // a spin does not throw the rider off to the side. Lined up with a fallen log, letting go of the keys
   // keeps the line instead of turning down the slope.
   const deck=this.lift>0&&this.feature?.type==='kicker';
   const snap=carve(this,steer,dt,this.speed,this.gear,s,!!input.brake,(1+.06*keen)*(deck?.3:this.lined&&Math.abs(steer)<.1?.1:1));
   if(snap){
    // The load comes back as a push along the new line.
    this.lastSnap=snap;this.kick=mix(gear.snap[0],gear.snap[1],snap);this.feats.snaps++;this.events.push('snap');
    this.keepFlow(.024+.032*snap);
   }
  }
  // In flight the same buttons select tricks, not ground braking/tucking.
  // Keeping horizontal momentum lets a rider read a landing before take-off.
  const groundTuck=!flying&&input.tuck,groundBrake=!flying&&input.brake;
  const cruise=this.park||this.mode==='zen'?23:mix(21.5,24.5,progress(this.z));
  const max=(groundTuck?29:cruise)+2*keen,drag=powder?1.0:ice?.19:.48;
  const gradient=(height(this.x,this.z-.35,this.seed)-height(this.x,this.z+.35,this.seed))/.7;
  const excessDrag=Math.max(0,this.speed-max)*2.4,push=this.kick*(1-Math.exp(-dt*8));this.kick-=push;
  // A clean carve keeps its speed. Only a sliding edge scrubs it.
  const scrub=Math.max(groundBrake?7.2:0,this.skid*5.5);
  if(!flying)this.speed=clamp(this.speed+(2.5+Math.max(-.6,gradient)*8.2-drag-this.speed*.12-excessDrag-Math.abs(steer)*.25-scrub+(groundTuck?2.5:0))*dt+push,4.2,TOP_SPEED);
  this.topSpeed=Math.max(this.topSpeed,this.speed);
  if(this.jumpBuffer>0&&this.air===0&&this.vy===0){
   if(this.feature?.type==='kicker'&&!this.grind){this.pop=this.time+.32;this.popAt=this.time;this.jumpBuffer=0}
   else{
    if(!this.railMetres)this.beginTrick();
    // An ollie. Whatever the edge has stored goes into it.
    this.vy=5.4+gear.pop*this.load;this.load=0;this.air=Math.max(.01,this.lift);this.lift=0;this.grind=null;this.jumpBuffer=0;this.spin=0;this.spinVelocity=0;this.events.push('jump');
   }
  }
  // A press just after an automatic launch still helps, once. It cannot be
  // used as a second jump, and a precisely timed lip press remains stronger.
  if(this.jumpBuffer>0&&this.latePop&&this.time-this.launchAt<=.11&&this.vy>0){
   this.vy=Math.min(11.5,this.vy+1.25);this.jumpBuffer=0;this.latePop=false;this.takeoffQuality='late';this.events.push('pop');
  }
  if(this.air>0){
   this.airTime+=dt;
   this.spinVelocity=mix(this.spinVelocity,steer*5.6,1-Math.exp(-dt*(Math.abs(steer)>.08?13:19)));
   this.spin+=this.spinVelocity*dt;
   if(Math.abs(steer)<.08&&this.vy<0){const target=Math.round(this.spin/Math.PI)*Math.PI;if(Math.abs(target-this.spin)<.90)this.spin=mix(this.spin,target,1-Math.exp(-dt*10))}
   if(this.grabHeld){
    if(!this.grabCurrent){this.grabCurrent=grabName(this.gear,steer);this.grabHold=0}
    this.grabHold+=dt;
    // A grab is a continuous hold, not a sum of single-frame taps.
    if(this.grabHold>=this.grabBest){this.grabBest=this.grabHold;this.grab=this.grabHold;this.grabStyle=this.grabCurrent}
   }else{this.grabCurrent='';this.grabHold=0}
   const whole=Math.PI*2,part=this.flip%whole;
   if(input.brake)this.flip+=6.3*dt;else if(part>.02)this.flip=Math.min(this.flip+3.1*dt,this.flip-part+whole);
   this.vy-=11.5*dt;this.air+=this.vy*dt;
   if(this.air<=0){this.air=0;this.vy=0;this.land=1;this.pendingLanding=true}
  }else if(this.grind){
   // A comfortable straight slide needs only small corrections. Tucking
   // rotates into a more valuable boardslide; brake steadies the balance.
   const style=!!input.tuck,drift=Math.sin(this.time*2.4+this.grind.z*.17)*.28;
   this.railBalance=clamp(this.railBalance+(steer*1.65+drift*(style?1.5:1)-this.railBalance*(input.brake?4.0:1.2))*dt,-1.2,1.2);
   this.spin=mix(this.spin,style?Math.PI*.5:0,1-Math.exp(-dt*10));
   this.railTweaked=style;
  }
  const ox=this.x,oz=this.z;
  this.x=clamp(this.x+Math.sin(this.heading)*this.speed*dt,-HALF+6,HALF-6);this.z+=Math.cos(this.heading)*this.speed*dt;
  const intendedDistance=Math.hypot(this.x-ox,this.z-oz),contacts=new Set();let impact=null;
  this.world.ensure(this.z);
  this.ridePark(intendedDistance);this.leaveFlags();
  let snow=null;
  for(const o of this.world.nearby(this.x,this.z,4)){
   if(o.type==='marker'){if(!this.collected.has(o.id)&&Math.hypot(o.x-this.x,o.z-this.z)<FLAG_REACH)this.takeFlag(o)}
   else if(o.radius){
    const contact=obstacleContact(o,this.x,this.z);snow??=height(this.x,this.z,this.seed);
    const over=snow+this.air+.04-o.y-contact.height;
    if(contact.distance<TOUCH&&over<=0){
     contacts.add(o.id);this.nearMisses.add(o.id);if(!impact&&!this.contacts.has(o.id))impact={o,contact};
    }else this.passBy(o,contact.distance,over);
   }
  }
  this.settlePasses();
  if(contacts.size){
   this.cleanDistance=0;
   if(this.mode==='zen'||this.park){
    // A rider who is still getting up is only pushed clear.
    if(impact&&!this.recovery&&!this.squeeze){this.speed=Math.max(5,this.speed*.9);if(this.park)this.bail('impact');else this.dropFlow(.5);this.turnAway(impact.contact)}
   }else if(impact&&!this.recovery&&!this.squeeze){
    this.crashes++;this.lives=Math.max(0,this.lives-1);this.dropFlow(1);this.settle();this.kick=0;this.cleanFrom=this.distance;
    if(!this.lives){this.crashed=true;this.events.push('crash')}
    else{
     this.recovery=RECOVERY_SECONDS;this.speed=clamp(this.speed*.52,6.5,12);
     this.turnAway(impact.contact);this.air=0;this.vy=0;this.lift=0;this.grind=null;this.pendingLanding=false;this.beginTrick();this.land=1;
     this.events.push('stumble');
    }
   }
   if(this.squeeze>0)this.speed=Math.min(this.speed,6);else if(!this.crashed)this.resolveOverlap(contacts);
   this.world.ensure(this.z);
  }
  // Settle the trick only after this step's collision checks. A rider who
  // lands into a solid obstacle must not bank a clean trick before bailing.
  if(this.pendingLanding){this.pendingLanding=false;if(contacts.size)this.bail('impact');else if(!this.grind)this.touchDown()}
  this.contacts=contacts;
  // Collision pushes never award distance, score or clean-riding progress.
  const travel=Math.min(intendedDistance,Math.hypot(this.x-ox,this.z-oz));
  this.freeWedged(dt,intendedDistance,contacts.size>0);
  this.distance+=travel;this.lastX=this.x;this.lastZ=this.z;
  this.feats.clean=Math.max(this.feats.clean,this.distance-this.cleanFrom);
  // Flow runs down by itself, slowly when there is little of it, and faster while the gear slides.
  if(this.flow>0)this.gainFlow(-dt*(.008+.021*this.flow+.20*Math.max(this.skid,groundBrake?1:0)));
  this.warm=Math.min(1,this.warm+dt/WARM);this.flowFor=this.inFlow?this.flowFor+dt:0;this.feats.flowTime=Math.max(this.feats.flowTime,this.flowFor);
  this.combo=this.park?1:1+3*this.flow;
  if(!contacts.size){
   if(!this.park)this.score+=travel*.6*this.combo;
   if(this.mode!=='zen'&&!this.park&&this.lives<this.maxLives&&!this.recovery&&!this.crashed){
    this.cleanDistance+=travel;
    if(this.cleanDistance>=this.recoveryTarget){
     this.lives++;this.cleanDistance=0;this.events.push('recovered');
    }
   }
  }
  if(this.collected.size>240){const min=Math.floor(this.z/CHUNK)-3;for(const id of this.collected)if(Number(id.split(':')[0])<min)this.collected.delete(id)}
  if(this.nearMisses.size>240){const min=Math.floor(this.z/CHUNK)-3;for(const id of this.nearMisses)if(Number(id.split(':')[0])<min)this.nearMisses.delete(id)}
  this.updateParkReadout();
  // Render history only. Hold the same side through a braking skid even
  // as steering returns to neutral. None of this feeds the next physics step.
  const braking=groundBrake&&!this.air&&!this.lift&&!this.grind;
  if(braking&&!(this.brakeBlend>.04))this.brakeSide=Math.sign(steer||this.heading)||(ski||this.switchRiding?1:-1);
  // For the pose: the legs fold as the edge loads and stretch as it lets go.
  this.flex=mix(this.flex,this.load,1-Math.exp(-dt*11));this.rise=mix(this.rise,this.rebound,1-Math.exp(-dt*15));
  // An edge that breaks loose throws the gear sideways like a brake, and marks the snow the same way.
  if(!braking&&this.skid>.3&&this.side)this.brakeSide=this.side;
  this.brakeBlend=mix(this.brakeBlend||0,braking?1:this.skid*.75,1-Math.exp(-dt*9));
  this.trackClock+=dt;
  if(this.trackClock>=.037){
   this.trackClock=0;
   this.tracks.push({x:this.x,z:this.z,h:this.heading,air:this.air>0||this.lift>0||!!this.grind,edge:Math.abs(this.edge),
    turn:this.edge,speed:this.speed,brakeBlend:this.brakeBlend,brakeSide:this.brakeSide,land:this.land,surface:s,gear:this.gear});
   if(this.tracks.length>720)this.tracks.shift();
  }
 }
 // Features under the rider, in the park or out on the mountain: ramps lift, lips launch and logs
 // carry. The park's finish arch ends the run.
 ridePark(travel){
  if(this.finished)return;
  let lift=0,on=null,lz=0;
  if(this.grind){
   // Locked to the log: carried straight along it until it ends.
   const o=this.grind,[,along]=local(o,this.x,this.z),c=Math.cos(o.rot),s=Math.sin(o.rot);
   this.x=o.x+s*along;this.z=o.z+c*along;this.heading=o.rot;this.railMetres+=travel;this.parkStats.railMetres+=travel;
   if(this.railTweaked){this.railStyleMetres+=travel;if(this.railStyleMetres>=2&&!this.railStyle){this.railStyle=this.gear==='ski'?'Ski slide':'Boardslide';this.events.push('railstyle')}}
   if(Math.abs(this.railBalance)>1){
    this.air=Math.max(.05,this.lift);this.vy=1.8;this.heading=o.rot+Math.sign(this.railBalance)*.24;this.lift=0;this.grind=null;this.railSlip=true;this.spin=0;this.events.push('railslip');
   }else if(along>=RAIL.length/2){this.air=Math.max(.05,this.lift);this.vy=2.6;this.lift=0;this.grind=null;this.spin=0;this.spinVelocity=0;this.events.push('railoff')}
   else this.lift=featureLift(o,this.x,this.z,this.seed);
   this.feature=o;this.featureZ=along;
  }else{
   this.lined=false;if(this.air===0)this.findLog(travel);
   for(const o of this.world.nearby(this.x,this.z,12)){
    if(o.type!=='kicker'&&o.type!=='rail')continue;
    const [lx,along]=local(o,this.x,this.z);
    if(o.type==='kicker'){
     const k=KICKERS[o.variant];if(Math.abs(lx)>k.width/2||along<-k.length||along>1.5)continue;
     // Crossing the lip on the snow sends the rider up; faster in, higher out.
     if(this.air===0&&this.feature===o&&this.featureZ<0&&along>=0){
      const pop=this.time<this.pop,perfect=pop&&this.time-this.popAt<=.14;
      this.beginTrick();this.launched=true;this.feats.lips++;this.takeoffQuality=perfect?'perfect':pop?'good':'natural';if(perfect){this.parkStats.perfectPops++;this.feats.pops++}
      if(o.natural)this.heading=o.rot+clamp(this.heading-o.rot,-.035,.035);
      this.vy=clamp(this.speed*kickerSlope(o.variant)+(perfect?2.6:pop?1.85:0),3.8,11.5);this.air=Math.max(.05,this.lift);this.lift=0;this.spin=0;this.pop=-1;this.launchAt=this.time;this.latePop=!pop;
      this.events.push(pop?'pop':'launch');on=o;lz=along;break;
     }
     if(along<0){
      const deck=featureLift(o,this.x,this.z,this.seed);on=o;lz=along;
      // Coming down on a deck is a landing, not a drop through it.
      if(this.air>0&&this.vy<0&&this.air<=deck){this.air=0;this.vy=0;this.land=1;this.lift=deck;this.pendingLanding=true}
      if(this.air===0){lift=deck;this.heading=mix(this.heading,o.rot,1-Math.exp(-travel*.35))}
     }
    }else{
     const start=-RAIL.length/2-RAIL.ramp;if(Math.abs(lx)>RAIL.reach||along<start||along>RAIL.length/2-1)continue;
     const top=featureLift(o,this.x,this.z,this.seed);
     // Ride up the snow ramp, or drop on to the log from the air: either way it takes you.
     if(this.air===0||(this.vy<0&&this.air<=top+.3)){
      on=o;lz=along;lift=top;
      // Cutting across a fallen log is only a bump. It takes a line along it to slide.
      if(along>=-RAIL.length/2-.4&&!(o.natural&&Math.abs(this.heading-o.rot)>.5)){if(landingGrade({flip:this.flip})==='bail'){this.bail('rail');return}if(!this.airTime&&!this.railMetres)this.beginTrick();this.launched=true;this.feats.slides++;this.railBalance=clamp(lx/RAIL.reach*.35,-.35,.35);this.railEntrySpin+=this.spin;if(Math.round(this.spin/Math.PI)%2)this.switchRiding=!this.switchRiding;this.spin=0;this.spinVelocity=0;this.grind=o;this.air=0;this.vy=0;this.land=.4;this.x=o.x+Math.sin(o.rot)*along;this.z=o.z+Math.cos(o.rot)*along;this.heading=o.rot;lift=featureLift(o,this.x,this.z,this.seed);this.events.push('grind')}
     }
    }
   }
   if(this.air===0){
    // Riding off the side of a ramp is a small drop, not a teleport, and riding on to it a quick climb.
    if(lift<this.lift-.3&&!this.grind){this.beginTrick();this.air=this.lift;this.vy=0;this.lift=0}else this.lift=this.grind?lift:Math.min(lift,this.lift+travel*.6);
   }
   this.feature=on;this.featureZ=lz;
  }
  if(this.park&&this.z>=PARK.finish&&this.air===0&&!this.grind){this.finished=true;this.events.push('finish')}
 }
 // A fallen log is narrow and a key is all or nothing, so the last metres of a good line drift on to it.
 findLog(travel){
  for(const o of this.world.logs){
   const [lx,along]=local(o,this.x,this.z),ahead=-RAIL.length/2-along;
   if(ahead<0||ahead>16||Math.abs(lx)>1.7||Math.abs(this.heading-o.rot)>.5)continue;
   const drift=lx*(1-Math.exp(-travel*.10));this.x-=Math.cos(o.rot)*drift;this.z+=Math.sin(o.rot)*drift;
   this.heading=mix(this.heading,o.rot,1-Math.exp(-travel*.12));this.lined=true;
  }
 }
 // Start one continuous trick. Rails, their pop-off, and the following air
 // share this packet until the rider reaches the snow.
 beginTrick(){
  this.grabHeld=false;this.flip=0;this.spin=0;this.spinVelocity=0;this.grab=0;this.grabBest=0;this.grabHold=0;this.grabCurrent='';this.grabStyle='';this.railMetres=0;this.railStyleMetres=0;this.railEntrySpin=0;this.railStyle='';this.railSlip=false;this.railTweaked=false;this.airTime=0;this.launched=false;this.takeoffSwitch=this.switchRiding;this.takeoffQuality='natural';this.latePop=false;
 }
 trickPacket(){return {spins:Math.floor(Math.abs(this.spin)/Math.PI+.22),onSpins:Math.floor(Math.abs(this.railEntrySpin)/Math.PI+.22),flips:Math.round(this.flip/(Math.PI*2)),grab:this.grab,grabName:this.grabStyle,rail:this.railMetres,railStyle:this.railStyle,railStyled:this.railStyleMetres,air:this.airTime,direction:Math.sign(this.spin),switch:this.takeoffSwitch}}
 // What the trick would bank if it landed now. The card in the air and the landing share this sum.
 judgeTrick(){
  const trick=this.trickPacket(),quality=landingGrade({spin:this.spin,flip:this.flip,grabHeld:this.grabHeld,railSlip:this.railSlip}),earned=trick.spins||trick.onSpins||trick.flips||trick.grab>=.3||trick.rail>=2;
  const key=[trick.spins,trick.onSpins,Math.sign(trick.direction),trick.flips,trick.grab>=.3?trick.grabName:'',trick.rail>=2?trick.railStyle||'Log slide':''].join('|');
  // Freshness spans the last four landed tricks, even after a bail or a
  // timed-out chain, so deliberately crashing cannot erase repetition.
  const repeat=this.recentTricks.includes(key),stale=key===this.recentTricks.at(-1)?.60:repeat?.80:1;
  const variety=repeat?1:1+Math.min(.15,this.recentTricks.length*.05),qualityScale=quality==='stomped'?1.25:quality==='sketchy'?.65:1,takeoffScale=this.takeoffQuality==='perfect'?1.10:1;
  // Out on the mountain a hop off flat snow pays half: lips and logs are what tricks are for.
  const place=this.park||this.launched?1:.5,base=trickPoints(trick),multiplier=this.park?this.chain:this.combo;
  return {trick,quality,earned,key,repeat,variety,base,multiplier,place,name:trickName(trick),points:earned&&quality!=='bail'?Math.round(base*multiplier*stale*variety*qualityScale*takeoffScale*place):0};
 }
 updateParkReadout(){
  if(this.air>0||this.grind){const {trick,quality,name,points}=this.judgeTrick();this.trickPreview={name,points,landing:quality,spinDegrees:trick.spins*180,grabName:trick.grab>=.3?trick.grabName:'',railStyle:trick.railStyle,switch:this.takeoffSwitch}}
  else this.trickPreview=null;
  if(!this.park)return;
  const next=this.course.find(o=>o.type!=='gate'&&o.z>this.z-1);
  this.featureHint=next?{name:featureName(next),distance:Math.max(0,Math.round(next.z-this.z)),type:next.type,chapter:parkChapter(this.z).name}:this.z<PARK.finish?{name:'Finish arch',distance:Math.max(0,Math.round(PARK.finish-this.z)),type:'gate',chapter:parkChapter(this.z).name}:null;
 }
 bail(reason='landing'){
  this.pendingLanding=false;
  // One fall at a time: until the rider is up again they are set down, not thrown once more.
  if(this.recovery>0){this.lastTrick=0;this.setDown();return}
  this.bails++;this.chain=1;this.chainTime=0;this.comboCount=0;this.lastTrick=0;this.lastTrickName='';this.landingQuality='bail';this.lastTrickDetail={name:'Bail',points:0,base:0,quality:'bail',multiplier:1,variety:1,repeat:false,switch:false,takeoff:this.takeoffQuality,reason};this.speed=Math.max(6,this.speed*.55);
  // Protected until the rider is up and steering again. It costs flow, never a chance.
  this.recovery=this.park?1.1:1.6;this.dropFlow(.5);this.setDown();this.events.push('bail');
 }
 setDown(){this.settle();this.kick=0;this.grind=null;this.lift=0;this.air=0;this.vy=0;this.jumpBuffer=0;this.beginTrick()}
 // Landings reward a spotted rotation and released grab. Sideways spins are
 // recoverable; only an incomplete flip makes the rider fall.
 touchDown(){
  const {trick,quality,earned,key,repeat,variety,base,multiplier,place,name,points}=this.judgeTrick(),airTime=this.airTime;
  this.landingQuality=quality;
  if(quality==='bail'){this.bail();return}
  if(Math.round(this.spin/Math.PI)%2)this.switchRiding=!this.switchRiding;
  this.spin-=Math.round(this.spin/Math.PI)*Math.PI;this.spinVelocity=0;this.flip=0;this.grab=0;this.grabHeld=false;this.grabCurrent='';this.grabHold=0;this.grabBest=0;this.railMetres=0;this.railEntrySpin=0;this.railStyleMetres=0;this.railStyle='';this.railSlip=false;this.airTime=0;this.railBalance=0;
  if(!earned){this.lastTrick=0;if(airTime>.3){this.events.push('land');if(this.launched)this.liftFlow('lip',.10)}return}
  this.lastTrick=points;this.lastTrickName=name;this.lastLanded=name;this.score+=this.lastTrick;this.tricks++;
  this.parkStats[quality]++;this.trickCatalog.add(key);this.parkStats.unique=this.trickCatalog.size;
  this.recentTricks.push(key);if(this.recentTricks.length>4)this.recentTricks.shift();
  const spun=(trick.spins+trick.onSpins)*180,f=this.feats;
  f.spin=Math.max(f.spin,spun);f.flips=Math.max(f.flips,trick.flips);f.grab=Math.max(f.grab,trick.grab);if(quality==='stomped'&&trick.grab>=.3)f.styled=Math.max(f.styled,spun);
  this.liftFlow(key,(quality==='stomped'?.46:quality==='sketchy'?.10:.32)*place*(repeat?.6:1));
  this.lastTrickDetail={name,points:this.lastTrick,base,quality,multiplier,variety,repeat,switch:this.switchRiding,takeoff:this.takeoffQuality};
  if(this.lastTrick>this.bestTrick){this.bestTrick=this.lastTrick;this.bestTrickName=name}
  if(quality==='sketchy')this.speed=Math.max(6,this.speed*.84);
  if(!this.park){this.events.push('trick');return}
  this.comboCount++;this.parkStats.longestCombo=Math.max(this.parkStats.longestCombo,this.comboCount);
  if(quality==='sketchy')this.chain=Math.max(1,this.chain-.5);
  else if(!repeat)this.chain=Math.min(3,this.chain+(quality==='stomped'?.5:.25));
  this.chainTime=CHAIN_WINDOW;this.bestChain=Math.max(this.bestChain,this.chain);this.events.push('trick');
 }
 get grabActive(){return this.grabHeld}
 drain(){return this.events.splice(0)}
}
