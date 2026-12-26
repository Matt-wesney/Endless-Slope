// The same meshes are used for riding, photographs and the walkable
// interior. All profiles are in rig space, with +Z forwards and Y up.
import {Sculpt,blend,ease,hex} from './sculpt.js';
import {norm,cross} from './math.js';

const TAU=Math.PI*2,{cos,sin}=Math;
const colour=c=>typeof c==='string'?hex(c):c;
const dye=(c,n)=>colour(c).map(x=>x*n);
const red='c23d2e',wine='7b2824',blue='225363',teal='30747b',ocean='143643';
const charcoal='202637',black='141723',brass='f8b650',honey='e9a02c',ivory='ffeaca',snow='fff7df';
const hide='9f5030',tan='d88b4b',hair='51291e',root='301e20',face='f3b58c',flush='e37b65';

// The legs both files share. The ankle turns low inside the boot and the hips hang below the hem,
// so a leg folds where two round forms overlap and never opens up. `sole` is the height of each deck.
export const LEG={sole:{ski:.095,board:.085},ankle:[0,.15,-.026],shin:.445,thigh:.405,hip:[.128,-.05]};

// Keep the same dyes across parts that move independently. The pack, cap
// and trailing scarf carry each palette through to the downhill camera.
// Forty pixels tall and seen from above, a rider is a cap, bright shoulders,
// one band across chest and sleeves, and two legs that must not sink to black.
const ember={
 shell:'cd352a',yoke:'f4663c',band:ivory,seam:wine,folds:['a93126','b5372a','bb3429','b2372a','b3352b','b63827'],
 pants:'337d9c',pad:'225f7c',reinforcement:ocean,piping:'62b3bd',knit:ivory,stripe:teal,hat:'f1a92c',boot:'a9632f',glove:'b0692f',
 webbing:ocean,edge:'4aa3a6',canvas:'2c8790',flap:'226f7a',pocket:'379aa0',gusset:'286780'
};
const spruce={
 shell:'12908c',yoke:'62d2ba',band:'fff0d2',seam:'11434e',folds:['146d6e','127b7d','17706f','187572','176c72','176a6e'],
 pants:'90557c',pad:'6c3d62',reinforcement:'3a2943',piping:'ee93a3',knit:'c4385b',stripe:ivory,hat:'dd4768',boot:'c07a4e',glove:'a94a52',
 webbing:'633529',edge:'edaa56',canvas:'df8534',flap:'f3a743',pocket:'cb672d',gusset:'b5522b'
};

// Profiles have separate widths and depths, with a centre offset for the
// weight of the garment. Fold peaks and seam troughs have distinct dyes.
function cut(s,rows,base,n=16,tailor=null){
 const p=rows.length-1;
 s.surface(n,p,(u,v,i,j)=>{
  const [h,x,z,offset=0,c=base]=rows[j],a=u*TAU;
  let point=[x*sin(a),h,z*cos(a)+offset],tint=colour(c);
  if(tailor)[point,tint]=tailor(point,tint,a,j,v);
  return {p:point,out:[sin(a),j===0?-1:j===p?1:0,cos(a)],c:colour(tint)};
 });
}
function bead(s,p,r,c,around=10,up=6,warp){
 s.ball(p,r,c,{around,up,warp});
}
function trim(s,points,r,c,around=6){
 s.rope(points,r,c,{around});
}
function panel(s,p,size,c,soft=.39,warp,around=16,up=8){
 s.block(p,size,c,{soft,warp,around,up});
}
function grip(s,a,b,r,c){s.limb(a,b,r,r,c,{around:7})}
function buckle(s,x,y,z,size=.047){
 panel(s,[x,y,z],[size,size*.84,.018],brass,.22,null,8,4);
 panel(s,[x,y,z-.011],[size*.69,size*.49,.009],hide,.23,null,8,4);
}
// Set a finished piece on a curved surface: `out` points away from it, `along` runs across it.
function mount(s,build,at,out,along){
 const b=new Sculpt();build(b);
 const z=norm(out),y=norm(cross(z,along)),x=cross(y,z),mesh=b.finish(),turn=(i,k)=>x[k]*mesh[i]+y[k]*mesh[i+1]+z[k]*mesh[i+2];
 for(let i=0;i<mesh.length;i+=9)s.data.push(...at.map((v,k)=>v+turn(i,k)),...at.map((v,k)=>turn(i+3,k)),mesh[i+6],mesh[i+7],mesh[i+8]);
}
// A brass frame with a leather tongue through it.
function clasp(s,w,h){
 panel(s,[0,0,0],[w,h,.017],brass,.3,null,12,5);
 panel(s,[0,0,.006],[w*.62,h*.5,.012],hide,.34,null,8,4);
}
function mountain(s,x,y,z,size,sign){
 // Leather patch and enamel mountain mark, readable even on the pack.
 panel(s,[x,y,z],[size*1.28,size,.018],hide,.24,null,12,6);
 for(const [u,v,r] of [[-.145,0,.32],[.198,-.061,.21]]){
  const line=[[-r,-.159],[0,r],[r,-.159]].map(([a,b])=>[x+(u+a)*size,y+(v+b)*size,z+sign*.013]);
  trim(s,line,.052*size,ivory);
 }
}

