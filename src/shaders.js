// Native WebGL 2 shaders. The scene is lit in linear, scene-referred light and
// stored exposed, range-compressed and square-rooted: ten bits a channel hold it
// without banding on every device, and multisampled edges resolve evenly.
const HEAD=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

// Integer lattice hashing stays stable hundreds of kilometres down the mountain,
// where sine-based hashes collapse into bands.
const LIB=`
const float TAU=6.2831853;
float hash12(ivec2 c){
 uint n=uint(c.x)*374761393u^uint(c.y)*668265263u;
 n=(n^(n>>13u))*1274126177u;
 return float(n^(n>>16u))*2.3283064365386963e-10;
}
float noise(vec2 p){
 vec2 i=floor(p),f=p-i;f=f*f*(3.0-2.0*f);ivec2 c=ivec2(i);
 return mix(mix(hash12(c),hash12(c+ivec2(1,0)),f.x),mix(hash12(c+ivec2(0,1)),hash12(c+ivec2(1,1)),f.x),f.y);
}
float fbm(vec2 p){
 float a=.5,s=0.0;
 for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}
 return s;
}
// Interleaved gradient noise: a fixed, well distributed screen pattern.
float ign(vec2 px){return fract(52.9829189*fract(dot(px,vec2(.06711056,.00583715))));}
vec2 vogel(int i,float count,float phi){
 float r=sqrt((float(i)+.5)/count),a=float(i)*2.39996323+phi;
 return r*vec2(cos(a),sin(a));
}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
uniform float uStops;
vec3 encodeHDR(vec3 c){c=max(c,vec3(0.0))*exp2(uStops);return sqrt(c/(1.0+max(c.r,max(c.g,c.b))));}
vec3 decodeHDR(vec3 e){e*=e;return e/max(1.0-max(e.r,max(e.g,e.b)),.002);}
`;

// Snow relief and ice fractures on one repeating square. The renderer bakes it
// once and the snow reads it at several sizes, which costs a few filtered
// texture reads where the same detail in live noise would cost dozens of hashes.
const RELIEF=`
float cellHash(ivec2 c,int period,int salt){c=((c%period)+period)%period;return hash12(c+ivec2(salt*157,salt*311));}
float tileNoise(vec2 uv,int period,int salt){
 vec2 p=uv*float(period),i=floor(p),f=p-i;f=f*f*f*(f*(f*6.0-15.0)+10.0);ivec2 c=ivec2(i);
 return mix(mix(cellHash(c,period,salt),cellHash(c+ivec2(1,0),period,salt),f.x),mix(cellHash(c+ivec2(0,1),period,salt),cellHash(c+ivec2(1,1),period,salt),f.x),f.y);
}
float tileFbm(vec2 uv,int period,int salt,float gain){
 float s=0.0,a=1.0,t=0.0;
 for(int i=0;i<4;i++){s+=a*tileNoise(uv,period,salt+i);t+=a;period*=2;a*=gain;}
 return s/t;
}
// Wind-packed snow as a height: long warped ripples, gentle to windward and
// steep in the lee, gathered into patches over rounder drifts.
float windPacked(vec2 uv){
 vec2 bend=vec2(tileFbm(uv,2,19,.45),tileFbm(uv,3,29,.45))-.5;
 float saw=fract(dot(uv,vec2(3.0,10.0))+bend.x*4.2+bend.y*1.6);
 float wave=smoothstep(0.0,.68,saw)*(1.0-smoothstep(.68,1.0,saw));
 wave*=smoothstep(.30,.72,tileFbm(uv+bend*.05,7,43,.5));
 return .30+tileFbm(uv,4,53,.40)*.46+wave*.20*smoothstep(.34,.66,tileNoise(uv,3,7));
}
// Pressure lines in lake ice: warped cell borders, a wide family over a fine one.
float fracture(vec2 uv,int cells,int salt,float width){
 vec2 q=uv*float(cells)+(vec2(tileFbm(uv,cells,salt+1,.5),tileFbm(uv,cells,salt+9,.5))-.5)*1.7;
 vec2 base=floor(q),f=q-base;float first=9.0,second=9.0;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  ivec2 id=ivec2(base)+ivec2(x,y);
  vec2 point=vec2(float(x),float(y))+vec2(cellHash(id,cells,salt),cellHash(id,cells,salt+3))*.8+.1-f;
  float d=dot(point,point);
  if(d<first){second=first;first=d;}else second=min(second,d);
 }
 return 1.0-smoothstep(0.0,width,sqrt(second)-sqrt(first));
}
float fractures(vec2 uv){
 float wide=fracture(uv,4,61,.030),fine=fracture(uv,11,83,.060);
 return max(wide,fine*.55*smoothstep(.40,.62,tileNoise(uv,5,97)));
}
// Mountainsides: ridged gradient noise. Each octave is held back where the ones
// before it are steep, so spurs stay sharp and the gullies between them fill in.
vec2 cellTurn(ivec2 c,int period,int salt){float a=cellHash(c,period,salt)*TAU;return vec2(cos(a),sin(a));}
vec3 slopeNoise(vec2 uv,int period,int salt){
 vec2 p=uv*float(period),i=floor(p),f=p-i;ivec2 at=ivec2(i);
 vec2 ga=cellTurn(at,period,salt),gb=cellTurn(at+ivec2(1,0),period,salt),gc=cellTurn(at+ivec2(0,1),period,salt),gd=cellTurn(at+ivec2(1,1),period,salt);
 float a=dot(ga,f),b=dot(gb,f-vec2(1.0,0.0)),c=dot(gc,f-vec2(0.0,1.0)),d=dot(gd,f-vec2(1.0,1.0)),k=a-b-c+d;
 vec2 u=f*f*f*(f*(f*6.0-15.0)+10.0),du=30.0*f*f*(f*(f-2.0)+1.0);
 return vec3(a+u.x*(b-a)+u.y*(c-a)+u.x*u.y*k,ga+u.x*(gb-ga)+u.y*(gc-ga)+u.x*u.y*(ga-gb-gc+gd)+du*(u.yx*k+vec2(b,c)-a));
}
float spurs(vec2 uv){
 float s=0.0,a=.52;int period=3;vec2 d=vec2(0.0);
 for(int i=0;i<6;i++){
  vec3 n=slopeNoise(uv,period,131+i*11);float r=1.0-min(abs(n.x)*1.8,1.0);
  d-=sign(n.x)*n.yz*r*a;s+=a*r*r/(1.0+dot(d,d)*1.5);
  period*=2;a*=.5;
 }
 return s;
}
const float LEAN=14.0;
vec4 cragTexel(vec2 uv){
 const float E=1.0/512.0;float h=spurs(uv);
 return vec4(clamp(vec2(spurs(uv+vec2(E,0.0))-h,spurs(uv+vec2(0.0,E))-h)/(E*LEAN)*.5+.5,0.0,1.0),h,tileFbm(uv,5,211,.5));
}
vec4 reliefTexel(vec2 uv){
 const float E=1.0/1024.0;float h=windPacked(uv);
 vec2 lean=vec2(windPacked(uv+vec2(E,0.0))-h,windPacked(uv+vec2(0.0,E))-h)/(E*LEAN);
 return vec4(clamp(lean*.5+.5,0.0,1.0),fractures(uv),tileFbm(uv,4,3,.5));
}
`;

// The same analytic sky colours the dome, the fog and reflections on ice, so
// distant terrain dissolves into exactly the sky that is behind it.
const SKY=`
uniform vec3 uSun;
uniform vec3 uSunLight;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform float uNight;
uniform float uCloud;
uniform float uTime;
vec3 atmosphere(vec3 d){
 float h=clamp(d.y,0.0,1.0),mu=max(dot(d,uSun),0.0),clear=1.0-uCloud*.72;
 // The horizon warms toward the light and cools away from it.
 float side=.5+.5*dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4));
 vec3 horizon=uHorizon*mix(.80,1.0,side)+uGlow*pow(side,3.0)*.50*clear;
 vec3 sky=mix(uZenith,horizon,pow(1.0-h,6.0));
 sky=mix(sky,horizon*.84,smoothstep(0.0,-.30,d.y));
 sky+=uGlow*(pow(mu,7.0)*.26+pow(mu,56.0)*.72)*clear;
 return sky;
}
`;

// The rider's headlamp. A pool on the snow ahead, strongest a few metres out,
// about sixteen long and always narrower than the run; it only climbs a little
// way up whatever stands in it.
const LAMP=`
uniform vec4 uHeadlamp;
uniform vec2 uBeam;
const vec3 LAMPLIGHT=vec3(1.0,.79,.53);
float beam(vec3 to){
 float along=dot(to.xz,uBeam),aside=dot(to.xz,vec2(uBeam.y,-uBeam.x))/(1.25+max(along,0.0)*.235);
 return smoothstep(-.8,3.2,along)*(1.0-smoothstep(10.0,19.0,along))*(.55+.45*exp(-max(along-4.0,0.0)*.16))*exp(-aside*aside*1.4)*(1.0-smoothstep(-.2,2.8,to.y-along*.06));
}
`;

export const sceneVert=HEAD+`
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in vec4 aInstance;
layout(location=4) in vec4 aRotation;
uniform mat4 uVP;
uniform mat4 uLightVP0;
uniform mat4 uLightVP1;
uniform mat3 uPoseMatrix;
uniform vec3 uPoseOffset;
uniform vec3 uSun;
uniform vec2 uNormalOffset;
uniform float uTime;
uniform float uWind;
uniform float uKind;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vFace;
out vec3 vColor;
out vec3 vShadow0;
out vec3 vShadow1;
out float vEmission;
out float vCanopy;
out float vTree;
out float vFur;
flat out float vResort;
out vec3 vLocal;
vec3 rotateY(vec3 p){return vec3(p.x*aRotation.x+p.z*aRotation.y,p.y,-p.x*aRotation.y+p.z*aRotation.x);}
void main(){
 vec3 p=uPoseMatrix*aPosition+uPoseOffset;
 // Trees lean with the gusts and shiver at their tips.
 float sway=sin(uTime*.64+aInstance.x*.13+aInstance.z*.08)+.32*sin(uTime*1.71+aInstance.z*.21);
 float flutter=sin(uTime*3.1+aInstance.x*1.7+p.y*2.3)*.18;
 float tree=max(aRotation.w,0.0);
 float lift=max(p.y-.65,0.0)*tree*uWind;
 p.x+=(sway+flutter)*lift*.022;
 p.z+=(sway-flutter)*lift*.012;
 vWorld=rotateY(p*aInstance.w)+aInstance.xyz;
 vNormal=rotateY(normalize(uPoseMatrix*aNormal));vFace=vNormal;
 vColor=aColor*aRotation.z;
 // Test the original material, before per-instance colour variation.
 vEmission=max(max(aColor.r,max(aColor.g,aColor.b))-1.05,0.0);
 // The foot of a tree sits in the shade of its own boughs.
 vCanopy=mix(1.0,.55+.45*smoothstep(.2,1.3,p.y),tree);vTree=tree;
 vResort=1.0-step(-1.5,aRotation.w);
 vFur=(1.0-step(-.5,aRotation.w))*(1.0-vResort);vLocal=aPosition;
 float grazing=1.0-clamp(dot(vFace,uSun),0.0,1.0);vec3 offset=vFace*grazing;
 // Two metres of hill are one flat facet. Where the light only grazes them they
 // would shade each other in a zigzag, so there the ground is tested higher up.
 if(uKind<.5||(uKind>2.5&&uKind<3.5))offset+=vFace*smoothstep(.72,1.0,grazing)*.30/max(uNormalOffset.x,.01);
 vShadow0=(uLightVP0*vec4(vWorld+offset*uNormalOffset.x,1.0)).xyz*.5+.5;
 vShadow1=(uLightVP1*vec4(vWorld+offset*uNormalOffset.y,1.0)).xyz*.5+.5;
 gl_Position=uVP*vec4(vWorld,1.0);
}`;

export const depthFrag=HEAD+`
void main(){}`;

