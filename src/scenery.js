// Trees, boulders and deadfall under a winter's snow. Shapes are built once at
// start-up and instanced across the mountain.
import {hash,mix,biomeBlend} from './world.js';
import {Sculpt,blend,ease,hew} from './sculpt.js';
import {norm,dot} from './math.js';

const TAU=Math.PI*2,GOLDEN=TAU*.381966;
export const SNOW=[.935,.955,.975],SNOW_SHADE=[.83,.895,.955];
// What lies on the ground has the tone of the slope around it.
const DRIFT=[.940,.948,.955],SHADED=[.62,.72,.85];
export const NEEDLE=[.215,.332,.258],NEEDLE_DEEP=[.100,.165,.142];
export const BARK=[.44,.35,.285],BARK_DARK=[.27,.215,.185];
const NEEDLE_TIP=[.350,.470,.318],HEART=[.82,.68,.49],RING=[.66,.50,.34];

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
 if(v===5&&o.scale<1.15)return r*7%1<.5?1:3;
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
   // The same bough as one skin, notched to its fingers.
   const spine=[[.04,0,thick*.3,0,along[0]*.8,.08],[.42,0,thick,0,along[0],.30],[.78,0,thick*.7,0,along[0]*.94,.40]],end=[1.07,0,-.02*L,0,0,1],n=L>.72?4:3;
   for(const o of [-1,1]){
    const rim=[];
    for(let k=0;k<n;k++){
     const v=.15+.80/n*k+(o>0?.05:0),turn=1.04-.52*v,len=W*spread(v+.06)*(.94+.24*rnd(i*20+k*4,22)),c=Math.cos(turn)*len/L,w=o*Math.sin(turn)*len;
     rim.push([v+c,w,-hang*len,o*.7,along[2],1]);if(k<n-1)rim.push([v+.62/n+c*.36,w*.46,-hang*len*.38,o*.40,along[1]*.85,.40]);
    }
    // Each stretch of the spine feeds its share of the rim.
    let at=0;tri(spine[0],rim[0],rim[1]);
    for(let k=1;k<rim.length;k++){
     const to=k<rim.length*.42?0:k<rim.length*.80?1:2;
     while(at<to){tri(spine[at],rim[k],spine[at+1]);at++}
     tri(spine[at],rim[k],rim[k+1]||end);
    }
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
 const s=new Sculpt(),girth=.085+.023*h,stem=f.broken?h*.94:h*.93,around=[8,6,4][level];
 s.lathe([[girth*1.3,-.12],[girth,.24],[girth*.62,h*.5],...(f.broken?[[girth*.42,h*.86],[girth*.34,stem],[0,stem-.12]]:[[.02,stem]])],null,{around,
  warp:p=>{const o=bent(p);return f.broken&&p[1]>stem-.01?[o[0],o[1]+.20*Math.sin(Math.atan2(p[2],p[0])*2+1),o[2]]:o},paint:(p,v,a,j)=>f.broken&&j>3?[.47,.38,.30]:blend(BARK_DARK,BARK,.30+.6*Math.sin(a*3+p[1]*2)**2)});
 s.lathe([.02,.3,.62,.93].map((q,j)=>[reach(q)*(f.gaps?.07:.12)*(j%2?1:.8)+.02,foot+.10+(crown-foot-.16)*q]),null,{around:[7,6,4][level],warp:bent,paint:()=>NEEDLE_DEEP.map(v=>v*.8)});
 if(!f.broken&&level<2)s.lathe([[.065,0],[.04,.28],[0,.58]],null,{base:[0,h-.50,0],around:level?4:6,warp:bent,paint:(p,v)=>blend(NEEDLE,SNOW,v<.3?.9:.1)});
 // Snow drifts up round the foot and runs out level. The young stand in it to their waists.
 const heap=f.young?.76:.60,rise=f.young?.30:.12;
 if(level<2)s.lathe([[heap,-.19],[heap*.80,-.05],[heap*.52,rise*.55],[heap*.24,rise*.92],[0,rise]],null,{around:level?8:14,shape:a=>1+.10*Math.sin(a*3+seed),paint:()=>DRIFT});
 const mesh=new Float32Array(size+s.data.length);mesh.set(out.subarray(0,size));mesh.set(s.data,size);return mesh;
}
// The six kinds the generator plants, near or, with `lod`, in outline.
export const spruce=(variant,lod=false)=>conifer(variant,lod?2:0);