function jacket(s,kit,packed){
 const {shell,yoke,band,seam,folds,knit,stripe,pants}=kit;
 // Offset the rear yoke, round the shoulders and pull in the hem.
 bead(s,[0,-.042,-.01],[.216,.124,.156],pants,24,12);
 cut(s,[
  [.03,.02,.02,0,seam],[-.004,.2,.14,0,seam],[-.012,.246,.177,0,seam],[-.006,.262,.193,0,seam],[.022,.268,.2,0,seam],[.028,.266,.199,0,seam],
  [.032,.272,.204],[.067,.277,.212],[.108,.262,.196,0,folds[0]],
  [.132,.273,.208],[.19,.269,.201],[.229,.256,.184,0,folds[1]],
  [.25,.264,.204],[.318,.269,.21],[.353,.257,.196,0,folds[2]],
  [.373,.272,.21],[.380,.274,.211],[.384,.276,.212,0,band],[.434,.284,.218,0,band],[.438,.283,.217],[.473,.267,.199,0,folds[3]],
  [.491,.277,.205,0,yoke],[.526,.283,.187],[.58,.238,.161],[.607,.155,.124],[.612,.04,.04]
 ],shell,36,([x,y,z],c,a)=>{
  // The hem is cut high over the thighs and long behind. Above it the quilting takes over.
  const cloth=ease(.03,.13,y),tail=ease(.27,.0,y),low=Math.min(0,cos(a));
  return [[x,y+tail*(.07*cos(a)-.032*low*low)+cloth*(.012*sin(3*a+y*7)-.011*cos(a*2)),z+cloth*.004*sin(a*7+y*27)],dye(c,.97+cloth*.074*sin(a*4+y*13)+.03*cos(a))];
 });
 // Wind flap, zip, chest pocket and slant pockets.
 const zip=[[.064,.199],[.082,.204],[.104,.208],[.134,.2165],[.178,.207],[.234,.203],[.324,.217],[.418,.223],[.501,.214],[.557,.193]];
 for(const k of [-1,1]){
  trim(s,zip.map(([y,z])=>[k*.016,y,z-.003]),.011,seam);
  const welt=[[k*.216,.108,.131],[k*.202,.142,.149],[k*.178,.186,.163],[k*.156,.228,.173]];
  tape(s,welt,.036,.007,seam,seam,([x,y,z])=>[x*13,0,z*24]);
  trim(s,welt.map(([x,y,z])=>[x*1.035,y,z*1.045]).slice(0,4),.0034,brass,5);
 }
 trim(s,zip.map(([y,z])=>[0,y,z]),.007,ivory);
 grip(s,[.019,.457,.227],[.009,.521,.228],.01,brass);
 panel(s,[.103,.405,.202],[.117,.084,.028],seam,.25,(p,d)=>[p[0],p[1],p[2]-.024*d[0]],12,6);
 trim(s,[[.057,.423,.234],[.159,.423,.194]],.005,ivory);
 if(packed)rucksack(s,kit);
 // Folded hood and striped merino neck warmer.
 cut(s,[[.432,.106,.097,-.136],[.481,.204,.119,-.139],[.538,.231,.136,-.111],[.617,.186,.152,-.066],[.635,.115,.084,-.062]],seam,20,
  ([x,y,z],c,a)=>[[x,y+.045*cos(a),z],dye(shell,.75+.19*sin(4*a))]);
 cut(s,[[.512,.133,.128,.046],[.541,.204,.19,.037],[.56,.216,.203,.031],[.572,.209,.193,.032,stripe],[.582,.213,.2,.036,stripe],
  [.596,.212,.201,.036],[.622,.201,.188,.036],[.638,.175,.164,.036],[.64,.115,.096,.037]],knit,26,
  ([x,y,z],c,a)=>[[x,y+.021*sin(a-.27)-.024*cos(a),z],c]);
}
// Flat webbing along a line over the body, with a lighter stitched edge. `out` is the way the cloth faces.
function tape(s,points,width,thick,c,edge,out){
 const n=(points.length-1)*2,at=q=>{
  const i=Math.min(points.length-2,Math.floor(q)),f=q-i,p=k=>points[Math.min(points.length-1,Math.max(0,k))];
  return [0,1,2].map(k=>{const [a,b,c2,d]=[p(i-1)[k],p(i)[k],p(i+1)[k],p(i+2)[k]];return b+.5*f*(c2-a+f*(2*a-5*b+4*c2-d+f*(3*(b-c2)+d-a)))});
 };
 const section=[[-1,-.4],[-1,.5],[-.86,1],[-.62,1],[-.6,1],[.6,1],[.62,1],[.86,1],[1,.5],[1,-.4]];
 s.surface(section.length-1,n,(u,v,i,j)=>{
  const q=j/2,here=at(q),e=.05,ahead=at(Math.min(points.length-1,q+e)),behind=at(Math.max(0,q-e)),up=norm(out(here)),along=norm(ahead.map((x,k)=>x-behind[k])),side=norm(cross(up,along)),[a,b]=section[i];
  return {p:here.map((x,k)=>x+side[k]*a*width/2+up[k]*b*thick),out:side.map((x,k)=>x*a*.4+up[k]*b),c:colour(i>0&&i<4||i>5&&i<9?edge:c)};
 },{wrap:false});
}
function rucksack(s,{webbing,edge,canvas,flap,pocket,gusset}){
 // Two padded shoulder straps connect the yoke and the waist belt.
 for(const k of [-1,1]){
  const path=[[-.228,.181,.18],[-.19,.466,.196],[-.113,.577,.196],[.012,.606,.191],[.127,.573,.187],[.179,.477,.175],[.19,.368,.179],[.158,.247,.221],[.079,.157,.267],[-.133,.109,.221],[-.255,.121,.173]];
  tape(s,path.map(([z,y,x])=>[k*x,y,z]),.062,.02,webbing,edge,([x,y,z])=>[x*13,(y-.33)*9,z*22]);
  // A brass slide where the padded half meets the thinner webbing.
  mount(s,b=>clasp(b,.074,.046),[k*.193,.362,.201],[k*.55,.1,1],[1,0,-k*.55]);
 }
 // Waxed canvas rucksack. Back, lid, gusset, outer pocket and hardware.
 panel(s,[0,.295,-.241],[.404,.503,.204],webbing,.46);
 panel(s,[0,.293,-.276],[.383,.472,.206],canvas,.42);
 panel(s,[0,.132,-.277],[.386,.141,.209],hide,.46);
 trim(s,[[-.068,.521,-.254],[-.053,.587,-.254],[0,.602,-.245],[.053,.587,-.254],[.068,.521,-.254]],.014,hide);
 panel(s,[0,.467,-.303],[.419,.188,.202],flap,.51,([x,y,z],d)=>[x,y-.022*(1-d[0]*d[0]),z]);
 panel(s,[0,.221,-.376],[.294,.185,.071],webbing,.44);
 panel(s,[0,.223,-.387],[.275,.159,.068],pocket,.45);
 trim(s,[[-.124,.262,-.411],[-.11,.279,-.417],[0,.286,-.419],[.11,.279,-.417],[.124,.262,-.411]],.006,tan);
 mountain(s,0,.437,-.403,.092,-1);
 for(const k of [-1,1]){
  const x=.121*k;
  panel(s,[x,.384,-.401],[.038,.189,.014],tan,.24,([x,y,z])=>[x,y,z+.012*ease(.4,.48,y)],10,5);
  buckle(s,x,.355,-.411,.049);
  bead(s,[x,.305,-.414],.006,brass,7,4);
  panel(s,[k*.193,.235,-.264],[.074,.202,.132],gusset,.49,null,10,6);
  trim(s,[[k*.218,.274,-.326],[k*.23,.28,-.271],[k*.218,.274,-.209]],.007,tan);
 }
}
function sleeve(s,{shell,yoke,band,seam,folds}){
 cut(s,[[-.086,.017,.018,0,yoke],[-.061,.076,.082,0,yoke],[.016,.101,.108,0,yoke],[.072,.102,.108,0,yoke],[.106,.093,.097,0,seam],
  [.122,.105,.103],[.126,.106,.103,0,band],[.176,.102,.096,0,band],[.180,.102,.096],[.206,.094,.09,0,folds[4]],[.257,.098,.1],[.302,.092,.093],[.352,.071,.074],[.377,.015,.014]],
 shell,16,([x,y,z],c,a)=>[[x,y+.013*sin(a+y*13),z],c]);
}
function forearm(s,{shell,seam,folds,knit,glove}){
 cut(s,[[-.065,.029,.039],[-.026,.087,.091],[.045,.094,.09],[.092,.084,.083,0,folds[5]],[.11,.093,.092],[.162,.093,.086],
  [.206,.08,.078],[.216,.084,.082,0,seam],[.245,.083,.081,0,seam],[.255,.075,.077,0,knit],[.276,.068,.072,0,knit]],
 shell,16,([x,y,z],c,a)=>[[x,y+.008*sin(a*2),z],c]);
 // The palm centre sits on the rig's .325 grab anchor.
 panel(s,[0,.328,.008],[.138,.182,.152],glove,.69,(p,d)=>[p[0],p[1],p[2]+.024*d[1]]);
 trim(s,[[-.049,.359,.067],[.001,.358,.092],[.049,.359,.067]],.006,ivory);
 grip(s,[.041,.292,.05],[.072,.344,.058],.035,glove);
 s.ring([0,.271,0],.072,.012,hide,{around:16,across:5});
}
// Both ends of the thigh are spheres about their joint. The lower one is the knee, whatever its bend.
function thigh(s,{pants,pad,piping}){
 cut(s,[[-.112,.012,.012],[-.1,.052,.053],[-.07,.089,.091],[-.025,.111,.113],[.03,.116,.119],[.085,.115,.119],[.135,.12,.126],[.2,.127,.134],[.275,.132,.139],[.345,.133,.139],
  [.405,.129,.133],[.462,.111,.114],[.503,.075,.077],[.524,.03,.03],[.527,.004,.004]],pants,24,([x,y,z],c,a)=>{
  // Cloth gathers behind the knee and pulls smooth over the front of the leg.
  const back=ease(.1,-.95,cos(a)),fold=.0045*sin(y*62+1.5*a)*back*ease(.2,.06,y);
  return [[x+fold*sin(a),y,z+fold*cos(a)],dye(c,1+.045*cos(a)-.2*back*ease(.13,.0,y))];
 });
 mount(s,b=>{
  panel(b,[0,0,0],[.128,.142,.03],pad,.34,(p)=>[p[0],p[1],p[2]-1.9*p[0]*p[0]],14,7);
  panel(b,[0,.046,.007],[.137,.05,.032],pants,.36,(p)=>[p[0],p[1],p[2]-1.9*p[0]*p[0]],14,5);
  trim(b,[-.06,-.03,0,.03,.06].map(x=>[x,.0235,.0235-1.9*x*x]),.0042,piping,5);
 },[.126,.2,.004],[1,0,.03],[0,0,-1]);
}
// Boot shaft, strap, folded wool cuff and trouser leg. They all lean with the shin.
function shin(s,{boot,reinforcement,pants,pad,knit,stripe}){
 cut(s,[[-.098,.01,.01],[-.088,.045,.045],[-.06,.078,.08],[-.022,.096,.098],[.03,.099,.103,.001],[.08,.099,.105,.004],[.13,.1,.107,.005],[.165,.098,.104,.004]],boot,24,
  (p,c,a)=>[p,dye(c,1+.05*cos(a))]);
 // One broad strap, its buckle on the outside of the leg.
 cut(s,[[.079,.098,.104,.004],[.081,.107,.113,.004],[.086,.1105,.1165,.004],[.114,.111,.118,.0045],[.119,.108,.115,.005],[.121,.098,.105,.005]],reinforcement,26);
 const at=1.16;mount(s,b=>clasp(b,.056,.05),[.115*sin(at),.1,.121*cos(at)+.004],[sin(at),0,cos(at)],[cos(at),0,-sin(at)]);
 // The tongue stands a little proud of the shaft.
 panel(s,[0,.098,.101],[.082,.142,.034],reinforcement,.5,([x,y,z])=>[x,y,z-1.7*x*x],12,7);
 cut(s,[[.137,.098,.104,.004],[.139,.115,.122,.004],[.148,.123,.13,.004],[.163,.126,.133,.004],[.165,.1262,.1332,.004,stripe],[.182,.1262,.1332,.004,stripe],[.184,.126,.133,.004],
  [.2,.124,.131,.004],[.212,.117,.123,.003],[.218,.1,.106,.002]],knit,40,
  ([x,y,z],c,a,j)=>{const rib=1+.013*cos(20*a);return [[x*rib,y+.004*cos(a),z*rib],dye(c,.93+.08*cos(20*a))]});
 cut(s,[[.196,.09,.096],[.21,.112,.118],[.226,.123,.129,-.001],[.248,.1275,.133,-.003],[.278,.124,.129,-.004],[.315,.116,.121,-.003],[.355,.111,.116,-.001],[.4,.109,.113],
  [.445,.109,.111],[.49,.099,.1],[.526,.073,.074],[.548,.036,.036],[.554,.004,.004]],pants,24,([x,y,z],c,a)=>{
  const back=ease(.1,-.95,cos(a)),low=ease(.31,.235,y),fold=.004*sin(5*a+y*30)*low+.0045*sin(y*62-1.5*a)*back*ease(.32,.4,y);
  return [[x+fold*sin(a),y,z+fold*cos(a)],dye(c,1+.045*cos(a)-.17*ease(.232,.206,y)-.2*back*ease(.34,.45,y))];
 });
 // A shaped pad follows the round of the knee, where the bend turns outwards.
 s.surface(14,12,(u,v)=>{
  const a=2*u-1,b=2*v-1,edge=Math.max(Math.abs(a)**5,Math.abs(b)**5,Math.min(1,(a*a+b*b)*.62)**3),r=.128-.026*edge;
  const turn=a*.78*(1-.12*b*b),rise=.2+b*.72,out=[sin(turn)*cos(rise),sin(rise),cos(turn)*cos(rise)];
  return {p:[out[0]*r,.445+out[1]*r,out[2]*r],out,c:dye(pad,1.06-.2*edge+.05*b)};
 },{wrap:false});
}
// The foot from heel to toe cap: distance forwards, half its width, its height.
const FOOT=[[-.131,.003,.066],[-.13,.034,.128],[-.122,.06,.155],[-.103,.081,.187],[-.07,.094,.213],[-.026,.099,.226],[.02,.1,.219],[.058,.101,.199],[.092,.102,.178],[.12,.102,.164],
 [.144,.1015,.1545],[.148,.1015,.1535],[.166,.097,.148],[.184,.087,.139],[.199,.071,.126],[.211,.05,.108],[.218,.026,.09],[.22,.003,.06]];
