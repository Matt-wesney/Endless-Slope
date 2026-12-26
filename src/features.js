// The course in the lane. Everywhere but the tricks park, the cleared trail between the trees is laid
// out in set pieces: shapes to read and ride around, wind lips and fallen logs to take, and flags that
// lead through them. Each piece is a plain function of the seed, laid over the shared mountain on the
// main thread, so the terrain, its worker and the forest know nothing about it.
import {CHUNK,clamp,mix,smooth,hash,route,biome,height,lakeAt,obstacleContact,progress} from './world.js';
import {KICKERS,RAIL,seat,tangent,local,kickerSlope} from './park.js';

// One set piece is this long: two chunks.
export const STRETCH=96;
// Half the width of the trail that the forest leaves free.
export const LANE=8.05;
// Free snow on either side of the way through. Nothing solid ever stands closer to it.
export const WAY=2.9;
// Nothing solid stands in the lane before this. A rider finds their feet first.
export const FREE=200;
// Fast riders fly this far, slow ones land this near. Everything in between stays clear.
export const FLIGHT=Object.freeze({slow:14,fast:31});

const roll=(k,n,seed)=>hash(k,n,seed+2003);
const pick=(list,t)=>list[Math.min(list.length-1,Math.floor(t*list.length))];

// Seconds in the air from a lip, with the strongest or the weakest take-off the ride allows.
export function flightTime(variant,speed,pop=0){
 const rise=clamp(speed*kickerSlope(variant)+pop,3.8,11.5);
 return (rise+Math.sqrt(rise*rise+23*KICKERS[variant].lip))/11.5;
}
export const flightRange=variant=>FLIGHT.fast*flightTime(variant,FLIGHT.fast,2.6);
// Half the width a rider can come down in, `d` metres past a lip: the deck, and a slightly crooked line.
export const landingHalf=(variant,d)=>KICKERS[variant].width/2+.035*d+.4;

// Refuge cabins stand beside the trail in these chunks (see generateChunk).
export function refugeSide(index){return index===0?-1:index%7===3||(biome(index*CHUNK)===4&&index%3===1)?(index%2?-1:1):0}
function cabinNear(z,reach){
 for(let i=Math.floor((z-reach)/CHUNK);i<=Math.floor((z+reach)/CHUNK);i++){const side=refugeSide(i);if(side&&Math.abs(i*CHUNK+22-z)<reach)return side}
 return 0;
}

