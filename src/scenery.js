// Trees, boulders and deadfall under a winter's snow. Shapes are built once at
// start-up and instanced across the mountain.
import {hash,mix,biomeBlend} from './world.js';
import {Sculpt,blend,ease} from './sculpt.js';

const TAU=Math.PI*2,GOLDEN=TAU*.381966;
export const SNOW=[.935,.955,.975],SNOW_SHADE=[.83,.895,.955];
export const NEEDLE=[.215,.332,.258],NEEDLE_DEEP=[.100,.165,.142];
export const BARK=[.44,.35,.285],BARK_DARK=[.27,.215,.185];
const NEEDLE_TIP=[.350,.470,.318],HEART=[.82,.68,.49],RING=[.66,.50,.34];
const ROCK=[.52,.53,.55],ROCK_DARK=[.36,.37,.41];

// The conifers of the mountain by habit of growth: height and reach in metres,
// where the crown starts and how fast it tapers; how many whorls of how many
// boughs, and how loosely set; how boughs lift, sag, turn up at the tip and
// spread, how far their twigs hang, and how much snow they hold.
export const CONIFERS=[
 {h:5.15,r:1.38,foot:.40,taper:.86,whorls:12,arms:7.0,loose:.55,lift:.10,sag:.58,tip:.08,wide:.36,hang:.62,load:.74,bend:.09},          // Engelmann spruce, boughs hanging
 {h:5.95,r:1.06,foot:.22,taper:.72,whorls:16,arms:6.2,loose:.40,lift:.04,sag:.48,tip:.02,wide:.42,hang:.34,load:.94,bend:.07},          // subalpine fir, a narrow spire
 {h:4.60,r:1.72,foot:.28,taper:.98,whorls:10,arms:7.6,loose:.24,lift:.18,sag:.40,tip:.18,wide:.36,hang:.26,load:.76,bend:.05},          // silver fir, broad and layered
 {h:6.10,r:1.50,foot:.84,taper:.80,whorls:14,arms:6.6,loose:.80,lift:.12,sag:.66,tip:.06,wide:.36,hang:.70,load:.60,bend:.14,gaps:.24}, // old spruce, its trunk showing
 {h:4.75,r:1.52,foot:.46,taper:.84,whorls:12,arms:6.8,loose:.55,lift:.12,sag:.48,tip:.10,wide:.36,hang:.42,load:.64,bend:.55,wind:.62}, // shaped by the wind
 {h:4.55,r:1.66,foot:.50,taper:.58,whorls:10,arms:7.0,loose:.60,lift:.10,sag:.56,tip:.06,wide:.38,hang:.52,load:.80,bend:.10,broken:1}, // a veteran with a broken top
 {h:4.30,r:1.44,foot:.04,taper:.78,whorls:8,arms:6.6,loose:.45,lift:.10,sag:.60,tip:0,wide:.42,hang:.46,load:.80,bend:.12,young:1},     // young, half buried
 {h:3.85,r:1.36,foot:.04,taper:.84,whorls:7,arms:6.6,loose:.45,lift:.08,sag:.64,tip:0,wide:.44,hang:.50,load:.92,bend:.10,young:1,bow:.62}, // young, bowed under its snow
 {h:5.60,r:1.24,foot:.18,taper:.74,whorls:13,arms:6.2,loose:.40,lift:.04,sag:.74,tip:0,wide:.52,hang:.46,load:1.34,bend:.10},           // plastered white by storms, tall
 {h:4.75,r:1.56,foot:.20,taper:.86,whorls:11,arms:6.8,loose:.40,lift:.08,sag:.66,tip:0,wide:.50,hang:.42,load:1.28,bend:.12}            // and broad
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
// One conifer. Every level of detail draws the same boughs in the same places,
// only with fewer points on each, so a tree keeps its outline and its balance
// of snow and shade as it comes closer. Colours run from needle to snow by how
// deep the snow lies; the shader cuts that ramp to a crisp edge.
export function conifer(kind,level=0){
 const f=CONIFERS[kind],{h,r:rad,foot,load}=f,seed=371+kind*19,rnd=(i,k)=>hash(i,k,seed);
 // Conifers carry most of the triangles on the mountain, so they are written
 // straight into one flat buffer.
 const out=new Float32Array([190000,60000,14000][level]);let size=0;
 const crown=f.broken?h*.88:h-.12,lee=rnd(1,90)*TAU,side=rnd(2,90)*TAU;
 // The trunk leans, sways, gives to the wind or bows right over under its snow.
 const axis=y=>{const q=Math.max(0,y/h),lean=f.bend*Math.pow(q,1.5),bow=(f.bow||0)*q*q*q;return [Math.cos(lee)*lean+Math.cos(side)*bow+.05*Math.sin(y*1.5+seed),Math.sin(lee)*lean+Math.sin(side)*bow+.05*Math.sin(y*1.2+seed*2)]};
 const bent=p=>{const [x,z]=axis(p[1]);return [p[0]+x,p[1],p[2]+z]};
 const reach=q=>rad*Math.pow(1-q*.97,f.taper)*(1-.12*Math.pow(1-q,6))+.05;
 // The bough in hand. A point on it is given as [along, across, above, tilt,
 // snow, tone]: along in lengths of the spine, tilt the sideways lean of the
 // surface, tone from the shade at the trunk to the bright growth at the tips.
 let ca,sa,bx,by,bz,L,lift,sag,roll,fresh;
 const put=([v,w,up,tilt,snow,tone])=>{
  const slope=lift-2*sag*v+4*f.tip*v*v*v,x=.26+.34*(1-snow)-slope,z=tilt-roll,e=Math.hypot(x,z,1);
  out[size]=bx+ca*L*v-sa*w;out[size+1]=Math.max(f.young?-.17:-.05,by+L*(lift*v-sag*v*v+f.tip*v*v*v*v)+roll*w+up);out[size+2]=bz+sa*L*v+ca*w;
  out[size+3]=(ca*x-sa*z)/e;out[size+4]=1/e;out[size+5]=(sa*x+ca*z)/e;
  for(let q=0;q<3;q++){const green=NEEDLE_DEEP[q]+(fresh[q]-NEEDLE_DEEP[q])*tone;out[size+6+q]=green+(SNOW[q]-green)*snow}
  size+=9;
 };
 const tri=(a,b,c)=>{put(a);put(b);put(c)};
 // Fingers of twig spring from the spine and run forward, shorter to the tip.
 const spread=v=>1.9*Math.sqrt(v)*(1.12-v);
 const twig=(v,turn,len,wide,hang,snow,tone=1)=>{
  const c=Math.cos(turn)*len/L,w=Math.sin(turn)*len,o=Math.sign(turn),half=wide*.5;
  const root=[v,0,0,0,snow[0],.10*tone],tip=[v+c,w,-hang*len,o*.7,snow[2],tone],edge=k=>[v+c*.62-k*Math.sin(turn)*half/L,w*.62+k*Math.cos(turn)*half,-hang*len*.48,o*.35+k*.5,snow[1],.66*tone];
  tri(root,edge(-1),tip);tri(root,tip,edge(1));
 };
 for(let ring=0,i=0;ring<f.whorls;ring++){
  // A whorl for every year of growth, closer together as the tree slowed.
  const q=(1-Math.exp(-1.1*(ring+.4)/f.whorls))/(1-Math.exp(-1.1)),arms=Math.round(f.arms*(1-.42*q)),step=(crown-foot)/f.whorls*Math.exp(-1.1*q)*1.6;
  for(let arm=0;arm<arms;arm++,i++){
  const y=foot+(crown-foot)*q+(rnd(i,5)-.5)*step*f.loose;
  if(f.gaps&&q<.86&&rnd(i,1)<f.gaps*(.55+.9*Math.sin(y*2.6+seed)**2))continue;
  const a=(arm+ring*GOLDEN+(rnd(i,2)-.5)*.62)/arms*TAU,blown=f.wind?1-f.wind*(.5-.5*Math.cos(a-lee))+.12:1;
  ca=Math.cos(a);sa=Math.sin(a);[bx,bz]=axis(y);
  L=Math.max(.13,reach(q)*blown*(.78+.38*rnd(i,3)));by=y+L*.10;
  lift=f.lift+(rnd(i,6)-.5)*.18+q*q*.34;sag=f.sag*(.80+.40*rnd(i,7))*(1-.35*q);roll=(rnd(i,8)-.5)*.40;
  const light=(.78+.28*q)*(.88+.24*rnd(i,9));fresh=blend(NEEDLE,NEEDLE_TIP,.25+.75*rnd(i,10)).map(c=>c*light);
  // Snow lies unevenly: one bough has shed its load, the next carries one long
  // drift. Toward the top, where boughs are short, it closes into a white crown.
  const luck=rnd(i,11),bare=load<1.2&&luck<.17,crowned=bare?0:ease(.52,.80,q)*Math.min(1,load*1.3);
  const held=bare?.16:Math.max(luck>.86?1.05:Math.min(1.1,load*(.66+.56*rnd(i,24))),crowned),W=L*f.wide*(.90+.28*rnd(i,4)+.25*q+.30*crowned),hang=f.hang*(.75+.5*rnd(i,12));
  const thick=(.030+.062*L)*Math.min(1.3,held*1.25),along=[Math.min(1,.30+held),Math.min(.97,.06+.56*held+(load>1.2?.30:0)+.25*crowned),load>1.2?.34:.30*crowned];
  const detail=level+(L<[.34,.42,0][level]?1:0);
  if(detail===0){
   const pairs=Math.max(5,Math.min(9,Math.round(L*8.5))),gap=.80/pairs;
   for(let k=0;k<pairs*2;k++){
    const v=.13+gap*(k*.5+.30*(rnd(i*20+k,20)-.5)),o=k%2?1:-1,r=rnd(i*20+k,22);
    twig(v,o*(1.10-.56*v+(rnd(i*20+k,21)-.5)*.30),W*spread(v+.06)*(.78+.44*r),gap*L*.86,hang*(.7+.6*r),along,.72+.28*r);
   }
   twig(.84,.05*(rnd(i,23)-.5)+.001,L*.26,gap*L,.10,[along[1],along[1]*.5,0]);
   // The snow lies along the spine as one pillow and thins out over the fingers.
   const cover=.46+.46*Math.min(1,held)+.08*rnd(i,13),span=(.24+.24*held)*(.8+.4*rnd(i,15))+.34*crowned,edge=held<.5?.34:.64+.24*crowned;
   const row=j=>[-1,-.6,0,.6,1].map((u,k)=>{
    const v=.05+[0,.24,.50,.78,1][j]*cover,b=W*spread(v)*span*[0,1,1.05,1,.66][j]*(.84+.32*rnd(i*8+k*3+j,16));
    return [v,u*b,.012+thick*[.2,.86,1,.74,.12][j]*[0,.84,1,.84,0][k]-hang*Math.abs(u)*b*.9,u*1.15,j===4?edge*.92:[edge,.97,1,.97,edge][k]*(j?1:.8),.55];
   });
   for(let j=1,last=row(0);j<5;j++){
    const next=row(j);
    for(let k=0;k<4;k++)if(j<2)tri(last[2],next[k],next[k+1]);else{tri(last[k],next[k],next[k+1]);tri(last[k],next[k+1],last[k+1])}
    last=next;
   }
  }else if(detail===1){
   // The same bough as one notched skin.
   const spine=[[.04,0,thick*.3,0,along[0]*.8,.08],[.42,0,thick,0,along[0],.30],[.78,0,thick*.7,0,along[0]*.94,.40]],end=[1.06,0,-.02*L,0,0,1];
   for(const o of [-1,1]){
    const rim=[];
    for(let k=0;k<3;k++){
     const v=.17+.27*k+(o>0?.05:0),turn=1.06-.50*v,len=W*spread(v+.06)*(.92+.2*rnd(i*20+k*4,22)),c=Math.cos(turn)*len/L,w=o*Math.sin(turn)*len;
     rim.push([v+c,w,-hang*len,o*.7,along[2],1]);if(k<2)rim.push([v+.20+c*.45,w*.58,-hang*len*.5,o*.45,along[1]*.8,.45]);
    }
    tri(spine[0],rim[0],rim[1]);tri(spine[0],rim[1],spine[1]);tri(spine[1],rim[1],rim[2]);tri(spine[1],rim[2],rim[3]);tri(spine[1],rim[3],spine[2]);tri(spine[2],rim[3],rim[4]);tri(spine[2],rim[4],end);
   }
  }else{
   // And as a folded leaf.
   const back=[.46,0,thick,0,along[0],.35],root=[.03,0,0,0,along[0]*.7,.08],end=[1.04,0,-.03*L,0,along[2],1],rim=o=>[.60,o*W*.74,-hang*W*.62,o*.8,along[2]*.8,.85];
   for(const o of [-1,1]){tri(root,rim(o),back);tri(rim(o),end,back)}
  }
  // Bare twigs in the shade beneath close the view through to the trunk.
  if(level<2&&L>.3)for(const o of level?[i%2?1:-1]:[-1,1])twig(.02,o*(.45+.6*rnd(i,17+o)),L*(.56+.24*rnd(i,27+o)),L*.34,.62,[0,0,0],.42);
  }
 }
 // The trunk, and round it the dark tangle of dead twigs no daylight gets through.
 const s=new Sculpt(),girth=.085+.023*h,stem=f.broken?h*.985:h*.93,around=[8,6,4][level];
 s.lathe([[girth*1.3,-.12],[girth,.24],[girth*.62,h*.5],...(f.broken?[[girth*.40,h*.90],[girth*.30,stem],[0,stem-.10]]:[[.02,stem]])],null,{around,
  warp:p=>{const o=bent(p);return f.broken&&p[1]>stem-.01?[o[0],o[1]+.20*Math.sin(Math.atan2(p[2],p[0])*2+1),o[2]]:o},paint:(p,v,a,j)=>f.broken&&j>3?blend(RING,HEART,.4):blend(BARK_DARK,BARK,.30+.6*Math.sin(a*3+p[1]*2)**2)});
 s.lathe([.02,.3,.62,.93].map((q,j)=>[reach(q)*(f.gaps?.07:.12)*(j%2?1:.8)+.02,foot+.10+(crown-foot-.16)*q]),null,{around:[7,6,4][level],warp:bent,paint:()=>NEEDLE_DEEP.map(v=>v*.8)});
 if(!f.broken&&level<2)s.lathe([[.065,0],[.04,.28],[0,.58]],null,{base:[0,h-.50,0],around:level?4:6,warp:bent,paint:(p,v)=>blend(NEEDLE,SNOW,v<.3?.9:.1)});
 // Snow drifts up round the foot and runs out level. The young stand in it to their waists.
 const heap=f.young?1.10:.62,rise=f.young?.38:.13;
 if(level<2)s.lathe([[heap*1.5,f.young?-.36:-.19],[heap*1.12,f.young?-.18:-.13],[heap*.74,rise*.30],[heap*.36,rise*.86],[0,rise]],null,{around:level?8:14,shape:a=>1+.10*Math.sin(a*3+seed),paint:()=>SNOW});
 const mesh=new Float32Array(size+s.data.length);mesh.set(out.subarray(0,size));mesh.set(s.data,size);return mesh;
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
