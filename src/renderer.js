import {CHUNK,HALF,biomeBlend,clamp,hash,height,mix,surface} from './world.js';
import {createModels} from './assets.js';
import {mountainGuests,mountainTracks} from './mountain-life.js';
import {addResortModels,resortChunk,liftCars} from './resort.js';
import {createRiderParts,poseRider,poseLodgeGuest,IDENTITY3} from './rider.js';
import {placeOnSlope,slopeFrame,pressure,RIDER_SCALE,SKI_CENTRE,BOARD_EDGE} from './riding.js';
import {TrackAtlas,TRACK_SPAN,trackVert,trackFrag} from './tracks.js';
import {lookAt,ortho,mul,norm,cross,dot,invert} from './math.js';
import {weatherAt,TIME_OF_DAY,WEATHER} from './weather.js';
import {terrain} from './terrain.js';
import {planCamera} from './camera.js';
import {landscape,distantTrees,distantPine} from './landscape.js';
export {planCamera} from './camera.js';
import {sceneVert,sceneFrag,depthFrag,screenVert,skyFrag,spriteVert,spriteFrag,reliefFrag,shadeFrag} from './shaders.js';
import {PostChain} from './post.js';
import {LodgeRenderer} from './lodge-renderer.js';
const ID=new Float32Array([0,0,0,1,1,0,1,0]);
// A crisp frame is rendered at the resolution of the screen, up to a budget of
// `rows` at 16:9; `edges` is its multisampling. The pixel picture is art of about
// LINES rows: `samples` is how many internal pixels feed each art pixel along
// one side, and `multisample` smooths their edges. tier selects the shader
// detail; occlusion and shafts are sample counts (0 is off).
const LINES=380;
const QUALITY={
 low:{rows:620,edges:2,samples:1,multisample:0,shadow:1024,cascade:768,tier:0,bloom:4,occlusion:0,shafts:0,particles:450,snow:120,snowfall:180,track:1024,lod:0,vista:44},
 medium:{rows:810,edges:4,samples:2,multisample:0,shadow:1536,cascade:1024,tier:1,bloom:5,occlusion:0,shafts:8,particles:1000,snow:220,snowfall:360,track:1536,lod:18,vista:58},
 high:{rows:1080,edges:4,samples:2,multisample:4,shadow:2048,cascade:1536,tier:2,bloom:6,occlusion:8,shafts:10,particles:2200,snow:420,snowfall:720,track:2048,lod:25,vista:74},
 ultra:{rows:1440,edges:4,samples:3,multisample:4,shadow:3072,cascade:2048,tier:3,bloom:6,occlusion:14,shafts:18,particles:4200,snow:660,snowfall:1100,track:2560,lod:34,vista:88}
};
// Every step down drops about a quarter of the pixels, so each one is felt.
export const CRISP_STEPS=[1,.87,.76,.66,.57,.5,.43];
// Move through real changes in the internal resolution: whole sample counts for
// the pixel grid, the fractions above for a crisp frame. Repeated severe frames
// must lower the workload too; ignoring them leaves the slowest devices stuck
// forever. An isolated stall decays away, while a recovery waits for sustained
// headroom.
export function resolutionScale(pace,scale,steps,elapsed,eligible=true){
 if(!eligible||!Number.isFinite(elapsed)||elapsed<=0){pace.slow=0;pace.steady=0;return scale}
 const fine=Array.isArray(steps),count=Math.max(1,Math.round(steps)||1),ladder=fine?steps:Array.from({length:count},(_,i)=>(count-i)/count);
 let at=0;for(let i=1;i<ladder.length;i++)if(Math.abs(ladder[i]-scale)<Math.abs(ladder[at]-scale))at=i;
 pace.slow=clamp(pace.slow+(elapsed>100?15:elapsed>40?4:elapsed>21?1:-.5),0,90);
 pace.steady=elapsed>19?0:pace.steady+elapsed/1000;
 if(pace.slow>=45&&at<ladder.length-1){
  pace.slow=0;pace.steady=0;pace.hold=Math.min(pace.hold*2,600);
  // The fine steps are small, so a low frame rate takes two and a collapsed one four.
  return ladder[Math.min(ladder.length-1,at+(!fine?1:elapsed>250?4:elapsed>50?2:1))];
 }
 if(pace.steady>pace.hold&&at>0){pace.steady=0;pace.slow=0;return ladder[at-1]}
 return scale;
}
const SPRITE=12,POWDER=0,FLAKE=1,GLINT=2,HALO=3,SHADE=4;
const wrap=(value,span)=>((value%span)+span)%span;