// TIER: 0 efficient, 1 balanced, 2 cinematic, 3 fine detail. The renderer reads
// the baked relief; without it the shader works the same relief out per pixel.
// Direct3D only keeps a branch around shadow reads that need no derivatives, and
// reaches those through textureGrad; everywhere else textureLod is the light way.
export const sceneFrag=(tier,{baked=false,direct=false}={})=>HEAD+`#define TIER ${tier}
#define DIRECT ${direct?1:0}
#if DIRECT
#define shadowRead(map,p) textureGrad(map,p,vec2(0.0),vec2(0.0))
#else
#define shadowRead(map,p) textureLod(map,p,0.0)
#endif
`+LIB+SKY+LAMP+(baked?`
uniform sampler2D uRelief;
uniform sampler2D uCrag;
#define relief(uv) texture(uRelief,uv)
#define reliefGrad(uv,dx,dy) textureGrad(uRelief,uv,dx,dy)
#define cragGrad(uv,dx,dy) textureGrad(uCrag,uv,dx,dy)
#define cragSoft(uv,lod) textureLod(uCrag,uv,lod)
`:RELIEF+`
#define relief(uv) reliefTexel(uv)
#define reliefGrad(uv,dx,dy) reliefTexel(uv)
#define cragGrad(uv,dx,dy) cragTexel(uv)
#define cragSoft(uv,lod) mix(vec4(.5,.5,.42,.5),cragTexel(uv),.45)
`)+`
in vec3 vWorld;
in vec3 vNormal;
in vec3 vFace;
in vec3 vColor;
in vec3 vShadow0;
in vec3 vShadow1;
in float vEmission;
in float vCanopy;
in float vTree;
in float vFur;
flat in float vResort;
in vec3 vLocal;
uniform vec3 uCamera;
uniform vec3 uViewDir;
uniform float uOrtho;
uniform float uKind;
uniform float uMountain;
uniform vec4 uRiderLine;
// Zero during downhill rendering; otherwise inverse room film exposure.
uniform float uRoomExposure;
uniform float uRoomMaterial;
uniform vec3 uAmbient;
uniform vec3 uBounce;
uniform float uShadowStrength;
uniform float uAurora;
uniform vec2 uLampPower;
uniform float uRecovery;
uniform vec4 uFog;
uniform int uLampCount;
uniform vec4 uLamps[16];
uniform vec4 uCreek;
uniform int uPostCount;
uniform vec4 uPosts[8];
uniform sampler2D uTracks;
uniform vec2 uTrackOrigin;
uniform float uTrackSpan;
uniform float uTrackStretch;
uniform highp sampler2DShadow uShadow0;
uniform highp sampler2DShadow uShadowSoft;
uniform highp sampler2D uShadowDepth0;
uniform highp sampler2DShadow uShadow1;
uniform vec4 uShadowInfo;
uniform float uShadowDepth;
uniform float uCascades;
uniform float uFresh;
out vec4 color;

// Filter noise below the pixel footprint instead of letting it shimmer.
float soft(vec2 p,float scale,float f){return mix(noise(p*scale),.5,smoothstep(.30,1.1,f*scale));}
// Ice crystals. Each lies at its own tilt and fires only while the light, the
// snow and the eye line up, so the slope sparkles as it slides past and holds
// still with the camera. Cells follow the pixel: glints stay sparse and round.
float sparkle(vec2 p,vec2 foot,vec2 turn){
 vec2 size=exp2(ceil(log2(max(foot,vec2(1e-4))*3.4))),g=p/size;ivec2 c=ivec2(floor(g));
 float a=hash12(c),b=hash12(c+ivec2(57,113)),e=hash12(c+ivec2(19,71));
 vec2 d=(g-floor(g)-(vec2(a,b)*.6+.2))*size/foot,aim=abs(fract(vec2(b,e)*5.7+turn)-.5);
 float flash=1.0-smoothstep(.0,.14,length(aim));e*=e;
 return flash*exp(-dot(d,d)*2.2)*(.08+e*e*e);
}
// What the riders left in the snow: slope (xy), tone (z: cut below zero, thrown
// snow above it) and cover (w). The atlas follows the rider and fades at its edge.
vec4 trackAt(vec2 p,vec2 across,vec2 down){
 vec2 size=uTrackSpan*vec2(1.0,1.0+uTrackStretch),uv=(p-uTrackOrigin)/size,rim=min(uv,1.0-uv);
 float inside=smoothstep(0.0,.035,min(rim.x,rim.y));
 if(inside<=0.0)return vec4(0.0);
 vec4 t=textureGrad(uTracks,uv,across/size,down/size);
 return vec4((t.rgb*255.0-128.0)/127.0,t.a)*inside;
}

// Tent filters laid on the map's own texel grid and read with bilinear taps. The
// result is a smooth function of position, so no edge shows steps or a lattice.
float tent3(highp sampler2DShadow map,float size,vec3 p,vec2 tilt){
 vec2 at=p.xy*size+.5,base=floor(at),f=at-base,w0=3.0-2.0*f,w1=1.0+2.0*f,a=(base+(2.0-f)/w0-1.5)/size-p.xy,b=(base+f/w1+.5)/size-p.xy;
 float s=w0.x*w0.y*shadowRead(map,vec3(p.xy+a,p.z+dot(a,tilt)))+w1.x*w0.y*shadowRead(map,vec3(p.xy+vec2(b.x,a.y),p.z+dot(vec2(b.x,a.y),tilt)));
 return (s+w0.x*w1.y*shadowRead(map,vec3(p.xy+vec2(a.x,b.y),p.z+dot(vec2(a.x,b.y),tilt)))+w1.x*w1.y*shadowRead(map,vec3(p.xy+b,p.z+dot(b,tilt))))/16.0;
}
float tent5(highp sampler2DShadow map,float size,vec3 p,vec2 tilt){
 vec2 at=p.xy*size+.5,base=floor(at),f=at-base;float s=0.0;
 vec3 wx=vec3(4.0-3.0*f.x,7.0,1.0+3.0*f.x),wy=vec3(4.0-3.0*f.y,7.0,1.0+3.0*f.y);
 vec3 ox=vec3((3.0-2.0*f.x)/wx.x-2.5,(3.0+f.x)/7.0-.5,f.x/wx.z+1.5),oy=vec3((3.0-2.0*f.y)/wy.x-2.5,(3.0+f.y)/7.0-.5,f.y/wy.z+1.5);
 for(int j=0;j<3;j++)for(int i=0;i<3;i++){vec2 o=(base+vec2(ox[i],oy[j]))/size-p.xy;s+=wx[i]*wy[j]*shadowRead(map,vec3(p.xy+o,p.z+dot(o,tilt)));}
 return s/144.0;
}
float cascadeFar(vec3 p){
 if(p.x<=0.002||p.x>=.998||p.y<=0.002||p.y>=.998||p.z>=1.0)return 1.0;
 float edge=min(min(p.x,1.0-p.x),min(p.y,1.0-p.y));
 return mix(1.0,tent3(uShadow1,1.0/max(uShadowInfo.y,1e-5),vec3(p.xy,p.z-.0011),vec2(0.0)),smoothstep(.002,.05,edge));
}
// The sunlight that arrives (x) and how many metres off its blocker stands (y).
// Shadows are crisp where a trunk meets the snow and soften with the distance
// they fall. Every tap follows the plane of the ground beneath it, so open snow
// never shades itself, and most of the frame is settled after a few reads.
vec2 sunShadow(float ground){
 vec3 p=vShadow0,ax=dFdx(p),ay=dFdy(p);
 float edge=min(min(p.x,1.0-p.x),min(p.y,1.0-p.y)),near=p.z<1.0&&p.z>0.0?smoothstep(.002,.04,edge):0.0;
 float beyond=near<1.0&&uCascades>.5?cascadeFar(vShadow1):1.0;
 if(near<=0.0)return vec2(beyond,30.0);
 float texel=max(uShadowInfo.x,1e-5),size=1.0/texel,turn=ax.x*ay.y-ax.y*ay.x;
 vec2 tilt=ground*vec2(ay.y*ax.z-ax.y*ay.z,ax.x*ay.z-ay.x*ax.z)/(abs(turn)>1e-14?turn:1e-14);
 tilt*=min(1.0,1.6/max(length(tilt),1e-4));
 vec3 at=vec3(p.xy,p.z-.00022);
#if TIER>0
 if(ground>.5){
  // What stands in the light, and how far off? Nine texels of a quarter-size copy
  // that keeps the nearest blocker, weighted so that none comes or goes abruptly.
  float lean=(abs(tilt.x)+abs(tilt.y))*texel,coarse=size*.25,sum=0.0,hits=0.0;
  vec2 grid=p.xy*coarse,cell=floor(grid),f=grid-cell-.5;
  vec3 wx=vec3(.5*(.5-f.x)*(.5-f.x),.75-f.x*f.x,.5*(.5+f.x)*(.5+f.x)),wy=vec3(.5*(.5-f.y)*(.5-f.y),.75-f.y*f.y,.5*(.5+f.y)*(.5+f.y));
  for(int j=0;j<3;j++)for(int i=0;i<3;i++){
   vec2 o=(vec2(i,j)-1.0-f)/coarse;
   float gap=p.z+dot(o,tilt)-lean*1.4-.00012-texelFetch(uShadowDepth0,ivec2(cell)+ivec2(i,j)-1,0).r,hit=wx[i]*wy[j]*smoothstep(0.0,.0009,gap);
   sum+=gap*hit;hits+=hit;
  }
  if(hits>0.0){
   float gap=sum/max(hits,.01),away=gap*uShadowDepth,radius=clamp(gap*uShadowInfo.w*size,1.5,5.0);
   // The half-size copy sees as far as the widest shadow edge reaches. Where it
   // finds only light, or only shade, there is nothing left to work out.
   float wide=tent5(uShadowSoft,size*.5,vec3(p.xy,p.z-lean*1.7-.00012),tilt);
   if(wide<.002||wide>.998)return vec2(mix(beyond,step(.5,wide),near),away);
   float s=radius<2.5?mix(tent3(uShadow0,size,at,tilt),tent5(uShadow0,size,at,tilt),radius-1.5):mix(tent5(uShadow0,size,at,tilt),wide,log2(radius*.4));
   return vec2(mix(beyond,s*min(wide*25.0,1.0),near),away);
  }
 }
#endif
 return vec2(mix(beyond,tent3(uShadow0,size,at,tilt),near),30.0);
}
// One slab of a granite wall at this height: a stair of ledges, no two alike,
// each with its own load of snow. Returns how bare the rock is, how many metres
// the snow lies below, the shade under the next lip and a number for the step.
const float STAIR=4.8;
vec4 slabAt(int slab,vec2 wall,float drift,float stone,vec3 blur){
 float own=hash12(ivec2(slab,17)),up=wall.y/STAIR+own*9.0,k=floor(up),u=up-k,cut=.30+.42*hash12(ivec2(slab*7+3,int(k)));
 float upper=step(cut,u),low=upper*cut,over=(u-low)*STAIR,under=(low+mix(cut,1.0-cut,upper)-u)*STAIR;int id=int(k)*2+int(upper);
 // Some slabs have broken out and left a gully, and snow closes over the rock
 // wherever the wall eases.
 float load=(1.0-stone)*3.6+smoothstep(.77,.82,own)*2.8+drift-.70,lies=hash12(ivec2(slab*13+5,id))*2.4+load-over,next=hash12(ivec2(slab*13+5,id+1))*2.4+load;
 // The snow of the next step reaches over its lip by one pixel, and only there.
 float snow=max(smoothstep(-blur.z,blur.z,lies),smoothstep(-blur.z,blur.z,next)*(1.0-smoothstep(0.0,blur.x,under)));
 // So does the shade beneath it, or the edge would be a stair.
 float shade=max(1.0-smoothstep(.05,.55,under),1.0-smoothstep(0.0,blur.x*1.5,over));
 // A step buried up to its last hand's breadth stays white, or it would read as a crack.
 // Far away nothing is left of single steps, only how much of the wall is bare.
 return vec4((1.0-mix(snow,clamp(.54+(load-drift)*.4,0.0,1.0),blur.y))*mix(smoothstep(.30,.95,under-lies),1.0,blur.y),-lies,shade,mix(hash12(ivec2(slab*13+11,id)),.5,blur.y));
}
// Things that stand in the headlamp's pool throw their shadows away from the
// rider. Trunks and boulders are treated as posts: no extra pass, no extra map.
float lampShade(vec3 to){
 float open=1.0,flat_=max(dot(to.xz,to.xz),.01),far=sqrt(flat_);
 for(int i=0;i<8;i++){
  if(i>=uPostCount)break;
  vec2 at=uPosts[i].xy-uHeadlamp.xz;float t=clamp(dot(at,to.xz)/flat_,0.0,1.0),behind=(1.0-t)*far,rim=.10+behind*.055,wide=uPosts[i].z;
  float over=uHeadlamp.y+to.y*t-uPosts[i].w;
  open*=1.0-(1.0-smoothstep(wide-rim,wide+rim,length(at-to.xz*t)))*(1.0-smoothstep(-rim,rim+.15,over))*smoothstep(wide*.7,wide*1.2+.15,behind);
 }
 return open;
}

void main(){
 vec3 n=normalize(vNormal),face=normalize(vFace),tint=vColor;
 vec3 view=uOrtho>.5?-uViewDir:normalize(uCamera-vWorld);
 // Open a soft sightline through scenery in front of the rider. Shadows
 // stay continuous under a passing car and visibility is stable when paused.
 if(vResort>.5){
  vec3 toEye=uOrtho>.5?-uViewDir:normalize(uCamera-uRiderLine.xyz);
  vec3 relative=vWorld-uRiderLine.xyz;
  float distanceAlong=dot(relative,toEye);
  float radius=length(relative-toEye*max(distanceAlong,0.0));
  float keep=smoothstep(1.65,3.2,radius);
  if(keep<1.0&&keep<=ign(gl_FragCoord.xy))discard;
 }
 float brightest=max(tint.r,max(tint.g,tint.b));
 // Bright, cool vertex colours are snow; warm cream paint and timber are not.
 float snow=smoothstep(.56,.80,brightest)*(1.0-smoothstep(.10,.15,tint.r-tint.b))*(1.0-vFur);
 bool room=uRoomExposure>0.0;
 // Interior/exterior membership is authored in the mesh, including the
 // walls, rather than guessed by position. No discontinuities across logs.
 float inside=float(room&&uRoomMaterial>.5);
 snow*=1.0-inside;
 float ice=0.0,cracks=0.0,groove=0.0,stone=0.0,deep=0.0,cliffs=0.0;vec3 cliff=n;
 vec2 p=vWorld.xz,across=dFdx(p),down=dFdy(p);
 float footprint=max(length(across),length(down));
 // Rock is laid out along the walls of the valley and up them, its beds dipping
 // a little downhill. Compute derivatives before divergent material branches.
 vec2 plate=vec2(p.y+p.x*.22,vWorld.y+.10*p.y-.05*p.x),plateX=dFdx(plate),plateY=dFdy(plate),plateFoot=abs(plateX)+abs(plateY);
 float terrainLocal=uKind<.5?1.0:(uKind>2.5&&uKind<3.5?1.0-smoothstep(HALF_WIDTH,HALF_WIDTH+48.0,abs(vWorld.x)):0.0);
 // Paint is authored for display; snow keeps a higher, slightly cool albedo.
 vec3 albedo=mix(pow(max(tint,vec3(0.0)),vec3(2.2)),pow(max(tint,vec3(0.0)),vec3(1.45))*vec3(.985,.995,1.0),snow);
 if(uKind<.5||(uKind>2.5&&uKind<3.5)){
  // One baked relief read broad, middle and fine: drifts, wind ripples, crust.
  // It becomes slope, and a low winter sun does the rest.
  const mat2 VEER=mat2(.829,.559,-.559,.829);
  vec4 swell=relief(VEER*p*.0117),wind=relief(p*.0523);
  float strength=1.0,blue=tint.b-tint.r,patchy=smoothstep(.40,.62,swell.a);
  vec2 drift=(swell.rg*2.0-1.0)*VEER,ripple=wind.rg*2.0-1.0;
  stone=1.0-smoothstep(.58,.85,brightest);
  // The landscape inside the playable width uses the same vertex materials
  // as the near mesh. It must not lose ice or change snow relief at a seam.
  float line=0.0;
  if(terrainLocal>.001){
   // The mesh only knows ice to the nearest metre or two. Wind and thaw draw
   // the real shore, in lobes and flecks, but never far from where it rides.
   float shore=clamp((blue-.046)/.100,0.0,1.0);
   shore+=((swell.a-.5)*1.5+(wind.a-.5)*2.3+(relief(p*.171+.3).a-.5)*1.1)*4.0*shore*(1.0-shore);
   if(uMountain>.5){
    // Follow the same centre line as route() in world.js, and creekDistance()
    // beside it: a brook two strides wide is finer than the mesh can carry.
    float phase=uRiderLine.w;
    line=13.0*sin(p.y*.014+phase)+5.0*sin(p.y*.029+phase*.70)+4.0*sin(p.y*.0062-phase);
    float bank=abs(p.x-line-17.3-5.2*sin(p.y*.024+uCreek.x)-2.7*sin(p.y*.063+uCreek.y)),aside_=smoothstep(3.4,6.4,bank);
    float water=(1.0-smoothstep(.6,3.2,bank+(swell.a-.5)*3.4+(wind.a-.5)*4.6))*uCreek.w*(.80+.20*sin(p.y*.055+uCreek.z));
    shore=mix(water,shore,aside_);albedo=mix(vec3(.80,.835,.86),albedo,max(aside_,stone));blue=mix(.030,blue,aside_);
   }
   ice=smoothstep(.36,.70,shore)*terrainLocal;
   stone*=mix(1.0,1.0-smoothstep(.02,.07,blue),terrainLocal);
   deep=(1.0-smoothstep(.017,.029,blue))*(1.0-stone)*(1.0-ice)*terrainLocal;
  }
  vec2 grad=drift*mix(.03,.21,terrainLocal)+ripple*mix(.05,.23,patchy)*(1.0-.5*deep)*terrainLocal;
#if TIER>0
  vec4 crust=relief(p*VEER*.237);
  grad+=VEER*(crust.rg*2.0-1.0)*mix(.10,.05,deep)*terrainLocal;
#endif
  if(terrainLocal<1.0){
   // Whole mountainsides need a few great ribs and hollows, and at their distance
   // nothing else: read sharp, the creases of the relief would hatch them with
   // fine lines. Wind strips the steepest ribs to rock.
   const vec2 RIBS=vec2(.0021,.0010),FLUTES=vec2(.0060,.0026);
   float blur=log2(max(footprint,1e-3)*5.0);
   vec4 massif=cragSoft(p*RIBS+.21,max(blur,3.3)),flank=cragSoft(p*FLUTES+.4,max(blur+1.2,4.2));
   vec2 lean=(massif.rg*2.0-1.0)*vec2(1.25,.60)+(flank.rg*2.0-1.0)*vec2(.42,.20);grad+=lean*(1.0-terrainLocal);
   float bare=massif.b*.72+flank.b*.34+(1.0-smoothstep(.62,.93,n.y))*.42;
   stone=max(stone,smoothstep(.80,1.0,bare)*smoothstep(HALF_WIDTH,HALF_WIDTH+90.0,abs(vWorld.x)));
  }
  if(terrainLocal>.001&&uMountain>.5){
   // The run is three passes of the snowcat: fine ribs, a loose seam between
   // passes, a windrow along each side, and stretches that other skiers have
   // worn smooth.
   float phase=uRiderLine.w;
   float bend=.182*cos(p.y*.014+phase)+.145*cos(p.y*.029+phase*.70)+.0248*cos(p.y*.0062-phase);
   vec2 ahead=normalize(vec2(bend,1.0)),aside=vec2(ahead.y,-ahead.x);
   float off=p.x-line,halfRun=6.8+.65*sin(.033*p.y+phase),lane=abs(off)-halfRun+(wind.a-.5)*1.5;
   float groom=(1.0-smoothstep(-.35,.15,lane))*(1.0-ice)*(1.0-.90*deep)*terrainLocal;
   if(groom>.001||abs(lane)<2.0){
    const float RIB=.33;
    float fine=(abs(across.x-bend*across.y)+abs(down.x-bend*down.y))/RIB;
    float worn=smoothstep(.50,.66,reliefGrad(p*.0231+.6,across*.0231,down*.0231).a);
    float third=off/(halfRun*.6667)+.5,pass=floor(third),u=third-pass-.5,way=mod(abs(pass),2.0)*2.0-1.0;
    float seam=(.5-abs(u))*halfRun*.6667,loose=.55+.9*smoothstep(.35,.7,wind.a);
    float ribs=sin(TAU*off/RIB)*(1.0-smoothstep(.27,.60,fine))*(1.0-.72*worn)*(1.0-.85*uFresh);
    float ridge=sign(u)*seam*exp(-seam*seam*28.0)*9.0*loose*(1.0-smoothstep(.05,.30,footprint));
    grad=mix(grad,drift*.10+ripple*.035,groom);
    grad+=groom*(aside*(ribs*.19+ridge*.42)+ahead*way*.022);
    float rim=lane-.12,berm=exp(-rim*rim*7.0)*(1.0-ice)*(1.0-.7*deep)*terrainLocal;
    grad+=aside*sign(off)*(-rim)*berm*1.35*loose;
    // Tilled snow is denser and a shade cooler than what the wind lays down.
    albedo*=mix(vec3(1.0),vec3(.915,.940,.968)+.016*way+.020*ribs-vec3(.05,.035,.018)*worn,groom);
    albedo*=1.0+.05*berm;
   }
   vec4 track=trackAt(p,across,down);
   if(track.w>.002){
    // Cut snow is dense, smooth and blue; what the edge threw out is the brightest powder.
    float cut=max(-track.z,0.0),thrown=max(track.z,0.0);
    grad=mix(grad,vec2(0.0),track.w*.85)+track.xy*1.4*(1.0-.55*ice);
    groove=cut*track.w;
    albedo=mix(albedo,albedo*vec3(.74,.845,.945),groove*(1.0-ice));
    albedo=mix(albedo,vec3(.93,.95,.975),thrown*track.w*.75);
   }
  }
  if(stone>.004){
   if(uMountain>.5&&!room){
    // Granite stands in slabs some ten metres across, each with its own tone and
    // its own lean, parted by joints that run down the wall.
    vec2 wall=plate+vec2((swell.a-.5)*8.0+(wind.a-.5)*.7,(swell.a-.5)*3.6+(wind.a-.5)*.5);
    float cell=floor(wall.x/9.5);int slab=int(cell);
    float joint=wall.x-(cell+.22+.56*hash12(ivec2(slab,71)))*9.5;if(joint>0.0)slab++;
    const vec2 GRAIN=vec2(.061,.083);float own=hash12(ivec2(slab,17)),near_=abs(joint)/max(plateFoot.x,1e-3);
    vec4 chip=cragGrad(wall*GRAIN+own*vec2(1.3,2.9),plateX*GRAIN,plateY*GRAIN);vec2 rough=chip.rg*2.0-1.0;
    // An edge is never sharper than the pixel that sees it, along the wall or up it,
    // and on the mountains behind the ledges merge before they turn into hairlines.
    vec3 blur=vec3(.03+.7*plateFoot.y,smoothstep(mix(.16,.35,terrainLocal),mix(.42,1.0,terrainLocal),plateFoot.y),.03+.6*plateFoot.y+.35*plateFoot.x);
    float drifted=(chip.a-.5)*3.0+(wind.a-.5)*1.6;
    vec4 rise=slabAt(slab,wall,drifted,stone,blur);float bare=rise.x;
    // Where two slabs meet inside one pixel, both of them show.
    if(near_<1.0)bare=mix(.5*(bare+slabAt(joint>0.0?slab-1:slab+1,wall,drifted,stone,blur).x),bare,near_);
    float tone=.55*own+.45*rise.w;
    vec3 rock=mix(vec3(.100,.118,.145),vec3(.325,.336,.348),tone)*mix(vec3(1.0),vec3(1.14,1.0,.84),smoothstep(.52,.70,swell.a+(own-.5)*.3)*.6);
    // Dark in cracks, along the joints, under each lip and close above the snow.
    rock*=.42+1.35*chip.b;
    rock*=1.0-.62*(1.0-smoothstep(.06,.06+max(.13,plateFoot.x),abs(joint)))*(1.0-smoothstep(.5,2.0,plateFoot.x));
    rock*=1.0-(.50*rise.z+.22*(1.0-smoothstep(0.0,.5,rise.y)))*(1.0-blur.y);
    rock=max(rock,vec3(.036,.044,.058));
    float held=smoothstep(0.0,.12,stone)*(1.0-ice),outcrop=bare*held;
    albedo=mix(mix(albedo,vec3(.86,.885,.90),held),rock,outcrop);
    snow=max(snow,held)*(1.0-outcrop);
    // Every step is steep and faces a little its own way.
    vec3 outward=normalize(vec3(face.x,1e-4,face.z)),strike=vec3(.215,0.0,.977);
    vec3 riser=normalize(outward+strike*((own-.5)*.7+(rise.w-.5)*.6-rough.x*.75)+vec3(0.0,.42-rough.y*.55,0.0));
    cliff=mix(normalize(vec3(face.x*.6,1.0,face.z*.6)),riser,outcrop);cliffs=held*max(outcrop,.75*smoothstep(.15,.5,stone));
   }else{
    // The lodge's authored stone and paving keep their original treatment.
    float local=float(uKind<.5),grain=mix(.045,.33,local);
    float outcrop=smoothstep(.32,.60,stone*.80+(fbm(p*grain)-.5)*mix(.8,1.0,local)+(noise(p*grain*4.3)-.5)*.26);
    vec3 rock=mix(vec3(.105,.112,.130),vec3(.275,.262,.255),fbm(p*grain*5.0+vWorld.y*.4));
    albedo=mix(mix(albedo,vec3(.86,.885,.90),smoothstep(0.0,.2,stone)),rock,outcrop);snow=max(snow,1.0-stone)*(1.0-outcrop);
    grad+=vec2(noise(p*grain*9.0)-.5,noise(p*grain*9.0+19.0)-.5)*outcrop*1.6/strength;
   }
  }
  n=normalize(n+vec3(-grad.x,0.0,-grad.y)*strength*mix(1.0,.12,ice)*max(snow,.25));
  n=normalize(mix(n,cliff,cliffs));
  if(ice>.01){
   // Clear ice is deep and dark, so it reads from the top of the run. Wind has
   // left old snow in streaks across it, and pressure lines run beneath.
   vec4 sheet=reliefGrad(p*.0419,across*.0419,down*.0419),plates=reliefGrad(p*.0137+.4,across*.0137,down*.0137);
   cracks=max(sheet.b*.62,plates.b);
   float frost=smoothstep(.50,.66,plates.a*.62+sheet.a*.38)*.85;
   vec3 lake=mix(vec3(.055,.215,.305),vec3(.16,.42,.50),smoothstep(.30,.70,sheet.a));
   lake=mix(lake,vec3(.66,.79,.88),frost);
   lake=mix(lake,vec3(.76,.90,.96),cracks*.55*(1.0-frost*.6));
   // Meltwater freezes milky along the shore.
   lake=mix(lake,vec3(.72,.85,.92),(1.0-smoothstep(.55,1.0,ice))*.55);
   albedo=mix(albedo,lake,ice);snow*=1.0-ice*(1.0-frost*.75);
  }
 }
 if(inside>.5){
  // World-anchored weave and grain; no foliage blotches or snow on furniture.
  vec3 at=vWorld;
  float detail=1.0-smoothstep(.024,.105,footprint);
  float fine=noise(at.xz*28.0+at.y*19.0);
  if(uRoomMaterial>.5&&uRoomMaterial<1.5){
   float fibre=sin(at.x*83.0+at.y*35.0)*sin(at.z*83.0+at.y*29.0);
   albedo*=1.0+detail*(.023*fibre+.055*(fine-.5));
  }else if(uRoomMaterial>2.5&&uRoomMaterial<3.5){
   albedo*=1.0+detail*.06*(fine-.5);
  }else if(uRoomMaterial>3.5){
   float grain=noise(vec2(at.x*2.0+at.z*2.0,at.y*24.0+at.z*14.0));
   albedo*=1.0+detail*.09*(grain-.5);
  }
 }else if((uKind>.5&&uKind<1.5)||uKind>3.5){
  // Shape, snow and shade are modelled. What is painted here is only grain,
  // drawn along each surface and gone before it could shimmer.
  vec3 dx=dFdx(vWorld),dy=dFdy(vWorld),face=cross(dx,dy);
  float pixel=max(length(dx),length(dy)),close=1.0-smoothstep(.012,.050,pixel);
  // The colours of a conifer say how deep the snow lies on it. Here that ramp
  // is cut to an edge that wanders from twig to twig, at any level of detail.
  float bark=clamp((tint.r-tint.g)*22.0,0.0,1.0);
  float lobes=mix(noise(vLocal.xz*8.0+vLocal.y*vec2(5.3,3.9)),.5,smoothstep(.05,.16,pixel))-.5;
  float depth=clamp((tint.r-.20)/.70,0.0,1.0)*(1.0-bark)+lobes*.55;
  vec2 rise=vec2(dFdx(depth),dFdy(depth)),melt=vec2(dFdx(snow),dFdy(snow));
  float furFade=1.0-smoothstep(.025,.10,max(length(dFdx(vLocal)),length(dFdy(vLocal))));
  if(vTree>.4||uKind>3.5){
   // A bough is one sheet: seen from beneath it shows its own shaded needles.
   float under=step(dot(face,n)*dot(face,view),0.0),blur=clamp(length(rise)*.75,.02,.55);
   float lies=smoothstep(.5-blur,.5+blur,depth)*(1.0-under);
   n=mix(n,-n,under);
   // The edge of the snow rolls over, blue where it thins, and throws its own
   // shade on the needles below it.
   vec3 r1=cross(dy,n),r2=cross(n,dx);float area=dot(dx,r1);
   vec3 slope=(rise.x*r1+rise.y*r2)*sign(area)/max(abs(area),1e-9);
   n=normalize(n-slope*lies*(1.0-smoothstep(.55,.95,depth))*.16*(1.0-smoothstep(.05,.14,pixel)));
   // Each stand has its own cast, from blue spruce to a warmer fir.
   float comb=noise(vec2(atan(vLocal.z,vLocal.x)*26.0,length(vLocal.xz)*5.0+vLocal.y*4.0))-.5;
   vec3 needle=pow(mix(tint,vec3(.170,.268,.212),smoothstep(.05,.45,depth)),vec3(2.2))*(1.0-.25*smoothstep(.30,.5,depth))*(1.0-.40*under)*(1.0+comb*close*.8);
   needle*=mix(vec3(.88,.99,1.10),vec3(1.12,1.03,.84),noise(p*.045+7.0));
   vec3 trunk=albedo*(.72+.50*noise(vec2(atan(vLocal.z,vLocal.x)*7.0,vLocal.y*2.6)));
   albedo=mix(mix(needle,trunk,bark),mix(vec3(.70,.80,.94),vec3(.893,.930,.964),smoothstep(.48,.80,depth)),lies);
   // Snow heaped at the foot belongs to the slope, not to the shade of the crown.
   albedo/=mix(1.0,vCanopy,.75*lies*(1.0-smoothstep(.20,.50,vLocal.y))*step(uKind,1.5));
   snow=lies;
  }else{
  vec3 at=vWorld*vec3(1.0,1.3,1.0);
  float fine=noise(at.xz*11.0+at.y*7.3),coarse=noise(at.xz*3.1+at.y*2.3+17.0),grain=noise(vec2(at.x*2.0+at.z*2.0,at.y*24.0));
  // Snow on wood and stone ends in a broken edge too, not in a mist.
  float settled=(1.0-vFur)*(1.0-vResort)*step(.001,snow)*step(snow,.999),soften=clamp(length(melt)*.75,.02,.5);
  float lies=smoothstep(.5-soften,.5+soften,snow+(coarse*.6+fine*.4-.5)*3.6*snow*(1.0-snow));
  vec3 bare=pow(max(tint,vec3(0.0))*min(1.0,.56/max(brightest,.01)),vec3(2.2))*(1.0-.35*smoothstep(0.0,.4,snow)),cover=pow(mix(vec3(.80,.87,.95),tint,smoothstep(.6,1.0,snow)),vec3(1.45));
  albedo=mix(albedo,mix(bare,cover,lies),settled);snow=mix(snow,lies,settled);
  float green=clamp((tint.g-max(tint.r,tint.b))*24.0,0.0,1.0)*(1.0-snow),warm=clamp((tint.r-tint.b)*5.0,0.0,1.0)*(1.0-snow)*(1.0-green),grey=(1.0-snow)*(1.0-green)*(1.0-warm);
  float granite=grey*(1.0-vFur)*(1.0-vResort)*smoothstep(.26,.34,brightest);
  albedo*=mix(1.0,.80+.40*grain*(.6+.4*fine),warm*(1.0-vFur));
  albedo*=mix(1.0,.74+.50*fine*(.55+.45*coarse),(grey-granite)*(1.0-vFur));
  // Snow in the tone of the ground keeps to it, whatever tint the model was dealt.
  float hue=tint.r/max(tint.b,.01);
  albedo*=mix(1.0,pow(.955/max(brightest,.01),1.45),snow*smoothstep(.972,.980,hue)*(1.0-smoothstep(.990,.998,hue)));
  if(granite>.01){
   // Broken granite is pale: warm in the sun, blue where it faces away, and open there too, for the
   // bright snow all round lights it from below. Frost has mottled it, meltwater has run down its
   // steep faces and a little lichen has taken hold. Its planes and edges are modelled.
   vec3 facing=abs(vNormal);vec2 q=facing.y>.72*length(vNormal)?vWorld.xz:facing.x>facing.z?vWorld.zy:vWorld.xy;
   float mottle=noise(q*3.1+5.0)*.6+noise(q*11.0)*.4,run=noise(vec2(q.x*6.0,q.y*.9)+20.0),lichen=smoothstep(.62,.70,noise(q*7.0+40.0)*.45+noise(q*1.4+70.0)*.55),sunny=smoothstep(-.12,.42,dot(n,uSun));
   vec3 pale=albedo*(.74+.52*mottle)*(.84+.32*run)*(1.0+.16*close*(noise(q*33.0)-.5))*mix(vec3(2.25,2.42,2.68)*(1.0-.22*uNight),vec3(1.72,1.62,1.48),sunny);
   albedo=mix(albedo,min(mix(pale,vec3(.34,.335,.215)*mix(1.7,1.0,sunny),lichen*.16),vec3(.85)),granite);
  }
  // Fur has longitudinal guard hairs in model space; never timber bands or
  // the snow sparkle response, even on the palest parts of a winter hare.
  float furGrain=noise(vec2(vLocal.x*27.0+vLocal.z*9.0,vLocal.y*11.0+vLocal.z*19.0));
  albedo*=mix(1.0,.87+.26*furGrain,vFur*furFade);
  vec3 lump=vec3(noise(at.xz*9.0+at.y*5.0),noise(at.xz*9.0+at.y*5.0+31.0),noise(at.xz*9.0+at.y*5.0+67.0))-.5;
  n=normalize(n+lump*((green*.35+snow*.05+grey*(.30-.19*granite)+warm*.25)*(1.0-vFur)+vFur*.12*furFade));
  }
 }
 if(vEmission>0.0)albedo=tint/max(brightest,1.0);

 float ground=float(uKind<.5||(uKind>2.5&&uKind<3.5));
 vec2 sun=sunShadow(ground);
 float shade=mix(1.0,sun.x,uShadowStrength);
 if(uKind>2.5){
  float farShade=mix(1.0,uCascades>.5?cascadeFar(vShadow1):1.0,uShadowStrength);
  shade=mix(shade,farShade,uKind>3.5?1.0:1.0-terrainLocal);
 }
 // Slow cloud shadows cross the snowfield: faint on a clear day, heavy under weather.
 float passing=relief(p*.0019+vec2(uTime*.0021,-uTime*.0012)).a;
 shade*=mix(1.0,.42+.58*smoothstep(.34,.62,passing),.05+.75*uCloud);
 float nl=dot(n,uSun);
 // Snow scatters light: wrap the terminator. Red is lost first at the rim of a
 // shadow and blue last, so white passes through pale cyan into the blue of the
 // sky. Only a sun close to the horizon warms the drifts it grazes.
 // Everything else is lit softly too, like painted wood and wool.
 float wrap=mix((uKind>.5&&uKind<2.5)||uKind>3.5?.32:.0,.22,snow),wrapped=clamp((nl+wrap)/(1.0+wrap),0.0,1.0);
 vec3 ramp=mix(vec3(shade),pow(vec3(shade),vec3(1.30,1.0,.80)),snow);
 ramp*=mix(vec3(1.0),vec3(1.07,.99,.88),snow*(1.0-smoothstep(.10,.50,nl))*(1.0-smoothstep(.34,.46,uSun.y)));
 float occlusion=vCanopy*(1.0-groove*.22);
 // The sky is brighter toward the sun, which keeps form alive in the shade,
 // and a long shadow opens to more of it the further it falls from its tree.
 // Weighted by the shadow itself, so nothing steps where one begins.
 vec3 dome=mix(uBounce,uAmbient,.5+.5*n.y)*occlusion*(1.0+.55*dot(n.xz,uSun.xz));
 dome*=mix(1.0,mix(1.10,mix(.84,1.12,smoothstep(.6,13.0,sun.y)),1.0-sun.x),snow*ground);
 vec3 lit=albedo*(uSunLight*wrapped*ramp*mix(1.0,vCanopy,.55)+dome);
 if(inside>.5){
  // Neutral interior bounce; cool daylight is confined near the rear windows.
  vec3 fill=mix(vec3(.94,.91,.85),vec3(.63,.58,.51),uNight);
  float windowPool=0.0;
  for(int k=0;k<2;k++){
   vec3 windowPos=vec3(k==0?-4.35:3.86,1.86,-3.38);
   vec3 delta=windowPos-vWorld;float d=length(delta);
   float spread=pow(max(1.0-d/3.2,0.0),1.5);
   windowPool+=spread*(.32+.68*max(0.0,dot(n,delta/max(d,.01))));
  }
  vec3 daylight=vec3(.59,.75,1.0)*windowPool*mix(1.40,.18,uNight);
  lit=albedo*(fill*(.76+.24*max(n.y,0.0))+daylight)*uRoomExposure;
 }

 vec3 halfway=normalize(uSun+view);
 float nh=max(dot(n,halfway),0.0),nv=max(dot(n,view),0.0),sunlit=shade*step(0.0,nl);
 if(snow>.01){
  // A broad sheen, a cool sky rim, and the sparkle of individual crystals.
  lit+=uSunLight*pow(nh,18.0)*.07*sunlit*snow;
  lit+=uAmbient*pow(1.0-nv,4.0)*.30*snow;
#if TIER>0
  if(ground>.5){
   float flash=sparkle(p,vec2(length(across),length(down)),halfway.xz*1.3+(p-uCamera.xz)*.043);
   lit+=uSunLight*flash*(.6+4.6*smoothstep(.80,.985,nh))*sunlit*sunlit*snow*(1.0-uCloud*.8)*mix(.4,1.0,terrainLocal);
  }
#endif
 }
 if(uKind>.5&&uKind<2.5&&vEmission<=0.0&&inside<.5){
  // A soft sheen and a rim of sky light give made things a toy-like finish.
  lit+=uSunLight*pow(nh,36.0)*.045*sunlit*(1.0-snow);
  lit+=albedo*uAmbient*pow(1.0-nv,3.0)*.55;
  // Race cloth is dyed to be found: it turns the blue of the shade into its own.
  lit+=albedo*luma(uAmbient)*1.5*smoothstep(.58,.66,tint.r-max(tint.g,tint.b))*step(uKind,1.5);
 }
 if(ice>.01){
  // Polished ice mirrors the sky at grazing angles. The sun or the moon lies on
  // it as a hard core in a broken glade.
  float fresnel=.11+.89*pow(1.0-nv,5.0);
  vec3 mirror=atmosphere(reflect(-view,n));
  float clearIce=smoothstep(.75,1.0,ice)*(1.0-snow);
  lit=mix(lit,mirror,clearIce*fresnel*(1.0-cracks*.5)*.85);
  lit+=uSunLight*(pow(nh,1600.0)*2.4+pow(nh,180.0)*.20)*sunlit*clearIce;
  lit+=albedo*uAmbient*cracks*.35*ice;
 }
 if(uKind>1.5&&uKind<2.5&&inside<.5){
  float rim=pow(1.0-nv,2.2);
  // Keep the rider readable in every light, with a clean separating rim.
  lit+=albedo*(uAmbient*.35+uBounce*.25)+(uAmbient+uSunLight*.12)*rim*.34;
  // The pool ahead lights whoever carries the lamp from the front and below.
  if(uHeadlamp.w>0.0){
   float close=1.0-smoothstep(1.4,2.6,length(vWorld-uRiderLine.xyz));
   lit+=close*uHeadlamp.w*LAMPLIGHT*(albedo*(.26+.34*max(dot(n,normalize(vec3(uBeam.x,-.35,uBeam.y))),0.0))+rim*.05);
  }
  // A gentle recovery wash preserves the rider silhouette; never blink it away.
  lit=mix(lit,lit+vec3(.50,.82,.95)*(.55+luma(uAmbient)),uRecovery*(.14+rim*.26));
 }
 if(uAurora>.01&&inside<.5){
  // Under the aurora, its light drifts over the snow in slow green curtains.
  float curtain=relief(vec2(p.x*.0031+uTime*.0034,p.y*.0011)).a*relief(p*.0052-vec2(uTime*.0021,0.0)).a;
  lit+=albedo*vec3(.07,.44,.30)*smoothstep(.17,.44,curtain)*uAurora*(.5+.5*n.y)*luma(uAmbient);
 }
 // Bounded local lights turn windows and trail lanterns into warm pools.
 vec3 warm=vec3(0.0);
 for(int i=0;i<16;i++){
  if(i>=uLampCount)break;
  vec3 toLamp=uLamps[i].xyz-vWorld;
  float strength=uLamps[i].w,reach=length(toLamp);
  vec3 dir=toLamp/max(reach,.01);
  float diffuse=max(dot(n,dir),0.0);
  if(inside>.5){
   if(i>=6)continue; // path lights do not shine through the walls
   float radius=i==0?4.6:3.35;
   float falloff=pow(max(1.0-reach/radius,0.0),2.0)/(1.0+reach*reach*.065);
   vec3 warmth=i==0?vec3(1.0,.73,.45):vec3(1.0,.90,.74);
   vec3 source=warmth*falloff*strength*uRoomExposure*mix(.80,1.0,uNight);
   lit+=albedo*source*(.24+diffuse*.76);
   if(uRoomMaterial>2.5&&uRoomMaterial<3.5){float shine=pow(max(dot(n,normalize(dir+view)),0.0),23.0);lit+=source*shine*.045;}
  }else{
   if(room&&i<6)continue; // keep the hearth off the snow
   // Outdoors a lamp falls off with the square of distance, inside a wide window.
   float radius=room?4.1+strength*1.7:11.0+strength*5.0,rest=reach/radius;
   float falloff=room?pow(max(1.0-rest,0.0),2.0)/(1.0+reach*reach*.05):pow(max(1.0-rest*rest,0.0),2.0)/(2.3+reach*reach*.24);
   warm+=(room?vec3(1.0,.73,.43):vec3(1.0,.51,.16))*falloff*(.22+diffuse*.78)*strength;
  }
 }
 if(!room){
  // Lamps that stand together add up as on film, never to white, and close to a
  // flame the eye no longer sees the blue of the night. By day they only add.
  warm/=1.0+warm.r*2.4;lit*=mix(vec3(1.0),vec3(1.0,.76,.46),smoothstep(0.0,.17,warm.r)*smoothstep(.08,.40,uNight)*min(uLampPower.x*.25*luma(albedo)/max(luma(lit),1e-4),1.0)*(1.0-ice));
 }
 // Amber on blue ice would turn green: ice throws lamplight back as it comes.
 lit+=mix(albedo,vec3(luma(albedo)),ice)*warm*uLampPower.x;
 if(uHeadlamp.w>0.0&&inside<.5){
  vec3 to=vWorld-uHeadlamp.xyz;float pool=beam(to);
  if(pool>.003){
   vec3 dir=-to/max(length(to),.01);pool*=lampShade(to);
   // From so low a lamp every rib and track in the snow stands out; whatever
   // rises to face it is lit far more fully than the ground it stands on.
   float catches=ground>.5?clamp(.92+dot(n-face,dir)*2.4,.22,1.9):.34+1.75*max(dot(n,dir),0.0);
   // Where the moon is shut out the lamp looks white, or shadows in it turn brown.
   lit+=albedo*mix(vec3(.74,.68,.66),LAMPLIGHT,ground>.5?shade:1.0)*uHeadlamp.w*pool*catches;
#if TIER>0
   if(ground>.5)lit+=LAMPLIGHT*uHeadlamp.w*pool*snow*sparkle(p,vec2(length(across),length(down)),(dir+view).xz*1.7+(p-uCamera.xz)*.043)*4.5;
#endif
   if(ice>.01)lit+=LAMPLIGHT*uHeadlamp.w*pool*pow(max(dot(n,normalize(dir+view)),0.0),60.0)*ice*.8;
  }
 }
 if(vEmission>0.0){
  vec3 lamp=pow(albedo,vec3(1.35));
  lit=lit*.35+lamp*(1.0+vEmission*(room?.65:1.5))*uLampPower.y;
 }

 // Glass is a view of the exterior, not an emissive lamp.
 if(room&&uRoomMaterial>1.5&&uRoomMaterial<2.5)lit=pow(max(tint,vec3(0.0)),vec3(1.7))*uRoomExposure*.95;

 // Aerial perspective: an exponential haze that takes the colour of the sky
 // behind it, so every ridge recedes toward the light.
 vec3 away=-view;
 float span=uOrtho>.5?max(uCamera.z-vWorld.z-uFog.z,0.0):max(length(vWorld-uCamera)-uFog.z,0.0);
 float haze=1.0-exp(-span*uFog.x);
 haze*=uFog.w;
 if(uMountain>.5&&!room&&(uKind<.5||(uKind>2.5&&uKind<3.5))){
  float distant=max(1.0-terrainLocal,smoothstep(160.0,400.0,span));
  haze=mix(haze,max(haze,1.0-exp(-max(span-40.0,0.0)*uFog.y)),distant);
 }else if(uKind>2.5)haze=max(haze,1.0-exp(-max(span-40.0,0.0)*uFog.y));
 vec3 air=atmosphere(normalize(vec3(away.x,max(away.y,0.0)+.045,away.z)));
 lit=mix(lit,air,clamp(haze,0.0,1.0));
 color=vec4(encodeHDR(lit),1.0);
}`.replace(/HALF_WIDTH/g,'96.0');