const spring=z=>.014*ease(.13,.23,z);
// A point on the leather, `t` running from one side of the sole to the other, `d` away from the foot.
function upper([z,w,h],t,d=0){
 const a=t*1.86,round=(v,e)=>Math.sign(v)*Math.abs(v)**e,x=w*round(sin(a),.82),y=.058+(h-.058)*round(cos(a),.82),l=Math.hypot(x,y-.058)||1;
 return [x*(1+d/l),.058+(y-.058)*(1+d/l)+spring(z),z];
}
// Both edges of the foot, once around. Each layer of the sole is this line, a little further out.
const WELT=[...FOOT.map(([z,w])=>[w,z]),...FOOT.map(([z,w])=>[-w,z]).reverse()];
function sole(s,layers){
 const n=WELT.length,out=WELT.map((p,i)=>{const a=WELT[(i+n-1)%n],b=WELT[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[1]-a[1])/l,-(b[0]-a[0])/l]});
 s.surface(n,layers.length-1,(u,v,i,j)=>{
  const [y,d,c]=layers[j],[x,z]=WELT[i%n],[ox,oz]=out[i%n];
  return d===null?{p:[0,y+spring(z),z*.9],out:[0,y<.03?-1:1,0],c:colour(c)}:{p:[x+ox*d,y+spring(z),z+oz*d],out:[ox,(j<2?-1:j>layers.length-3?1:0),oz],c:colour(c)};
 });
}
function boot(s,{boot}){
 sole(s,[[0,null,black],[0,-.002,black],[.005,.007,black],[.027,.0085,black],[.031,.0045,black],[.032,.0045,ivory],[.037,.0095,ivory],[.053,.0095,ivory],[.061,.006,ivory],[.063,-.004,ivory]]);
 s.surface(18,FOOT.length-1,(u,v,i,j)=>{
  const [x,y,z]=upper(FOOT[j],2*u-1);
  // Leather darkens towards the welt and a second, darker piece caps the toes.
  return {p:[x,y,z],out:[x,y-.058,z<-.1?-.1:z>.18?.1:0],c:dye(boot,(j>10?.6:.86)+.16*ease(.06,.13,y))};
 },{wrap:false});
 trim(s,Array.from({length:11},(_,i)=>upper(FOOT[10],-.86+.172*i,.001)),.0055,tan,5);
 for(const [k,j] of [7,8,9].entries()){
  const across=.46-.07*k,row=FOOT[j];
  trim(s,[-1,-.5,0,.5,1].map(t=>upper(row,t*across,.0035)),.0062,ivory,6);
 }
}