// Granite parts along flat joints, so a rock here is what a few planes leave standing. Each plane is
// [azimuth, lean, reach, tone]: azimuth in degrees from straight down the trail, lean from upright (0)
// to level (90), and reach how far it stands out at the level of the ground or, for a top, its height
// over the middle. Planes over 40 degrees hold snow.
const DEG=Math.PI/180,HOLDS=Math.sin(40*DEG);
export function joints([ox,oz,...planes]){
 return planes.map(([azimuth,lean,reach,tone=.5])=>{
  const c=Math.cos(lean*DEG),n=[Math.sin(azimuth*DEG)*c,Math.sin(lean*DEG),Math.cos(azimuth*DEG)*c];
  return {n,tone,d:reach*(lean<60?c:n[1])+n[0]*ox+n[2]*oz};
 });
}
// Frost has knocked a few corners off.
export function chipped(planes,seed,count,size){
 const corners=[],rnd=(i,k)=>hash(i,k,seed);
 for(const f of hew(planes))for(const p of f.loop)if(p[1]>.2&&corners.every(q=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])>.02))corners.push(p);
 const picked=corners.map((p,i)=>[rnd(i,1),p]).sort((a,b)=>a[0]-b[0]).slice(0,count);
 return [...planes,...picked.map(([,p],i)=>{
  const n=norm(planes.reduce((m,f)=>Math.abs(dot(f.n,p)-f.d)<.004?m.map((v,k)=>v+f.n[k]*(.5+rnd(i*3+k,2))):m,[0,.1,0]));
  return {n,d:dot(n,p)-size*(.45+.9*rnd(i,3)),tone:.2+.8*rnd(i,4),chip:1};
 })];
}
// Snow lies over the faces of a block that look to the sky as one soft sheet. Where the stone falls away
// it ends in a thick round edge, `bare` metres short of the brink, or up to twice `ragged` more. It runs
// on up to a neighbouring block. Given a `ground`, it hangs down the back of the rock (-Z, uphill) to that.
export function snowcap(s,planes,{seed=1,thick=.10,bare=0,ragged=thick*.26,ground,beside=[],lod=false,around=lod?9:24,tones=[SHADED,DRIFT]}={}){
 const beds=planes.filter(f=>f.n[1]>HOLDS),walls=planes.filter(f=>f.n[1]<=HOLDS),over=(f,x,z)=>(f.d-f.n[0]*x-f.n[2]*z)/f.n[1];
 const top=(x,z)=>Math.min(...beds.map(f=>over(f,x,z))),soft=(a,b,k)=>Math.max(a,b)+Math.log(1+Math.exp(-k*Math.abs(a-b)))/k,round=(x,z)=>beds.map(f=>over(f,x,z)).reduce((a,b)=>-soft(-a,-b,16));
 const within=(block,x,y,z)=>block.every(f=>f.n[0]*x+f.n[1]*y+f.n[2]*z<f.d);
 // What is at a spot: the bed (0), the brink (1), a neighbour (2) or solid ground (3).
 const spot=(x,z)=>{const y=top(x,z);return !within(walls,x,y,z)?1:beside.some(b=>within(b,x,y+.02,z))?2:ground&&y+thick<ground(x,z)-.12?3:0};
 // The sheet is drawn from the place that lies deepest inside the bed.
 const open=[],shut=[],corners=hew([...planes,{n:[0,-1,0],d:.25}]).filter(f=>f.n[1]>HOLDS).flatMap(f=>f.loop),N=14;
 if(!corners.length)return;
 const [x0,x1,z0,z1]=[0,2].flatMap(k=>[Math.min(...corners.map(p=>p[k])),Math.max(...corners.map(p=>p[k]))]);
 for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){const x=x0+(x1-x0)*i/N,z=z0+(z1-z0)*j/N;(i%N&&j%N&&!spot(x,z)?open:shut).push([x,z])}
 if(!open.length)return;
 let cx=0,cz=0,room=0;for(const [x,z] of open){const d=Math.min(...shut.map(q=>(q[0]-x)**2+(q[1]-z)**2));if(d>room){room=d;cx=x;cz=z}}
 const rays=Array.from({length:around},(_,i)=>{
  const a=i/around*TAU,x=Math.cos(a),z=Math.sin(a),at=r=>spot(cx+x*r,cz+z*r);let near=0,far=.07;
  while(far<4&&!at(far)){near=far;far+=.07}
  for(let k=0;k<6;k++){const m=(near+far)/2;if(at(m))far=m;else near=m}
  return {x,z,a,r:near,end:at(far)};
 });
 const at=(list,i)=>list[(i+around)%around],spread=list=>list.map((k,i)=>k/2+(at(list,i-1)+at(list,i+1))/4);
 spread(spread(rays.map(q=>ground&&q.end===1?ease(0,.6,-q.z)*ease(-.02,-.35,cz+q.z*q.r):0))).forEach((k,i)=>{const q=rays[i];q.brink=q.r;q.hang=q.end===1?k:0});
 for(const q of rays)if(q.end===1)q.r-=Math.min(q.r*.5,bare+ragged*(1+.6*Math.sin(q.a*3+seed)+.4*Math.sin(q.a*5+seed*2.1)));
 // No tongues: a stretch reaches little further than the ones beside it.
 for(let pass=0;pass<2;pass++)rays.map((q,i)=>1.35*Math.min(at(rays,i-1).r,at(rays,i+1).r)+.04).forEach((most,i)=>{const q=rays[i];if(q.r>most){q.r=most;q.end=1}});
 rays.map((q,i)=>(at(rays,i-1).r+at(rays,i+1).r)/4+q.r/2).forEach((r,i)=>{rays[i].r=Math.min(rays[i].r,r)});
 for(const q of rays)q.r+=(q.brink-q.r)*q.hang;
 // How far out the wall below the brink stands at a height.
 const wall=(q,y)=>Math.min(...walls.map(({n,d})=>{const out=n[0]*q.x+n[2]*q.z;return out>.01?(d-n[0]*cx-n[1]*y-n[2]*cz)/out:9}));
 const last=lod?2:6,lean=norm([round(cx-.02,cz)-round(cx+.02,cz),.04,round(cx,cz-.02)-round(cx,cz+.02)]);
 s.surface(around,last,(u,v,i,j)=>{
  const q=rays[i%around],b=Math.min(thick*.75,q.r*.22),on=(r,h)=>{const x=cx+q.x*r,z=cz+q.z*r;return [x,round(x,z)+thick*h,z]};
  let p=on(q.r-(lod?[q.r,q.r*.3,0]:[q.r,q.r*.55,q.r*.28,b,b*.5,b*.17,0])[j],q.end===1?(lod?[1,1,-.25]:[1,1,1,.96,.78,.45,-.25])[j]:1);
  if(q.hang){
   const k=(lod?[0,0,1]:[0,0,0,0,.34,.68,1])[j],y0=on(q.r,.9)[1],foot=Math.min(1,wall(q,y0-.6)+.28),low=ground(cx+q.x*foot,cz+q.z*foot)-.05,y=y0+(low-y0)*q.hang*k;
   const r=Math.max(q.r,wall(q,y))+(j===last?.32*q.hang**2-.04:thick*(.3+.6*ease(0,.6,q.hang)));
   p=blend(p,k?[cx+q.x*r,y,cz+q.z*r]:on(q.r*(lod?[0,.95]:[0,.45,.80,.98])[j],1),ease(0,.3,q.hang));
  }
  return {p,out:lean,c:blend(tones[1],tones[0],q.end!==1?0:(1-q.hang)*(lod?j*.3:ease(last-3,last-1,j)))};
 });
}
// Snow that lies along the slope takes the light as the slope does, so it has no outline where it runs
// out. `own` is the share its own shape keeps in that, by place and by how far it faces up.
export function settled(s,fall,draw,own){
 const from=s.data.length;draw();
 for(let i=from;i<s.data.length;i+=9){
  const k=own(...s.data.slice(i,i+3),s.data[i+4]),n=norm([3,4,5].map((c,q)=>s.data[i+c]*k+[0,1,fall][q]*(1-k)));
  for(let q=0;q<3;q++)s.data[i+3+q]=n[q];
 }
}
// Round a rock the wind packs a low drift against the uphill side, which thins out along both flanks,
// and scours the front bare. At the back it runs out gently, everywhere else it dives, so it shows no
// edge whatever the slope there really does; `fall` is what it drops in a metre, about. Steep ground
// holds no snow below the rock.
const drifted=(fall,seed)=>(x,z)=>{
 const r=Math.hypot(x,z)||.01,a=Math.atan2(x,-z),back=ease(-.45,.9,Math.cos(a-.3)),ripple=Math.sin(a*3+seed)+.8*Math.sin(a*5+seed*2.3);
 const crest=(fall<.3?.03:-.12)*(1-back)+.13*back+.014*ripple,deep=.5-.40*back,wide=.78-(.28-.11*Math.sin(a*2+seed*1.3))*back;
 return -z*(fall<.3?fall:fall+.9*ease(-.2,.5,z))+(crest+deep)*Math.exp(-((Math.max(0,r-.55)/wide)**2))-deep-.6*ease(1.25,1.55,r);
};
// Four boulders, each one block or a few that split from it: a slab with a broken front, a stone frost
// has parted in two, a ridge with a shoulder, and a cluster. At the ground they fill the circle that
// stops a rider, and they stand about as high as each other.
const BOULDERS=[
 [[0,0,[12,6,.74,.40],[-36,9,.66,.62],[62,9,.77,.85],[110,19,.78,.22],[150,33,.86,.50],[-84,12,.77,.95],[-128,27,.80,.45],[6,37,1.30,.75],[-169,30,.80,.55],[186,65,.71,.60]],[-.34,.32,[-20,10,.38,.70],[-64,13,.37,.35],[-108,18,.40,.50],[60,12,.44,.50],[150,10,.40,.50],[-46,68,.37,.60]]],
 [[-.20,0,[-6,6,.74,.35],[80,3,.28,.10],[-50,10,.66,.70],[-86,14,.59,.92],[-138,28,.69,.40],[176,44,.90,.65],[-158,67,.69,.60]],[.40,.04,[-100,2,.20,.10],[94,15,.40,.30],[52,11,.42,.85],[10,8,.68,.55],[126,26,.52,.65],[162,38,.82,.45],[24,35,1.04,.60],[128,68,.60,.70]]],
 [[0,0,[34,23,.70,.55],[-14,8,.80,.35],[-62,13,.78,.92],[-104,24,.82,.60],[84,17,.79,.25],[126,20,.82,.55],[168,34,.86,.40],[-146,50,.83,.65]],[.34,.34,[14,7,.42,.72],[42,9,.37,.85],[74,10,.40,.30],[-30,6,.36,.50],[110,14,.40,.50],[200,10,.40,.50],[58,72,.46,.65]]],
 [[-.22,-.12,[-14,7,.70,.40],[-54,11,.62,.78],[74,13,.42,.85],[134,27,.66,.30],[-172,45,.80,.65],[-130,27,.63,.50],[-92,13,.58,.95],[-18,36,1.24,.70],[168,67,.74,.60]],[.40,.02,[22,9,.47,.75],[88,16,.40,.25],[126,26,.52,.80],[160,38,.78,.55],[-85,8,.36,.40],[112,68,.56,.65]],[.04,.47,[8,11,.32,.90],[-36,15,.38,.55],[-78,17,.41,.35],[60,13,.39,.60],[180,20,.30,.50],[-62,70,.38,.70]]]
];
// Where a drift runs out it is marked by a trace of green, which nothing else white has: the shader lets
// the slope show through there and puts the tone right.
const GRANITE=[.550,.538,.516],GRANITE_DARK=[.405,.412,.430],FOOT=[.80,.86,.935],THIN=[.940,.985,.955];
export function boulder(variant,lod=false,{steep=false}={}){
 const s=new Sculpt(),v=variant%4,fall=steep?.42:.17,ground=drifted(fall,v*1.9),blocks=BOULDERS[v].map(joints),floor={n:[0,-1,0],d:steep?1.05:.55};
 blocks.forEach((planes,i)=>{
  s.stone(hew([...lod?planes:chipped(planes,811+v*17+i,i?2:4,i?.05:.08),floor]).filter(f=>f.n[1]>-.9),{edge:lod?0:.028,paint:(p,f,worn)=>blend(GRANITE_DARK,GRANITE,f.tone).map(c=>c*(1-.40*ease(.40,-.35,p[1]))*(1+.16*worn))});
  settled(s,fall,()=>snowcap(s,planes,{seed:v*5+i*2+1,thick:i?.075:.095,ground,beside:blocks.filter(b=>b!==planes),lod,around:lod?i?7:9:i?16:26}),(x,y,z)=>ease(0,.30,y-ground(x,z)));
 });
 settled(s,fall,()=>s.surface(lod?9:26,lod?2:6,(u,t,i,j)=>{
  const a=u*TAU,r=(lod?[.55,.95,1.45]:[.48,.66,.80,.92,1.05,1.20,1.45])[j],x=r*Math.sin(a),z=r*Math.cos(a);
  const y=ground(x,z),thin=1-ease(.01,.07,y+z*fall);
  return {p:[x,y,z],out:[0,1,0],c:thin?blend(DRIFT,THIN,thin):blend(FOOT,DRIFT,ease(.66,.86,r))};
 }),(x,y,z)=>.7*(1-ease(.66,1.05,Math.hypot(x,z))));
 return s.finish();
}