export const screenVert=HEAD+`
uniform float uPlane;
out vec2 vUV;
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 vUV=p;gl_Position=vec4(p*2.0-1.0,uPlane,1.0);
}`;

export const skyFrag=HEAD+LIB+SKY+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uRelief;
uniform sampler2D uCrag;
uniform vec3 uForward;
uniform vec3 uUp;
uniform vec2 uFrustum;
uniform vec3 uAmbient;
uniform float uStars;
uniform float uAurora;
uniform float uScroll;
uniform float uVeil;
float wave(float x,int salt){float i=floor(x),f=x-i;f=f*f*(3.0-2.0*f);int c=int(i);return mix(hash12(ivec2(c,salt)),hash12(ivec2(c+1,salt)),f);}
// A skyline of broad summits and long shoulders: detail gathers on the heights.
// The widest folds are blunted, or a steep one would stand up like a needle.
float skyline(float x,int salt){
 float s=-.065,a=.5,hold=1.0;
 for(int i=0;i<7;i++){
  float w=abs(wave(x,salt+i)*2.0-1.0),n=i==0?1.10-sqrt(w*w+.01):1.0-w;
  n=mix(n,n*n,min(.12+.44*float(i),1.0));s+=a*n*hold;hold=mix(.25,1.0,n);x=x*2.03+5.7;a*=.5;
 }
 return s;
}
// Stars are round in screen space and keep one size; what varies is how bright
// they burn. Most are faint, a handful are not.
vec3 starField(vec3 d,float pixel){
 vec2 uv=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.0,1.0)));vec3 sum=vec3(0.0);
 for(int layer=0;layer<3;layer++){
  float cells=layer==0?22.0:layer==1?52.0:110.0;vec2 g=uv*cells;ivec2 c=ivec2(floor(g))+ivec2(layer*91,layer*37+7);
  float r=hash12(c);if(r<.55)continue;
  vec2 o=vec2(hash12(c+ivec2(3,11)),hash12(c+ivec2(17,5)))*.7+.15,away=(g-floor(g)-o)/cells;away.x*=cos(uv.y);
  float burn=(r-.55)/.45;burn*=burn*burn;
  float size=pixel*(.72+.55*burn*(layer==0?1.0:.4));
  float twinkle=.80+.20*sin(uTime*(1.1+r*3.0)+r*90.0);
  vec3 tint=mix(vec3(.70,.82,1.0),vec3(1.0,.86,.68),hash12(c+ivec2(9,9)));
  sum+=mix(vec3(1.0),tint,.75)*exp(-dot(away,away)/(size*size))*twinkle*(layer==0?.30+4.2*burn:layer==1?.12+1.1*burn:.05+.42*burn);
 }
 return sum;
}
// Aurora: curtains hung along slow folds. A fold seen edge-on stacks up its own
// light, so the pleats glow; fine rays climb from a crisp hem and turn from
// green to violet as they thin.
vec3 northernLights(vec3 d){
 float t=d.y/max(length(d.xz),1e-3),azimuth=atan(d.x,-d.z),time=uTime*.022;vec3 sum=vec3(0.0);
 for(int k=0;k<3;k++){
  float fk=float(k),x=azimuth*(1.55+fk*.55)+fk*2.7+time*(.55-fk*.40);
  float a=x*1.9+1.7*sin(x*.83+time*1.3+fk),far=1.0+.42*sin(a)+.20*sin(x*5.3-time*2.1+fk*1.9);
  float turn=(.42*cos(a)*(1.9+1.41*cos(x*.83+time*1.3+fk))+1.06*cos(x*5.3-time*2.1+fk*1.9))/far;
  float hem=(.128+.030*fk)/far,up=(t-hem)/(hem*1.9);
  float sheet=smoothstep(-.05,.10,up)*exp(-max(up,0.0)*(1.9-.3*fk));if(sheet<.004)continue;
  float pleat=min(sqrt(1.0+turn*turn*.55),2.4);
  float rays=mix(.30,1.0,wave(x*34.0+time*3.0,71+k))*mix(.55,1.0,wave(x*11.0-time*2.0,83+k));
  float gather=smoothstep(.18,.72,wave(x*.9-time,97+k));
  vec3 tint=mix(vec3(.10,1.0,.46),vec3(.42,.30,1.0),smoothstep(.30,1.7,up));
  tint+=vec3(.55,.30,.35)*exp(-abs(up-.06)*16.0)*pleat*.35;
  sum+=tint*sheet*pleat*rays*gather*(1.0-.22*fk);
 }
 return sum;
}
void main(){
 vec2 uv=vUV*2.0-1.0;
 vec3 ray=normalize(uForward+vec3(uv.x*uFrustum.x,0.0,0.0)+uUp*uv.y*uFrustum.y);
 vec3 sky=atmosphere(ray);
 float altitude=max(ray.y,0.0),mu=max(dot(ray,uSun),0.0),clear=1.0-uCloud,pixel=max(length(dFdx(ray)),length(dFdy(ray)));
 float azimuth=atan(ray.x,-ray.z),tangent=ray.y/max(length(ray.xz),1e-3);
 // The Milky Way, the stars and the aurora all follow the view direction,
 // never screen pixels, so they hold still in Photo Studio.
 if(uStars>.01){
  float across=dot(ray,normalize(vec3(.60,.36,.71)))*3.4,band=exp(-across*across);
  float dust=texture(uRelief,vec2(azimuth,ray.y)*.37).a*.6+texture(uRelief,vec2(azimuth,ray.y)*1.13).a*.4;
  sky+=vec3(.42,.48,.74)*band*smoothstep(.36,.66,dust)*(1.0-.55*exp(-across*across*30.0))*.16*uStars;
  sky+=starField(ray,pixel)*uStars*smoothstep(.02,.16,altitude);
 }
 if(uAurora>.01&&tangent>.02)sky+=northernLights(ray)*uAurora*.62;
 // Sun or moon: a sharp disc that blooms, inside a soft corona.
 float disc=smoothstep(.99955,.99985,mu),corona=pow(mu,900.0)*.5;
 sky+=uSunLight*(disc*mix(26.0,5.5,uNight)+corona*mix(3.0,1.2,uNight))*clear;
 // High cloud drifts with simulation time and freezes with it: ice cloud combed
 // out by the wind in fair weather, closing into heaped cover as it turns.
 if(altitude>.012){
  vec2 plane=ray.xz/(altitude+.16)*.30+vec2(uTime*.0007+uScroll*.15,uScroll*.05),toward=normalize(uSun.xz+1e-4)*.016;
  float gather=texture(uRelief,plane*.42+.13).a,curl=texture(uRelief,plane*1.1+.71).a;
  vec2 along=vec2(plane.x*.90+plane.y*.44,plane.y*.90-plane.x*.44)+(curl-.5)*vec2(.10,.17);
  float comb=texture(uRelief,along*vec2(.50,2.3)).a*.58+texture(uRelief,along*vec2(1.6,7.1)+.3).a*.42;
  float heap=texture(uRelief,plane*1.25+.17).a*.64+texture(uRelief,plane*4.1+.6).a*.36,shadeward=texture(uRelief,plane*1.25+.17+toward).a*.64+texture(uRelief,plane*4.1+.6+toward).a*.36;
  float thin=smoothstep(.47,.66,comb+(gather-.5)*.85)*.80*(1.0-uCloud*.8),thick=smoothstep(.60-uCloud*.30,.72-uCloud*.18,heap+(gather-.5)*.55*(1.0-uCloud));
  float relit=clamp(.55+(heap-shadeward)*7.0,0.0,1.0),low=smoothstep(.015,.12,altitude);
  vec3 bright=uSunLight*(.17+.34*pow(mu,3.0))+uGlow*.45+uHorizon*.52+uZenith*.16,dim=uHorizon*.50+uZenith*.34;
  sky=mix(sky,bright,thin*low);
  sky=mix(sky,mix(dim,bright,relit*relit*(1.0-.45*uCloud)),thick*low*(.80+.16*uCloud));
 }
 // Three far ranges beyond the valley head: a great massif, and lower ridges
 // before it. Nearer ranges drift faster as the route winds, and each sinks into
 // haze at its foot. The light comes over the shoulder of whoever looks at them,
 // so the peaks hold the sun on one face and blue shade on the other.
 vec3 key=normalize(vec3(uSun.x,uSun.y+.10,.42));
 for(int k=0;k<3;k++){
  float fk=float(k),pitch=2.3+fk*1.5,x=(azimuth+uScroll*(.30+fk*.32))*pitch;int salt=11+k*37;
  float r=skyline(x,salt),crest=.125-fk*.012+(.300-fk*.095)*r,under=crest-tangent;
  float mask=smoothstep(-pixel*.8,pixel*.8,under);if(mask<=0.0)continue;
  float broad=(skyline(x+.05,salt)-skyline(x-.05,salt))*10.0,depth=clamp(under/max(crest-.085,.02),0.0,1.0);
  // Ribs and gullies hang from the summits and fan out as they fall.
  vec2 q=vec2(x*.40+fk*.31+under*(r-.4)*.9,under*1.05+fk*.47),dx=vec2(dFdx(azimuth)*pitch*.40,-dFdx(tangent)*1.05),dy=vec2(dFdy(azimuth)*pitch*.40,-dFdy(tangent)*1.05);
  vec4 face=textureGrad(uCrag,q,dx*4.0,dy*4.0),fine=textureGrad(uCrag,q*2.7+.4,dx*9.0,dy*9.0);
  vec2 lean=(face.rg*2.0-1.0)*vec2(1.6,.9)+(fine.rg*2.0-1.0)*vec2(.62,.36);lean.x+=broad*.70*(1.0-depth*.6);
  vec3 n=normalize(vec3(-lean.x,.62-lean.y*.5,.66));
  float sunny=smoothstep(.02,.86,dot(n,key)),bare=smoothstep(.54,.80,face.b*.58+fine.b*.36+abs(lean.x)*.08+depth*.10-.05);
  vec3 body=mix(vec3(.88,.92,.97),vec3(.12,.125,.15),bare*.82);
  vec3 lit=body*(uSunLight*sunny*.58+uAmbient*(.85+.30*n.y));
  float veil=1.0-exp(-(.62-fk*.14+depth*depth*(1.8-fk*.35))*uVeil);
  sky=mix(sky,mix(lit,atmosphere(normalize(vec3(ray.x,.035,ray.z))),veil),mask);
 }
 color=vec4(encodeHDR(sky),1.0);
}`;

// Billboarded sprites: powder, smoke, snowfall, glints and lamp halos share one
// instanced quad and a manual, soft depth test against the resolved scene.
export const spriteVert=HEAD+`
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aPosition;
layout(location=2) in vec4 aColor;
layout(location=3) in vec4 aShape;
uniform mat4 uVP;
uniform mat4 uLightVP0;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uPixel;
uniform highp sampler2D uShadowDepth0;
`+LAMP+`
out float vLamp;
out float vLit;
out vec2 vCorner;
out vec4 vColor;
out vec4 vShape;
out float vDepth;
out float vSun;
out vec2 vFacing;
void main(){
 float turn=aShape.y,c=cos(turn),s=sin(turn);
 vec4 centre=uVP*vec4(aPosition.xyz,1.0);
 // Never let a flake shrink below a pixel and sparkle in and out of existence.
 vec2 extent=aPosition.w*vec2(1.0,aShape.z),grow=max(vec2(1.0),uPixel.y/max(extent*uPixel.x/max(centre.w,.05),vec2(1e-4)));
 vec2 corner=aCorner*extent*grow,q=vec2(corner.x*c-corner.y*s,corner.x*s+corner.y*c);
 // Everything faces the lens except shade, which lies along the fall of the hill.
 bool lying=aShape.x>3.5;
 vec3 world=aPosition.xyz+(lying?vec3(1.0,0.0,0.0):uRight)*q.x+(lying?vec3(0.0,.162,-.987):uUp)*q.y;
 gl_Position=uVP*vec4(world,1.0);
 vCorner=aCorner;vFacing=vec2(aCorner.x*c-aCorner.y*s,aCorner.x*s+aCorner.y*c);
 vColor=vec4(aColor.rgb,aColor.a/(grow.x*grow.y));vShape=aShape;
 vDepth=gl_Position.z/gl_Position.w*.5+.5;
 // Powder carries, in the fraction of its kind, how much sun reaches it through
 // the rest of its own cloud.
 vLit=min(aShape.x*2.0408,1.0);
 // At night the spray also catches the lamp of the rider who throws it.
 vec3 off=aPosition.xyz-uHeadlamp.xyz;vLamp=uHeadlamp.w>0.0?uHeadlamp.w*max(beam(off),.80*exp(-dot(off,off)*.12)):0.0;
 // Spray hangs in the light: it glows in the sun and goes blue in the shade.
 vec3 l=(uLightVP0*vec4(aPosition.xyz,1.0)).xyz*.5+.5;vSun=1.0;
 if(l.x>.004&&l.x<.996&&l.y>.004&&l.y<.996&&l.z>0.0&&l.z<1.0){
  vSun=0.0;for(int i=0;i<4;i++)vSun+=.25*step(l.z-.0006,textureLod(uShadowDepth0,l.xy+vec2(i<2?-.0016:.0016,(i&1)==0?-.0016:.0016),0.0).r);
 }
}`;

export const spriteFrag=HEAD+LIB+`
in vec2 vCorner;
in vec4 vColor;
in vec4 vShape;
in float vDepth;
in float vSun;
in float vLamp;
in float vLit;
in vec2 vFacing;
uniform highp sampler2D uDepth;
uniform sampler2D uRelief;
uniform vec2 uSize;
uniform vec3 uDepthRange;
uniform vec3 uLightView;
uniform vec3 uSunLight;
uniform vec3 uAmbient;
out vec4 color;
float viewDepth(float d){
 float n=uDepthRange.x,f=uDepthRange.y;
 return uDepthRange.z>.5?(2.0*n*f)/(f+n-(d*2.0-1.0)*(f-n)):mix(n,f,d);
}
void main(){
 float r=length(vCorner),grainLod=log2(max(length(dFdx(vCorner)),1e-4)*102.4);if(r>1.0)discard;
 float scene=texture(uDepth,gl_FragCoord.xy/uSize).r;
 float gap=viewDepth(scene)-viewDepth(vDepth),kind=vShape.x;
 if(gap<=(kind>3.5?-.6:0.0))discard;
 float alpha=vColor.a,additive=0.0;vec3 rgb=vColor.rgb,lamp=vec3(1.0,.79,.53)*vLamp;
 if(kind<.5){
  // Powder and smoke. A puff has no outline of its own: noise eats it from the
  // rim inward, more as it wears, so overlapping puffs close into one torn plume.
  float worn=clamp(vShape.w,0.0,1.0),body=max(1.0-r*r,0.0),cover;
  if(worn<.01)cover=exp(-r*r*2.6)*(1.0-smoothstep(.70,1.0,r));
  else{
   vec2 at=vCorner*.10+vec2(vShape.y*.37,vShape.y*.71);
   float torn=(textureLod(uRelief,at,grainLod).a-.5)*3.2+(textureLod(uRelief,at*2.7+.3,grainLod+1.4).a-.5)*1.8;
   float fall=exp(-r*r*2.7)*(1.0-smoothstep(.66,1.0,r));
   cover=smoothstep(.05,1.02,fall*(1.38-worn*.50+torn*(.85+.55*worn)));
  }
  // White toward the light, blue-grey where the cloud stands in its own way, and
  // brightest of all where a thin edge lets the sun through.
  float facing=clamp(dot(vec3(vFacing,sqrt(body)),uLightView)*.5+.5,0.0,1.0);
  float sunny=mix(.13,.64,vLit)*(.74+.52*facing)+.12*vLit*(1.0-cover);
  rgb*=mix(uAmbient,vec3(luma(uAmbient)),.22)*1.45+uSunLight*vSun*sunny+lamp*.9;
  alpha*=cover*smoothstep(0.0,max(worn*.25,.04),gap);
 }else if(kind<1.5){
  // Snowfall: a soft crystal up close, a lens disc when it drifts out of focus.
  float bokeh=clamp(vShape.w,0.0,1.0);
  float crisp=exp(-r*r*3.2)*(1.0-smoothstep(.80,1.0,r)),ring=(1.0-smoothstep(.55,1.0,r))*.72;
  // Flakes are lit from every side, so they stay lighter than the slope below.
  rgb*=uAmbient*2.9+uSunLight*(.45+.55*vSun)+lamp*2.6;
  alpha*=mix(crisp,ring,bokeh)*smoothstep(0.0,.35,gap);
 }else if(kind<2.5){
  // A crystal that turns into the light: a point with the faintest halo.
  rgb*=(uSunLight*vSun+lamp)*2.6+uAmbient;alpha*=exp(-r*r*11.0)+.10*exp(-r*r*2.6)*(1.0-smoothstep(.7,1.0,r));additive=1.0;
 }else if(kind<3.5){
  // Lamp halo: warm air around a flame, hidden behind anything in front of it.
  // It covers like a mist and never adds up, so bright snow cannot burn out.
  alpha*=exp(-r*r*4.2)*(1.0-smoothstep(.75,1.0,r))*smoothstep(0.0,max(vShape.w,.04),gap);
 }else{
  // The shade a cloud of spray lays on the snow beside it.
  rgb*=uAmbient;alpha*=exp(-r*r*2.4)*(1.0-smoothstep(.70,1.0,r))*vSun*(1.0-smoothstep(.2,.6,abs(gap)));
 }
 // Premultiplied output lets soft and additive sprites share one blend state.
 // Light that only adds is faded before it is encoded, so its falloff stays true.
 color=additive>.5?vec4(encodeHDR(rgb*alpha),0.0):vec4(encodeHDR(rgb)*alpha,alpha);
}`;

// Relief and crags are baked in two steps: heights packed into sixteen bits
// beside two broad masks, then slopes from neighbouring heights.
export const reliefFrag=HEAD+LIB+RELIEF+`
uniform sampler2D uSource;
uniform float uSize;
uniform float uSlope;
uniform float uCrags;
out vec4 color;
float heightAt(ivec2 c){int n=int(uSize);vec4 t=texelFetch(uSource,((c%n)+n)%n,0);return (t.r*65280.0+t.g*255.0)/65535.0;}
void main(){
 ivec2 c=ivec2(gl_FragCoord.xy);
 if(uSlope<.5){
  vec2 uv=gl_FragCoord.xy/uSize;bool rocky=uCrags>.5;
  float h=clamp(rocky?spurs(uv):windPacked(uv),0.0,1.0),whole=h*65535.0,top=floor(whole/256.0);
  color=vec4(top/255.0,floor(whole-top*256.0)/255.0,rocky?h:fractures(uv),rocky?tileFbm(uv,5,211,.5):tileFbm(uv,4,3,.5));return;
 }
 vec4 t=texelFetch(uSource,c,0);
 vec2 lean=vec2(heightAt(c+ivec2(1,0))-heightAt(c-ivec2(1,0)),heightAt(c+ivec2(0,1))-heightAt(c-ivec2(0,1)))*uSize*.5/LEAN;
 color=vec4(clamp(lean*.5+.5,0.0,1.0),t.ba);
}`;

// Half-size copy of the near shadow map that keeps the caster closest to the
// sun: cheap to search for blockers, and smooth under a wide penumbra.
export const shadeFrag=HEAD+`
uniform highp sampler2D uSource;
out vec4 color;
void main(){
 ivec2 c=ivec2(gl_FragCoord.xy)*2;
 gl_FragDepth=min(min(texelFetch(uSource,c,0).r,texelFetch(uSource,c+ivec2(1,0),0).r),min(texelFetch(uSource,c+ivec2(0,1),0).r,texelFetch(uSource,c+ivec2(1,1),0).r));
 color=vec4(0.0);
}`;

// ---------------------------------------------------------------- post chain
// Less than one step of an eight-bit screen, so skies and snow never band.
const DEBAND=`
vec3 deband(vec2 px){ivec2 c=ivec2(px);return vec3(hash12(c)+hash12(c+ivec2(131,71))-1.0)/255.0;}
`;
const DEPTH=`
uniform highp sampler2D uDepth;
uniform vec3 uDepthRange;
uniform mat4 uInverseVP;
float viewDepth(float d){
 float n=uDepthRange.x,f=uDepthRange.y;
 return uDepthRange.z>.5?(2.0*n*f)/(f+n-(d*2.0-1.0)*(f-n)):mix(n,f,d);
}
vec3 worldAt(vec2 uv,float d){vec4 w=uInverseVP*vec4(uv*2.0-1.0,d*2.0-1.0,1.0);return w.xyz/w.w;}
// The centre of a pixel in a smaller pass falls exactly between two texels of
// the depth buffer, where rounding would choose either, in bands. Settle on one,
// and place the point it stands for at that texel's own centre.
ivec2 texelAt(vec2 uv){ivec2 full=textureSize(uDepth,0);return clamp(ivec2(floor(uv*vec2(full)-.25)),ivec2(0),full-1);}
float depthAt(ivec2 c){return texelFetch(uDepth,c,0).r;}
vec3 pointAt(ivec2 c,float d){return worldAt((vec2(c)+.5)/vec2(textureSize(uDepth,0)),d);}
`;

// Ambient obscurance from the depth buffer alone, in world units, so trunks,
// boulders and cabin walls settle into the snow under any camera.
export const occlusionFrag=HEAD+LIB+DEPTH+`
in vec2 vUV;
out vec4 color;
uniform vec2 uProject;
uniform vec3 uToCamera;
uniform vec3 uEye;
uniform float uSamples;
void main(){
 ivec2 at=texelAt(vUV);float d=depthAt(at);
 vec3 p=pointAt(at,d);
 vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(0.0,1e-6,0.0));
 if(d>=.99999){color=vec4(1.0);return;}
 vec3 toEye=uDepthRange.z>.5?normalize(uEye-p):uToCamera;
 if(dot(n,toEye)<0.0)n=-n;
 float z=viewDepth(d),phi=ign(gl_FragCoord.xy)*TAU,sum=0.0;
 const float RADIUS=1.7;
 vec2 reach=RADIUS*.5*uProject/(uDepthRange.z>.5?z:1.0);
 for(int i=0;i<int(uSamples);i++){
  vec2 uv=vUV+vogel(i,uSamples,phi)*reach;
  ivec2 there=texelAt(uv);vec3 v=pointAt(there,depthAt(there))-p;float dd=dot(v,v);
  sum+=max(dot(n,v)-.022,0.0)/(dd+.06)*(1.0-smoothstep(RADIUS*RADIUS*.6,RADIUS*RADIUS*1.6,dd));
 }
 float fade=uDepthRange.z>.5?1.0-smoothstep(90.0,220.0,z):1.0;
 color=vec4(vec3(mix(1.0,clamp(1.0-sum*2.3/uSamples,0.0,1.0),fade)),1.0);
}`;

// Light through the air. Mist pools along the valley floor; trees and ridges
// cut it into shafts wherever they stand between it and the sun.
export const shaftsFrag=HEAD+LIB+DEPTH+`
in vec2 vUV;
out vec4 color;
uniform highp sampler2D uShadowDepth0;
uniform mat4 uLightVP0;
uniform vec3 uEye;
uniform vec3 uViewDir;
uniform vec3 uSun;
uniform vec3 uSunLight;
uniform vec3 uAmbient;
uniform vec4 uGround;
uniform vec4 uMist;
uniform vec4 uBound;
uniform vec3 uBoundHalf;
uniform float uSteps;
uniform float uTime;
void main(){
 ivec2 at=texelAt(vUV);float d=depthAt(at);
 vec3 end=pointAt(at,min(d,.99999)),start=uDepthRange.z>.5?uEye:worldAt(vUV,0.0);
 vec3 ray=end-start;float len=length(ray);vec3 dir=ray/max(len,1e-3);
 // Only the air near the valley floor holds mist: march just that part.
 float reach=min(len,uMist.z);start=end-dir*reach;
 if(uDepthRange.z>.5){reach=min(len,uMist.w);start=uEye;}
 float stride=reach/uSteps,jitter=ign(gl_FragCoord.xy);
 float mu=dot(dir,uSun),g=.62,phase=(1.0-g*g)/pow(1.0+g*g-2.0*g*mu,1.5)*.25+.30;
 vec3 scatter=vec3(0.0);float through=1.0;
 for(int i=0;i<int(uSteps);i++){
  vec3 s=start+dir*stride*(float(i)+jitter);
  float above=uDepthRange.z>.5?s.y-(uGround.x+(s.z-uGround.y)*uGround.z):s.y-end.y-(s.z-end.z)*uGround.z;
  float wisps=.55+.90*noise(s.xz*.043+vec2(uTime*.021,-uTime*.012));
  float density=uMist.x*wisps*exp(-max(above,0.0)/uMist.y)*smoothstep(-6.0,0.5,above);
  // Indoors the air ends at the walls.
  if(uBound.w>0.0){vec3 inside=abs(s-uBound.xyz)/uBoundHalf;density*=1.0-smoothstep(.90,1.0,max(inside.x,max(inside.y,inside.z)));}
  vec4 l=uLightVP0*vec4(s,1.0);vec3 q=l.xyz*.5+.5;
  float lit=1.0;
  if(q.x>0.002&&q.x<.998&&q.y>0.002&&q.y<.998&&q.z<1.0)lit=step(q.z-.0012,texture(uShadowDepth0,q.xy).r);
  float step_=density*stride;
  scatter+=through*step_*(uSunLight*phase*lit+uAmbient*1.20);
  through*=exp(-step_*.85);
 }
 color=vec4(scatter,through);
}`;

// Depth-aware separable blur for the half and quarter resolution passes.
export const smoothFrag=HEAD+DEPTH+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uStep;
uniform float uSharpness;
void main(){
 float centre=viewDepth(depthAt(texelAt(vUV)));
 vec4 sum=texture(uSource,vUV)*.30;float weight=.30;
 for(int i=1;i<=3;i++){
  float w=i==1?.24:i==2?.13:.06;
  for(int side=-1;side<=1;side+=2){
   vec2 uv=vUV+uStep*float(i*side);
   float k=w*exp(-abs(viewDepth(depthAt(texelAt(uv)))-centre)*uSharpness);
   sum+=texture(uSource,uv)*k;weight+=k;
  }
 }
 color=sum/weight;
}`;