// Rounded jaw, raised cheeks, low brows and a high wool cap. The back
// of the head is sculpted as well since it faces the descent camera.
function head(s,female,{hat}){
 const pink=hex(female?'de6a5e':flush),skin=female?'e8a47a':face;
 cut(s,[
  [.008,.071,.075],[.026,.101,.122,.015],[.055,.139,.134,.03],[.103,.17,.162,.027],
  [.148,.188,.179,.022],[.18,.196,.187,.014],[.207,.197,.189,.009],[.252,.2,.195,.006],
  [.302,.194,.185],[.351,.172,.171],[.394,.086,.08]
 ],skin,40,([x,y,z],c,a)=>{
  const cheek=Math.exp(-(((Math.abs(x)-.106)/.052)**2+((y-.143)/.036)**2))*ease(.057,.122,z);
  const eye=Math.exp(-(((Math.abs(x)-.077)/.039)**2+((y-.202)/.027)**2))*ease(.08,.12,z);
  const brow=.007*ease(.115,.19,z)*cos(y*50);
  if(female)x*=.86+.14*ease(.014,.157,y);
  return [[x,y,z+cheek*.008-eye*.009+brow],blend(dye(c,.978+.046*cos(a)),pink,.79*cheek+.22*eye)];
 });
 bead(s,[0,.156,.197],female?[.023,.021,.024]:[.028,.024,.024],female?'dd8467':'ed9c79',16,9);
 // Upturned corners and a wash of colour beneath the lower lip.
 if(female){
  trim(s,[[-.046,.12,.188],[-.027,.111,.192],[0,.108,.195],[.024,.112,.193],[.042,.124,.19]],v=>.003+.003*sin(v*Math.PI),'8a3541',7);
  bead(s,[0,.101,.193],[.024,.006,.004],'c65d59',10,5);
 }else{
  trim(s,[[-.043,.116,.188],[-.029,.108,.192],[0,.104,.194],[.023,.108,.192],[.045,.117,.188]],.005,'8a4038',7);
  bead(s,[0,.094,.191],[.019,.005,.003],'e48c72',10,5);
 }
 for(const side of [-1,1]){
  const x=side*.076;
  bead(s,[side*.19,.165,-.003],[.037,.056,.038],skin,12,8);
  bead(s,[side*.208,.165,.019],[.018,.03,.016],'d48167');
  if(female){
   trim(s,[[x-side*.031,.246,.198],[x,.258,.191],[x+side*.026,.259,.177],[x+side*.047,.249,.16]],v=>.0065*(1-.78*v),'502725',8);
   braid(s,side);
   continue;
  }
  trim(s,[[x-side*.032,.246,.198],[x-side*.002,.254,.194],[x+side*.029,.252,.174],[x+side*.045,.244,.157]],v=>.009*(1-.58*v),root,8);
  // Locks taper past the ears and curl towards the cheeks.
  for(let j=0;j<3;j++){
   const z=.083-j*.049;
   trim(s,[[side*.166,.28,z+.013],[side*.196,.244,z],[side*.188,.184+j*.014,z+.015],[side*.166,.155+j*.016,z+.034]],v=>.039*(1.03-.7*v),j%2?root:hair,9);
  }
 }
 if(female)sweptHair(s);else shortHair(s);
 // Shaped crown, two-tone knit cuff and offset pom with a crimped edge.
 cut(s,[[.258,.212,.225],[.314,.228,.235],[.365,.216,.225],[.395,.202,.215],[.442,.159,.175],[.474,.103,.121],[.492,.042,.054],[.497,.004,.006]],hat,64,
  ([x,y,z],c,a,j,v)=>{
   const rib=1+.015*cos(32*a)+.009*sin(8*a);
   // Stagger the cream stitches around the crown in a Fair Isle zigzag.
   if(female&&(j===3||j===4))c=blend(c,CREAM,.5+.5*cos(16*a+j*Math.PI));
   return [[x*rib-.035*v*v,y+.018*cos(a),z*rib-.025-.059*v*v],dye(c,.93+.057*cos(a*32)+.09*sin(a*9))];
  });
 cut(s,[[.234,.211,.236],[.24,.222,.241],[.253,.232,.249],[.266,.234,.251],[.277,.233,.248],[.297,.228,.244],[.303,.22,.231]],ivory,80,
  ([x,y,z],c,a)=>[[x,y+.033*cos(a),z-.019],dye(c,.907+.097*cos(a*40))]);
 bead(s,[-.034,.527,-.092],[.078,.075,.078],ivory,26,17,([x,y,z],d)=>{
  const tuft=.008*cos(41*d[0]+15*d[2])*sin(35*d[1]+5);
  return [x+d[0]*tuft,y+d[1]*tuft,z+d[2]*tuft];
 });
}
function goggles(s,{reinforcement,piping}){
 // Leather tabs and a curved double lens follow the brim.
 cut(s,[[.291,.223,.239],[.299,.232,.248],[.314,.234,.249],[.325,.231,.248],[.347,.226,.243],[.354,.22,.239]],reinforcement,40,
  ([x,y,z],c,a,j)=>[[x,y+.035*cos(a),z-.025],j===2?piping:c]);
 for(const k of [-1,1]){
  panel(s,[k*.224,.327,.012],[.032,.074,.084],hide,.24,null,12,6);
  bead(s,[k*.243,.328,.017],.009,brass,8,5);
  const shape=(p,d)=>[p[0],p[1]+k*.012*d[0],p[2]-.55*p[0]*p[0]/.206];
  const x=k*.093;
  panel(s,[x,.353,.233],[.203,.128,.07],charcoal,.62,shape,20,10);
  panel(s,[x,.352,.24],[.19,.116,.073],tan,.61,shape,20,10);
  s.block([x,.352,.25],[.173,.099,.065],null,{soft:.68,around:23,up:14,warp:shape,
   paint:(p,d)=>blend(blend(hex('ee9a47'),hex('258497'),ease(-.91,.26,d[1])),hex('95e3ed'),ease(.06,.79,d[1]))});
  trim(s,[[x-.031,.383,.279-2.7*(x-.031)**2],[x+.003,.389,.277-2.7*x*x],[x+.032,.388,.275-2.7*(x+.032)**2]],.004,snow);
 }
 panel(s,[0,.351,.263],[.033,.047,.034],charcoal,.6,null,10,6);
}
function shortHair(s){
 // Tufted nape under the back band, covering the scarf line.
 bead(s,[0,.208,-.075],[.204,.155,.154],hair,24,12);
 for(let k=-7;k<=7;k++){
  const a=k*.192,x=.175*sin(a),z=-.047-.146*cos(a),h=.082+.018*sin(k*4.1);
  trim(s,[[x,.265,z],[x+.012,.183,z-.019],[x-.008,h+.032,z+.006],[x+.018,h,z+.027]],u=>.048*(1-.64*u*u),k%2?'68311e':'44221d',9);
 }
 for(let i=-2;i<=2;i++){
  const x=i*.056,z=.189-.41*x*x/.2;
  trim(s,[[x,.293,z],[x-.018,.272,z+.008],[x-.042,.247+.012*cos(i*2),z+.003]],t=>.028*(1-.92*t),hair,8);
 }
}
function sweptHair(s){
 // Part at the nape and sweep both halves around to the plaits.
 bead(s,[0,.18,-.076],[.209,.163,.158],'5d2920',24,12);
 for(const k of [-1,1]){
  for(let i=0;i<5;i++){
   const t=i/4;
   trim(s,[[k*(.024+.132*t),.252,-.186+.082*t],[k*(.028+.126*t),.165,-.203+.075*t],
    [k*(.087+.106*t),.082+.049*t,-.164+.093*t],[k*.177,.06+.049*t,-.064],[k*.209,.096,.03]],
    v=>.045-.013*v,i%2?'713120':'863e26',8);
  }
  // A side part, a loose curl and a copper streak at each temple.
  trim(s,[[-.047,.305,.174],[k*.083,.281,.183],[k*.143,.247,.149],[k*.182,.211,.087],[k*.208,.146,.042]],.036,'72301f',9);
  trim(s,[[k*.115,.276,.182],[k*.157,.235,.149],[k*.179,.191,.131],[k*.165,.148,.128],[k*.173,.13,.098]],v=>.021*(1-.94*v),'a55732',7);
 }
}
function braid(s,k){
 // Follow the outside of the collar, ending in front of the shoulder.
 // The three locks alternate over and under along a shared curved spine.
 const path=[
  [.192,.17,.007],[.201,.146,.018],[.211,.122,.029],[.219,.101,.045],[.225,.083,.064],
  [.228,.066,.085],[.228,.051,.106],[.225,.037,.128],[.221,.024,.149],[.216,.011,.17],
  [.21,-.003,.189],[.201,-.019,.206],[.192,-.037,.22],[.184,-.056,.23],[.178,-.076,.237],
  [.174,-.097,.24],[.172,-.118,.24],[.172,-.138,.238],[.174,-.156,.236]
 ];
 const end=path.length-1;
 for(const [strand,dye] of ['6e3020','a3542e','873920'].entries()){
  const c=hex(dye);
  s.surface(7,end,(u,v,i,j)=>{
   const [x,y,z]=path[j],a=path[Math.max(0,j-1)],b=path[Math.min(end,j+1)];
   const tilt=Math.atan2(b[2]-a[2],a[1]-b[1]),phase=TAU*(j/8+strand/3),scale=1-.32*v;
   const across=cos(u*TAU),up=sin(u*TAU);
   const dx=scale*(.023*sin(phase)+.021*across),dz=scale*(.014*sin(2*phase)+.021*up);
   return {p:[k*(x+dx),y+dz*sin(tilt),z+dz*cos(tilt)],out:[k*across,up*sin(tilt),up*cos(tilt)],c};
  });
 }
 const [x,y,z]=path[end];
 bead(s,[k*x,y,z],[.033,.018,.028],spruce.knit,12,6);
 s.ring([k*x,y-.002,z],.029,.004,brass,{around:12,across:5});
 for(let i=-1;i<=1;i++){
  trim(s,[[k*(x+.007*i),y-.01,z],[k*(x+.015*i),y-.042,z+.002],[k*(x+.02*i+.017),y-.074+.009*i,z-.009]],
   v=>.015*(1-.95*v*v),i?'873920':'a3542e',7);
 }
}
function eyes(s,closed,female){
 for(const side of [-1,1]){
  const x=.076*side;
  if(!closed){
   bead(s,[x,.197,.179],[.032,.037,.013],snow,16,10);
   bead(s,[x*.963,.197,.188],[.025,.035,.012],female?'305853':root,16,10);
   bead(s,[x*.95,.201,.196],[.017,.024,.008],'171720',12,8);
   bead(s,[x*.95-.008,.211,.204],.0065,snow,9,6);
   bead(s,[x*.95+.007,.189,.203],.0029,ivory,7,5);
  }
  const y=closed?.195:.223;
  if(female){
   const h=closed?-.009:.007;
   trim(s,[[x-side*.031,y-.009,.193],[x,y+h,.193],[x+side*.024,y+h-.004,.184],[x+side*.036,y,.174],[x+side*.046,y+.008,.164]],v=>.002+.005*sin(v*Math.PI),root,7);
  }else trim(s,[[x-side*.031,y-.009,.193],[x,y+.007,.19],[x+side*.027,y,.179],[x+side*.039,y-.009,.17]],.0045,root,7);
 }
}
function scarf(s,{knit,stripe}){
 // A double layer of knit bends over the pack, then hangs clear of it.
 for(const k of [-1,1]){
  const path=[[0,0],[-.104,.021],[-.211,.012],[-.319,-.02],[-.418,-.062],[-.46,-.116],[-.469,-.17],[-.48,-.21],[-.487,-.242],[-.493,-.269],[-.5,-.318]];
  const last=path.length-1-(k<0?2:0);
  function point(j,v){
   const [z,y]=path[j],u=j/last;
   return [k*(.041+.023*u)+.034*v+.014*sin(j*.6),y+.014*v+.03*u*k,z+.012*k+.008*v*v];
  }
  s.surface(8,last,(u,v,i,j)=>({p:point(j,2*u-1),out:[0,1-v,-v],c:colour(j===last-2||j===last-3?stripe:knit)}),{wrap:false});
  for(let i=0;i<7;i++){
   const [x,y,z]=point(last,i/3-1);
   trim(s,[[x,y,z],[x+.005,y-.033-.015*cos(i),z-.018]],.004,knit,5);
  }
 }
}

