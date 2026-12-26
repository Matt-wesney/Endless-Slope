// The rig faces +Z. Limbs run along their local +Y axis, from joint to
// joint. The same gear, skeleton and face serve every gameplay camera.
import {LEG} from './rider-model.js';
export {createRiderParts,LEG} from './rider-model.js';
import {norm,cross,sub,dot} from './math.js';
import {clamp} from './world.js';
import {pressure,SKI_CENTRE,SKI_EDGE,BOARD_EDGE} from './riding.js';
export const IDENTITY3=new Float32Array([1,0,0,0,1,0,0,0,1]);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const mul=(a,s)=>a.map(v=>v*s);
const yaw=(v,a)=>[v[0]*Math.cos(a)+v[2]*Math.sin(a),v[1],-v[0]*Math.sin(a)+v[2]*Math.cos(a)];
const roll=(v,a)=>[v[0]*Math.cos(a)-v[1]*Math.sin(a),v[0]*Math.sin(a)+v[1]*Math.cos(a),v[2]];
const turnMatrix=(a=0,b=0)=>new Float32Array([ ...roll(yaw([1,0,0],a),b),...roll(yaw([0,1,0],a),b),...roll(yaw([0,0,1],a),b)]);
function bone(a,b,rest,facing=0){
 const delta=sub(b,a),l=Math.hypot(...delta)||.001,up=norm(delta);
 const front=typeof facing==='number'?yaw([0,0,1],facing):facing;let right=norm(cross(up,front));if(Math.hypot(...right)<.01)right=[1,0,0];
 const f=norm(cross(right,up));
 return new Float32Array([...right,...mul(up,l/rest),...f])
}

const transposeSide=(m,side)=>{
 // Mirror the pocket or thumb, preserving the length and bend of a bone.
 if(side===-1)for(let k=0;k<3;k++)m[k]=-m[k];
 return m;
};
const transform=(m,v)=>[0,1,2].map(i=>m[i]*v[0]+m[i+3]*v[1]+m[i+6]*v[2]);
const pitch=(v,a)=>[v[0],v[1]*Math.cos(a)-v[2]*Math.sin(a),v[1]*Math.sin(a)+v[2]*Math.cos(a)];
const rotateBasis=(m,rotate)=>new Float32Array([0,3,6].flatMap(i=>rotate([m[i],m[i+1],m[i+2]])));
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// A hand can only go as far as the arm lets it.
const within=(from,to,most)=>{const d=sub(to,from),l=Math.hypot(...d);return l>most?add(from,mul(d,most/l)):to};

function faceAndScarf(push,hip,neck,body,look,time,wind,reduced=false,riding=false,guest=false){
 const head=add(neck,[0,.006,.024]);
 push('head',head,look);
 const closed=!reduced&&time%4.81>4.69;
 if(!riding||guest)push(closed&&!guest?'blink':'eyes',head,look);
 if(!guest){
  // Off the snow the goggles ride on the hat. On the descent they
  // pivot down around the strap, clear of nose and cheeks.
  if(riding)push('goggles',add(head,transform(look,[0,-.105,-.053])),rotateBasis(IDENTITY3,v=>transform(look,pitch(v,.16))));
  else push('goggles',head,look);
 }
 if(wind===null)return; // The seated rider has tucked the scarf into the collar.
 const attach=[0,1,2].map(k=>hip[k]-.109*body[k]+.573*body[k+3]-.123*body[k+6]);
 // Leave the collar fixed while the trailing ends lift in the wind.
 const a=wind,c=Math.cos(a),s=Math.sin(a);
 const scarf=new Float32Array(body);
 for(let k=0;k<3;k++){
  scarf[k+3]=c*body[k+3]+s*body[k+6];
  scarf[k+6]=c*body[k+6]-s*body[k+3];
 }
 push('scarf',attach,scarf);
}
// Solve the bend in the plane spanned by the two anchors and the preferred
// knee/elbow direction. The joint moves on an arc as the rider compresses.
function hinge(start,end,pole,first,second){
 const delta=sub(end,start),axis=norm(delta),d=Math.max(.001,Math.hypot(...delta));
 const along=clamp((d*d+first*first-second*second)/(2*d),0,d);
 const bend=norm(sub(pole,mul(axis,dot(pole,axis))));
 return add(add(start,mul(axis,along)),mul(bend,Math.sqrt(Math.max(0,first*first-along*along))));
}