// Bloom: a soft-knee prefilter with firefly suppression, a 13-tap downsample
// pyramid, then a tent-filtered walk back up. No rings, no boxes.
export const bloomDownFrag=HEAD+LIB+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uFirst;
uniform vec2 uKnee;
vec3 tap(vec2 uv){
 vec3 c=texture(uSource,uv).rgb;
 if(uFirst<.5)return c;
 c=decodeHDR(c);
 float b=max(c.r,max(c.g,c.b)),s=clamp(b-uKnee.x+uKnee.y,0.0,2.0*uKnee.y);
 s=s*s/(4.0*uKnee.y+1e-4);
 return c*max(s,b-uKnee.x)/max(b,1e-4);
}
vec3 group(vec3 a,vec3 b,vec3 c,vec3 d){
 if(uFirst<.5)return (a+b+c+d)*.25;
 // Weighting each group by its luminance stops single hot pixels flickering.
 float wa=1.0/(1.0+luma(a)),wb=1.0/(1.0+luma(b)),wc=1.0/(1.0+luma(c)),wd=1.0/(1.0+luma(d));
 return (a*wa+b*wb+c*wc+d*wd)/(wa+wb+wc+wd);
}
void main(){
 vec2 t=uTexel;
 vec3 a=tap(vUV+t*vec2(-2,-2)),b=tap(vUV+t*vec2(0,-2)),c=tap(vUV+t*vec2(2,-2));
 vec3 d=tap(vUV+t*vec2(-2,0)),e=tap(vUV),f=tap(vUV+t*vec2(2,0));
 vec3 g=tap(vUV+t*vec2(-2,2)),h=tap(vUV+t*vec2(0,2)),i=tap(vUV+t*vec2(2,2));
 vec3 j=tap(vUV+t*vec2(-1,-1)),k=tap(vUV+t*vec2(1,-1)),l=tap(vUV+t*vec2(-1,1)),m=tap(vUV+t*vec2(1,1));
 vec3 sum=group(j,k,l,m)*.5+(group(a,b,d,e)+group(b,c,e,f)+group(d,e,g,h)+group(e,f,h,i))*.125;
 color=vec4(min(sum,vec3(48.0)),1.0);
}`;

export const bloomUpFrag=HEAD+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uSpread;
void main(){
 vec2 t=uTexel*uSpread;
 vec3 sum=texture(uSource,vUV).rgb*4.0;
 sum+=(texture(uSource,vUV+vec2(t.x,0)).rgb+texture(uSource,vUV-vec2(t.x,0)).rgb+texture(uSource,vUV+vec2(0,t.y)).rgb+texture(uSource,vUV-vec2(0,t.y)).rgb)*2.0;
 sum+=texture(uSource,vUV+t).rgb+texture(uSource,vUV-t).rgb+texture(uSource,vUV+vec2(t.x,-t.y)).rgb+texture(uSource,vUV+vec2(-t.x,t.y)).rgb;
 color=vec4(sum/16.0,1.0);
}`;