const BOOT=hex(charcoal),STEEL=hex('697783'),COAL=hex(black),BASE=hex('343b48');
const DECK=hex('48b6ab'),CORAL=hex('ef7653'),CREAM=hex(ivory);
// Skiers crossing the far slope use the same joint locations and gear.
// At that distance the colour blocks and silhouette survive the pixel grid.
function guestClothing(put){
 put('boot',s=>panel(s,[0,.115,.044],[.21,.23,.36],charcoal,.51,null,8,5));
 put('shin',s=>s.limb([0,0,0],[0,LEG.shin,0],.108,.105,blue,{around:8}));
 put('thigh',s=>s.limb([0,0,0],[0,LEG.thigh,0],.113,.131,blue,{around:8}));
 put('torso',s=>{
  panel(s,[0,.294,0],[.54,.664,.416],red,.54,null,12,7);
  panel(s,[0,.281,-.227],[.373,.476,.24],ocean,.45,null,8,5);
  s.ring([0,.578,0],.166,.058,ivory,{around:12,across:5});
 });
 put('upper-arm',s=>s.limb([0,0,0],[0,.31,0],.105,.093,red,{around:8}));
 put('forearm',s=>{
  s.limb([0,0,0],[0,.25,0],.093,.081,red,{around:8});
  bead(s,[0,.327,0],[.077,.09,.074],ivory,8,5);
 });
 put('head',s=>{
  bead(s,[0,.193,0],[.203,.196,.209],face,12,7);
  bead(s,[0,.319,-.028],[.232,.185,.246],honey,12,7);
  s.ring([0,.26,0],.21,.032,ivory,{around:12,across:5});
  bead(s,[0,.511,-.068],.074,ivory,8,4);
 });
 put('eyes',s=>panel(s,[0,.207,.169],[.334,.086,.093],ocean,.52,null,10,4));
 put('scarf',s=>trim(s,[[0,0,0],[0,0,-.223],[.012,-.073,-.443]],.043,ivory,6));
}
// Sweep a steel edge, sidewall and printed laminate along the same curve.
// The loaded waist has a slight camber. Both contact lines sit on y=0.
function runningSurface(s,kit,x){
 const ski=x!==0,waist=ski?.060:.170;
 const field=kit===ember?DECK:hex(kit.hat),tip=kit===ember?CORAL:hex(kit.flap);
 const dark=hex(kit.reinforcement),metal=hex('c8dae1');
 for(const sign of [-1,1]){
  const nose=sign>0,contact=ski?(nose?.66:.68):.60;
  const length=ski&&nose?.92:.86,rocker=ski?(nose?.162:.068):(nose?.132:.108);
  const broad=ski?(nose?.076:.072):.190;
  // Longitudinal stations carry two inks, one on the deck and one on
  // the base. The pale chevron follows the crest on the leather pack.
  const rows=[];
  for(const [t,top,base] of [[0,field,BASE],[.1,field,BASE],[.104,CREAM,BASE],[.15,CREAM,BASE],[.154,field,BASE],[.32,field,BASE],[.62,field,dark],
   [.767,field,dark],[.773,CREAM,field],[.866,CREAM,field],[.872,tip,CREAM],[1,tip,CREAM]]){
   rows.push({z:contact*t,w:waist+(broad-waist)*t*t,y:.004*(1-t*t)**2,
    h:ski?.039-.014*t*t:.031-.006*t*t,top,base,crest:t>.7&&t<1});
  }
  for(const t of [.20,.39,.56,.71,.83,.92,.975,1]){
   // A longer shovel on skis and rounded twin kicks on the board.
   const taper=Math.max(0,(t-.29)/.71);
   const w=broad*Math.sqrt(1-(ski&&!nose?.81:.999)*taper**(ski&&nose?1.48:2));
   rows.push({z:contact+(length-contact)*t,w,y:rocker*t*t,h:.025-.008*t,top:tip,base:field});
  }
  for(const face of [1,-1]){
   // The top sheet has a dark margin, which draws the shape on bright snow.
   s.surface(6,rows.length-1,(u,v,i,j)=>{
    const {w,y,h,z,top,base,crest}=rows[j],across=[-1,-.88,-.85,0,.85,.88,1][i];
    const mark=crest?(1-Math.abs(across))*(ski?.061:.07):0;
    return {p:[x+w*across,y+(face>0?h:0),sign*(z+mark)],out:[0,face,0],c:face<0?base:Math.abs(across)>.86?dark:top};
   },{wrap:false});
  }
  for(const side of [-1,1]){
   s.surface(3,rows.length-1,(u,v,i,j)=>{
    const {w,y,h,z}=rows[j];
    return {p:[x+side*w,y+[0,.005,h-.006,h][i],sign*z],out:[side,0,0],c:[metal,STEEL,dark,field][i]};
   },{wrap:false});
  }
  const {w,y,h}=rows.at(-1);
  s.surface(1,1,(u,v)=>({p:[x+(2*u-1)*w,y+h*v,sign*length],out:[0,0,sign],c:dark}),{wrap:false});
 }
}