// A leg from a boot, wherever it stands, up to its hip. The knee goes the way of the toes.
function leg(push,side,foot,boot,joint,pole){
 const ankle=add(foot,transform(boot,LEG.ankle)),knee=hinge(ankle,joint,pole,LEG.shin,LEG.thigh);
 push('boot',foot,boot);
 push('shin',ankle,transposeSide(bone(ankle,knee,LEG.shin,[boot[6],boot[7],boot[8]]),side));
 // The front of the thigh is the outside of the bend.
 const bend=sub(knee,mul(add(ankle,joint),.5));
 push('thigh',knee,transposeSide(bone(knee,joint,LEG.thigh,add(bend,mul(norm(pole),.05))),side));
}
// The hips hang below the hem and tip with the body; `turn` is the way the pelvis faces.
const socket=(hip,body,side,turn,drop=0)=>add(hip,add(transform(body,[0,LEG.hip[1],0]),yaw([side*LEG.hip[0],drop,0],turn)));

// Every grab at full stretch: where the deck goes and how it tips, how the body folds over it, the hand on the
// edge (in the frame of the deck) and the free hand (from its shoulder). `side` is the arm that reaches, 1 for the rear.
export const GRABS={
 board:{
  Indy:{side:1,deck:[.278,.272,-.13],roll:.71,tip:.07,hip:[-.218,.879,.014],body:[.684,.729,-.006],turn:-.12,grip:[.238,.1,-.038],free:[.12,.3,.46]},
  Melon:{side:-1,deck:[-.112,.273,.132],roll:-.85,tip:-.315,hip:[.073,.883,-.039],body:[-.351,.816,.459],turn:0,grip:[-.238,.1,.141],free:[.16,.3,-.44]},
  'Tail grab':{side:1,deck:[.111,.325,-.35],roll:-.1,tip:.545,hip:[-.075,.9,-.056],body:[.145,.88,-.452],turn:.02,grip:[0,.1,-.8],free:[.14,.34,.42]}
 },
 ski:{
  Safety:{side:1,deck:[.207,.318,.077],roll:.488,tip:.266,hip:[-.056,.898,-.135],body:[.495,.851,.174],turn:-.108,grip:[.262,.08,-.33],free:[-.42,.3,.2]},
  Japan:{side:-1,deck:[-.222,.246,-.07],roll:-.514,tip:.638,hip:[.071,.882,-.068],body:[-.404,.909,.098],turn:0,grip:[-.262,.08,-.507],free:[.42,.32,.2]},
  'Tail grab':{side:1,deck:[.155,.262,-.159],roll:.228,tip:.885,hip:[-.021,.929,.016],body:[.303,.948,-.102],turn:0,grip:[.25,.08,-.697],free:[-.44,.34,.18]}
 }
};
// An arm from its shoulder to a hand, bent about where `near` puts the elbow.
function arm(push,side,shoulder,hand,near,facing=0){
 hand=within(shoulder,hand,.632);
 const elbow=hinge(shoulder,hand,sub(near,mul(add(shoulder,hand),.5)),.31,.325);
 push('upper-arm',shoulder,bone(shoulder,elbow,.31,facing));
 push('forearm',elbow,transposeSide(bone(elbow,hand,.325,facing),side));
}
export function poseRider(run,{guest=false,reduced=false}={}){
 const ski=run.gear==='ski',rail=run.grind?1:0,direction=run.switchRiding?-1:1;
 const {edge,bank,flight,speed,brake,skid,load:stored,rise,coil}=pressure(run);
 const lean=edge*direction,load=Math.abs(lean),land=run.land||0;
 const grab=clamp(run.grabBlend||0,0,1)*flight,hold=GRABS[ski?'ski':'board'],held=hold[run.grabCurrent||run.grabStyle]||hold[ski?'Safety':'Indy'],grabSide=held.side;
 const tuck=(run.tuck||0)*(1-flight)*(1-rail)*(1-brake);
 const balance=(run.railBalance||0)*rail;
 // A loaded carve folds the legs, the change of edge stretches them, and a pop is a crouch let go.
 const angulation=stored*lean,spring=clamp((run.vy||0)/6,0,1)*Math.min(1,4*(run.air||0));
 const compression=clamp(.14*speed+.28*load+.54*tuck+.54*land+.22*brake+.18*flight+.12*rail+.34*stored*load+.42*coil-.34*rise-.26*spring,0,1);
 const stretch=(1-grab)*(1-load)*Math.max(rise,spring);
 // In a skid the arms go up and out, and keep working.
 const wobble=reduced?0:brake*.05*Math.sin((run.time||0)*13);
 const parts=[],push=(key,offset,matrix=IDENTITY3)=>parts.push({key,offset,matrix});
 const bindings=[];
 let target;
 // Each ski edges about its own running edge, with a small inside ski lead.
 // Both board bindings share a single rigid deck, even during a grab.
 for(const side of [-1,1]){
  const pivot=ski?side*SKI_CENTRE:0;
  const rollAngle=-direction*bank*(ski?1-side*lean*.085:1)+grab*held.roll;
  const tip=grab*held.tip;
  const orient=v=>pitch(roll(v,rollAngle),tip);
  const rise=Math.abs(Math.sin(rollAngle))*(ski?SKI_EDGE:BOARD_EDGE);
  const anchor=[pivot,rise,ski?side*lean*.084:0];
  const origin=blend(sub(anchor,orient([pivot,0,0])),held.deck,grab);
  const onDeck=v=>add(origin,orient(v));
  if(!guest&&ski){
   push('skis',origin,rotateBasis(IDENTITY3,orient));
   parts.at(-1).half=side<0?0:1;
  }else if(side<0)push(ski?'skis':'board',origin,rotateBasis(IDENTITY3,orient));
  const yawAngle=ski?0:Math.PI/2+side*.24;
  const foot=onDeck(ski?[pivot,LEG.sole.ski,0]:[0,LEG.sole.board,-side*.32]);
  const boot=rotateBasis(turnMatrix(yawAngle),orient);
  bindings.push({side,foot,boot,pole:orient(ski?[.55*lean+side*.1,0,1]:[1,0,-side*.34])});
  if(side===grabSide)target=onDeck(held.grip);
 }
 const turn=ski?-.26*lean:Math.PI/2-direction*.50-lean*.13;
 const hipAngle=ski?-.09*lean:Math.PI/2-direction*.19;
 const hip=blend([
  (ski?.30*lean:.34*lean-.075+.07*lean)+.19*angulation-balance*.17,
  (ski?1.061:1.005)-compression*.285+.05*stretch,
  ski?-.065-.126*tuck-.055*land:direction*(.046-.107*brake)
 ],held.hip,grab);
 // Keep shoulders quieter than the edged equipment. The heel-side sit
 // and the toe-side drive have different hip and chest positions.
 // Under load the hips drop inside the turn while the shoulders stay over the outside edge.
 const chest=ski?[.115*lean-.34*angulation-balance*.15,.192+.59*tuck+.12*land+.10*coil]:
  [.192+.07*lean-.26*angulation-balance*.15,.18+.32*tuck+.09*land+.08*coil];
 const forward=ski?[chest[0],1,chest[1]]:[chest[0],1,direction*chest[1]];
 const neck=add(hip,mul(norm(blend(norm(forward),norm(held.body),grab)),.599));
 const angle=turn-.32*skid+(ski&&direction<0?.62:0)+grab*(held.turn||0);
 const torso=bone(hip,neck,.6,angle);
 push('torso',hip,torso);
 for(const {side,foot,boot,pole} of bindings){
  leg(push,side,foot,boot,socket(hip,torso,side,hipAngle+grab*(held.turn||0)*.5,-side*lean*.033),pole);
  const shoulder=add(neck,transform(torso,[side*.245,-.066,0]));
  const wide=.26*flight+.23*rail+.15*brake,low=stored*Math.max(0,side*lean),high=stored*Math.max(0,-side*lean);
  let hand;
  if(ski){
   // Hands ahead of the body. The inside wrist comes through while
   // both pole baskets stream behind the boots in a downhill tuck.
   // Under load it drags low and the outside one lifts to balance it.
   hand=add(shoulder,[side*(.19-.29*tuck+wide+.10*low+.09*high),-.39+.19*tuck+.27*flight+.19*rail+side*lean*.07+.17*brake+side*wobble-.27*low+.25*high,.29+.13*tuck+side*lean*.09-.22*low]);
  }else{
   const lead=side===-direction;
   // The trailing hand sweeps the snow on the toe edge, the leading one on the heel edge.
   const sweep=lead===lean<0?angulation:0;
   hand=add(shoulder,[.075+lean*(lead?.14:-.19)+side*balance*.18+.24*sweep,
    -.401+.17*load+.24*flight+.22*rail-.11*side*lean+.16*brake+side*wobble-.27*Math.abs(sweep),
    -side*(.246+.09*load+wide-.15*tuck)]);
  }
  hand=within(shoulder,hand,.632);
  hand=blend(hand,side===grabSide?target:add(shoulder,held.free),grab);
  const elbow=hinge(shoulder,hand,yaw([side*.65,-.46,-1],angle),.31,.325);
  push('upper-arm',shoulder,bone(shoulder,elbow,.31,angle));
  push('forearm',elbow,transposeSide(bone(elbow,hand,.325,angle),side));
  if(ski){
   const drop=clamp(hand[1]-.046-.25*tuck-.17*flight-.09*rail,.05,.89);
   const spread=side*(.168+.098*load+.11*flight);
   const trail=Math.sqrt(Math.max(0,.93**2-drop**2-spread**2));
   const end=add(hand,[spread,-drop,-direction*trail]);
   push('pole',end,bone(end,hand,.93));
  }
 }
 const lookYaw=ski?(direction<0?1.96:0)+.19*lean:Math.PI/2-direction*1.27+.15*lean;
 const look=turnMatrix(lookYaw-.58*skid,-.075*lean);
 const wind=.24+.34*speed+(reduced?0:.059*Math.sin((run.time||0)*8));
 faceAndScarf(push,hip,neck,torso,look,run.time||0,wind,reduced,true,guest);
 // The half turn persists after a switch landing. Keep feet and gear in
 // the same frame through the entire rotation, including during flips.
 if(run.flip||direction<0){
  const rotate=v=>{
   const p=run.flip?pitch(v,-run.flip):v;
   return direction<0?[-p[0],p[1],-p[2]]:p;
  };
  const centre=[0,.72,0];
  for(const part of parts){
   part.offset=add(centre,rotate(sub(part.offset,centre)));
   part.matrix=rotateBasis(part.matrix,rotate);
  }
 }
 return parts;
}


