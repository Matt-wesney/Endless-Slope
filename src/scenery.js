// Trees, boulders and deadfall under a winter's snow. Shapes are built once at
// start-up and instanced across the mountain.
import {hash,mix,biomeBlend} from './world.js';
import {Sculpt,blend,ease} from './sculpt.js';

const TAU=Math.PI*2,GOLDEN=TAU*.381966;
export const SNOW=[.935,.955,.975],SNOW_SHADE=[.83,.895,.955];
export const NEEDLE=[.150,.290,.215],NEEDLE_DEEP=[.050,.108,.092];
const NEEDLE_TIP=[.270,.420,.285];
const BARK=[.46,.34,.26],BARK_DARK=[.31,.23,.19],HEART=[.82,.68,.49],RING=[.66,.50,.34];
const ROCK=[.52,.53,.55],ROCK_DARK=[.36,.37,.41];

// The conifers of the mountain by habit of growth: height and reach in metres,
// where the crown starts and how fast it tapers, then how many boughs it bears
// and how those lift, sag, turn up at the tip and spread, and the snow they hold.
export const CONIFERS=[
 {h:5.15,r:1.32,foot:.36,taper:.86,n:80,lift:.08,sag:.62,tip:.08,wide:.37,load:.76,bend:.09},          // Engelmann spruce, boughs hanging
 {h:5.95,r:1.00,foot:.18,taper:.72,n:88,lift:.02,sag:.52,tip:.02,wide:.42,load:.98,bend:.07},          // subalpine fir, a narrow spire
 {h:4.60,r:1.64,foot:.24,taper:.98,n:78,lift:.14,sag:.38,tip:.16,wide:.40,load:.72,bend:.05},          // silver fir, broad and layered
 {h:6.10,r:1.46,foot:.80,taper:.80,n:84,lift:.10,sag:.68,tip:.06,wide:.35,load:.62,bend:.14,gaps:.34}, // old spruce, its trunk showing
 {h:4.75,r:1.46,foot:.46,taper:.84,n:76,lift:.10,sag:.50,tip:.10,wide:.38,load:.66,bend:.55,wind:.62}, // shaped by the wind
 {h:4.55,r:1.62,foot:.50,taper:.60,n:70,lift:.08,sag:.60,tip:.06,wide:.38,load:.84,bend:.10,broken:1}, // a veteran with a broken top
 {h:4.30,r:1.40,foot:.02,taper:.78,n:34,lift:.08,sag:.66,tip:0,wide:.50,load:1.10,bend:.12,young:1},   // young, half buried
 {h:3.85,r:1.30,foot:.02,taper:.84,n:30,lift:.06,sag:.72,tip:0,wide:.52,load:1.20,bend:.10,young:1,bow:.62}, // young, bowed under its snow
 {h:5.60,r:1.20,foot:.16,taper:.74,n:66,lift:.02,sag:.78,tip:0,wide:.50,load:1.36,bend:.10},           // plastered white by storms, tall
 {h:4.75,r:1.52,foot:.18,taper:.86,n:64,lift:.06,sag:.70,tip:0,wide:.50,load:1.30,bend:.12}            // and broad
];
// The generator plants six kinds. Where a tree stands decides the rest: small
// ones are young, high snowfields load their crowns, and only big old trees
// have lost their tops.
export function growth(o){
 const {a,b,t}=biomeBlend(o.z),at=list=>mix(list[a],list[b],t),r=hash(Math.floor(o.x*10),Math.floor(o.z*10),77),v=o.variant;
 if(o.scale<.64)return 6+v%2;
 if(r<at([.10,.42,.62,.42,.22]))return 8+v%2;
 if(v===5&&o.scale<.95)return 1;
 if(v===4&&r>at([.45,.80,.70,1,.60]))return 0;
 return v;
}
// Conifers carry most of the triangles on the mountain, so they are written
// straight into one flat buffer, a small curved patch at a time.
class Boughs{
 constructor(triangles){this.data=new Float32Array(triangles*27);this.size=0;this.P=new Float64Array(9*32)}
 put(k,x,y,z,c,shade){const P=this.P,i=k*9;P[i]=x;P[i+1]=y;P[i+2]=z;P[i+6]=c[0]*shade;P[i+7]=c[1]*shade;P[i+8]=c[2]*shade}
 vertex(k){const P=this.P,D=this.data,i=k*9;for(let q=0;q<9;q++)D[this.size++]=P[i+q]}
 // A patch of nu by nv cells whose first row meets at a point. Its normals
 // follow its own shape but lean toward the crown's (a,b,c), so a tree is lit
 // as one rounded mass and not leaf by leaf.
 patch(nu,nv,a,b,c){
  const P=this.P,w=nu+1;
  for(let j=0;j<=nv;j++)for(let i=0;i<w;i++){
   const l=(j*w+Math.max(i-1,0))*9,r=(j*w+Math.min(i+1,nu))*9,d=(Math.max(j-1,0)*w+i)*9,u=(Math.min(j+1,nv)*w+i)*9,k=(j*w+i)*9;
   const ax=P[r]-P[l],ay=P[r+1]-P[l+1],az=P[r+2]-P[l+2],bx=P[u]-P[d],by=P[u+1]-P[d+1],bz=P[u+2]-P[d+2];
   let x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx;
   const m=(x*a+y*b+z*c<0?-1:1)/(Math.hypot(x,y,z)||1);x=x*m+a;y=y*m+b;z=z*m+c;
   const e=Math.hypot(x,y,z)||1;P[k+3]=x/e;P[k+4]=y/e;P[k+5]=z/e;
  }
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
   const k=j*w+i;this.vertex(k);this.vertex(k+w);this.vertex(k+w+1);
   if(j){this.vertex(k);this.vertex(k+w+1);this.vertex(k+1)}
  }
 }
}
// Rows out along a bough and points across it, at each level of detail. The rim
// forks into fingers; the snow is a slab, thick in the middle, broken off short of them.
const CUT=[
 {u:[-1,-.66,-.33,0,.33,.66,1],t:[0,.42,.76,1],fork:[.74,.98,.80,1.06,.82,1.0,.72],su:[-1,-.56,0,.56,1],high:[0,.84,1,.86,0],st:[.10,.46,.80,.93],deep:[0,1,.86,0],wave:[.86,1,.92,1.02,.84]},
 {u:[-1,-.46,.02,.46,1],t:[0,.58,1],fork:[.78,1.04,.86,1.01,.76],su:[-1,0,1],high:[0,1,0],st:[.10,.60,.92],deep:[0,1,.12],wave:[.88,1,.86]},
 {u:[-.86,0,.86],t:[0,1],fork:[.86,1.03,.84],su:[-1,0,1],high:[.25,1,.25],st:[.12,.90],deep:[.3,.55],wave:[.88,1,.86]}
];
// One conifer. Every level of detail draws the same boughs in the same places,
// only with fewer points on each, so a tree keeps its outline and its balance
// of snow and shade as it comes closer.
export function conifer(kind,level=0){
 const f=CONIFERS[kind],{h,r:rad,foot}=f,seed=371+kind*19,s=new Sculpt(),leaves=new Boughs([4600,1700,420][level]),rnd=(i,k)=>hash(i,k,seed);
 const crown=f.broken?h*.84:h-.16,lee=rnd(1,90)*TAU,side=rnd(2,90)*TAU;
 // The trunk leans, sways, gives to the wind or bows right over under its snow.
 const axis=y=>{const q=Math.max(0,y/h),lean=f.bend*Math.pow(q,1.5),bow=(f.bow||0)*q*q*q;return [Math.cos(lee)*lean+Math.cos(side)*bow+.05*Math.sin(y*1.5+seed),Math.sin(lee)*lean+Math.sin(side)*bow+.05*Math.sin(y*1.2+seed*2)]};
 const bent=p=>{const [x,z]=axis(p[1]);return [p[0]+x,p[1],p[2]+z]};
 const reach=q=>rad*Math.pow(1-q*.97,f.taper)*(1-.10*Math.pow(1-q,6))+.05;
 const n=f.n,leader=f.broken?11:0;
 for(let i=0;i<n;i++){
  // Boughs wind up the trunk by the golden angle, closer together as they shorten.
  const top=i>=n-leader,q=top?(i-n+leader+.5)/leader:(1-Math.exp(-1.35*(i+.5)/(n-leader)))/(1-Math.exp(-1.35)),y=top?crown+(h*1.13-crown)*q:foot+(crown-foot)*q;
  if(f.gaps&&q<.86&&rnd(i,1)<f.gaps*(.55+.9*Math.sin(y*2.6+seed)**2))continue;
  const a=i*GOLDEN+(rnd(i,2)-.5)*.55,ca=Math.cos(a),sa=Math.sin(a),blown=f.wind?1-f.wind*(.5-.5*Math.cos(a-lee))+.12:1;
  const L=Math.max(.11,(top?.40*(1-q)+.08:reach(q))*blown*(.84+.30*rnd(i,3))),W=L*f.wide*(1.02+.34*rnd(i,4)+.35*q);
  const [ox,oz]=axis(y),bx=ox+(top?Math.cos(side)*.26:0),bz=oz+(top?Math.sin(side)*.26:0),y0=y+(rnd(i,5)-.5)*.10+L*.10;
  const lift=f.lift+(rnd(i,6)-.5)*.16+q*q*.30,sag=f.sag*(.82+.36*rnd(i,7))*(1-.35*q),roll=(rnd(i,8)-.5)*.36;
  const cut=CUT[Math.min(2,level+(L<.40?1:0))],tone=blend(NEEDLE,NEEDLE_TIP,rnd(i,9)*.8),floor=f.young?-.16:-.04;
  const over=(u,t,rise,k)=>{
   // `along` and `across` in the bough's own frame: narrow at the trunk, a fan at the rim.
   const along=L*t*(1-.20*u*u*t),across=t?W*u*Math.pow(t,.72):0,v=along/L;
   const drop=y0+L*(lift*v-sag*v*v+f.tip*v*v*v*v)-Math.pow(Math.abs(u),1.5)*W*.34*t+roll*across+rise;
   leaves.put(k,bx+ca*along-sa*across,Math.max(floor,drop),bz+sa*along+ca*across,over.c,over.s);
  };
  const {u,t}=cut,nu=u.length-1,nv=t.length-1;
  for(let j=0;j<=nv;j++)for(let k=0;k<=nu;k++){
   const rim=j===nv?1:j===nv-1&&j?.35:0,fork=1+(cut.fork[k]*(.92+.16*rnd(i*8+k,10))-1)*rim;
   over.c=blend(NEEDLE_DEEP,tone,ease(.05,.80,t[j]));over.s=1+(j===nv?(fork-.86)*.9:0);
   over(u[k],t[j]*fork,j===nv?-L*.10*(fork-.80):0,j*(nu+1)+k);
  }
  leaves.patch(nu,nv,ca*.55,.75,sa*.55);
  // Now and then a bough has shed its load.
  const bare=rnd(i,11)<.13&&f.load<1.2,cover=(bare?.40:.70+.16*f.load+.14*rnd(i,12)),span=(.54+.20*f.load+.12*rnd(i,13))*(bare?.6:1);
  const thick=(.030+.060*L)*f.load*(.80+.45*rnd(i,14))*(bare?.6:1),{su,st}=cut,mu=su.length-1,mv=st.length-1;
  for(let j=0;j<=mv;j++)for(let k=0;k<=mu;k++){
   const edge=j===mv||!k||k===mu;over.c=edge&&level<2?SNOW_SHADE:SNOW;over.s=1;
   over(j?su[k]*span:0,Math.min(1.02,st[j]*cover*(j?cut.wave[k]*(.94+.12*rnd(i*8+k,15)):1)),.012+thick*cut.high[k]*cut.deep[j],j*(mu+1)+k);
  }
  leaves.patch(mu,mv,ca*.14,.30,sa*.14);
 }
 // The trunk, and round it the dark tangle of dead twigs no daylight gets through.
 const girth=.115+.024*h,stem=f.broken?h*.97:h*.93,around=[8,6,4][level];
 s.lathe([[girth*1.25,-.12],[girth,.22],[girth*.62,h*.5],[f.broken?girth*.52:.02,stem],...(f.broken?[[0,stem+.02]]:[])],null,{around,
  warp:p=>{const o=bent(p);return f.broken&&p[1]>stem-.01?[o[0],o[1]+.22*Math.max(0,Math.sin(Math.atan2(p[2],p[0])*2+1)),o[2]]:o},paint:(p,v,a,j)=>f.broken&&j>2?HEART:blend(BARK_DARK,BARK,.35+.5*Math.sin(a*3+p[1]*2)**2)});
 const thin=f.gaps?.10:.24;
 s.lathe([.04,.3,.62,.93].map(q=>[reach(q)*thin+.02,foot+.16+(crown-foot-.16)*q]),null,{around:[7,6,4][level],warp:bent,paint:()=>NEEDLE_DEEP.map(v=>v*.8)});
 if(!f.broken&&level<2)s.lathe([[.085,0],[.05,.26],[0,.52]],null,{base:[0,h-.50,0],around:level?5:7,warp:bent,paint:(p,v)=>blend(NEEDLE,SNOW,ease(.15,.55,v))});
 // Snow drifts up around the foot. The young stand in it to their waists.
 const heap=f.young?1.12:.72,rise=f.young?.40:.15;
 if(level<2)s.lathe([[heap,-.19],[heap*.72,rise*.30],[heap*.36,rise*.86],[0,rise]],null,{around:level?8:12,shape:a=>1+.10*Math.sin(a*3+seed),paint:(p,v)=>blend(SNOW_SHADE,SNOW,v)});
 const mesh=new Float32Array(leaves.size+s.data.length);mesh.set(leaves.data.subarray(0,leaves.size));mesh.set(s.data,leaves.size);return mesh;
}
// The six kinds the generator plants, near or, with `lod`, in outline.
export const spruce=(variant,lod=false)=>conifer(variant,lod?2:0);

