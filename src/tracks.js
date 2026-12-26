// A terrain-space track atlas that follows the rider. Each strip is a cut with
// its own cross-section: a packed bed that digs in under the loaded edge, a lip
// of displaced snow on the outside of the turn and crumbs beyond it. The atlas
// stores the finished slope, so the snow shader needs a single read. It uses
// absolute world coordinates and moves by whole texels; it never swims.
import {RIDER_SCALE,SKI_CENTRE,BOARD_EDGE} from './riding.js';
export const TRACK_SPAN=76.8;
export const trackVert=`#version 300 es
precision highp float;
layout(location=0) in vec4 aStamp;
layout(location=1) in vec4 aCut;
uniform vec2 uOrigin;
uniform vec2 uSpan;
out vec2 vStamp;
out vec4 vCut;
void main(){vStamp=aStamp.zw;vCut=aCut;gl_Position=vec4((aStamp.xy-uOrigin)/uSpan*2.0-1.0,0.0,1.0);}`;
export const trackFrag=`#version 300 es
precision highp float;
precision highp int;
in vec2 vStamp;
in vec4 vCut;
uniform vec2 uOrigin;
uniform vec2 uSpan;
uniform float uSize;
out vec4 color;
float hash(ivec2 c){uint n=uint(c.x)*374761393u^uint(c.y)*668265263u;n=(n^(n>>13u))*1274126177u;return float(n^(n>>16u))*2.3283064365386963e-10;}
float noise(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.0-2.0*f);ivec2 c=ivec2(i);return mix(mix(hash(c),hash(c+ivec2(1,0)),f.x),mix(hash(c+ivec2(0,1)),hash(c+ivec2(1,1)),f.x),f.y);}
// Height of the snow across a cut, in metres. x is the distance from its middle
// in half widths; toward is that side when it is the outside of the turn.
vec2 section(float x,vec2 at){
 float half_=vCut.z,throwing=vCut.x,torn=vCut.y,power=vCut.w,a=abs(x),outside=clamp(x*sign(throwing)*3.0,-1.0,1.0);
 float load=abs(throwing),grit=noise(at*5.1),fine=noise(at*13.0);
 float bed=1.0-smoothstep(mix(.52,.30,load),1.04,a);
 float depth=(.050+.055*load+.030*torn+.060*max(power,0.0))*(1.0-.60*max(-power,0.0))*(1.0-.32*load*outside);
 // A skid is scraped: parallel scratches, uneven depth.
 float scratch=(noise(vec2(x*half_*15.0,dot(at,vec2(.31,.17))))-.5)*torn*.050;
 float heap=mix(.30,1.0,smoothstep(-.2,.6,outside*max(load,torn)))*(.42+.75*max(load,torn)+.50*max(power,0.0))*(1.0-.75*max(-power,0.0));
 float beyond=(a-1.0)*half_,lip=exp(-pow((beyond-.075)/.085,2.0))*(.45+.95*grit);
 // Crumbs thin out over the snow beside the lip.
 float reach=.20+.62*max(load,torn)*max(outside,0.0)+.25*max(power,0.0);
 float crumb=smoothstep(.60,.80,fine*.62+grit*.38+.16*(1.0-beyond/reach)-.04)*step(0.0,beyond)*(1.0-smoothstep(0.0,reach,beyond));
 float up=lip*heap*.105+crumb*.040*heap,cut=bed*depth+scratch*bed;
 return vec2(up-cut,bed-min(1.0,lip*heap*1.25+crumb*.95*heap));
}
void main(){
 vec2 texel=uSpan/uSize,at=uOrigin+gl_FragCoord.xy*texel;
 float x=vStamp.x;vec2 dx=vec2(dFdx(x),dFdy(x));
 vec2 here=section(x,at);
 vec2 lean=vec2(section(x+dx.x,at+vec2(texel.x,0.0)).x-here.x,section(x+dx.y,at+vec2(0.0,texel.y)).x-here.x)/texel;
 // Later tracks lie over earlier ones, as they do on the hill.
 float cover=clamp(max(here.y,0.0)*1.5+max(-here.y,0.0)*1.2,0.0,1.0)*min(vStamp.y*1.25,1.0);
 color=vec4(vec3(clamp(lean/1.4,-1.0,1.0),-here.y)*127.0/255.0+128.0/255.0,cover);
}`;
// The first four values of each vertex are x, z, lane and strength. `full` adds
// what the cross-section needs: the side and force of the throw, how far the cut
// is torn, its half width and the snow (deep above zero, icy below).
export function trackVertices(tracks,gear,origin,span=TRACK_SPAN,length=span,full=false){
 const out=[],ski=gear==='ski',lanes=ski?[-1,1]:[0];
 // Resolve both ends from the history. Adjacent triangles share the same
 // edge when a carve tightens or a braking skid opens into a wide scrape.
 function strip(p,lane){
  const brake=p.brakeBlend||0,turn=(p.turn||0)*(1-brake)+(p.brakeSide||1)*brake*.74;
  const load=Math.abs(turn),land=p.land||0,torn=Math.min(1,Math.max(brake,p.skid||0)+land*.5);
  const material=p.surface==='ice'?.35:p.surface==='powder'?1:.76;
  const force=1-.55*Math.max(0,lane*turn)+.17*Math.max(0,-lane*turn)+land*.19;
  const strength=material*(p.strength??1)*force;
  const width=((ski?.139:.29)*(1-load*(ski?.15:.48))+(ski?.34:.68)*brake+.085*land)*(p.surface==='powder'?1.18:1);
  const centre=RIDER_SCALE*(ski?lane*SKI_CENTRE:turn*BOARD_EDGE*.8*(1-brake));
  const c=Math.cos(p.h),s=Math.sin(p.h);
  // The strip reaches past the cut far enough to hold the snow thrown out of it.
  const margin=full?.30+.75*Math.max(load,torn)+(p.surface==='powder'?.25:0):0;
  return [-1,1].map(side=>{
   const off=centre+side*(width+margin),lead=[p.x+c*off,p.z-s*off,side*(1+margin/width),strength];
   if(full)lead.push(-turn*(p.strength??1),torn,width,p.surface==='powder'?1:p.surface==='ice'?-1:0);
   return lead;
  });
 }
 let prev;
 for(let i=1;i<tracks.length;i++){
  const a=tracks[i-1],b=tracks[i];
  if(a.air||b.air||Math.hypot(b.x-a.x,b.z-a.z)>3||
     b.x<origin[0]-2||b.x>origin[0]+span+2||b.z<origin[1]-2||b.z>origin[1]+length+2){prev=null;continue}
  const next=lanes.map(lane=>strip(b,lane));
  for(let j=0;j<lanes.length;j++){
   const [p,q]=prev?prev[j]:strip(a,lanes[j]),[t,r]=next[j];
   out.push(...p,...q,...r,...p,...r,...t);
  }
  prev=next;
 }
 return new Float32Array(out);
}
export class TrackAtlas{
 constructor(gl,program,textureFactory,size){
  this.gl=gl;this.program=program;this.size=size;this.origin=[0,0];this.stretch=0;this.stamp=null;this.gear='';this.textureFactory=textureFactory;
  this.vao=gl.createVertexArray();this.buf=gl.createBuffer();gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buf);
  for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16)}
  gl.bindVertexArray(null);this.resize(size);
 }
 resize(size){
  const g=this.gl;if(this.texture){g.deleteTexture(this.texture);g.deleteFramebuffer(this.fb)}
  this.size=size;this.texture=this.textureFactory(g,size,size,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,g.LINEAR);this.fb=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.texture,0);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Track atlas framebuffer incomplete');
  this.wipe();g.bindFramebuffer(g.FRAMEBUFFER,null);this.stamp=undefined;this.ambientStamp=undefined;
 }
 // Level snow is 128 in every channel, exactly, so the window has no visible edge.
 wipe(){const g=this.gl,level=128/255;g.clearColor(level,level,level,0);g.clear(g.COLOR_BUFFER_BIT)}
 // Overhead the window is centred on the rider. The panorama looks back up the
 // hill, so there it is twice as long and lies mostly behind.
 update(run,ambient=[],panorama=false){
  const stretch=panorama?1:0,length=TRACK_SPAN*(1+stretch),x=Math.floor(run.x/12)*12-TRACK_SPAN/2+6,z=Math.floor(run.z/12)*12-(panorama?length*.80:length/2)+6;
  const stamp=run.tracks.at(-1)||null,ambientStamp=ambient.length?(ambient.stamp??run.seed+'|'+run.time+'|'+ambient.length):'';
  // Other skiers move every frame; their marks can wait for the player's next one.
  const time=run.time||0,waits=this.ambientStamp===ambientStamp||time!==this.clock&&Math.abs(time-this.clock)<.05;
  if(stamp===this.stamp&&x===this.origin[0]&&z===this.origin[1]&&stretch===this.stretch&&this.gear===run.gear&&waits)return;
  this.clock=time;this.origin=[x,z];this.stretch=stretch;this.stamp=stamp;this.gear=run.gear;this.ambientStamp=ambientStamp;
  const g=this.gl,p=this.program,player=trackVertices(run.tracks,run.gear,this.origin,TRACK_SPAN,length,true),other=trackVertices(ambient,'ski',this.origin,TRACK_SPAN,length,true),data=new Float32Array(player.length+other.length);data.set(other);data.set(player,other.length);
  // Unit 1 was sampled during the previous frame. Unbind it before attaching.
  g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0);
  g.bindFramebuffer(g.FRAMEBUFFER,this.fb);g.viewport(0,0,this.size,this.size);g.disable(g.DEPTH_TEST);g.disable(g.BLEND);this.wipe();
  if(data.length){
   g.useProgram(p.p);g.uniform2fv(p.u.uOrigin,this.origin);g.uniform2f(p.u.uSpan,TRACK_SPAN,length);g.uniform1f(p.u.uSize,this.size);g.bindVertexArray(this.vao);g.bindBuffer(g.ARRAY_BUFFER,this.buf);g.bufferData(g.ARRAY_BUFFER,data,g.DYNAMIC_DRAW);
   g.enable(g.BLEND);g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA);g.drawArrays(g.TRIANGLES,0,data.length/8);g.disable(g.BLEND);g.blendFunc(g.ONE,g.ZERO);
  }
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.enable(g.DEPTH_TEST);
  // Only the panorama shrinks tracks into the distance, so only it needs mips.
  g.bindTexture(g.TEXTURE_2D,this.texture);if(panorama)g.generateMipmap(g.TEXTURE_2D);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,panorama?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);g.bindTexture(g.TEXTURE_2D,null);
 }
 reset(){this.stamp=undefined;this.ambientStamp=undefined;this.gear=''}
}