// Develop the frame: focus, air, glow, the lens, then film.
export const developFrag=HEAD+LIB+DEPTH+DEBAND+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uOcclusion;
uniform sampler2D uShafts;
uniform vec2 uSize;
uniform float uFX;
uniform float uLens;
uniform float uDOF;
uniform float uFocus;
uniform float uExposure;
uniform float uNight;
uniform float uFlare;
uniform float uUseOcclusion;
uniform float uUseShafts;
uniform float uGrain;
uniform vec3 uRush;
uniform vec2 uLightUV;
uniform vec3 uLightTint;
uniform vec3 uGrade;
uniform float uSaturation;
vec3 scene(vec2 uv){return decodeHDR(texture(uScene,clamp(uv,vec2(0.0),vec2(1.0))).rgb);}
float aperture(vec2 p){p=abs(p);return max(p.y,dot(p,vec2(.866025,.5)));}
// A film with a long straight section. Sunlit snow sits near the top of it, so
// it is white and every drift still keeps its form; only glints, lamps and the
// sun reach the shoulder, and the very brightest of them wash out to white.
vec3 filmic(vec3 c){
 c*=.80;float peak=max(c.r,max(c.g,c.b));
 c=mix(c,vec3(peak),smoothstep(1.2,10.0,peak)*.55);
 vec3 toe=.18*pow(c/.18,vec3(1.25)),shoulder=1.0-.21*exp((.79-c)/.21);
 return clamp(mix(mix(toe,c,smoothstep(0.0,.18,c)),shoulder,step(.79,c)),0.0,1.0);
}
void main(){
 vec2 px=1.0/uSize;
 vec3 c=scene(vUV);
 float d=texture(uDepth,vUV).r;
 if(uDOF>.01){
  // Only what stands right against the lens softens, never the snow to be read.
  float close=d<.99999?1.0-smoothstep(11.0,25.0,viewDepth(d)):0.0,blur=close*uDOF;
  if(blur>.02){
   float phi=ign(gl_FragCoord.xy)*TAU,spread=uSize.y/900.0;vec3 sum=c;float weight=1.0;
   for(int i=0;i<12;i++){
    vec3 s=scene(vUV+vogel(i,12.0,phi)*px*(1.0+5.5*blur)*spread);
    float w=1.0+luma(s)*.6;sum+=s*w;weight+=w;
   }
   c=mix(c,sum/weight,smoothstep(.02,.30,blur));
  }
 }
 if(uRush.z>.01){
  // At full speed the edge of the frame streams along the line of travel.
  float rim=smoothstep(.38,.80,length((vUV-vec2(.5,.60))*vec2(1.0,.78)))*uRush.z;
  if(rim>.01){
   vec2 stream=uDepthRange.z>.5?(vUV-uRush.xy)*.034:uRush.xy;
   vec3 sum=c;float jitter=ign(gl_FragCoord.xy)-.5;
   for(int i=1;i<=7;i++)sum+=scene(vUV+stream*rim*(float(i)-4.0+jitter)*.143);
   c=sum*.125;
  }
 }
 if(uUseOcclusion>.5){
  // Occlusion on snow is sky-blue, not grey.
  float ao=texture(uOcclusion,vUV).r;
  c*=mix(vec3(1.0),pow(vec3(ao),vec3(1.0,.86,.66)),.82);
 }
 if(uUseShafts>.5){vec4 air=texture(uShafts,vUV);c=c*air.a+air.rgb*uExposure;}
 if(uFX>.1){
  vec3 bloom=texture(uBloom,vUV).rgb;
  c+=bloom*(.045+.085*uLens+.03*uNight);
  // Warm halation gathers around the brightest light, as it does on film.
  c+=bloom*vec3(1.0,.42,.20)*.022*uLens;
  vec2 aspect=vec2(uSize.x/uSize.y,1.0),light=(vUV-uLightUV)*aspect,axis=vec2(.5)-uLightUV;
  // The veil toward the sun lifts what is bright already; shade stays deep and blue.
  float veil=exp(-dot(light,light)*2.6)*.085*smoothstep(.04,.90,luma(c)),streak=exp(-abs(light.y)*90.0-abs(light.x)*3.2)*.020;
  float ghost1=aperture((vUV-(vec2(.5)+axis*.37))*aspect),ghost2=aperture((vUV-(vec2(.5)-axis*.20))*aspect);
  float ghosts=(1.0-smoothstep(.055,.11,ghost1))*.008+(1.0-smoothstep(.018,.045,abs(ghost2-.10)))*.005;
  c+=uLightTint*(veil+streak+ghosts)*uFlare*uLens;
 }
 c=filmic(c);
 float l=luma(c);
 c=mix(vec3(l),c,uSaturation);
 c*=uGrade;
 if(uFX>.1){
  // Split toning: cool, clean shadows under warm highlights.
  float shadows=1.0-smoothstep(.05,.55,l),highs=smoothstep(.55,1.0,l);
  c*=mix(vec3(1.0),vec3(.965,1.0,1.05),shadows*(.55+.30*uNight));
  c*=mix(vec3(1.0),vec3(1.018,1.003,.972),highs*.7*(1.0-uNight));
  float vignette=1.0-smoothstep(.40,1.0,length((vUV-.5)*vec2(.92,1.0)))*(.09+.05*uNight)*(.6+.4*uLens);
  c*=vignette;
 }
 c=pow(clamp(c,0.0,1.0),vec3(1.0/2.2));
 if(uGrain>=0.0){
  // Fine grain feeds the pixel grid's dither.
  float grain=hash12(ivec2(gl_FragCoord.xy)+ivec2(int(uGrain)*131,int(uGrain)*71))-.5;
  c+=grain*(uFX>.1?.011:.004);
 }else c+=deband(gl_FragCoord.xy);
 color=vec4(clamp(c,0.0,1.0),1.0);
}`;

// Pixel art from a realistic frame. Each art pixel is the average of the
// samples beneath it, set onto a limited ladder of tones with an ordered
// dither. The dither pattern travels with the world, so it never crawls.
export const pixelFrag=HEAD+`
out vec4 color;
uniform sampler2D uSource;
uniform int uSamples;
uniform float uLevels;
uniform ivec2 uPattern;
const float BAYER[16]=float[16](0.0,8.0,2.0,10.0,12.0,4.0,14.0,6.0,3.0,11.0,1.0,9.0,15.0,7.0,13.0,5.0);
void main(){
 ivec2 cell=ivec2(gl_FragCoord.xy),base=cell*uSamples;vec3 sum=vec3(0.0);
 for(int y=0;y<4;y++)for(int x=0;x<4;x++){
  if(x>=uSamples||y>=uSamples)continue;
  sum+=texelFetch(uSource,base+ivec2(x,y),0).rgb;
 }
 vec3 c=sum/float(uSamples*uSamples);
 ivec2 q=(cell+uPattern)&3;
 c=floor(c*uLevels+(BAYER[q.x+q.y*4]+.5)/16.0)/uLevels;
 color=vec4(c,1.0);
}`;

// Present: each art pixel becomes a crisp square. The picture slides by the
// fraction of a pixel the camera has moved, so scrolling stays smooth.
export const presentFrag=HEAD+`
out vec4 color;
uniform sampler2D uArt;
uniform float uPixel;
uniform vec2 uScroll;
void main(){
 color=vec4(texelFetch(uArt,ivec2(floor((gl_FragCoord.xy+uScroll)/uPixel))+1,0).rgb,1.0);
}`;

// Bring a smaller frame up to the screen: a Catmull-Rom filter in five filtered
// reads, sharpened a little and held inside its neighbourhood, so bark never
// rings against bright snow.
export const enlargeFrag=HEAD+LIB+DEBAND+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uSize;
uniform float uSharpen;
void main(){
 vec2 at=vUV*uSize,base=floor(at-.5)+.5,f=at-base;
 vec2 w0=f*(-.5+f*(1.0-.5*f)),w1=1.0+f*f*(1.5*f-2.5),w2=f*(.5+f*(2.0-1.5*f)),w3=f*f*(.5*f-.5),w=w1+w2;
 vec2 a=(base-1.0)/uSize,b=(base+w2/w)/uSize,c=(base+2.0)/uSize;
 vec3 up=texture(uSource,vec2(b.x,a.y)).rgb,left=texture(uSource,vec2(a.x,b.y)).rgb,middle=texture(uSource,b).rgb;
 vec3 right=texture(uSource,vec2(c.x,b.y)).rgb,low=texture(uSource,vec2(b.x,c.y)).rgb;
 float ku=w.x*w0.y,kl=w0.x*w.y,km=w.x*w.y,kr=w3.x*w.y,kd=w.x*w3.y;
 vec3 sum=(up*ku+left*kl+middle*km+right*kr+low*kd)/(ku+kl+km+kr+kd);
 sum+=(sum-(up+left+right+low)*.25)*uSharpen;
 vec3 floor_=min(middle,min(min(up,low),min(left,right))),roof=max(middle,max(max(up,low),max(left,right)));
 color=vec4(clamp(sum,floor_,roof)+deband(gl_FragCoord.xy),1.0);
}`;