// A weathered boulder, rounded like a river stone, with snow lying on top.
export function boulder(variant,lod=false){
 const s=new Sculpt(),r=variant%3,rx=.87+r*.10,rz=.70+(variant%2)*.15,hy=.73+r*.09,mid=hy*.52;
 const swell=d=>1+.13*Math.sin(d[0]*3.1+variant*1.7)*Math.cos(d[2]*2.7+variant)+.09*Math.sin(d[1]*4.3+d[0]*2.2+variant*.6)+.05*Math.sin(d[2]*6.1+variant*2.3);
 s.ball([0,mid,0],[rx,hy*.62,rz],null,{around:lod?9:14,up:lod?6:9,
  warp:(p,d)=>{const k=swell(d);return [p[0]*k,Math.max(-.08,(p[1]-mid)*k+mid),p[2]*k]},
  paint:(p,d)=>blend(blend(ROCK_DARK,ROCK,.5+.5*Math.sin(d[0]*3+d[2]*4+variant)),blend(SNOW_SHADE,SNOW,d[1]),ease(.22,.60,d[1]+.16*Math.sin(d[0]*5+variant)+.09*Math.sin(d[2]*7)))});
 return s.finish();
}

// A fallen trunk with cleanly sawn ends, and snow along its back.
export function fallenLog(variant){
 const s=new Sculpt(),r=.30+variant*.02,half=2.02;
 s.lathe([[0,0],[r*.86,0],[r,.07],[r*(1.03-variant*.05),half],[r,half*2-.07],[r*.86,half*2],[0,half*2]],null,{base:[0,r+.02,-half],axis:[0,0,1],around:12,
  paint:(p,v,angle,row)=>{
   if(row<2||row>4)return blend(RING,HEART,.5+.5*Math.sin(Math.hypot(p[0],p[1]-r)*46));
   const snow=ease(r*1.45,r*1.85,p[1]+.05*Math.sin(p[2]*3.1+variant*2));
   return blend(blend(BARK_DARK,BARK,.5+.5*Math.sin(p[2]*5.0+angle*2)),SNOW,snow);
  }});
 // A broken branch stub.
 s.limb([0,r+.1,.5-variant*.9],[.26,r+.42,.62-variant*.9],.075,.055,BARK,{around:6});
 return s.finish();
}

// A stump with flared roots, a pale sawn top and a cap of snow off to one side.
export function stump(variant){
 const s=new Sculpt(),r=.43+variant*.055,top=.60+variant*.06;
 s.lathe([[0,0],[r*1.18,0],[r*1.02,.12],[r*.92,top-.10],[r*.84,top],[0,top+.01]],null,{around:14,
  shape:(angle,row)=>row>0&&row<3?1+.13*(.5+.5*Math.cos(5*angle+variant)):1,
  paint:(p,v,angle,row)=>row>3?blend(RING,HEART,.5+.5*Math.sin(Math.hypot(p[0],p[2])*52)):blend(BARK_DARK,BARK,.5+.5*Math.sin(angle*6+p[1]*4))});
 s.ball([r*.18,top+.04,-r*.10],[r*.70,.11,r*.62],SNOW,{around:10,up:5});
 return s.finish();
}