// Relaxing by the hearth uses the same joints as walking.
export function poseLodgeGuest(time=0,reduced=false){
 return poseWalking({phase:0,speed:0},time,reduced,{at:'fire',amount:1});
}
// The cushion carries the hips. Keep both heels planted on the footstool
// as the shoulders rise and the rider looks over at their companion.
export function poseSeated(time=0,reduced=false){
 const parts=[],push=(key,offset,matrix)=>parts.push({key,offset,matrix});
 const t=reduced?0:time,breath=.006*Math.sin(t*1.73);
 const hip=[0,.835,0],neck=[0,1.418+breath,.131+breath];
 const body=bone(hip,neck,.6,.094);
 push('seated-torso',hip,body);
 for(const s of [-1,1]){
  leg(push,s,[s*.141,.177,.533+.03*s],turnMatrix(s*.07),socket(hip,body,s,0),[s*.12,1,.6]);
  const shoulder=add(neck,[s*.243,-.072,-s*.023]);
  const elbow=[s*.311,1.061+breath,.166-s*.015],hand=[s*.134,.999,.413-s*.024];
  arm(push,s,shoulder,hand,elbow);
 }
 const look=turnMatrix(.36+.15*Math.sin(t*.54),-.065+.021*Math.sin(t*.83));
 faceAndScarf(push,hip,neck,body,look,t+2.25,null,reduced);
 return parts;
}
export function poseWalking(player,time,reduced=false,action=null){
 const pace=player.speed,t=player.phase,swing=Math.sin(t)*pace;
 const weight=action?.amount||0,warm=action?.at==='fire'?weight:0;
 const pet=action?.at==='cat'?weight:0,drink=action?.at==='mug'||action?.at==='cocoa'?weight:0;
 const bob=pace*.032*Math.cos(2*t)+(reduced?0:.005*Math.sin(time*2.1));
 const parts=[],push=(key,offset,matrix=IDENTITY3)=>parts.push({key,offset,matrix});
 const hip=[-.03*Math.cos(t)*pace,.995+bob-.313*pet,.0-.078*pet];
 const neck=add(hip,[.011*swing,.602-.172*pet,.044+pace*.033+.063*warm+.367*pet]);
 const twist=.125*swing+.096*pet,body=bone(hip,neck,.6,twist);
 push('torso',hip,body);
 for(const s of [-1,1]){
  // The planted foot follows a linear return stroke. During swing the
  // boot clears the floor and the knee lifts, with the other arm forward.
  const phase=s>0?t:t+Math.PI;
  const up=Math.max(0,Math.cos(phase)),lift=pace*.117*up*up;
  const step=up>0?Math.sin(phase):Math.asin(Math.sin(phase))*2/Math.PI;
  const foot=[s*.148,.001+lift,.369*pace*step+s*(.028+.133*pet)];
  leg(push,s,foot,turnMatrix(s*.072),socket(hip,body,s,twist*.4),[s*(.05+.3*pet),0,1]);
  const shoulder=add(neck,[s*.246,-.068,-s*.042*swing]);
  const elbow=add(shoulder,[s*.097,-.279+.07*warm,-s*.13*swing-.047+.191*warm+.086*pet]);
  const hand=add(elbow,[s*.014,-.25,.134-s*.159*swing]);
  hand[0]-=s*(.205*warm+.177*pet);
  hand[1]+=warm*.338;hand[2]+=warm*.145;
  if(s===1){
   hand[2]+=pet*(.133+.025*Math.sin(8*time));hand[1]-=.046*pet;
   hand[0]-=.217*drink;hand[1]+=.375*drink;hand[2]+=.176*drink;
  }
  arm(push,s,shoulder,hand,elbow);
 }
 const look=turnMatrix(reduced?0:.07*Math.sin(time*.92),swing*.029);
 // Tilt the gaze down to the cat, or towards two open hands.
 const a=.434*pet+.158*warm,c=Math.cos(a),s=Math.sin(a);
 for(let k=0;k<3;k++){
  const y=look[k+3],z=look[k+6];look[k+3]=c*y+s*z;look[k+6]=c*z-s*y;
 }
 faceAndScarf(push,hip,neck,body,look,time,.05+.066*pace+.043*pace*Math.sin(t),reduced);
 return parts;
}