// Heel lever and spring housing at the rear, paired release wings around
// the toe lug at the front. The boot's flat sole rests on the plate at LEG.sole.
function skiBinding(s,kit,x){
 const block=(y,z,width,height,length,c,warp)=>panel(s,[x,y,z],[width,height,length],c,.3,warp,12,5);
 block(.052,.017,.129,.034,.507,charcoal);
 block(.077,.041,.151,.036,.337,kit.reinforcement);
 block(.106,.246,.142,.1,.07,kit.hat);
 block(.118,-.18,.145,.13,.094,charcoal);
 block(.142,-.147,.129,.052,.05,kit.hat);
 block(.109,-.25,.103,.034,.101,kit.shell,p=>[p[0],p[1]-(p[2]+.25)*.51,p[2]]);
 for(const side of [-1,1]){
  const outer=x+side*.084;
  panel(s,[outer,.126,.212],[.04,.058,.1],kit.reinforcement,.34,null,10,5);
  // Retracted brake arms hug the sidewall while clipped in.
  trim(s,[[outer,.059,-.066],[outer,.05,-.154],[outer,.083,-.273]],.009,STEEL,5);
  grip(s,[outer,.077,-.259],[outer,.092,-.303],.012,black);
 }
}

function boardBinding(s,kit,side){
 // Build in boot coordinates, then set both feet in the duck stance.
 const b=new Sculpt(),deck=LEG.sole.board;
 b.lathe([[.001,.029],[.094,.03],[.1,.04],[.094,.05],[.001,.051]],charcoal,{around:20});
 panel(b,[0,.065,.03],[.224,.042,.318],charcoal,.36,null,24,6);
 for(const k of [-1,1])panel(b,[k*.113,.104,.028],[.022,.066,.236],kit.reinforcement,.4,([x,y,z])=>[x,y-.018*ease(.02,.14,z),z],12,6);
 // A low cup holds the heel, and a narrower blade with two vents rises behind the calf.
 const back=[[0,1.62,0,.122],[.004,1.64,.014,.122],[.05,1.6,.015,.121],[.068,1.42,.015,.118],[.084,1.12,.014,.115],[.105,.94,.013,.113],[.15,.86,.013,.112],[.196,.8,.013,.112],[.2,.79,.0145,.112],[.222,.66,.0145,.112],[.236,.44,.012,.112],[.241,.2,0,.118]];
 b.surface(28,back.length-1,(u,v,i,j)=>{
  const [y,wide,thick,inner]=back[j],outer=i<=14,a=Math.PI+(outer?i/7-1:3-i/7)*wide,r=inner+(outer?thick:0);
  return {p:[r*sin(a),deck+y,r*cos(a)-.026+.12*(y-.1)],out:[outer?sin(a):-sin(a),0,outer?cos(a):-cos(a)],c:colour(j>7?kit.hat:kit.reinforcement)};
 });
 for(const y of [.122,.156])panel(b,[0,deck+y,-.1505+.12*(y-.1)],[.082,.017,.012],black,.5,([x,h,z])=>[x,h,z+3.6*x*x],12,5);
 // A padded strap follows the toe cap, its ratchet on the side away from the other foot.
 const strap=[[11,.001],[11,.013],[12,.0155],[13,.013],[13,.001]];
 b.surface(16,4,(u,v,i,j)=>{
  const [row,d]=strap[j],t=(2*u-1)*.97,p=upper(FOOT[row],t,d);p[1]+=deck;
  return {p,out:[p[0],p[1]-deck-.05,(j-2)*.02],c:colour(kit.webbing)};
 },{wrap:false});
 const seat=upper(FOOT[12],side*.42,.019),flat=upper(FOOT[12],side*.42,.03);
 mount(b,q=>clasp(q,.046,.04),[seat[0],seat[1]+deck,seat[2]],[flat[0]-seat[0],flat[1]-seat[1],.004],[side*.8,-.6,0]);
 s.place(b.finish(),[0,0,-side*.32],Math.PI/2+side*.24);
}