// A bounded, seeded field is complete on its first frame. It also gives Photo
// Studio real snowfall immediately, without advancing or pre-running the game.
export function snowField(run,weather,camera,quality='high',reduced=false){
 const q=QUALITY[quality]||QUALITY.high,dense=weather.weather==='snow'&&!reduced;
 // Explicit Snow adds legible near/middle layers in the same point draw.
 // Regional weather, flurries, and reduced motion retain their quiet budgets.
 const count=Math.round((dense?q.snowfall:q.snow)*clamp(weather.snow/2.65,0,1)*(reduced?.32:1));
 const data=new Float32Array(count*8),width=camera.snowSpan||HALF*2+26,depth=108;
 const time=run.time*(reduced?.23:1),tint=weather.snowTint;
 for(let i=0;i<count;i++){
  const r=hash(i,17,run.seed),a=hash(i,41,run.seed),b=hash(i,79,run.seed),foreground=i%(dense?8:11)===0;
  const sway=Math.sin(time*.38+r*31.4)*(.30+r*.55);
  const x=camera.lookX-width*.5+wrap(a*width+time*(.25+weather.wind*.40)+sway-camera.lookX,width);
  const z=camera.lookZ-depth*.5+wrap(b*depth+time*weather.wind*.12-camera.lookZ,depth);
  const altitude=.25+wrap(r*21-time*(.56+a*.63),21);
  const size=foreground?(dense?.16+b*.14:.135+b*.075):dense?(i%3===0?.075+a*.045:.032+a*.035):.024+a*.047;
  const alpha=(foreground?(dense?.40:.28):dense?.50+b*.28:.43+b*.30)*Math.min(1,altitude*.6);
  data.set([x,height(x,z,run.seed)+altitude,z,size,...tint,alpha],i*8);
 }
 return data;
}
// Scene-referred light for one moment of the day. Exposure is keyed to sunlit
// snow, the subject of every frame, so each mood lands at the brightness it was
// composed for. Sky, mist and lamp colours are authored as they should reach
// the film and are divided back into scene light here.
export function illumination(weather){
 const sun=norm(weather.sun),dim=Math.pow(.085,weather.night),dusk=Math.pow(.20,weather.night);
 const sunLight=weather.key.map(v=>v*weather.light*3.6*dim);
 const ambient=weather.sky.map(v=>v*dusk*(1+weather.cloud*.45));
 const bounce=sunLight.map((v,i)=>.36*(v*Math.max(sun[1],0)*.55+ambient[i]));
 const wrapped=(Math.max(sun[1],.05)+.22)/1.22,snow=sunLight.map((v,i)=>.9*(v*wrapped+ambient[i]));
 const key=.2126*snow[0]+.7152*snow[1]+.0722*snow[2],target=1.10*Math.pow(.2,weather.night)*(1-weather.cloud*.30);
 const exposure=target/key*weather.exposure,film=v=>v/exposure;
 return {sun,sunLight,ambient,bounce,exposure,target:target*weather.exposure,glow:weather.glow.map(v=>film(v*weather.light)),zenith:weather.zenith.map(film),horizon:weather.mist.map(film)};
}
// All programs go to the driver before anything is asked of one, so it can build
// them side by side; whoever uses one first waits for that one alone.
function program(gl,v,f){
 const p=gl.createProgram(),stages=[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]].map(([type,src])=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);gl.attachShader(p,s);return s});
 let uniforms=null;gl.linkProgram(p);
 return {p,get u(){
  if(uniforms)return uniforms;
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(stages.map(s=>gl.getShaderInfoLog(s)).filter(Boolean).join('\n')||gl.getProgramInfoLog(p));
  for(const s of stages)gl.deleteShader(s);uniforms={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){let n=gl.getActiveUniform(p,i).name;uniforms[n]=gl.getUniformLocation(p,n)}
  return uniforms;
 }};
}
class Mesh{
 constructor(gl,data,instances=ID,dynamic=false){this.gl=gl;this.vao=gl.createVertexArray();this.buf=gl.createBuffer();this.ins=gl.createBuffer();this.count=data.length/9;this.n=instances.length/8;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buf);gl.bufferData(gl.ARRAY_BUFFER,data,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
 for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)}
 gl.bindBuffer(gl.ARRAY_BUFFER,this.ins);gl.bufferData(gl.ARRAY_BUFFER,instances,gl.DYNAMIC_DRAW);
 for(let i=0;i<2;i++){gl.enableVertexAttribArray(3+i);gl.vertexAttribPointer(3+i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(3+i,1)}
 gl.bindVertexArray(null)}
 instances(data){let g=this.gl;this.n=data.length/8;g.bindBuffer(g.ARRAY_BUFFER,this.ins);g.bufferData(g.ARRAY_BUFFER,data,g.DYNAMIC_DRAW)}
 vertices(data){let g=this.gl;this.count=data.length/9;g.bindBuffer(g.ARRAY_BUFFER,this.buf);g.bufferData(g.ARRAY_BUFFER,data,g.DYNAMIC_DRAW)}
 draw(first=0,count=this.count){if(!count||!this.n)return;const g=this.gl;g.bindVertexArray(this.vao);g.drawArraysInstanced(g.TRIANGLES,first,count,this.n)}
 dispose(){const g=this.gl;g.deleteVertexArray(this.vao);g.deleteBuffer(this.buf);g.deleteBuffer(this.ins)}
}
function inst(o,rot=o.rot){return [o.x,o.y,o.z,o.scale,Math.cos(rot),Math.sin(rot),.91+hash(Math.floor(o.x*10),Math.floor(o.z*10),123)*.16,o.type==='tree'?1:o.type==='sapling'?.45:o.type==='fox'||o.type==='hare'?-1:0]}
function makeTexture(g,w,h,internal,format,type,filter){let t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,internal,w,h,0,format,type,null);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,filter);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,filter);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);return t}
// A directional shadow frustum that only ever moves in whole texels, so shadow
// edges stay still while the camera glides. Steps of four keep the groups in its
// half and quarter-size copies together as well.
function lightMatrix(sun,centre,span,toward,depth,size){
 const right=norm(cross(Math.abs(sun[1])>.99?[0,0,1]:[0,1,0],sun)),up=cross(sun,right),texel=span/size*4;
 const x=Math.round(dot(centre,right)/texel)*texel,y=Math.round(dot(centre,up)/texel)*texel,z=dot(centre,sun);
 const snapped=[0,1,2].map(i=>right[i]*x+up[i]*y+sun[i]*z),eye=snapped.map((v,i)=>v+sun[i]*toward);
 return mul(ortho(span,span,.1,depth),lookAt(eye,snapped,up));
}
// What stands in the way of the headlamp: how wide its shadow is, and how tall.
const POSTS={tree:[1.05,7],rock:[.84,.95],log:[1.1,.55],stump:[.43,.62],snag:[.30,3.7],sapling:[.55,2.3],rootplate:[1.2,2.0],branch:[1.0,.6],cabin:[2.6,5],snowman:[.5,1.6]};
// Re-express a view-projection around a nearby origin so depth reconstruction
// keeps its precision a long way down the mountain. The same step, with the
// origin negated, slides an orthographic camera sideways.
function relative(matrix,origin){
 const m=new Float32Array(matrix);
 for(let i=0;i<4;i++)m[12+i]=matrix[i]*origin[0]+matrix[4+i]*origin[1]+matrix[8+i]*origin[2]+matrix[12+i];
 return m;
}
export class Renderer{
 constructor(canvas,options={}){
  this.canvas=canvas;this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});if(!this.gl)throw Error('WebGL 2 is required. Enable hardware acceleration or try a recent browser.');
  const g=this.gl;
  // Half-float targets carry real highlights through the bloom and the air;
  // without them those fit in eight bits and simply have less headroom.
  this.hdr=!!g.getExtension('EXT_color_buffer_float')||!!g.getExtension('EXT_color_buffer_half_float');
  this.quality=QUALITY[options.quality]?options.quality:'high';this.picture=options.picture==='pixel'?'pixel':'crisp';
  // Some browsers name the driver outright, others only through an extension.
  const named=g.getParameter(g.RENDERER),driver=/ANGLE/.test(named)?null:g.getExtension('WEBGL_debug_renderer_info');
  const gpu=driver?g.getParameter(driver.UNMASKED_RENDERER_WEBGL):named;this.direct=/Direct3D/.test(gpu);
  // Some machines have no GPU to draw with: there the processor pays for every pixel and sample.
  this.software=/SwiftShader|llvmpipe|softpipe|Basic Render/i.test(gpu);
  this.scene=program(g,sceneVert,sceneFrag(QUALITY[this.quality].tier,{baked:true,direct:this.direct}));this.sky=program(g,screenVert,skyFrag);this.depth=program(g,sceneVert,depthFrag);this.shade=program(g,screenVert,shadeFrag);this.sprites=program(g,spriteVert,spriteFrag);
  this.post=new PostChain(g,program,makeTexture,this.hdr);
  this.modelData=createModels();for(let v=0;v<6;v++)this.modelData.set('treeVista'+v,distantPine(v));this.chunkMeshes=new Map();this.modelMeshes=new Map();this.guestMeshes=new Map();this.trackAtlas=new TrackAtlas(g,program(g,trackVert,trackFrag),makeTexture,QUALITY[this.quality].track);
  addResortModels(this.modelData);
  this.lifts=[];this.carMeshes=new Map();
  const outfit=rider=>new Map([...createRiderParts({rider})].map(([key,verts])=>[key,new Mesh(g,verts)]));
  this.riders={male:outfit('male'),female:outfit('female')};
  this.rider=options.rider==='female'?'female':'male';
  this.particles=[];this.lastSeed=null;this.frame=0;this.fx=options.fx!==false;this.reduced=!!options.reduced;this.atmosphere=null;this.photo=null;this.cameraState=null;this.currentCamera=null;this.cameraMode=options.camera==='alpine'?'alpine':'classic';this.landscapeIndex=null;this.landscapeMesh=null;this.forestMesh=null;this.canvasWidth=0;this.canvasHeight=0;
  this.timeOfDay=TIME_OF_DAY.includes(options.timeOfDay)?options.timeOfDay:'auto';this.weather=WEATHER.includes(options.weather)?options.weather:'auto';this.lens=Number.isFinite(options.lens)?clamp(options.lens,0,1):.7;this.activeLights=[];this.activeMarkers=[];this.activeCabins=[];
  this.emptyVAO=g.createVertexArray();this.anisotropy=g.getExtension('EXT_texture_filter_anisotropic');
  this.baker=program(g,screenVert,reliefFrag);this.relief=this.bake(1024,false);this.crag=this.bake(512,true);
  // One unit quad, instanced for every sprite.
  this.spriteVAO=g.createVertexArray();this.spriteCorners=g.createBuffer();this.spriteBuf=g.createBuffer();g.bindVertexArray(this.spriteVAO);
  g.bindBuffer(g.ARRAY_BUFFER,this.spriteCorners);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
  g.bindBuffer(g.ARRAY_BUFFER,this.spriteBuf);for(let i=0;i<3;i++){g.enableVertexAttribArray(1+i);g.vertexAttribPointer(1+i,4,g.FLOAT,false,SPRITE*4,i*16);g.vertexAttribDivisor(1+i,1)}
  g.bindVertexArray(null);
  // Hardware-filtered depth comparison for the shadow taps.
  this.compare=g.createSampler();g.samplerParameteri(this.compare,g.TEXTURE_MIN_FILTER,g.LINEAR);g.samplerParameteri(this.compare,g.TEXTURE_MAG_FILTER,g.LINEAR);g.samplerParameteri(this.compare,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.samplerParameteri(this.compare,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.samplerParameteri(this.compare,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);g.samplerParameteri(this.compare,g.TEXTURE_COMPARE_FUNC,g.LEQUAL);
  this.scale=1;this.pace={last:0,slow:0,steady:0,hold:8};
  g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);this.shadowMaps();this.resize(true);
 }
 // Snow relief and mountain crags are worked out once, here on the GPU, and
 // every frame only reads them.
 bake(size,crags){
  const g=this.gl,p=this.baker,fb=g.createFramebuffer(),pair=[0,1].map(()=>makeTexture(g,size,size,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,g.NEAREST));
  g.bindVertexArray(this.emptyVAO);g.disable(g.DEPTH_TEST);g.disable(g.BLEND);g.bindFramebuffer(g.FRAMEBUFFER,fb);g.viewport(0,0,size,size);
  g.useProgram(p.p);g.uniform1f(p.u.uPlane,0);g.uniform1f(p.u.uSize,size);g.uniform1f(p.u.uCrags,crags?1:0);g.uniform1i(p.u.uSource,0);g.activeTexture(g.TEXTURE0);
  for(const step of [0,1]){
   g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,pair[step],0);g.bindTexture(g.TEXTURE_2D,step?pair[0]:null);
   g.uniform1f(p.u.uSlope,step);g.drawArrays(g.TRIANGLES,0,3);
  }
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.deleteFramebuffer(fb);g.deleteTexture(pair[0]);
  g.bindTexture(g.TEXTURE_2D,pair[1]);g.generateMipmap(g.TEXTURE_2D);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.REPEAT);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.REPEAT);
  g.bindTexture(g.TEXTURE_2D,null);g.bindVertexArray(null);return pair[1];
 }
 // Keep the ribs of the run sharp where the panorama sees them at a slant.
 slant(texture){
  const g=this.gl,x=this.anisotropy;if(!x)return;
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,texture);g.texParameterf(g.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,Math.min([1,2,4,8][QUALITY[this.quality].tier],g.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));g.bindTexture(g.TEXTURE_2D,null);
 }
 settings(opts){
  this.stillRoom=null;
  if(opts.rider==='male'||opts.rider==='female')this.rider=opts.rider;
  if(['alpine','classic'].includes(opts.camera)&&opts.camera!==this.cameraMode){this.cameraMode=opts.camera;this.cameraState=null;this.signature=''}
  if(opts.fx!==undefined)this.fx=opts.fx!==false;if(opts.reduced!==undefined)this.reduced=!!opts.reduced;
  if(TIME_OF_DAY.includes(opts.timeOfDay))this.timeOfDay=opts.timeOfDay;if(WEATHER.includes(opts.weather))this.weather=opts.weather;
  if(Number.isFinite(opts.lens))this.lens=clamp(opts.lens,0,1);
  if(opts.picture!==undefined&&(opts.picture==='pixel'?'pixel':'crisp')!==this.picture){this.picture=opts.picture==='pixel'?'pixel':'crisp';this.scale=1;this.pace={last:0,slow:0,steady:0,hold:8};this.resize(true)}
  const q=QUALITY[opts.quality]?opts.quality:this.quality;
  if(q!==this.quality){
   const g=this.gl,tier=QUALITY[q].tier!==QUALITY[this.quality].tier;this.quality=q;
   if(tier){g.deleteProgram(this.scene.p);this.scene=program(g,sceneVert,sceneFrag(QUALITY[q].tier,{baked:true,direct:this.direct}))}
   this.scale=1;this.pace={last:0,slow:0,steady:0,hold:8};this.trackAtlas.resize(QUALITY[q].track);this.shadowMaps();this.resize(true);
  }
 }
 clearWorld(){for(const m of this.chunkMeshes.values())m.dispose();this.chunkMeshes.clear();for(const m of this.modelMeshes.values())m.dispose();this.modelMeshes.clear();for(const m of this.guestMeshes.values())m.dispose();this.guestMeshes.clear();for(const m of this.carMeshes.values())m.dispose();this.carMeshes.clear();this.particles=[];this.activeLights=[];this.activeMarkers=[];this.activeCabins=[];this.beam=null;this.cameraState=null;this.currentCamera=null;this.landscapeMesh?.dispose();this.forestMesh?.dispose();this.landscapeMesh=null;this.forestMesh=null;this.landscapeIndex=null;this.signature=''}
 // Hold the frame rate before the resolution: when frames run long, step the
 // internal resolution down, and probe back up only after a calm stretch.
 govern(dt,active){
  const pace=this.pace,now=performance.now(),elapsed=now-pace.last;
  const moving=active&&dt>0&&!this.photo&&!(typeof document!=='undefined'&&document.hidden);
  const eligible=moving&&pace.active&&pace.last>0;pace.last=now;pace.active=moving;
  const scale=resolutionScale(pace,this.scale,this.picture==='pixel'?QUALITY[this.quality].samples:CRISP_STEPS,elapsed,eligible);
  // Each transition reduces real work: a whole sample count of the pixel grid,
  // or about a quarter of a crisp frame's pixels.
  if(scale!==this.scale){this.scale=scale;this.resize(true)}
 }
 // The near map has two smaller copies: half size for the wide shadow edges, and
 // a quarter for finding what stands in the light.
 shadowMaps(){
  const g=this.gl,q=QUALITY[this.quality];
  for(const s of this.shadows||[]){g.deleteFramebuffer(s.fb);g.deleteTexture(s.tex)}
  const maps=[q.shadow,q.cascade,q.shadow>>1,q.shadow>>2].map(size=>{
   const fb=g.createFramebuffer(),tex=makeTexture(g,size,size,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,g.NEAREST);
   g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,tex,0);g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);
   if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer is incomplete');
   g.clearDepth(1);g.clear(g.DEPTH_BUFFER_BIT);return {fb,tex,size};
  });
  g.bindFramebuffer(g.FRAMEBUFFER,null);this.shadows=maps;this.softShadow=maps[2];this.blockers=maps[3];this.slant(this.relief);this.slant(this.crag);
 }
 resize(force=false){
  const g=this.gl,q=QUALITY[this.quality]||QUALITY.high,dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.max(2,Math.round(this.canvas.clientWidth*dpr)),h=Math.max(2,Math.round(this.canvas.clientHeight*dpr));if(!force&&w===this.canvasWidth&&h===this.canvasHeight)return;
  this.stillRoom=null;
  this.canvas.width=w;this.canvas.height=h;this.canvasWidth=w;this.canvasHeight=h;
  // The interface sizes itself by this step whichever picture is chosen.
  this.pixel=Math.max(1,Math.round(h/LINES));
  const grid=this.picture==='pixel',full=this.photo?1:this.scale,spare=this.software&&!q.tier&&!this.photo;
  if(grid){
   // Art pixels are whole screen pixels. Two spare rows and columns let the
   // picture slide a fraction of a pixel without showing its edge.
   this.artWidth=Math.ceil(w/this.pixel)+2;this.artHeight=Math.ceil(h/this.pixel)+2;
   // A photograph is always developed at full quality for the chosen fidelity.
   this.sampling=Math.max(1,Math.min(Math.round(q.samples*full),Math.floor(4096/this.artWidth)));
   this.w=this.artWidth*this.sampling;this.h=this.artHeight*this.sampling;
  }else{
   // Budget pixels, not rows, so an upright phone and an ultrawide cost the same.
   const rows=this.photo?Math.max(q.rows,1440):spare?360:q.rows,fit=Math.min(1,rows*Math.sqrt(16/9/(w*h)))*full;
   this.sampling=1;this.w=Math.max(2,Math.round(w*fit));this.h=Math.max(2,Math.round(h*fit));
  }
  this.photoSized=!!this.photo;
  if(this.target){g.deleteFramebuffer(this.target);g.deleteFramebuffer(this.overlay);g.deleteTexture(this.sceneTex);g.deleteTexture(this.sceneDepth);if(this.multisample){g.deleteFramebuffer(this.multisample);g.deleteRenderbuffer(this.sampleColor);g.deleteRenderbuffer(this.sampleDepth)}}
  const complete=name=>{if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error(name+' framebuffer is incomplete')};
  this.target=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.target);this.sceneTex=makeTexture(g,this.w,this.h,g.RGB10_A2,g.RGBA,g.UNSIGNED_INT_2_10_10_10_REV,g.LINEAR);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.sceneTex,0);
  this.sceneDepth=makeTexture(g,this.w,this.h,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,g.NEAREST);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,this.sceneDepth,0);
  complete('Scene');
  // Sprites blend over the resolved colour and test depth in the shader.
  this.overlay=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.overlay);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.sceneTex,0);complete('Sprite');
  this.samples=Math.min(grid?q.multisample:spare?1:q.edges,g.getParameter(g.MAX_SAMPLES));this.multisample=null;
  if(this.samples>1){
   this.multisample=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.multisample);
   this.sampleColor=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,this.sampleColor);g.renderbufferStorageMultisample(g.RENDERBUFFER,this.samples,g.RGB10_A2,this.w,this.h);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.RENDERBUFFER,this.sampleColor);
   this.sampleDepth=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,this.sampleDepth);g.renderbufferStorageMultisample(g.RENDERBUFFER,this.samples,g.DEPTH_COMPONENT24,this.w,this.h);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,this.sampleDepth);
   if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE){g.deleteFramebuffer(this.multisample);g.deleteRenderbuffer(this.sampleColor);g.deleteRenderbuffer(this.sampleDepth);this.multisample=null}
  }
  this.post.resize(this.w,this.h,q,grid?[this.artWidth,this.artHeight]:null,this.w!==w||this.h!==h);g.bindFramebuffer(g.FRAMEBUFFER,null);
 }
 syncWorld(run,camera){
  const center=Math.floor(run.z/CHUNK),alpine=camera.projectionKind==='perspective',active=[...run.world.chunks.keys()].filter(k=>k>=center-(alpine?2:1)&&k<=center+(alpine?3:2)).sort((a,b)=>a-b);
  if(alpine&&this.landscapeIndex!==center){
   const prepared=run.world.stream?.takeLandscape(center);
   const verts=prepared?.mesh||landscape(center,run.seed),trees=prepared?.trees||distantTrees(center,run.seed);
   if(this.landscapeMesh)this.landscapeMesh.vertices(verts);else this.landscapeMesh=new Mesh(this.gl,verts);
   if(this.forestMesh)this.forestMesh.instances(trees);else this.forestMesh=new Mesh(this.gl,distantPine(),trees);
   this.landscapeIndex=center;
  }
  for(const k of active)if(!this.chunkMeshes.has(k)){const c=run.world.chunks.get(k);const data=c.mesh||terrain(k,run.seed,2);this.chunkMeshes.set(k,new Mesh(this.gl,data));c.mesh=null}
  for(const [k,m] of this.chunkMeshes)if(!active.includes(k)){m.dispose();this.chunkMeshes.delete(k)}
  // Rebuild instance lists only when chunks change or a marker is collected.
  // The overhead margin keeps the casters of long winter shadows in the list.
  const bx=Math.floor(camera.lookX/10)*10+5,bz=Math.floor(camera.lookZ/10)*10+5,viewWidth=alpine?Math.min(HALF*2,camera.halfWidth*2.8+12):camera.halfWidth+40;
  const signature=active.join(',')+'|'+run.collected.size+'|'+run.seed+'|'+bx+'|'+bz+'|'+this.quality+'|'+Math.round(viewWidth)+'|'+camera.projectionKind+'|'+run.mode;
  if(signature===this.signature)return;this.signature=signature;
  // Camera changes remove and restore different chunks/LODs. Canonical draw
  // order keeps equal-depth fragments identical when a frozen view returns.
  this.chunkMeshes=new Map([...this.chunkMeshes].sort(([a],[b])=>a-b));
  const groups=new Map(),q=QUALITY[this.quality];this.activeCabins=[];this.activeLights=[];this.activeMarkers=[];
  for(const k of active)for(const o of run.world.chunks.get(k).items){
   if(o.type==='marker'&&run.collected.has(o.id))continue;if(Math.abs(o.x-bx)>viewWidth||o.z<bz-(alpine?154:52)||o.z>bz+72)continue;
   // Detail follows what the lens can resolve, measured from the eye. An overhead view never
   // shrinks a tree, but there, as here, one outside the frame lends it nothing except a shadow.
   const aside=Math.abs(o.x-bx),ahead=alpine?bz+48-o.z:0,outside=alpine?Math.max(aside-10-(ahead+12)*camera.halfWidth/49.7,-8-ahead):Math.max(aside-camera.halfWidth,Math.abs(o.z-bz)-camera.vh*.552)-9;
   const distance=Math.max(alpine?Math.hypot(aside,ahead):0,outside>0?q.vista*(outside>20?2:1.2):0);
   if(o.type==='cabin')this.activeCabins.push(o);
   if(o.type==='marker')this.activeMarkers.push([o.x,o.y+1.66*o.scale,o.z,o.variant]);
   // The gates' lights and the lamps on a kicker's poles warm the snow around them;
   // a lip the wind has built carries none.
   if(o.type==='gate')this.activeLights.push([o.x,o.y+3.4,o.z,1.2]);
   if(o.type==='kicker'&&!o.natural)this.activeLights.push([o.x,o.y+2.4+o.variant*.5,o.z-.4,.7]);
   if(o.type==='cabin'||o.type==='lantern'){
    const front=o.type==='cabin'?2.25:0;
    this.activeLights.push([o.x+Math.sin(o.rot)*front*o.scale,o.y+1.55*o.scale,o.z+Math.cos(o.rot)*front*o.scale,o.type==='cabin'?1.15:.85]);
   }
   const key=this.modelData.at(o,distance,q,run.seed);
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push(...inst(o,this.modelData.turn(o,run.seed)));
  }
  // Buildings and lift lines have no entries in the collision world.
  // Use separate wire buffers for each crossing and retire them with its chunk.
  const wires=new Map();
  this.lifts=[];
  if(!run.park)for(const k of active){
   const {items,lift}=resortChunk(run.world.chunks.get(k),run.seed);
   if(lift){
    this.lifts.push(lift);
    const key='cable:'+k;
    wires.set(key,lift.wire);
    groups.set(key,[0,0,0,1,1,0,1,-2]);
   }
   for(const o of items){
    if(Math.abs(o.x-bx)>viewWidth+8)continue;
    if(!groups.has(o.model))groups.set(o.model,[]);
    groups.get(o.model).push(o.x,o.y,o.z,o.scale,Math.cos(o.rot),Math.sin(o.rot),1,-2);
    if(o.model.startsWith('chalet')||o.model==='bellTower0'){
     if(o.model.startsWith('chalet'))this.activeCabins.push(o);
     const porch=o.model==='bellTower0'?2.15:3.04;
     this.activeLights.push([o.x+Math.sin(o.rot)*porch*o.scale,o.y+2.2*o.scale,o.z+Math.cos(o.rot)*porch*o.scale,.84]);
    }
   }
  }
  for(const [key,data] of groups){let m=this.modelMeshes.get(key);if(!m){m=new Mesh(this.gl,wires.get(key)||this.modelData.get(key),new Float32Array(data));this.modelMeshes.set(key,m)}else m.instances(new Float32Array(data))}
  for(const [key,m] of this.modelMeshes)if(!groups.has(key)){m.dispose();this.modelMeshes.delete(key)}
  this.modelMeshes=new Map([...this.modelMeshes].sort(([a],[b])=>a<b?-1:a>b?1:0));
 }
 syncMountainGuests(run,camera){
  const groups=new Map(),cars=new Map();
  for(const lift of this.lifts)for(const o of liftCars(lift,this.reduced?0:run.time)){
   if(Math.abs(o.x-camera.lookX)>camera.halfWidth*(camera.projectionKind==='perspective'?4:1)+20)continue;
   if(!cars.has(o.model))cars.set(o.model,[]);
   cars.get(o.model).push(o.x,o.y,o.z,o.scale,Math.cos(o.rot),Math.sin(o.rot),1,-2);
  }
  for(const o of mountainGuests(run,this.reduced)){
   if(Math.abs(o.x-camera.lookX)>camera.halfWidth*2.8+12)continue;
   const key='mountainGuest'+o.variant;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(o.x,o.y,o.z,o.scale,Math.cos(o.rot),Math.sin(o.rot),1,0);
  }
  // Cable cars keep a list of their own: they are no skiers, and never reorder them.
  for(const [meshes,list] of [[this.carMeshes,cars],[this.guestMeshes,groups]]){
   for(const [key,data] of list){let m=meshes.get(key);if(!m){m=new Mesh(this.gl,this.modelData.get(key),new Float32Array(data));meshes.set(key,m)}else m.instances(new Float32Array(data))}
   for(const [key,m] of meshes)if(!list.has(key)){m.dispose();meshes.delete(key)}
  }
 }
 // Snow in the air. `mist` is the sheet that leaves the edge, many fine puffs that
 // close into one plume; `grain` the grit thrown out ahead of it, `dust` the cloud
 // that hangs behind and `powder` its heavier clumps. Each carries the plane of
 // the hill where it was thrown, so it lands on the slope.
 particlesStep(run,dt,active,events,weather){
  const cap=Math.round(QUALITY[this.quality].particles*(this.reduced?.55:1)),ps=this.particles;
  if(ps.length>cap)ps.length=cap;
  const rnd=Math.random;let plane=null;
  const spawn=(x,y,z,vx,vy,vz,life,size,kind,age=0,dense=1)=>{if(ps.length<cap)ps.push({x:x+vx*age,y:y+vy*age,z:z+vz*age,vx,vy,vz,life:life-age,max:life,size,kind,dense,turn:rnd()*6.283,plane})};
  if(active&&dt>0){
   const {edge,skid,brake,speed}=pressure(run),ski=run.gear==='ski',s=surface(run.x,run.z,run.seed),pow=s==='powder',ice=s==='ice';
   const ground=height(run.x,run.z,run.seed);
   plane={x:run.x,z:run.z,y:ground,dx:(height(run.x+1,run.z,run.seed)-height(run.x-1,run.z,run.seed))*.5,dz:(height(run.x,run.z+1,run.seed)-height(run.x,run.z-1,run.seed))*.5};
   // How hard the edge bites and how far it is pushed sideways. The ride says
   // so itself when it can; otherwise edge angle, speed and brakes stand in.
   const torn=clamp(Math.max(run.skid||0,brake),0,1),load=clamp(Math.max(run.load||0,Math.pow(Math.abs(edge),1.25)*(.25+.75*speed)),0,1),flow=clamp(run.flow||0,0,1);
   const h=run.heading+skid,c=Math.cos(h),sn=Math.sin(h),tx=Math.sin(run.heading),tz=Math.cos(run.heading),side=Math.sign(edge)||1;
   const amount=(this.reduced?.40:1)*(this.quality==='low'?.55:1),travel=run.speed*dt,grounded=!(run.air>0||run.grind||run.lift>0);
   const emit=(rate,make)=>{for(let i=Math.floor(rate*amount+rnd());i>0;i--)make()};
   // A point on the working edge, somewhere along this frame's stretch of travel.
   const contact=(spread=1)=>{
    const outside=rnd()<.80?-side:side,across=RIDER_SCALE*(ski?outside*SKI_CENTRE:-side*BOARD_EDGE*(1-torn*.4)*(1-rnd()*.9)),back=RIDER_SCALE*(.36-rnd()*spread),age=rnd()*dt;
    return [run.x+c*across+sn*back-tx*run.speed*age,run.z-sn*across+c*back-tz*run.speed*age,age];
   };
   if(grounded){
    // Snow leaves the edge as a sheet: outward and up, and most of the way along
    // with the rider, so the plume stands beside the board, thickest where it is
    // cut and thinning as it falls behind. A skid pushes a wall of it ahead.
    const work=Math.max(load,torn),force=(.40+.60*speed)*(.50+.62*work),carry=run.speed*(.10+.34*torn);
    const fling=(kind,out,lift,keep,life,size)=>{
     const [x,z,age]=contact(),v=out*(.14+.86*Math.pow(rnd(),1.4))*force,along=run.speed*(keep+torn*.13+(rnd()-.5)*.20),vx=-side*c*v+tx*along,vz=side*sn*v+tz*along;
     spawn(x,ground+(x-run.x)*plane.dx+(z-run.z)*plane.dz+.05+rnd()*.05,z,vx,v*lift*(.35+.65*rnd())+.5*force+vx*plane.dx+vz*plane.dz,vz,life*(.6+rnd()*.7),size*(.7+rnd()*.6),kind,age,veil);
    };
    // A gentle edge throws a thinner veil, not a few loose puffs.
    const metres=travel*(.35+.65*speed)*(1+.9*torn),veil=Math.pow(work,.45);
    if(work>.05){
     emit(metres*work/veil*(ice?4:pow?60:52),()=>fling('mist',ice?6:15,pow?1.25:1.15,.70,pow?.76:.62,pow?.17:.14));
     emit(metres*work*(ice?18:pow?24:34),()=>fling(ice?'ice':'grain',ice?7:14.5,ice?.6:.85,.76,ice?.42:.50,ice?.026:.022));
     emit(metres*work*(ice?.2:pow?6:3),()=>fling('dust',6.5,pow?1.0:.85,.46,pow?1.6:1.2,pow?.32:.22));
     emit(metres*work*(ice?.9:.35)*(.3+flow),()=>fling('glint',9,.7,.70,.5,.022));
    }
    // Even a flat base lifts a little; in deep snow it raises a wake.
    emit(metres*(pow?2.6:ice?.05:.55),()=>{
     const [x,z,age]=contact(),out=(rnd()-.5)*(pow?3.0:1.4)*(.4+speed);
     spawn(x,ground+(x-run.x)*plane.dx+(z-run.z)*plane.dz+.06,z,c*out+tx*carry*.8,(pow?.9+rnd()*2.0:.25+rnd()*.6)*(.4+.7*speed),-sn*out+tz*carry*.8,(pow?1.15:.7)*(.6+rnd()*.8),(pow?.24:.13)*(.7+rnd()*.7),'dust',age);
    });
   }
   // Landings and falls burst outward; a crisp change of edge flicks a fan.
   const landing=events.includes('land')||events.includes('trick'),fall=events.includes('crash')||events.includes('stumble')||events.includes('bail');
   if(landing||fall){
    // A ring of snow leaps out from under the weight and opens round the rider.
    const power=fall?1.25:.72+.42*speed;
    const whim=rnd()*6.283,ring=(count,kind,out,up,life,size)=>emit(count*power,()=>{
     const a=rnd()*6.283,burst=.72+.28*Math.sin(a*3+whim)*Math.sin(a*7-whim*2),v=out*(.45+.65*rnd())*burst*power,along=run.speed*(.58+.16*rnd()),x=run.x+Math.sin(a)*.5,z=run.z+Math.cos(a)*.65,vx=Math.sin(a)*v+tx*along,vz=Math.cos(a)*v+tz*along;
     spawn(x,ground+(x-run.x)*plane.dx+(z-run.z)*plane.dz+.06,z,vx,up*(.25+.75*rnd())*power+vx*plane.dx+vz*plane.dz,vz,life*(.65+rnd()*.7),size*(.7+rnd()*.6),kind);
    });
    if(!ice)ring(190,'mist',9.2,4.6,.66,.135);
    ring(ice?26:20,ice?'ice':'dust',4.6,2.6,1.2,ice?.05:.28);ring(130,ice?'ice':'grain',11.5,6.2,.62,ice?.036:.024);ring(9,'glint',6,3.8,.6,.024);
   }
   if(events.includes('snap')&&!landing){
    // The new edge bites as the old one lets go, and flicks a fan to its outside.
    const out=-(run.side||-side),hit=.6+.4*(run.lastSnap||.6);
    emit(70,()=>{
     const [x,z]=contact(),v=(2.4+rnd()*7.6)*(.45+.55*speed)*hit,along=run.speed*(.58+.30*rnd()),puff=rnd()<.40,vx=out*c*v+tx*along,vz=-out*sn*v+tz*along;
     spawn(x,ground+(x-run.x)*plane.dx+(z-run.z)*plane.dz+.06,z,vx,(.5+rnd()*3.4)*hit+vx*plane.dx+vz*plane.dz,vz,.22+rnd()*.22,puff?.09:.022,puff?'mist':'grain');
    });
   }
   if(events.includes('flow')&&!this.reduced)emit(16,()=>{const a=rnd()*6.283,v=1.4+rnd()*2.2;spawn(run.x,ground+.5,run.z,Math.cos(a)*v+tx*run.speed*.55,1.1+rnd()*2.0,Math.sin(a)*v+tz*run.speed*.55,.6+rnd()*.5,.06,'glint')});
   // A close pass shakes the snow from the nearest bough.
   if(events.includes('near')&&!this.reduced){
    const tree=run.nearObject;
    if(tree?.type==='tree')for(let i=0;i<34;i++){const a=rnd()*6.283,r=(.2+rnd()*.9)*tree.scale;spawn(tree.x+Math.cos(a)*r,tree.y+(1.2+rnd()*3.0)*tree.scale,tree.z+Math.sin(a)*r,Math.cos(a)*.5,-.3-rnd()*.8,Math.sin(a)*.5,.9+rnd()*.8,i%3?.04+rnd()*.05:.16+rnd()*.2,i%3?'powder':'dust')}
   }
   // A collected marker scatters its light.
   if(events.includes('collect'))for(let i=0;i<(this.reduced?8:20);i++){const a=rnd()*6.283,v=1.2+rnd()*2.6;spawn(run.x,ground+1.3,run.z,Math.cos(a)*v,1.2+rnd()*2.6,Math.sin(a)*v+run.speed*.35,.45+rnd()*.45,.045+rnd()*.05,'spark')}
   if(!this.reduced&&weather.snow>.3&&weather.wind>1.0&&rnd()<dt*9){let x=run.x+(rnd()-.5)*42,z=run.z+(rnd()-.3)*45;spawn(x,height(x,z,run.seed)+.15,z,weather.wind*2.9,.08,weather.wind*.75,1.4+rnd(),.30+rnd()*.34,'drift')}
   if(this.activeCabins&&this.quality!=='low')for(const c of this.activeCabins){
    if(Math.abs(c.z-run.z)>38||Math.abs(c.x-run.x)>43||rnd()>dt*7)continue;
    const [dx,dy,dz]=c.model==='chalet0'?[-1.88,7.04,-.84]:c.model==='chalet1'?[-1.39,7.57,-.84]:[1.12,5.03,-.77];
    const x=c.x+(Math.cos(c.rot)*dx+Math.sin(c.rot)*dz)*c.scale,z=c.z+(-Math.sin(c.rot)*dx+Math.cos(c.rot)*dz)*c.scale;
    spawn(x,c.y+dy*c.scale,z,weather.wind*.31+.14,.54+rnd()*.17,.17,4.5+rnd()*1.5,.24+rnd()*.17,'smoke');
   }
  }
  const breeze=weather.wind*.35;
  for(let i=ps.length-1;i>=0;i--){const p=ps[i],mist=p.kind==='mist',dust=mist||p.kind==='dust',falling=dust||['grain','powder','ice','glint','spark'].includes(p.kind);p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
   // Grit falls; the cloud soon loses its speed, then hangs and drifts.
   if(falling){
    const drag=Math.exp(-dt*(mist?3.0:dust?3.6:p.kind==='grain'?1.1:1.65));p.vx=p.vx*drag+(dust?breeze*(1-drag):0);p.vz*=drag;
    p.vy=dust?p.vy*drag-dt*(mist?1.7:.55):p.vy-dt*(p.kind==='spark'?3.4:7.6);
   }
   if(dust)p.size+=dt*(mist?.85:.16+.55*p.size)*(p.life/p.max);else if(p.kind==='smoke')p.size+=dt*.30;
   const floor=p.plane?p.plane.y+(p.x-p.plane.x)*p.plane.dx+(p.z-p.plane.z)*p.plane.dz:-1e9;
   if(dust&&p.y<floor+.04){p.y=floor+.04;p.vy=0}
   if(p.life<=0||(falling&&!dust&&p.kind!=='spark'&&p.y<floor)){ps[i]=ps[ps.length-1];ps.pop()}
  }
 }
 // How much sun reaches each puff through the rest of its own cloud: walk the
 // spray from the sunny side and let every puff darken the ones behind it. What
 // is left at the end is the shade the whole plume lays on the snow.
 sunThrough(cloud,sun){
  const right=norm(cross([0,1,0],sun)),up=cross(sun,right),cell=.2,veil=this.veil||={thick:new Float32Array(4096),at:new Int32Array(8192),plane:[]},{thick,at,plane}=veil,touched=[];
  thick.fill(0);
  for(const p of cloud)p.toward=p.x*sun[0]+p.y*sun[1]+p.z*sun[2];
  cloud.sort((a,b)=>b.toward-a.toward);
  for(const p of cloud){
   const u=(p.x*right[0]+p.y*right[1]+p.z*right[2])/cell,v=(p.x*up[0]+p.y*up[1]+p.z*up[2])/cell,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,dense=p.alpha*Math.min(4,p.radius*p.radius*.95/(cell*cell));let over=0;
   for(let k=0;k<4;k++)over+=(k&1?a:1-a)*(k>1?b:1-b)*thick[(j+(k>>1)&63)*64+(i+(k&1)&63)];
   p.lit=Math.exp(-.95*over);
   for(let k=0;k<4;k++){
    const x=i+(k&1),y=j+(k>>1),n=(y&63)*64+(x&63);if(!thick[n])touched.push(n);
    thick[n]+=(k&1?a:1-a)*(k>1?b:1-b)*dense;at[n*2]=x;at[n*2+1]=y;plane[n]=p.plane;
   }
  }
  // Follow each cell of the veil down its ray of sun to the slope.
  return touched.map(n=>{
   const h=plane[n],a=at[n*2]*cell,b=at[n*2+1]*cell,x=right[0]*a+up[0]*b,y=right[1]*a+up[1]*b,z=right[2]*a+up[2]*b,far=(h.y+(x-h.x)*h.dx+(z-h.z)*h.dz-y)/(sun[1]-sun[0]*h.dx-sun[2]*h.dz);
   return [x+sun[0]*far,y+sun[1]*far+.05,z+sun[2]*far,thick[n]];
  });
 }
 // Pack everything that is a billboard into two batches: soft sprites that
 // cover what is behind them, and glints that only ever add light.
 buildSprites(run,weather,camera,exposure,sun=norm(weather.sun),headlamp=null){
  const snowfall=snowField(run,weather,camera,this.quality,this.reduced),lamps=weather.lamps,tint=weather.snowTint,dusk=weather.night>.5,cloud=[],loose=[];
  // Fast things smear a little along their path across the lens.
  const tilt=norm(camera.eyeOffset),up=[0,tilt[2],-tilt[1]],speed=run.speed||0,sx=Math.sin(run.heading)*speed,sz=Math.cos(run.heading)*speed;
  const smear=(vx,vy,vz,size,time)=>{const u=vx-sx,v=vy*up[1]+(vz-sz)*up[2],reach=Math.hypot(u,v)*time;return [size+reach,Math.atan2(v,u),size/(size+reach)]};
  for(const p of this.particles){
   if(p.kind!=='mist'&&p.kind!=='dust'){loose.push(p);continue}
   const age=clamp(p.life/p.max,0,1),born=Math.min(1,(1-age)*8+.35);
   // The sheet is thickest as it leaves the edge; the cloud behind it hangs.
   p.radius=p.size*(p.kind==='mist'?1.95:1.7);p.alpha=(p.kind==='mist'?.78*born*Math.pow(age,.85):.30*born*Math.min(1,age*1.6))*p.dense;p.worn=p.kind==='mist'?.30+.65*(1-age):.80+.20*(1-age);
   if(p.plane)cloud.push(p);else{p.lit=.8;loose.push(p)}
  }
  const shade=this.sunThrough(cloud,sun);
  const soft=new Float32Array((this.particles.length+shade.length+snowfall.length/8+this.activeLights.length+this.activeMarkers.length+1)*SPRITE),glow=new Float32Array(loose.length*SPRITE);
  let s=0,k=0;
  // Its own shadow, one soft shape along the hill, sets white spray off from white snow.
  const low=clamp(sun[1],.18,1),along=Math.atan2(-sun[2],sun[0]);
  for(const [x,y,z,thick] of shade){
   if(thick<.03)continue;
   soft.set([x,y,z,.40/low,.80,.84,.92,.26*(1-Math.exp(-.85*thick))*(1-weather.cloud*.8),SHADE,along,low,0],s);s+=SPRITE;
  }
  // The far side of the plume is painted first, so its lit face lies over its shade.
  for(const p of cloud)p.toward=p.y*tilt[1]+p.z*tilt[2];
  cloud.sort((a,b)=>a.toward-b.toward);
  // Half turns leave its shape alone and give each puff its own piece of noise.
  const puff=p=>{const [size,turn,thin]=smear(p.vx,p.vy,p.vz,p.radius,p.kind==='mist'?.009:0);soft.set([p.x,p.y,p.z,size,...tint,p.alpha,POWDER+.49*p.lit,thin>.99?p.turn:turn+Math.PI*Math.floor(p.turn*3),thin,p.worn],s);s+=SPRITE};
  for(const p of cloud)puff(p);
  for(const p of loose){
   const age=clamp(p.life/p.max,0,1),fade=Math.min(1,age*2.4)*Math.min(1,(1-age)*9+.25);
   if(p.kind==='mist'||p.kind==='dust'){puff(p);continue}
   if(p.kind==='glint'){glow.set([p.x,p.y,p.z,p.size*2.2,...tint,age*(.60+.40*Math.sin(p.turn*7+age*23)),GLINT,p.turn,1,0],k);k+=SPRITE;continue}
   if(p.kind==='spark'){
    // Gold dust: it has to show on sunlit snow, so it covers instead of adding.
    const power=1.05/exposure;soft.set([p.x,p.y,p.z,p.size*1.35,1.0*power,.58*power,.12*power,Math.min(1,age*1.7),HALO,p.turn,1,.05],s);s+=SPRITE;continue;
   }
   if(p.kind==='grain'||p.kind==='ice'||p.kind==='powder'){
    // Grit is a shade darker than the snow it flies over, or it would vanish.
    const [size,turn,thin]=smear(p.vx,p.vy,p.vz,p.size,.0045),glass=p.kind==='ice';
    soft.set([p.x,p.y,p.z,size,...(glass?[.80,.93,1]:tint),Math.min(1,age*3)*.85,POWDER+(glass?.36:.20),turn,thin,0],s);s+=SPRITE;continue;
   }
   const smoke=p.kind==='smoke';
   soft.set([p.x,p.y,p.z,p.size*1.45,...(smoke?(dusk?[.34,.42,.56]:[.60,.62,.64]):tint),fade*(smoke?.24:.17),POWDER+.40,p.turn,smoke?1:.38,smoke?.9:1],s);s+=SPRITE;
  }
  // By moonlight flakes are paler than the blue slope, or nobody would see them fall.
  const pale=[2.6,1.7,1.1].map((v,i)=>tint[i]+v*weather.night),plain=1+.25*weather.night;
  for(let i=0;i<snowfall.length;i+=8){
   const bokeh=clamp((snowfall[i+3]-.10)/.12,0,1),[size,turn,thin]=smear(weather.wind*.4,-.9,weather.wind*.12,.03+snowfall[i+3]*1.75,.0030);
   soft.set([snowfall[i],snowfall[i+1],snowfall[i+2],size,...pale,snowfall[i+7]*plain,FLAKE,turn,thin,bokeh],s);s+=SPRITE;
  }
  // Lanterns and windows warm the air around them; markers keep a small pulse.
  // Over sunlit snow a halo could only darken, so it belongs to the evening.
  const time=run.time*(this.reduced?.23:1),dark=.28+.72*Math.min(1,weather.night*2.5);
  for(const l of this.activeLights){
   const flicker=.90+.10*Math.sin(time*7.3+l[0]*3.1)*Math.sin(time*3.7+l[2]*1.7),power=.92*flicker/exposure;
   if(lamps>.02){soft.set([l[0],l[1],l[2],1.0+l[3]*.9,1.0*power,.54*power,.20*power,.46*lamps*dark*Math.min(1,l[3]),HALO,0,1,.6],s);s+=SPRITE}
  }
  for(const m of this.activeMarkers){
   const pulse=.72+.28*Math.sin(time*2.6+m[3]*2.1+m[2]*.3),power=1.05*pulse/exposure;
   soft.set([m[0],m[1],m[2],.62,1.0*power,.64*power,.24*power,.62*Math.pow(lamps,.7)*dark,HALO,0,1,.6],s);s+=SPRITE;
  }
  if(headlamp?.glow>0){const power=1.3/exposure;soft.set([...headlamp.at,.42,1.0*power,.79*power,.53*power,.75*headlamp.glow,HALO,0,1,.3],s);s+=SPRITE}
  return {soft:soft.subarray(0,s),glow:glow.subarray(0,k)};
 }
 render(run,dt=0,active=true,events=[]){
  this.stillRoom=null;
  const g=this.gl,q=QUALITY[this.quality];
  if(run.seed!==this.lastSeed){this.clearWorld();this.lastSeed=run.seed}
  this.govern(dt,active);this.resize(!!this.photo!==this.photoSized);
  const view=['alpine','classic'].includes(this.photo?.camera)?this.photo.camera:this.cameraMode;
  const camera=planCamera(this.cameraState,run,dt,this.w/this.h,this.photo,{view,reduced:this.reduced});
  if(!this.photo)this.cameraState=camera;this.currentCamera=camera;this.syncWorld(run,camera);this.syncMountainGuests(run,camera);this.trackAtlas.update(run,mountainTracks(run,this.reduced),view==='alpine');
  const condition=key=>this.photo?.[key]&&this.photo[key]!=='inherit'?this.photo[key]:this[key];
  const weather=weatherAt(run.z,run.seed,this.atmosphere,{timeOfDay:condition('timeOfDay'),weather:condition('weather')}),light=illumination(weather),sun=light.sun;
  const lens=this.fx?clamp(Number.isFinite(this.photo?.lens)?this.photo.lens:this.lens,0,1):0,exposure=light.exposure*Math.pow(2,this.photo?.exposure||0);
  this.currentWeather=weather;
  this.particlesStep(run,dt,active,events,weather);
  const {lookX,lookZ,vp,groundY:cy}=camera,alpine=camera.projectionKind==='perspective',time=run.time*(this.reduced?.23:1);
  // Near cascade: fitted to the overhead view, or to the foreground of the
  // panorama. The far cascade carries the forest up the valley.
  const span=alpine?150:clamp(2*(Math.hypot(camera.halfWidth,camera.vh*.552)+12),84,160);
  const cascades=[
   {centre:[lookX,cy,lookZ-(alpine?14:0)],span,toward:alpine?240:210,depth:alpine?420:340},
   {centre:[lookX,cy+31,lookZ-190],span:560,toward:520,depth:900}
  ].slice(0,alpine?2:1).map((c,i)=>({...c,size:this.shadows[i].size,matrix:lightMatrix(sun,c.centre,c.span,c.toward,c.depth,this.shadows[i].size)}));
  const riderMeshes=this.riders[this.rider];
  const slope=slopeFrame(run),pose=placeOnSlope(poseRider(run,{reduced:this.reduced}),slope);
  const riderInstance=new Float32Array([run.x,slope.y,run.z,RIDER_SCALE,slope.c,slope.s,1,0]);
  for(const m of riderMeshes.values())m.instances(riderInstance);
  // Near things come first, so the costly snow and mountains behind them are never
  // shaded. LESS keeps the slope from painting over whatever lies flush with it.
  const scene=(prog,shadow=0)=>{
   const kind=k=>{if(prog.u.uKind)g.uniform1f(prog.u.uKind,k)};
   // A cable is far thinner than the light's blur on the snow below it.
   kind(1);for(const [key,m] of this.modelMeshes)if(!shadow||!key.startsWith('cable:'))m.draw();
   kind(2);for(const m of [...this.carMeshes.values(),...this.guestMeshes.values()])m.draw();
   g.depthFunc(g.LESS);
   kind(0);for(const m of this.chunkMeshes.values())m.draw();
   if(alpine&&shadow!==1){
    kind(4);this.forestMesh?.draw();
    // Mountains receive the far shadows but are too large to cast into them.
    if(!shadow){kind(3);this.landscapeMesh?.draw()}
   }
   g.depthFunc(g.LEQUAL);kind(2);
   for(const part of pose){
    g.uniformMatrix3fv(prog.u.uPoseMatrix,false,part.matrix);g.uniform3fv(prog.u.uPoseOffset,part.offset);
    const mesh=riderMeshes.get(part.key);
    if(part.half===undefined)mesh.draw();
    else mesh.draw(part.half*mesh.count/2,mesh.count/2);
   }
  };
  const lamps=this.activeLights.slice().sort((a,b)=>(a[0]-lookX)**2+(a[2]-lookZ)**2-((b[0]-lookX)**2+(b[2]-lookZ)**2)).slice(0,16);
  const fog=alpine?.0007+.0021*weather.fog:.0010+.0050*weather.fog;
  const headlamp=this.headlamp(run,dt,weather.night,exposure),region=biomeBlend(run.z),brook=[.94,.48,1.0,.65,.84];
  const recovery=clamp((run.recovery||0)/2.6,0,1)*(this.reduced?.90:.92+.08*Math.sin(run.time*3.2));
  const ry=height(run.x,run.z,run.seed)+run.air+(run.lift||0)+1.0,fw=vp[3]*run.x+vp[7]*ry+vp[11]*run.z+vp[15],focus=(vp[2]*run.x+vp[6]*ry+vp[10]*run.z+vp[14])/fw*.5+.5;
  const tilt=norm(camera.eyeOffset),lightDirection=norm([sun[0],sun[1]*tilt[2]-sun[2]*tilt[1],0]);
  this.draw({
   camera:{...camera,up:[0,0,-1]},riderLine:[run.x,ry,run.z,run.seed%999*.017],creek:[run.seed%39,run.seed%7,run.seed%8,mix(brook[region.a],brook[region.b],region.t)],time,headlamp,wind:(.55+weather.wind*.28)*(this.reduced?.30:1),light,night:weather.night,cloud:weather.cloud,cascades,scene,lamps,
   lampPower:[4.3*weather.lamps*weather.lamps/exposure,(.30+4.6*weather.lamps)/exposure],shadowStrength:clamp(1-weather.cloud*.62,0,1),
   // Softer, wider penumbrae under cloud; a hard winter sun on a clear day.
   penumbra:.019+.05*weather.cloud,fresh:clamp((weather.snow-.7)/1.9,0,1),fog:[fog,fog*1.15,alpine?28:18,this.fx?1:.75],recovery,aurora:weather.aurora,
   sky:alpine?{stars:weather.stars,aurora:weather.aurora,scroll:run.z*.00028+run.seed%97*.13,veil:.55+weather.fog*.85}:null,
   sprites:this.buildSprites(run,weather,camera,light.exposure,sun,headlamp),
   // Mist gathers in the valley and thickens with the weather.
   post:{ground:[cy,lookZ,-.164],mist:(alpine?.0030:.0060)*weather.fog*(1+weather.cloud*.4),mistHeight:alpine?7:5,mistReach:26,mistRange:170,bound:[0,0,0,0],boundHalf:[1,1,1],
    exposure,threshold:Math.max(.55,light.target*1.30),lens:lens*(this.reduced?.55:1),dof:!this.reduced&&this.fx&&q.tier>=2?lens:0,focus,
    rush:this.rush(run,camera),night:weather.night,flare:weather.flare,lightUV:[.5+lightDirection[0]*.68,.5+lightDirection[1]*.68],lightTint:weather.key,grade:weather.grade,saturation:weather.saturation}
  });
 }
 // The rider's own light, out of sight by day, gentle at dusk and full at night.
 // It turns with the line of travel a moment late, the way a head does, and
 // looks a little into the turn. Photo Studio holds it where it was.
 headlamp(run,dt,night,exposure){
  const aim=run.heading+clamp(run.edge||0,-1,1)*.15;
  this.beam=this.beam==null||Math.abs(aim-this.beam)>1.4?aim:this.beam+(aim-this.beam)*(1-Math.exp(-Math.max(dt,0)*7));
  const power=clamp((night-.16)/.74,0,1),glow=power*power*(3-2*power),c=Math.cos(this.beam),s=Math.sin(this.beam),posts=[];
  const x=run.x+s*.35,z=run.z+c*.35,y=height(run.x,run.z,run.seed)+(run.air||0)+(run.lift||0)+1.95;
  if(glow>0)for(const o of run.world.nearby(x+s*9,z+c*9,12)){
   const shape=POSTS[o.type];if(!shape)continue;
   const along=(o.x-x)*s+(o.z-z)*c,aside=Math.abs((o.x-x)*c-(o.z-z)*s);
   if(along>.7&&along<19&&aside<7+shape[0]*o.scale)posts.push([along,o.x,o.z,shape[0]*o.scale,o.y+shape[1]*o.scale]);
  }
  posts.sort((a,b)=>a[0]-b[0]);
  return {at:[x,y,z],power:glow*1.02/exposure,glow,toward:[s,c],posts:posts.slice(0,8).map(p=>p.slice(1))};
 }
 // At top speed, and more so in full flow, the rim of the frame streams past.
 rush(run,camera){
  if(this.reduced||this.photo||!this.fx||run.crashed)return [0,0,0];
  const pace=clamp((run.speed-20)/8,0,1),amount=pace*pace*(3-2*pace)*(.45+.55*clamp(run.flow||0,0,1)),step=.017;
  // Overhead the snow slides up the screen; the panorama opens from its far end.
  if(camera.projectionKind==='perspective')return [.5,.82,amount];
  return [Math.sin(run.heading)*step*this.h/this.w,-Math.cos(run.heading)*step*.91,amount];
 }
 async prepareLodge(){
  this.lodge=new LodgeRenderer(this.gl,program,this.riders);
  await this.lodge.load();
 }
 renderRoom(visit,dt=0){
  this.resize(!!this.photo!==this.photoSized);
  // With motion reduced only the short-lived interaction feedback moves.
  // Leave a completed frame on the canvas until something changes.
  while(visit.hearts.length&&visit.time-visit.hearts[0].time>=1.9)visit.hearts.shift();
  const p=visit.player;
  const still=this.reduced&&!visit.hearts.length&&p.speed<.001&&!p.route.length;
  const key=still?[this.rider,visit.gear,visit.overhead,visit.walking,p.orbit,p.pitch,p.zoom,p.x,p.z,p.yaw,visit.warmed,visit.cocoa].join('|'):null;
  if(still&&this.stillRoom===visit&&this.stillKey===key)return;
  this.lodge.render(visit,dt,this,QUALITY[this.quality].tier);
  this.stillRoom=still?visit:null;
  this.stillKey=key;
 }
 // One frame: shadows, the lit scene, the sky, sprites, then the optical chain.
 draw(f){
  const g=this.gl,q=QUALITY[this.quality],{light,cascades,time}=f,alpine=f.camera.projectionKind==='perspective',aspect=this.w/this.h,sun=light.sun;
  // Stable pixels: an orthographic camera moves in whole art pixels and the
  // finished picture slides the remaining fraction, so nothing shimmers.
  let camera=f.camera,scroll=[0,0],pattern=[0,0];
  if(this.picture==='pixel'&&!alpine&&this.pixel>1){
   const m=lookAt(camera.eye,camera.aim,camera.up),unit=2/camera.lensScale/this.artHeight;
   const sx=(m[0]*camera.aim[0]+m[4]*camera.aim[1]+m[8]*camera.aim[2])/unit,sy=(m[1]*camera.aim[0]+m[5]*camera.aim[1]+m[9]*camera.aim[2])/unit,rx=sx-Math.round(sx),ry=sy-Math.round(sy);
   const move=[0,1,2].map(i=>-(m[i*4]*rx+m[i*4+1]*ry)*unit);
   camera={...camera,eye:camera.eye.map((v,i)=>v+move[i]),aim:camera.aim.map((v,i)=>v+move[i]),vp:relative(camera.vp,move.map(v=>-v))};
   scroll=[rx*this.pixel,ry*this.pixel];pattern=[Math.round(sx),Math.round(sy)];
  }
  const {eye,vp}=camera;
  const viewMatrix=lookAt(eye,camera.aim,camera.up),right=[viewMatrix[0],viewMatrix[4],viewMatrix[8]],up=[viewMatrix[1],viewMatrix[5],viewMatrix[9]],back=[viewMatrix[2],viewMatrix[6],viewMatrix[10]],forward=back.map(v=>-v);
  const lampOn=u=>{const h=f.headlamp;g.uniform4f(u.uHeadlamp,...(h?h.at:[0,0,0]),h?h.power:0);g.uniform2fv(u.uBeam,h?h.toward:[0,1])};
  const setup=(prog,matrix)=>{g.useProgram(prog.p);g.uniformMatrix4fv(prog.u.uVP,false,matrix);g.uniform1f(prog.u.uTime,time);g.uniform1f(prog.u.uWind,f.wind);g.uniformMatrix3fv(prog.u.uPoseMatrix,false,IDENTITY3);g.uniform3f(prog.u.uPoseOffset,0,0,0)};
  // Start from known state: a host page or a test may have left its own.
  for(let unit=0;unit<7;unit++){g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,null);g.bindSampler(unit,null)}
  g.activeTexture(g.TEXTURE0);g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.depthMask(true);g.disable(g.BLEND);g.disable(g.CULL_FACE);g.colorMask(true,true,true,true);g.clearDepth(1);
  g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1.4,2.0);
  for(let i=0;i<cascades.length;i++){
   g.bindFramebuffer(g.FRAMEBUFFER,this.shadows[i].fb);g.viewport(0,0,this.shadows[i].size,this.shadows[i].size);g.clear(g.DEPTH_BUFFER_BIT);
   setup(this.depth,cascades[i].matrix);f.scene(this.depth,i+1);
  }
  g.disable(g.POLYGON_OFFSET_FILL);
  const fine=q.tier>0,blockers=fine?this.softShadow:this.shadows[0];
  if(fine){
   g.depthFunc(g.ALWAYS);g.bindVertexArray(this.emptyVAO);g.useProgram(this.shade.p);g.uniform1f(this.shade.u.uPlane,0);g.uniform1i(this.shade.u.uSource,0);
   for(const [from,to] of [[this.shadows[0],this.softShadow],[this.softShadow,this.blockers]]){
    g.bindTexture(g.TEXTURE_2D,null);g.bindFramebuffer(g.FRAMEBUFFER,to.fb);g.viewport(0,0,to.size,to.size);g.bindTexture(g.TEXTURE_2D,from.tex);g.drawArrays(g.TRIANGLES,0,3);
   }
   g.bindTexture(g.TEXTURE_2D,null);g.depthFunc(g.LEQUAL);
  }
  // Exposure is applied as the light is written, so ten bits are always enough.
  const horizon=light.horizon,stops=Math.log2(f.post.exposure),lit=horizon.map(v=>v*f.post.exposure),brightest=Math.max(...lit),clear=f.clear||lit.map(v=>Math.sqrt(v/(1+brightest)));
  g.bindFramebuffer(g.FRAMEBUFFER,this.multisample||this.target);g.viewport(0,0,this.w,this.h);g.clearColor(...clear,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  const skyUniforms=u=>{g.uniform3fv(u.uSun,sun);g.uniform3fv(u.uSunLight,light.sunLight);g.uniform3fv(u.uZenith,light.zenith);g.uniform3fv(u.uHorizon,horizon);g.uniform3fv(u.uGlow,light.glow);g.uniform1f(u.uNight,f.night);g.uniform1f(u.uCloud,f.cloud);g.uniform1f(u.uTime,time);g.uniform1f(u.uStops,stops)};
  setup(this.scene,vp);
  const u=this.scene.u,near=cascades[0],far=cascades[1]||near,texel=[near.span/near.size,far.span/far.size];
  skyUniforms(u);
  g.uniformMatrix4fv(u.uLightVP0,false,near.matrix);g.uniformMatrix4fv(u.uLightVP1,false,far.matrix);g.uniform2f(u.uNormalOffset,texel[0]*1.3,texel[1]*1.7);
  g.uniform3fv(u.uCamera,eye);g.uniform3fv(u.uViewDir,forward);g.uniform1f(u.uOrtho,alpine?0:1);g.uniform3fv(u.uAmbient,light.ambient);g.uniform3fv(u.uBounce,light.bounce);
  // Reset all scene-specific state, even when a frame reuses the same program.
  g.uniform1f(u.uMountain,f.room?0:1);g.uniform1f(u.uRoomExposure,f.room?1/f.post.exposure:0);g.uniform1f(u.uRoomMaterial,0);
  g.uniform4fv(u.uRiderLine,f.riderLine||[0,0,0,0]);g.uniform4fv(u.uCreek,f.creek||[0,0,0,0]);
  g.uniform1f(u.uShadowStrength,f.shadowStrength);g.uniform2fv(u.uLampPower,f.lampPower);g.uniform1f(u.uCascades,cascades.length>1?1:0);g.uniform1f(u.uAurora,f.aurora);
  g.uniform4f(u.uShadowInfo,1/near.size,1/far.size,0,near.depth*f.penumbra/near.span);
  g.uniform1f(u.uShadowDepth,near.depth);g.uniform1f(u.uFresh,f.fresh||0);
  g.uniform4fv(u.uFog,f.fog);g.uniform1f(u.uRecovery,f.recovery);
  const lampData=new Float32Array(64);f.lamps.slice(0,16).forEach((l,i)=>lampData.set(l,i*4));g.uniform4fv(u['uLamps[0]'],lampData);g.uniform1i(u.uLampCount,Math.min(f.lamps.length,16));
  lampOn(u);const posts=f.headlamp?.posts||[];if(posts.length){const data=new Float32Array(32);posts.forEach((p,i)=>data.set(p,i*4));g.uniform4fv(u['uPosts[0]'],data)}g.uniform1i(u.uPostCount,posts.length);
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.shadows[0].tex);g.bindSampler(0,this.compare);g.uniform1i(u.uShadow0,0);
  g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.trackAtlas.texture);g.uniform1i(u.uTracks,1);g.uniform2fv(u.uTrackOrigin,this.trackAtlas.origin);g.uniform1f(u.uTrackSpan,TRACK_SPAN);g.uniform1f(u.uTrackStretch,this.trackAtlas.stretch);
  g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,(fine?this.blockers:blockers).tex);g.uniform1i(u.uShadowDepth0,2);
  g.activeTexture(g.TEXTURE3);g.bindTexture(g.TEXTURE_2D,this.shadows[1].tex);g.bindSampler(3,this.compare);g.uniform1i(u.uShadow1,3);
  g.activeTexture(g.TEXTURE4);g.bindTexture(g.TEXTURE_2D,this.relief);g.uniform1i(u.uRelief,4);
  g.activeTexture(g.TEXTURE5);g.bindTexture(g.TEXTURE_2D,blockers.tex);g.bindSampler(5,this.compare);g.uniform1i(u.uShadowSoft,5);
  g.activeTexture(g.TEXTURE6);g.bindTexture(g.TEXTURE_2D,this.crag);g.uniform1i(u.uCrag,6);
  g.activeTexture(g.TEXTURE0);f.scene(this.scene,0);
  g.bindSampler(0,null);g.bindSampler(3,null);g.bindSampler(5,null);
  if(f.sky){
   // The sky fills only what the mountains left open, at the far plane.
   const p=this.sky;g.depthMask(false);g.bindVertexArray(this.emptyVAO);g.useProgram(p.p);g.uniform1f(p.u.uPlane,1);skyUniforms(p.u);
   g.uniform3fv(p.u.uForward,forward);g.uniform3fv(p.u.uUp,up);g.uniform2f(p.u.uFrustum,aspect/camera.lensScale,1/camera.lensScale);g.uniform3fv(p.u.uAmbient,light.ambient);
   g.uniform1f(p.u.uStars,f.sky.stars);g.uniform1f(p.u.uAurora,f.sky.aurora);g.uniform1f(p.u.uScroll,f.sky.scroll);g.uniform1f(p.u.uVeil,f.sky.veil);
   g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.relief);g.uniform1i(p.u.uRelief,0);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.crag);g.uniform1i(p.u.uCrag,1);g.activeTexture(g.TEXTURE0);
   g.drawArrays(g.TRIANGLES,0,3);g.depthMask(true);
  }
  if(this.multisample){
   g.bindFramebuffer(g.READ_FRAMEBUFFER,this.multisample);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,this.target);
   g.blitFramebuffer(0,0,this.w,this.h,0,0,this.w,this.h,g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT,g.NEAREST);
   // The samples are spent: a tiled GPU need not write them back to memory.
   g.invalidateFramebuffer(g.READ_FRAMEBUFFER,[g.COLOR_ATTACHMENT0,g.DEPTH_ATTACHMENT]);
  }
  const batches=f.sprites;
  if(batches.soft.length||batches.glow.length){
   const p=this.sprites,pu=p.u;
   g.bindFramebuffer(g.FRAMEBUFFER,this.overlay);g.viewport(0,0,this.w,this.h);g.disable(g.DEPTH_TEST);g.depthMask(false);g.enable(g.BLEND);
   g.useProgram(p.p);g.uniformMatrix4fv(pu.uVP,false,vp);g.uniform3fv(pu.uRight,right);g.uniform3fv(pu.uUp,up);g.uniform2f(pu.uPixel,this.h*.5*camera.lensScale,this.picture==='pixel'?.6*this.sampling:.8);g.uniform1f(pu.uStops,stops);g.uniformMatrix4fv(pu.uLightVP0,false,near.matrix);lampOn(pu);
   g.uniform2f(pu.uSize,this.w,this.h);g.uniform3f(pu.uDepthRange,camera.near,camera.far,alpine?1:0);g.uniform3f(pu.uLightView,dot(sun,right),dot(sun,up),dot(sun,back));g.uniform3fv(pu.uSunLight,light.sunLight);g.uniform3fv(pu.uAmbient,light.ambient);
   g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.sceneDepth);g.uniform1i(pu.uDepth,0);
   g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,blockers.tex);g.uniform1i(pu.uShadowDepth0,1);g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,this.relief);g.uniform1i(pu.uRelief,2);g.activeTexture(g.TEXTURE0);g.bindVertexArray(this.spriteVAO);g.bindBuffer(g.ARRAY_BUFFER,this.spriteBuf);
   if(batches.soft.length){g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.bufferData(g.ARRAY_BUFFER,batches.soft,g.DYNAMIC_DRAW);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,batches.soft.length/SPRITE)}
   // Screen blending keeps added light bounded in the compressed range.
   if(batches.glow.length){g.blendFunc(g.ONE_MINUS_DST_COLOR,g.ONE);g.bufferData(g.ARRAY_BUFFER,batches.glow,g.DYNAMIC_DRAW);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,batches.glow.length/SPRITE)}
   g.disable(g.BLEND);g.bindTexture(g.TEXTURE_2D,null);
  }
  // Depth is rebuilt around the camera's aim, so positions stay precise far down the mountain.
  const origin=camera.aim,post=f.post;
  this.post.render({
   ...post,vao:this.emptyVAO,scene:this.sceneTex,depth:this.sceneDepth,width:this.canvasWidth,height:this.canvasHeight,quality:q,fx:this.fx,camera:{near:camera.near,far:camera.far,eye:eye.map((v,i)=>v-origin[i])},perspective:alpine,
   inverseVP:invert(relative(vp,origin)),project:[camera.lensScale/aspect,camera.lensScale],toCamera:back,viewDir:forward,
   shadowDepth:blockers.tex,lightVP:relative(near.matrix,origin),sun,sunLight:light.sunLight,ambient:light.ambient,
   ground:[post.ground[0]-origin[1],post.ground[1]-origin[2],post.ground[2],0],bound:[post.bound[0]-origin[0],post.bound[1]-origin[1],post.bound[2]-origin[2],post.bound[3]],time,
   grain:this.reduced?0:Math.floor(time*24)%4096,samples:this.sampling,pixel:this.pixel,scroll,pattern,levels:f.levels||44
  });
  g.activeTexture(g.TEXTURE0);this.frame++;
 }
 reset(){this.clearWorld();this.signature='';this.lastSeed=null;this.trackAtlas.reset()}
}