// Every descent starts on free snow and an early lip, then deals its first lessons in one of these
// orders: go round something, slide a log, weave.
const FIRST=6,OPENINGS=[['shape','log','shape','lip'],['easy','log','shape','lip'],['shape','lip','easy','log'],['log','shape','lip','shape'],['easy','shape','log','lip']];
// After that every block of six deals the same roles in its own order, so a lip or a log is never far
// away. The light pieces between the shapes give way first as the slope tightens.
function role(k,seed){
 if(k<0)return 'none';
 if(k<FIRST)return k===0?'open':k===1?'lip':pick(OPENINGS,roll(0,3,seed))[k-2];
 const block=Math.floor(k/6),hard=progress(block*6*STRETCH);
 const deck=['lip','shape','log',hard<.4?'easy':'shape','easy','lip'];
 for(let i=5;i>0;i--){const j=Math.floor(roll(block*6+i,1,seed)*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
 return deck[k%6];
}
// What each region builds its shapes from, and how big its lips are.
const SHAPES=[['island','slalom','alley','logs','glade'],['island','slalom','glade'],['narrows','island','slalom'],['narrows','alley','logs','narrows'],['slalom','alley','island','logs']];
const LIPS=[[0,1,1],[0,0,0],[1,1,2],[2,2,1],[1,1,2]];
function shapeKind(k,seed,n=0){
 const list=k<FIRST?['island','slalom','alley','narrows']:SHAPES[biome((k+.5)*STRETCH)],at=j=>Math.floor(roll(j,11+n,seed)*list.length);
 // Two of the same in a row would read as one long one.
 return list[(at(k)+(k>FIRST&&at(k)===at(k-1)||k<FIRST&&k>3&&at(k)===at(2)?1:0))%list.length];
}
function solid(seed,type,z,u,scale,variant=0,rot=null){
 const radius=(type==='tree'?.68:type==='rock'?.79:type==='log'?2.16:.43)*scale,x=route(z,seed)+u;
 return {type,x,z,y:height(x,z,seed),scale,variant,rot:rot??roll(Math.floor(z*10),Math.floor(u*10)+97,seed)*Math.PI*2,radius};
}
const fir=(seed,z,u,scale)=>solid(seed,'tree',z,u,scale,Math.floor(roll(Math.floor(z*7),Math.floor(u*7)+31,seed)*6));
const rock=(seed,z,u,scale)=>solid(seed,'rock',z,u,scale,Math.floor(roll(Math.floor(z*7),Math.floor(u*7)+37,seed)*4));
// Collects one stretch while it is being laid out. `u` is metres to the side of the trail's middle.
function sketch(k,seed){
 const out={k,seed,z0:k*STRETCH,hard:progress((k+.5)*STRETCH),region:biome((k+.5)*STRETCH),solids:[],flags:[],rides:[],way:[]};
 out.solid=(...what)=>out.solids.push(solid(seed,...what));
 out.fir=(z,u,scale)=>out.solids.push(fir(seed,z,u,scale));
 out.rock=(z,u,scale)=>out.solids.push(rock(seed,z,u,scale));
 // Whatever the region is made of: boulders among the ice and granite, firs elsewhere.
 out.stony=out.region===2||out.region===3;
 // At first the flags show the easy way past a thing, so following them is never a mistake. Later they
 // stand on the brave side.
 out.early=k<FIRST;
 out.flag=(z,u)=>out.flags.push({z,u});
 out.via=(z,u)=>out.way.push([z,u]);
 return out;
}

// --- shapes -------------------------------------------------------------------------------------------
// Each fills the trail from `a` to `b` and says where the way goes.
const BUILD={
 // Trees or boulders in midstream. One side is wide and easy; the flags take the other.
 island(s,a,b,r){
  const side=r(1)<.5?-1:1,z=mix(a+8,b-8,.35+.3*r(2)),long=mix(8,13,r(3)),c=side*mix(.7,1.5,r(4));
  const put=(dz,du,scale)=>s.stony?s.rock(z+dz,c+du,scale*1.5):s.fir(z+dz,c+du,scale);
  put(-long/2,0,.46);put(-long*.12,-side*.55,.74+.2*r(5));put(long*.16,side*.6,.60);
  if(s.hard>.15)put(long*.42,-side*.35,.52);
  if(s.hard>.45)put(long*.72,side*.2,.44);
  const wide=c-side*4.4,tight=c+side*3.5;
  s.via(z-long/2-6,wide*.8);s.via(z,wide);s.via(z+long/2+5,wide*.8);
  const u=s.early?wide:tight;s.flag(z-long/2-9,u*.55);s.flag(z-1,u);s.flag(z+long/2+8,u*.7);
 },
 // Young firs down the middle, a flag beside each on alternate sides. Weave, or run past on one side.
 slalom(s,a,b,r){
  const side=r(1)<.5?-1:1,gap=mix(17.5,14,s.hard),c=(r(2)-.5)*1.6,count=Math.min(6,Math.floor((b-a)/gap)+1),way=r(3)<.5?-1:1;
  const from=mix(a,b-(count-1)*gap,.5);
  for(let i=0;i<count;i++){const z=from+i*gap,q=i%2?-side:side;s.fir(z,c+(r(10+i)-.5)*.5,mix(.40,.60,r(20+i)));s.flag(z,c+q*3.7)}
  s.via(from-7,c+way*3.2);s.via(from+(count-1)*gap+5,c+way*3.4);
 },
 // Boulders close in from both sides. Each gap stands off to one side of the last.
 narrows(s,a,b,r){
  const half=mix(3.8,2.8,s.hard),count=Math.min(3,1+Math.floor((b-a)/mix(34,25,s.hard)));let q=r(1)<.5?-1:1,last=null;
  for(let i=0;i<count;i++){
   const z=count>1?mix(a+4,b-4,i/(count-1)):(a+b)/2,c=q*mix(1.1,2.5,r(2+i));
   for(const side of [-1,1]){
    const big=mix(.95,1.4,r(10+i*2+side)),near=.79*big;
    s.rock(z,c+side*(half+near),big);
    s.rock(z-2.6+r(20+i*2+side),c+side*(half+near*2+1.1),big*.72);
   }
   if(last)s.flag((z+last.z)/2,(c+last.c)/2);
   s.flag(z,c);s.via(z,c);last={z,c};q=-q;
  }
 },
 // Two rows of young trees make a chute. It is a straight, quick line down the middle.
 alley(s,a,b,r){
  const half=mix(3.7,2.8,s.hard),from=(r(1)-.5)*4,to=clamp(from+(r(2)-.5)*5,-2.4,2.4),stone=s.region===3,step=6.4;
  const at=z=>mix(from,to,smooth(a,b,z));
  for(let z=a+2,i=0;z<b-1;z+=step,i++)for(const side of [-1,1]){
   const dz=side>0?step/2:0,u=at(z+dz)+side*(half+.5);if(z+dz>b)continue;
   if(stone)s.rock(z+dz,u,mix(.55,.95,r(10+i*2+side)));else s.fir(z+dz,u,mix(.44,.68,r(10+i*2+side)));
  }
  for(let z=a-4;z<=b+6;z+=6)s.via(z,at(z));
  for(let z=a+4;z<b;z+=13)s.flag(z,at(z));
 },
 // Fallen trunks across half the trail. Jump them for the flags, or go round.
 logs(s,a,b,r){
  const count=b-a>50?2:1;let q=r(1)<.5?-1:1;
  for(let i=0;i<count;i++){
   const z=count>1?mix(a+10,b-14,i):(a+b)/2,scale=mix(.84,.98,r(2+i)),half=1.755*scale,turn=(r(4+i)-.5)*.34;
   s.solid('log',z,q*(half+.3),scale,i%2,Math.PI/2+turn);
   s.solid('log',z+q*turn*-2*half,q*(half*3+.7),scale*.94,1,Math.PI/2+turn);
   s.via(z-9,-q*2.6);s.via(z,-q*3.1);s.via(z+6,-q*2.8);
   s.flag(z-13,q*2.3);s.flag(z+9,q*2.5);q=-q;
  }
 },
 // A planted grove: every row stands in the gaps of the last.
 glade(s,a,b,r){
  const rows=Math.min(5,Math.floor((b-a)/mix(15,12.5,s.hard))+1),step=(b-a)/Math.max(1,rows-1),wide=7.2,c=(r(1)-.5)*1.2,q=r(2)<.5?-1:1;
  for(let j=0;j<rows;j++){
   const z=a+j*step,odd=j%2;
   for(let i=-2;i<=2;i++){const u=c+(i+(odd?.5:0))*wide+(r(30+j*5+i)-.5)*.5;if(Math.abs(u)<7.4)s.fir(z+(r(60+j*5+i)-.5)*1.2,u,mix(.42,.62,r(10+j*5+i)))}
   const u=c+(odd?0:q*wide/2);s.via(z,u);s.flag(z,u);
  }
 }
};

// Light pieces, for between the big ones: one thing at a time, with room on both sides of it.
const LIGHT={
 // A tree or a boulder on its own. The wide side is easy, the flag stands on the other.
 lone(s,z,r){
  const q=r(1)<.5?-1:1,u=q*mix(.5,1.8,r(2));
  if(s.stony)s.rock(z,u,mix(1.1,1.6,r(3)));else s.fir(z,u,mix(.66,.95,r(3)));
  s.via(z-7,u-q*3.4);s.via(z,u-q*3.8);s.via(z+7,u-q*3.4);
  if(s.early){s.flag(z-14,u-q*1.8);s.flag(z,u-q*3.1);s.flag(z+14,u-q*1.6)}
  else{s.flag(z-14,u*.3);s.flag(z,u+q*2.4);s.flag(z+14,u-q*1.6)}
 },
 // Two boulders, or two firs, to pass between.
 pair(s,z,r){
  const c=(r(1)-.5)*4.4,half=mix(3.4,2.9,r(2));
  for(const q of [-1,1]){const big=mix(.95,1.35,r(4+q)),dz=(r(7+q)-.5)*3;if(s.stony||r(9)<.4)s.rock(z+dz,c+q*(half+.79*big),big);else s.fir(z+dz,c+q*(half+.5),big*.62)}
  s.via(z-5,c);s.via(z+5,c);s.flag(z-14,c*.4);s.flag(z,c);s.flag(z+14,c*.5);
 },
 // One fallen trunk to hop, later with flags in line before and behind it. It is short enough to go round.
 trunk(s,z,r){
  const q=r(1)<.5?-1:1,scale=mix(.80,.96,r(2)),half=1.755*scale,u=q*(half+mix(-.5,.5,r(3)));
  s.solid('log',z,u,scale,r(4)<.5?0:1,Math.PI/2+(r(5)-.5)*.4);
  s.via(z-8,u-q*(half+2.5));s.via(z+4,u-q*(half+2.8));
  if(s.early){s.flag(z-12,u-q*(half+1.4));s.flag(z+1,u-q*(half+2.2));s.flag(z+14,u-q*half)}
  else{s.flag(z-12,u*.8);s.flag(z+9,u*.9)}
 },
 // Three young firs close together: a small island.
 trio(s,z,r){
  const q=r(1)<.5?-1:1,c=q*mix(.2,1.3,r(2)),put=(dz,du,scale)=>s.stony?s.rock(z+dz,c+du,scale*1.5):s.fir(z+dz,c+du,scale);
  put(-3.4,0,.46);put(0,-q*.4,mix(.58,.72,r(3)));put(3.4,q*.3,.5);
  s.via(z-9,c-q*3.3);s.via(z,c-q*3.8);s.via(z+9,c-q*3.3);
  if(s.early){s.flag(z-14,c-q*2);s.flag(z,c-q*3.5);s.flag(z+14,c-q*1.4)}
  else{s.flag(z-14,c*.4);s.flag(z,c+q*3);s.flag(z+14,c-q*1.4)}
 }
};
function layEasy(s,r){
 const names=Object.keys(LIGHT),a=Math.floor(r(1)*4),b=(a+1+Math.floor(r(2)*3))%4;
 LIGHT[names[a]](s,s.z0+25+(r(3)-.5)*8,n=>r(n+10));LIGHT[names[b]](s,s.z0+72+(r(4)-.5)*8,n=>r(n+30));
 return names[a]+'+'+names[b];
}

// --- features -----------------------------------------------------------------------------------------
// A lip points where its whole landing stays in the lane, for the slowest rider and the fastest.
function layLip(s,variant,side,centre,reach){
 const range=flightRange(variant),seed=s.seed;
 const aim=z=>{
  if(cabinNear(z,16)||z>s.z0+54)return null;
  const x=route(z,seed)+side*2.1,rot=Math.atan2(route(z+42,seed)-x,42);
  if(Math.abs(rot-tangent(z,seed))>.26)return null;
  for(let d=6;d<=range+2;d+=6)if(Math.abs(x+Math.sin(rot)*d-route(z+Math.cos(rot)*d,seed))+landingHalf(variant,d)>LANE-.1)return null;
  return {x,rot};
 };
 const at=seat('kicker',variant,centre,reach,seed,aim);if(!at||at.uneven>.5)return null;
 const u=at.x-route(at.z,seed),k=KICKERS[variant];
 s.rides.push({type:'kicker',variant,...at,model:'lip'+variant+'g'+at.bucket});
 // The way passes the deck with room to spare. The flags go up it.
 const past=u-side*(k.width/2+1.7);
 s.via(at.z-k.length-5,past);s.via(at.z+3,past);
 const on=d=>at.x+Math.sin(at.rot)*d-route(at.z+Math.cos(at.rot)*d,seed);
 for(const d of [k.length+29,k.length+16,k.length+3])if(at.z-d>s.z0+1)s.flag(at.z-d,on(-d)*(d>k.length+20?.5:1));
 for(const d of [26,41])s.flag(at.z+d,on(d));
 return at;
}
function layLog(s,side,centre,reach){
 const seed=s.seed,aim=z=>{
  if(cabinNear(z,18)||z>s.z0+60||lakeAt(route(z,seed),z,seed)>.01)return null;
  return {x:route(z,seed)+side*2,rot:tangent(z,seed)};
 };
 const at=seat('rail',0,centre,reach,seed,aim);if(!at||at.uneven>.45)return null;
 s.rides.push({type:'rail',variant:0,...at,model:'logslide0g'+at.bucket});
 const half=RAIL.length/2,u=at.x-route(at.z,seed),past=u-side*3;
 s.via(at.z-half-6,past);s.via(at.z+half+3,past);
 const on=d=>at.x+Math.sin(at.rot)*d-route(at.z+Math.cos(at.rot)*d,seed);
 for(const d of [half+RAIL.ramp+18,half+RAIL.ramp+4])if(at.z-d>s.z0+1)s.flag(at.z-d,on(-d));
 s.flag(at.z+half+9,on(half+9));s.flag(at.z+half+23,on(half+23)*.6);
 return at;
}
// The start is free snow: flags on the outside of turns a rider falls into by themselves.
function layOpen(s,r){
 s.via(s.z0+STRETCH/2,0);
 const gap=mix(13,15.5,r(1)),c=(r(3)-.5)*1.6;let q=r(4)<.5?-1:1;
 for(let z=s.z0+34;z<s.z0+STRETCH-4;z+=gap,q=-q)s.flag(z,c+q*2.8);
}

const drafts=new Map(),laid=new Map();
const recall=(map,k,seed,make)=>{
 const key=seed+':'+k;let s=map.get(key);
 if(!s){map.set(key,s=make());if(map.size>32)map.delete(map.keys().next().value)}
 return s;
};
const draft=(k,seed)=>recall(drafts,k,seed,()=>lay(k,seed));
function lay(k,seed){
 const s=sketch(k,seed),r=n=>roll(k,100+n,seed),what=role(k,seed);
 if(k<0){s.via(s.z0+STRETCH/2,0);return s}
 const side=r(90)<.5?-1:1;let built=what;
 if(what==='lip'){
  // The first lips are rollers. Try the other side, then a smaller one, before giving the spot up.
  const size=k<FIRST?0:pick(LIPS[s.region],r(91));built=null;
  for(let v=size;v>=0&&!built;v--)for(const q of [side,-side])if(!built&&layLip(s,v,q,s.z0+42,12))built='lip';
 }else if(what==='log'){built=layLog(s,side,s.z0+46,12)?'log':null}
 if(built==='open')layOpen(s,r);
 else if(built===null||built==='easy')built=layEasy(s,r);
 if(built==='shape'){
  // One shape with room around it at first; later two in the same space.
  const two=s.hard>.3&&r(92)<s.hard,from=s.z0+(role(k-1,seed)==='lip'?26:16),to=s.z0+STRETCH-8;
  if(two){
   const mid=(from+to)/2,kinds=[shapeKind(k,seed),shapeKind(k,seed,1)];
   [[from,mid-7],[mid+7,to]].forEach(([a,b],n)=>BUILD[kinds[n]](s,a,b,j=>r(j+n*100+200)));built=kinds.join('+');
  }else{built=shapeKind(k,seed);BUILD[built](s,from,to,j=>r(j+200))}
 }
 s.kind=built;return s;
}
// The way never swings sideways faster than this, in metres across per metre down.
const SWING=.27;
// Joined to its neighbours, a stretch's way is eased until a rider at top speed could follow it. Where
// that takes it through part of a shape, the shape gives way.
function easeWay(s){
 const before=draft(s.k-1,s.seed).way.at(-1),after=draft(s.k+1,s.seed).way[0],edge=(p,q,z)=>[z,mix(p[1],q[1],(z-p[0])/(q[0]-p[0]))];
 const way=[edge(before,s.way[0],s.z0),...s.way,edge(s.way.at(-1),after,s.z0+STRETCH)].map(p=>[...p]),last=way.length-1;
 const hold=(i,j)=>{const room=SWING*Math.abs(way[i][0]-way[j][0]);way[i][1]=clamp(way[i][1],way[j][1]-room,way[j][1]+room)};
 for(let i=1;i<last;i++)hold(i,i-1);
 for(let i=last-1;i>0;i--)hold(i,i+1);
 return way;
}

// Laying out a stretch settles what the shapes could not know: nothing solid may stand in the way
// through, in a landing, in front of a cabin or on top of a flag.
export function stretch(k,seed){return recall(laid,k,seed,()=>finishStretch(k,seed))}
function finishStretch(k,seed){
 const s={...draft(k,seed)};s.way=easeWay(s);
 const rides=[...s.rides,...draft(k-1,seed).rides],way=z=>route(z,seed)+along(s.way,z);
 const free=o=>{
  if(o.z<FREE||lakeAt(o.x,o.z,seed)>.01)return false;
  const cabin=cabinNear(o.z,14);if(cabin&&(o.x-route(o.z,seed))*cabin>0)return false;
  for(let z=o.z-6;z<=o.z+6;z+=.5)if(obstacleContact(o,way(z),z).distance<WAY)return false;
  return !rides.some(ride=>{
   const [lx,lz]=local(ride,o.x,o.z);
   return ride.type==='rail'?Math.abs(lz)<RAIL.length/2+26&&Math.abs(lx)<1.8+o.radius:
    lz>-12&&lz<flightRange(ride.variant)+3&&Math.abs(lx)<landingHalf(ride.variant,Math.max(0,lz))+o.radius;
  });
 };
 s.solids=s.solids.filter(free);fillGaps(s,way,free);
 s.flags=s.flags.map(f=>({z:f.z,x:route(f.z,seed)+clamp(f.u,-6.6,6.6)})).filter(f=>s.solids.every(o=>obstacleContact(o,f.x,f.z).distance>1.1)).sort((a,b)=>a.z-b.z);
 return s;
}

// Hardly a chunk stays empty, and further down none does: where the pieces leave one, a tree or a boulder stands close to the way, with a
// flag on its far side.
function fillGaps(s,way,free){
 if(s.kind==='open')return;
 for(let half=0;half<2;half++){
  const from=s.z0+half*CHUNK,within=(a,b)=>b>=from&&a<from+CHUNK;if(half===0&&s.hard<.5||from+CHUNK<=FREE)continue;
  if(s.solids.some(o=>within(o.z,o.z))||s.rides.some(o=>within(o.z-(o.type==='rail'?RAIL.length/2:KICKERS[o.variant].length),o.z+(o.type==='rail'?RAIL.length/2:0))))continue;
  for(let t=0;t<10;t++){
   const r=n=>roll(s.k*2+half,400+t*10+n,s.seed),z=Math.max(from,FREE)+6+r(1)*(from+CHUNK-12-Math.max(from,FREE)),side=(r(2)<.5?-1:1)*(t%2?-1:1);
   const scale=s.stony?mix(1.0,1.5,r(3)):mix(.60,.88,r(3)),u=way(z)-route(z,s.seed)+side*(WAY+.4+scale*.74+r(4)*1.4*(1-t/10));
   if(Math.abs(u)>7.3)continue;
   const o=(s.stony?rock:fir)(s.seed,z,u,scale);if(!free(o))continue;
   s.solids=[...s.solids,o];
   if(s.flags.every(f=>Math.abs(f.z-z)>10))s.flags=[...s.flags,{z,u:s.early?way(z)-route(z,s.seed):u+side*(scale*.74+1.5)}];
   break;
  }
 }
}

// Between the points a piece names, the way swings across smoothly.
function along(points,z){
 if(!points.length)return 0;
 if(z<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++)if(z<=points[i][0])return mix(points[i-1][1],points[i][1],smooth(points[i-1][0],points[i][0],z));
 return points.at(-1)[1];
}
// How far to the side of the trail's middle the guaranteed way through runs. Anything else that moves
// down the lane should follow it too.
export function wayOffset(z,seed=1){return z<0?0:along(stretch(Math.floor(z/STRETCH),seed).way,z)}

// Everything the course adds to one chunk of the mountain.
export function laneItems(index,seed,solid=true){
 const items=[];if(index<0)return items;
 const here=z=>Math.floor(z/CHUNK)===index;
 for(let k=Math.floor(index/2)-1;k<=Math.floor(index/2)+1;k++){
  if(k<0)continue;const s=stretch(k,seed),id=(kind,n)=>index+':'+kind+k+'.'+n;
  if(solid)s.solids.forEach((o,n)=>{if(here(o.z))items.push({id:id('s',n),...o})});
  s.rides.forEach((o,n)=>{if(here(o.z))items.push({id:id('r',n),type:o.type,natural:true,x:o.x,z:o.z,y:o.y,scale:1,variant:o.variant,rot:o.rot,radius:0,grade:o.grade,model:o.model})});
  s.flags.forEach((f,n)=>{if(here(f.z))items.push({id:id('f',n),type:'marker',x:f.x,z:f.z,y:height(f.x,f.z,seed),scale:1.2,variant:n%3,rot:tangent(f.z,seed)+(n%2?.35:-.35),radius:0})});
 }
 return items.sort((a,b)=>a.z-b.z);
}