function pole(s,kit){
 // A carbide point, open powder basket and tapered shaft. The mitten
 // wraps the grip at .93 along the shaft, below the flared end.
 const bands=[STEEL,STEEL,black,kit.hat,kit.hat,kit.shell,ivory,black,kit.hat,black,charcoal,black,kit.hat,kit.hat].map(colour);
 s.lathe([[.003,0],[.012,.043],[.013,.081],[.011,.092],[.013,.31],[.015,.71],[.016,.83],
  [.035,.841],[.035,.866],[.027,.88],[.032,.962],[.038,.986],[.032,1],[.001,1.003]],null,
  {around:9,paint:(p,v,a,j)=>bands[j]});
 s.ring([0,.076,0],.055,.009,COAL,{around:12,across:5});
 for(const [x,z] of [[.054,0],[0,.054]])trim(s,[[-x,.076,-z],[0,.087,0],[x,.076,z]],.006,COAL,5);
}

function guestGear(put){
 const deck=DECK,tips=CORAL;
 put('board',s=>{
  s.block([0,.085,0],[.46,.075,1.68],null,{soft:.30,around:22,up:8,warp:p=>[p[0],p[1]+.13*Math.pow(Math.abs(p[2])/.84,3),p[2]],paint:(p,d)=>d[1]<-.2?BASE:blend(deck,tips,ease(.42,.80,Math.abs(p[2])))});
  for(const z of [-.38,.38])s.block([0,.17,z],[.36,.10,.24],BOOT,{soft:.5,around:10,up:6});
 });
 put('skis',s=>{for(const x of [-.20,.20]){
  s.block([x,.06,0],[.135,.05,1.72],null,{soft:.30,around:16,up:6,warp:p=>[p[0],p[1]+(p[2]>0?.20*Math.pow(p[2]/.86,4):.05*Math.pow(-p[2]/.86,4)),p[2]],paint:(p,d)=>d[1]<-.2?BASE:blend(CREAM,tips,ease(.30,.86,p[2]))});
  s.block([x,.12,0],[.15,.085,.32],BOOT,{soft:.5,around:8,up:5});
 }});
 put('pole',s=>{s.limb([0,0,0],[0,.93,0],.016,.018,STEEL,{around:6});s.ring([0,.075,0],.062,.012,COAL,{around:10,across:4});s.limb([0,.80,0],[0,.93,0],.028,.03,COAL,{around:6})});
}
export function createRiderParts({guest=false,rider='male'}={}){
 const female=!guest&&rider==='female',kit=female?spruce:ember;
 const map=new Map(),put=(key,fn)=>{const s=new Sculpt();fn(s);map.set(key,s.finish())};
 if(guest){guestGear(put);guestClothing(put);return map}
 put('board',s=>{
  runningSurface(s,kit,0);
  for(const side of [-1,1])boardBinding(s,kit,side);
 });
 put('skis',s=>{
  for(const x of [-.20,.20]){
   runningSurface(s,kit,x);
   skiBinding(s,kit,x);
  }
 });
 put('pole',s=>pole(s,kit));
 put('boot',s=>boot(s,kit));
 put('shin',s=>shin(s,kit));
 put('thigh',s=>thigh(s,kit));
 put('torso',s=>jacket(s,kit,true));
 put('seated-torso',s=>jacket(s,kit,false));
 put('upper-arm',s=>sleeve(s,kit));
 put('forearm',s=>forearm(s,kit));
 put('head',s=>head(s,female,kit));
 put('goggles',s=>goggles(s,kit));
 put('eyes',s=>eyes(s,false,female));
 put('blink',s=>eyes(s,true,female));
 put('scarf',s=>scarf(s,kit));
 return map;
}