// Bark in long plates, for trunks lying along +Z.
const plates=(angle,z,seed)=>.45+.55*Math.sin(angle*7+1.6*Math.sin(z*1.3+seed))*Math.sin(z*2.3+angle*2+seed);
// A trunk the wind brought down, or a saw: ridged bark, limbs snapped short,
// a long drift of snow on its back that has slid off here and there.
export function fallenLog(variant,lod=false){
 const s=new Sculpt(),half=2.02,girth=z=>.335-.045*(z+half)/(2*half)*(variant?1.6:1),bend=z=>.05*Math.sin(z*.9+variant*2),y0=z=>girth(z)*.90,rows=lod?6:13,around=lod?8:16;
 const seed=variant*3.7+1,ragged=k=>k*(variant?.26:.0)*(.4+.6*Math.sin(k*9)**2);
 s.surface(around,rows+2,(u,t,i,j)=>{
  const angle=u*TAU,end=j===0?-1:j===rows+2?1:0,z=end?end*half:-half+(j-1)/rows*2*half,r=girth(z)*(1+(lod?0:.045*Math.sin(angle*7+1.6*Math.sin(z*1.3+seed))+.03*Math.sin(z*3.1+angle*2))),splinter=j===rows+1&&variant?.20*Math.sin(angle*5+1)*Math.sin(angle*2):0;
  const q=end?0:1,wood=blend(RING,HEART,.5+.5*Math.sin(angle*3));
  return {p:[bend(z)+r*q*Math.cos(angle),y0(z)+r*q*Math.sin(angle),z+splinter-(end?end*.02:0)],out:end?[0,0,end]:[Math.cos(angle),Math.sin(angle),0],c:end?wood:blend(BARK_DARK,BARK,plates(angle,z,seed))};
 });
 // The sawn or torn faces, a little proud of the bark so that their edge is crisp.
 for(const end of [-1,1])s.surface(around,lod?1:3,(u,t)=>{const angle=u*TAU,r=girth(end*half)*.93*t;return {p:[bend(end*half)+r*Math.cos(angle),y0(end*half)+r*Math.sin(angle),end*(half+.012)],out:[0,0,end],c:blend(RING,HEART,.45+.55*Math.sin(t*15))}});
 const deep=(u,z)=>(.15*(1-Math.abs(u)**2.6)*ease(-.35,.25,Math.sin(z*1.45+seed*1.7)+.55*Math.sin(z*3.3+seed)+.35)-.035)*ease(half+.02,half-.16,Math.abs(z))-.03*ease(half-.16,half,Math.abs(z));
 s.surface(lod?4:7,lod?8:20,(u,t)=>{
  const w=u*2-1,z=(t*2-1)*half,over=w*1.12+.12*Math.sin(z*1.7+seed),r=girth(z)+deep(w,z);
  return {p:[bend(z)+r*Math.sin(over),y0(z)+r*Math.cos(over),z],out:[Math.sin(over)*.6,1,0],c:blend(SNOW_SHADE,SNOW,ease(-.01,.07,deep(w,z)))};
 },{wrap:false});
 for(const [z,side,up,long] of variant?[[-1.1,1,.55,.40],[.35,-1,.35,.52],[1.25,1,.75,.30]]:[[-.75,-1,.60,.44],[.95,1,.45,.36]]){
  const r=girth(z),x=bend(z)+side*r*.72,y=y0(z)+r*.5;
  s.limb([x,y,z],[x+side*long*(1-up*.5),y+long*up,z+long*.35],.068,.040,null,{around:lod?5:8,paint:(p,v)=>v>.84?HEART:blend(BARK_DARK,BARK,.3)});
 }
 return s.finish();
}

