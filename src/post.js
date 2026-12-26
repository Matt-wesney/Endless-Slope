// The optical chain between the lit scene and the screen: ambient obscurance,
// light shafts, bloom and the film develop. A crisp frame is then enlarged to
// the screen if it was rendered smaller; the pixel picture is set onto its grid.
import {screenVert,occlusionFrag,shaftsFrag,smoothFrag,bloomDownFrag,bloomUpFrag,developFrag,enlargeFrag,pixelFrag,presentFrag} from './shaders.js';

export class PostChain{
 constructor(gl,program,makeTexture,hdr){
  this.gl=gl;this.makeTexture=makeTexture;this.hdr=hdr;
  this.occlusion=program(gl,screenVert,occlusionFrag);this.shafts=program(gl,screenVert,shaftsFrag);this.smooth=program(gl,screenVert,smoothFrag);
  this.down=program(gl,screenVert,bloomDownFrag);this.up=program(gl,screenVert,bloomUpFrag);this.develop=program(gl,screenVert,developFrag);this.enlarge=program(gl,screenVert,enlargeFrag);this.pixelate=program(gl,screenVert,pixelFrag);this.present=program(gl,screenVert,presentFrag);
  this.targets=[];
 }
 // 'light' and 'glow' carry headroom where the device can render it, 'glow' in
 // half the memory because it needs no alpha; 'film' has ten even bits.
 target(w,h,kind,crisp=false){
  const g=this.gl,small=kind==='glow'&&this.hdr&&!!g.getExtension('EXT_color_buffer_float'),wide=!small&&this.hdr&&(kind==='light'||kind==='glow');
  const [internal,format,type]=small?[g.R11F_G11F_B10F,g.RGB,g.UNSIGNED_INT_10F_11F_11F_REV]:wide?[g.RGBA16F,g.RGBA,g.HALF_FLOAT]:kind==='film'?[g.RGB10_A2,g.RGBA,g.UNSIGNED_INT_2_10_10_10_REV]:[g.RGBA8,g.RGBA,g.UNSIGNED_BYTE];
  const fb=g.createFramebuffer(),tex=this.makeTexture(g,w,h,internal,format,type,crisp?g.NEAREST:g.LINEAR);
  g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,tex,0);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Optical framebuffer is incomplete');
  const t={fb,tex,w,h};this.targets.push(t);return t;
 }
 dispose(){const g=this.gl;for(const t of this.targets){g.deleteFramebuffer(t.fb);g.deleteTexture(t.tex)}this.targets=[];this.film=null;this.art=null;this.ao=null;this.air=null;this.pyramid=[]}
 // `grid` is the frame at pixel-art resolution, when that picture is chosen;
 // everything before it works at the finer resolution that feeds each art pixel
 // several samples. A crisp frame needs a film only when the screen is larger.
 resize(w,h,q,grid,enlarged){
  this.dispose();this.w=w;this.h=h;
  const half=n=>Math.max(2,n>>1);
  if(grid){this.film=this.target(w,h,'byte',true);this.art=this.target(grid[0],grid[1],'byte',true)}
  else if(enlarged)this.film=this.target(w,h,'film');
  if(q.occlusion)this.ao=[this.target(half(w),half(h),'byte'),this.target(half(w),half(h),'byte')];
  if(q.shafts){const sw=half(half(w)),sh=half(half(h));this.air=[this.target(sw,sh,'light'),this.target(sw,sh,'light')]}
  let bw=half(w),bh=half(h);
  for(let i=0;i<q.bloom&&Math.min(bw,bh)>=4;i++){this.pyramid.push(this.target(bw,bh,'glow'));bw=half(bw);bh=half(bh)}
 }
 // Every pass is one triangle; bind() selects the output and the program.
 bind(prog,target){const g=this.gl;g.bindFramebuffer(g.FRAMEBUFFER,target?target.fb:null);if(target)g.viewport(0,0,target.w,target.h);g.useProgram(prog.p);g.uniform1f(prog.u.uPlane,0);return prog.u}
 texture(unit,tex,location){const g=this.gl;g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,tex);g.uniform1i(location,unit)}
 depth(u,f){const g=this.gl;this.texture(2,f.depth,u.uDepth);g.uniform3f(u.uDepthRange,f.camera.near,f.camera.far,f.perspective?1:0);if(u.uInverseVP)g.uniformMatrix4fv(u.uInverseVP,false,f.inverseVP)}
 blur(pair,f,sharpness){
  const g=this.gl;
  for(let pass=0;pass<2;pass++){
   const source=pair[pass],u=this.bind(this.smooth,pair[1-pass]);
   this.texture(0,source.tex,u.uSource);this.depth(u,f);g.uniform1f(u.uSharpness,sharpness);
   g.uniform2f(u.uStep,pass?0:1.4/source.w,pass?1.4/source.h:0);g.drawArrays(g.TRIANGLES,0,3);
  }
 }
 render(f){
  const g=this.gl,fx=f.fx;
  g.disable(g.DEPTH_TEST);g.depthMask(false);g.disable(g.BLEND);g.bindVertexArray(f.vao);
  for(let unit=0;unit<6;unit++)g.bindSampler(unit,null);
  const occluded=fx&&!!this.ao,shafted=fx&&!!this.air&&f.mist>.0005;
  if(occluded){
   const u=this.bind(this.occlusion,this.ao[0]);this.depth(u,f);
   g.uniform2f(u.uProject,f.project[0],f.project[1]);g.uniform3fv(u.uToCamera,f.toCamera);g.uniform3fv(u.uEye,f.camera.eye);g.uniform1f(u.uSamples,f.quality.occlusion);
   g.drawArrays(g.TRIANGLES,0,3);this.blur(this.ao,f,f.perspective?1.6:5);
  }
  if(shafted){
   const u=this.bind(this.shafts,this.air[0]);this.depth(u,f);this.texture(4,f.shadowDepth,u.uShadowDepth0);
   g.uniformMatrix4fv(u.uLightVP0,false,f.lightVP);g.uniform3fv(u.uEye,f.camera.eye);g.uniform3fv(u.uViewDir,f.viewDir);g.uniform3fv(u.uSun,f.sun);
   g.uniform3fv(u.uSunLight,f.sunLight);g.uniform3fv(u.uAmbient,f.ambient);g.uniform4fv(u.uGround,f.ground);g.uniform4f(u.uMist,f.mist,f.mistHeight,f.mistReach,f.mistRange);g.uniform4fv(u.uBound,f.bound);g.uniform3fv(u.uBoundHalf,f.boundHalf);
   g.uniform1f(u.uSteps,f.quality.shafts);g.uniform1f(u.uTime,f.time);
   g.drawArrays(g.TRIANGLES,0,3);this.blur(this.air,f,f.perspective?.5:1.5);
  }
  const levels=fx?this.pyramid:[];
  for(let i=0;i<levels.length;i++){
   const source=i?levels[i-1]:{tex:f.scene,w:this.w,h:this.h},u=this.bind(this.down,levels[i]);
   this.texture(0,source.tex,u.uSource);g.uniform2f(u.uTexel,1/source.w,1/source.h);g.uniform1f(u.uFirst,i?0:1);
   g.uniform2f(u.uKnee,f.threshold,f.threshold*.55);g.drawArrays(g.TRIANGLES,0,3);
  }
  if(levels.length>1){
   // Walk back up the pyramid, adding each wider glow onto the level above it.
   g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE);
   for(let i=levels.length-1;i>0;i--){
    const u=this.bind(this.up,levels[i-1]);this.texture(0,levels[i].tex,u.uSource);
    g.uniform2f(u.uTexel,1/levels[i].w,1/levels[i].h);g.uniform1f(u.uSpread,1);g.drawArrays(g.TRIANGLES,0,3);
   }
   g.disable(g.BLEND);
  }
  const u=this.bind(this.develop,this.film);
  if(!this.film)g.viewport(0,0,f.width,f.height);
  this.texture(0,f.scene,u.uScene);this.depth(u,f);
  this.texture(3,levels.length?levels[0].tex:f.scene,u.uBloom);
  this.texture(4,occluded?this.ao[0].tex:f.scene,u.uOcclusion);this.texture(5,shafted?this.air[0].tex:f.scene,u.uShafts);
  g.uniform2f(u.uSize,this.w,this.h);g.uniform1f(u.uFX,fx&&levels.length?1:0);g.uniform1f(u.uLens,f.lens);g.uniform1f(u.uDOF,f.dof);g.uniform1f(u.uFocus,f.focus);
  g.uniform1f(u.uExposure,f.exposure);g.uniform1f(u.uNight,f.night);g.uniform1f(u.uFlare,f.flare);g.uniform1f(u.uUseOcclusion,occluded?1:0);g.uniform1f(u.uUseShafts,shafted?1:0);
  g.uniform1f(u.uGrain,this.art?f.grain:-1);g.uniform3fv(u.uRush,f.rush||[0,0,0]);g.uniform2fv(u.uLightUV,f.lightUV);g.uniform3fv(u.uLightTint,f.lightTint);g.uniform3fv(u.uGrade,f.grade);g.uniform1f(u.uSaturation,f.saturation);
  g.drawArrays(g.TRIANGLES,0,3);
  if(this.art){
   const a=this.bind(this.pixelate,this.art);
   this.texture(0,this.film.tex,a.uSource);g.uniform1i(a.uSamples,f.samples);g.uniform1f(a.uLevels,f.levels);g.uniform2i(a.uPattern,f.pattern[0],f.pattern[1]);
   g.drawArrays(g.TRIANGLES,0,3);
   const p=this.bind(this.present,null);g.viewport(0,0,f.width,f.height);
   this.texture(0,this.art.tex,p.uArt);g.uniform1f(p.uPixel,f.pixel);g.uniform2f(p.uScroll,f.scroll[0],f.scroll[1]);
   g.drawArrays(g.TRIANGLES,0,3);
  }else if(this.film){
   const e=this.bind(this.enlarge,null);g.viewport(0,0,f.width,f.height);
   this.texture(0,this.film.tex,e.uSource);g.uniform2f(e.uSize,this.w,this.h);
   // The more a frame is enlarged, the more bite it needs back.
   g.uniform1f(e.uSharpen,.12+.38*Math.min(1,1.6*(1-this.w/f.width)));g.drawArrays(g.TRIANGLES,0,3);
  }
  for(let unit=5;unit>=0;unit--){g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,null)}
  g.bindVertexArray(null);
 }
}
