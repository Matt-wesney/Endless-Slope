// Alpine shoulders. All strata continue below the snow so the same outcrop
// can sit across several terrain triangles. Local +Z faces the trail.
import {Sculpt,blend,ease,hew,hex} from './sculpt.js';
import {joints,chipped,snowcap} from './scenery.js';

const snow=hex('f5f9ff'),blueSnow=hex('b9d4ec'),glaze=hex('d7f7ff');
const ice=['15547d','237ea1','43adbd','67cddd','ace9f0'].map(hex);
const granite=['555b6a','6a6e79','83807e','8d8a88','a29c94'].map(hex);

// A standing block between the joints of the rock or the crevasses of the ice: upright sides that lean
// together, and a top tilted to one side with a shoulder broken off it.
function crag(x,z,rx,rz,top,lean,slope,phase){
 const n=6,planes=[],rnd=k=>.5+.5*Math.sin(phase*7.3+k*2.9),side=(...plane)=>planes.push(...joints([x,z,plane]));
 for(let i=0;i<n;i++){
  const azimuth=(i+.42*Math.sin(i*7+phase))*360/n,a=azimuth*Math.PI/180,sway=Math.atan(lean*Math.sin(a)/top)*180/Math.PI;
  side(azimuth,2+6*rnd(i)-sway,(.92+.10*Math.sin(phase+i*2.8))/Math.hypot(Math.sin(a)/rx,Math.cos(a)/rz),rnd(i+9));
 }
 const tilt=Math.atan(Math.abs(slope)*.9)*180/Math.PI,fall=slope>0?-90:90,shift=lean*(slope>0?-1:1)*Math.sin(tilt*Math.PI/180);
 side(fall+34*(rnd(20)-.5),90-tilt,top+shift,.9);
 const a=(fall+180+50*(rnd(21)-.5))*Math.PI/180,e=(44+12*rnd(22))*Math.PI/180,c=Math.cos(e),reach=.52/Math.hypot(Math.sin(a)/rx,Math.cos(a)/rz);
 planes.push({n:[Math.sin(a)*c,Math.sin(e),Math.cos(a)*c],d:(x+lean+Math.sin(a)*reach)*Math.sin(a)*c+(top+Math.abs(slope)*rx*.35)*Math.sin(e)+(z+Math.cos(a)*reach)*Math.cos(a)*c,tone:.7});
 return planes;
}
// A group of them, with what snow each can hold.
function crags(s,palette,specs){
 const blocks=specs.map(spec=>crag(...spec));
 specs.forEach(([,,,,top,,,phase],k)=>{
  const planes=blocks[k];
  s.stone(hew([...chipped(planes,400+phase,3,.34),{n:[0,-1,0],d:3.3}]).filter(f=>f.n[1]>-.9),{edge:.09,paint:(p,f,worn)=>{
   const q=ease(-3.3,top*1.05,p[1])*palette.length*.98-.4+f.tone*.9-.45+worn*.35,k=Math.max(0,Math.min(palette.length-1.001,q)),i=Math.floor(k);
   return blend(palette[i],palette[i+1],k-i);
  }});
  snowcap(s,planes,{seed:phase,thick:.27,bare:.05,beside:blocks.filter(b=>b!==planes),around:14,tones:[blueSnow,snow]});
 });
}

// Snow heaped against the foot of them, running out below the ground.
function heap(s,x,z,w,d,h){
 s.surface(16,4,(u,t)=>{
  const a=u*Math.PI*2,r=t*1.5;
  return {p:[x+w*r*Math.cos(a),(h+1.3)*Math.exp(-r*r*1.5)-1.3+.05*Math.sin(a*3+x),z+d*r*Math.sin(a)],out:[0,1,0],c:blend(snow,blueSnow,.25*t)};
 });
}

function serac(){
 const s=new Sculpt();
 // A transverse break in the ice, splitting the tilted upper slab into
 // narrow fins. Lower blocks bridge the roots but leave the crevasses open.
 crags(s,ice,[
  [-3.65,-.46,1.47,1.69,4.82,-.36,.51,4],
  [-1.57,-.82,1.42,1.61,7.96,-.72,-.44,3],
  [.18,-.65,1.23,1.71,6.11,.29,.71,7],
  [2.22,-.88,1.37,1.43,7.06,.82,-.34,9],
  [3.98,.04,1.13,1.58,3.82,.32,-.38,1],
  [-2.84,1.12,1.38,1.17,2.75,.27,-.32,8],
  [-.49,1.04,1.35,1.26,4.04,-.42,.56,5],
  [1.64,1.33,1.09,.98,2.08,.27,.39,11],
  [3.03,1.10,.83,.91,3.23,.35,-.45,6]
 ]);
 heap(s,-1.83,1.72,1.85,1.0,.72);
 heap(s,2.54,1.86,1.7,.9,.40);
 return s.finish();
}

function buttress(){
 const s=new Sculpt();
 // An inset gully between the two needles feeds a frozen spillway.
 crags(s,granite,[
  [-3.76,-.22,1.49,1.94,5.32,-.24,.68,2],
  [-1.91,-.77,1.85,1.70,9.85,.41,.48,8],
  [.38,-.72,1.91,1.58,6.25,-.23,-.06,6],
  [2.39,-.52,1.68,1.87,8.03,.48,-.62,1],
  [3.84,.18,1.35,1.39,4.86,.15,-.25,4],
  [-2.56,.89,1.46,1.31,4.32,.52,-.35,10],
  [2.14,1.23,1.17,1.19,3.39,.23,.54,3]
 ]);
 // Fluted blue ice runs from a snowy lip to the talus. A second, broken
 // row hangs free of the wall, exposing the dark rock behind the points.
 s.surface(18,7,(u,t)=>{
  const w=2*u-1,flute=Math.sin(u*34+t*2);
  return {p:[.17+1.36*w,6.12-8.9*t,.98+1.37*t*t-.62*w**8+.09*flute],out:[w*.4,0,1],c:blend(ice[1],glaze,.36+.16*flute)};
 },{wrap:false});
 for(let i=0;i<11;i++){
  const x=-1.08+i*.25,free=i%2===1||i===0||i===10;
  const length=free?1.27+1.56*Math.sin(i*1.19)**2:8.9;
  const w=free?.147:.31;
  s.lathe([[w,0],[w*.94,.37],[w*.83,length*.38],[w*.56,length*.8],[.016,length]],ice[2],{
   around:6,axis:[0,-1,0],base:[x,6.1,free?1.22:.93],
   warp:([u,y,z],a,t)=>[u+.11*t*Math.sin(i),y,z+(free?.1*t:1.37*t*t)+.04*Math.sin(i+t*4)],
   paint:(p,t,a)=>blend(ice[1],glaze,.49+.31*Math.cos(a*2)+.12*Math.sin(i+t*6))
  });
 }
 s.ball([.17,6.08,.70],[1.66,.36,.86],snow,{around:18,up:6,warp:([u,v,t],p)=>[u,v+.10*p[0]+.05*Math.sin(4*p[2]+u*2),t],paint:(p,n)=>blend(blueSnow,snow,.35+.74*n[1])});
 heap(s,.19,1.9,2.1,1.15,.5);
 return s.finish();
}

export function addRidgeModels(map){
 map.set('serac0',serac());
 map.set('buttress0',buttress());
}