// A stump on flared roots, under a thick round cap of snow that has slipped to
// one side and shows a crescent of the sawn rings.
export function stump(variant,lod=false){
 const s=new Sculpt(),r=.40+variant*.05,top=.50+variant*.05,around=lod?10:22,flare=a=>.5+.5*Math.cos(5*a+variant*1.3),tilt=(x,z)=>top+.07*x/r-.04*z/r;
 s.lathe([[r*1.75,-.20],[r*1.42,.02],[r*1.10,.16],[r*.98,.32],[r*.95,top],[r*.90,top+.02]],null,{around,
  shape:(a,row)=>row<3?1-.30*(1-flare(a))*[1,1,.45][row]:1+.03*Math.sin(a*9),warp:p=>p[1]>.4?[p[0],p[1]-top+tilt(p[0],p[2]),p[2]]:p,
  paint:(p,v,a,row)=>row>4?RING:blend(BARK_DARK,BARK,.35+.5*Math.sin(a*9+p[1]*3)*Math.sin(a*4+p[1]*7)+.25*flare(a))});
 s.surface(around,lod?2:5,(u,t)=>{const a=u*TAU,q=r*.90*t,x=q*Math.cos(a),z=q*Math.sin(a);return {p:[x,tilt(x,z)+.022,z],out:[0,1,0],c:blend(RING,HEART,.5+.5*Math.sin(t*22+.4*Math.sin(a*3)))}});
 // The cap overhangs on the side it slipped to.
 const [dx,dz]=variant?[-.10,.06]:[.09,.07];
 s.lathe([[r*.78,.0],[r*.90,.05],[r*.86,.13],[r*.62,.205],[r*.30,.235],[0,.24]],null,{base:[dx,top+.0,dz],around:lod?9:18,shape:a=>1+.07*Math.sin(a*2+variant*2)+.04*Math.sin(a*5),warp:p=>[p[0],p[1]+tilt(p[0],p[2])-top+.02,p[2]],paint:(p,t,a,j)=>j<1?SNOW_SHADE:SNOW});
 return s.finish();
}
