/* The picture: lines, dots, the circuit and the cars, on one WebGL2 canvas without a library. What stands still is painted once into
   a texture and kept. While a race plays, a frame is that texture with the cars on top; when nothing moves, nothing is drawn at all.
   Two pictures are on the graphics card at any time: a, where things come from, and b, where they go. Each keeps the session it
   shows, so the picture of one race can fly into that of the next although everything else in the app knows only the new race.
   Without a graphics card (ok is false) nothing here does anything, and the page shows figures instead. */
import { D, R, TE, calm, clamp, laptel } from "../race/engine";
import type { Driver, Tel } from "../race/race";
import { CAR } from "./car";
import * as FO from "./forms";
import { rgb, type Paint } from "./paint";
import * as SHAPES from "./track";

const { MAX, LAPS, NP, NB, TW, TH, SN, SP, SW, SH } = FO,
  { CN, HILL } = SHAPES;
type Numbers = number[] | Float32Array;
const F32 = (n: number) => new Float32Array(n),
  sm = (a: number, b: number, x: number) => {
    x = clamp((x - a) / (b - a));
    return x * x * (3 - 2 * x);
  };

/** What moves. The page fills it in: the second, whether the race plays, and where every car is. */
export const L = {
  t: 0,
  on: false,
  /** 1: what has not happened yet is not to be seen */
  hide: 0,
  /** what the road shows: 0 nothing, 1 speed, 2 pedals, 3 height */
  track: 1,
  /** the car you follow: metres after the start line, and metres of light behind it */
  s0: 0,
  wake: 0,
  /** for every car x, height, z and the way it points; its size, 0 is away; 1 if it is one of two that fight */
  cars: F32(MAX * 4),
  size: F32(MAX),
  fight: F32(MAX),
  /** the dot under the pointer */
  hov: -1,
  /** names on the map and cars seen from the side, in pixels of the page; i is the car */
  names: [] as { x: number; y: number; i: number }[],
  side: [] as { x: number; y: number; i: number }[],
  /** something above changed although the race stands still */
  stir: false,
  /** called before the cars are drawn */
  place: null as (() => void) | null,
};
/** What the page wants to hear: the window has another size; the graphics card is gone, or back. */
export const tell = { size() {}, card() {} };

/* ---------- colours of the page. A paint is worked out in paint.ts; every part of the page wears one through data-p, and the rule
   that belongs to it is written here just before it is first worn */
const root = document.documentElement,
  RULES = new Map<string, string>(),
  sheet = document.head.appendChild(document.createElement("style"));
let p1: Paint, // on its way out
  p2: Paint, // the one that is on
  pw = 1,
  worn: HTMLElement[] = [],
  wornAt = -1;
export const pal = () => p2;
export function rule(t: Paint) {
  const had = RULES.delete(t.n);
  RULES.set(t.n, t.css);
  if (had) return;
  while (RULES.size > 90) RULES.delete([...RULES.keys()].find(n => n != p1?.n && n != p2?.n && n != t.n)!);
  sheet.textContent = [...RULES].map(([n, c]) => `[data-p=${n}]{${c}}`).join("");
}
const zone = (e: HTMLElement, t: Paint) => {
  if (e.dataset.p != t.n) e.dataset.p = t.n;
};
/** The parts of the page that change colour with the ground, when the wave of the new one reaches them. */
export function zones(a: HTMLElement[]) {
  worn = a;
  for (const e of a) zone(e, p2);
}

/* ---------- the card */
const cv = document.getElementById("gl") as HTMLCanvasElement | null,
  gl = cv?.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "low-power" })!;
export let ok = !!gl;
if (!ok) root.classList.add("nogl");

const CAM = 9,
  FOV = 0.3057,
  DOTS = 15000, // of the road
  CARDOTS = CAR.length / 3;
let W = 1,
  H = 1,
  DPR = 1,
  Q = 1,
  U = 1; // units in one pixel of the page, where z is 0
const M4 = (yaw: number, pitch: number, s: number, x: number, y: number) => {
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(pitch),
    d = Math.sin(pitch);
  return new Float32Array([
    a * s,
    b * d * s,
    -b * c * s,
    0,
    0,
    c * s,
    d * s,
    0,
    b * s,
    -a * d * s,
    a * c * s,
    0,
    x,
    y,
    0,
    1,
  ]);
};

/* ---------- shaders */
const PROJ = `uniform vec4 uP;vec4 proj(vec3 w){float d=${CAM.toFixed(1)}-w.z;return vec4(w.x*uP.x+uP.z*d,w.y*uP.y+uP.w*d,d*1.0067-.4013,d);}`;
const HALF = `uniform vec4 uHt;uniform vec2 uR;float local(vec2 px){vec2 d=(px-uHt.xy)/uR.y;return clamp(uHt.z*(1.+uHt.w*.42)-length(d)*.42,0.,1.);}`;
const CFD = `vec3 cfd(float v){v=clamp(v,0.,1.)*5.;vec3 c=mix(vec3(.10,.29,.93),vec3(.02,.66,.80),clamp(v,0.,1.));c=mix(c,vec3(.10,.72,.38),clamp(v-1.,0.,1.));c=mix(c,vec3(1.,.80,.02),clamp(v-2.,0.,1.));c=mix(c,vec3(1.,.45,.06),clamp(v-3.,0.,1.));return mix(c,vec3(.92,.14,.08),clamp(v-4.,0.,1.));}`;
/* the way from one picture to the next. Lines and dots use the same sum, so a dot stays on its line while both fly. The start of the
   race goes first. hA and hB: the second of every point, in the session of either picture */
const WAY = `uniform mat4 uA,uB;uniform vec4 uMo;uniform vec2 uNow,uGone;uniform float uEnd;uniform sampler2D tA,tB,cA,cB,hA,hB;
float mo(float t,float d){float ph=uMo.y*(.64*clamp(t/uEnd,0.,1.)+.36*fract(d*.618)),e=clamp(uMo.x*(1.+.75*uMo.y)-.75*ph,0.,1.);return e*e*(3.-2.*e);}
vec3 way(vec3 a,vec3 b,float e,float d){float k=sin(3.14159*e)*uMo.z;return mix((uA*vec4(a,1.)).xyz,(uB*vec4(b,1.)).xyz,e)+vec3(.16*sin(d*2.1),.10+.16*cos(d*1.7),1.5)*k;}
float late(vec2 t,float e){return mix(t.x>uNow.x?1.:0.,t.y>uNow.y?1.:0.,e);}
vec2 hour(ivec2 i){return vec2(texelFetch(hA,i,0).r,texelFetch(hB,i,0).r);}`;
const FULL = `out vec2 q;void main(){q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(q,0.,1.);}`;
/* what is alive in a crowd of dots: the surface of the road (kind 9), or a picture made of laps (20), where every dot picks a lap.
   uNb: cars and laps of the two sessions. The centre line comes with a lap on it: speed, pedals, height */
const LIVE = `uniform float uT,uTrk;uniform vec2 uPile,uLen;uniform vec4 uNb;uniform sampler2D uCl,uCm,uBA,uBB;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec4 cl(sampler2D l,float len,float s,int r){float q=fract(s/len)*${CN}.;int i=int(q);return mix(texelFetch(l,ivec2(i,r),0),texelFetch(l,ivec2((i+1)&${CN - 1},r),0),fract(q));}
void live(int k,int id,sampler2D bd,sampler2D l,float len,float pile,vec2 nb,inout vec3 p,inout vec3 n,inout vec2 v,out float z){z=1.;
 if(k==9){p.y+=pile;float s=v.y*len;vec4 a=cl(l,len,s,0),b=cl(l,len,s,1);if(uTrk<.5){v.x=-1.;z=.55;}else if(uTrk<1.5)v.x=a.w;else if(uTrk<2.5)v.x=b.x<0.?-1.:b.y>.5?1.:b.x>.95?.4:.62;else v.x=b.z;}
 else{int laps=int(nb.y),all=max(1,int(nb.x)*laps),m=id%all;vec4 q=vec4(0.);for(int i=0;i<4;i++){q=texelFetch(bd,ivec2(m%laps,m/laps),0);if(q.w>0.)break;m=(m*7+911)%all;}p=q.xyz;n=vec3(0.,0.,1.);v=vec2(9.+float(m/laps),0.);z=q.w>0.?.5:0.;}
}`;
const NOWHERE = "gl_Position=vec4(9.,9.,9.,1.)";

/** Programs are linked at once and looked at only when first used, so that the card can work on all of them side by side. */
function prog(v: string, f: string) {
  const p = gl.createProgram()!,
    sh = [[gl.VERTEX_SHADER, v] as const, [gl.FRAGMENT_SHADER, f] as const].map(([t, s]) => {
      const o = gl.createShader(t)!;
      gl.shaderSource(o, "#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n" + s);
      gl.compileShader(o);
      gl.attachShader(p, o);
      return o;
    });
  gl.linkProgram(p);
  let u: Record<string, WebGLUniformLocation | null> | undefined;
  return {
    p,
    get u() {
      if (u) return u;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
        console.error(gl.getProgramInfoLog(p), ...sh.map(o => gl.getShaderInfoLog(o)));
      u = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const a = gl.getActiveUniform(p, i)!.name.replace("[0]", "");
        u[a] = gl.getUniformLocation(p, a);
      }
      return u;
    },
  };
}
const programs = () => ({
  /* the ground: one colour with a soft light on it. It never moves. A new colour arrives as growing dots. uAl: painted over a zoomed
     picture, everywhere but in uBox, and over the words in uKeep; else over everything */
  ground: prog(
    FULL,
    `${HALF}uniform vec4 uBox,uKeep[5];uniform float uAl;float sd(vec2 p,vec4 b){vec2 d=max(b.xy-p,p-b.zw);return min(max(d.x,d.y),0.)+length(max(d,0.));}uniform float uDpr;uniform vec3 g1,l1,g2,l2;out vec4 o;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 sc(vec3 g,vec3 l,vec2 p){return mix(g,l,exp(-dot(p,p)*2.2));}
void main(){vec2 px=gl_FragCoord.xy,p=(px-uHt.xy)/uR.y;vec3 c=sc(g1,l1,p);if(uHt.z>0.){float v=local(px),cs=13.*uDpr;mat2 m=mat2(.927,.375,-.375,.927);vec2 q=fract(m*px/cs)-.5;float rr=sqrt(v)*.76;c=mix(c,sc(g2,l2,p),v<=0.?0.:smoothstep(rr+.07,rr-.07,length(q)));}float a=1.;if(uAl>0.){a=smoothstep(-26.*uDpr,0.,sd(px,uBox));for(int i=0;i<5;i++)a=max(a,1.-smoothstep(4.*uDpr,24.*uDpr,sd(px,uKeep[i])));a*=uAl;}o=vec4(c+(h(px)-.5)/220.,a);}`,
  ),
  copy: prog(FULL, `in vec2 q;uniform sampler2D tS;out vec4 o;void main(){o=vec4(texture(tS,q*.5+.5).rgb,1.);}`),
  /* a line: every piece between two points is a flat strip that faces you */
  wire: prog(
    `${PROJ}${WAY}uniform int uN,uSt;uniform float uGl;uniform vec2 uR,uK;uniform vec4 uW;uniform vec3 uG;out vec4 vC;out float vU;flat out float vH;
ivec2 at(int j){return ivec2(j&${TW - 1},j>>${Math.log2(TW)});}
void main(){int j=gl_VertexID>>2,c=gl_VertexID&3,e=c>>1,d=j/uN;float fd=float(d);${NOWHERE};vC=vec4(0.);vU=0.;vH=0.;ivec2 i0=at(j),i1=at(j+uSt);
 vec2 t0=hour(i0),t1=hour(i1);float e0=mo(min(t0.x,t0.y),fd),e1=mo(min(t1.x,t1.y),fd);vec4 a0=texelFetch(tA,i0,0),b0=texelFetch(tB,i0,0),a1=texelFetch(tA,i1,0),b1=texelFetch(tB,i1,0);
 float w0=mix(a0.w*uK.x,b0.w*uK.y,e0),w1=mix(a1.w*uK.x,b1.w*uK.y,e1);if(w0+w1<=0.)return;
 vec3 p0=way(a0.xyz,b0.xyz,e0,fd),p1=way(a1.xyz,b1.xyz,e1,fd);if(uMo.x>=1.&&t0.y<uNow.y&&t1.y>uNow.y)p1=mix(p0,p1,(uNow.y-t0.y)/(t1.y-t0.y));
 float lt=late(t0,e0);if(lt*max(uW.w,max(mix(uGone.x,uGone.y,e0),uW.y))>.5)return;vec4 g0=proj(p0),g1=proj(p1);if(g0.w<.4||g1.w<.4)return;vec2 s0=g0.xy/g0.w*uR*.5,s1=g1.xy/g1.w*uR*.5,dv=s1-s0;float ln=length(dv);if(ln<.02)return;dv/=ln;
 vec4 g=e==0?g0:g1;float hw=(e==0?w0:w1)*uW.x*${CAM.toFixed(1)}/g.w*mix(1.,.5,lt),mn=.55*uW.x,k=clamp(sqrt(hw/mn),.45,1.);hw=max(hw,mn);float pad=uW.y>0.?hw+uW.y:hw,sd=float(c&1)*2.-1.;
 vec2 o=vec2(-dv.y,dv.x)*sd*pad+dv*(float(e)*2.-1.)*min(hw*.7,ln*.5);if(uW.y>0.)o+=vec2(1.6,-3.)*uW.x*(1.-uGl)*(1.+9.*max(0.,(e==0?p0:p1).z));g.xy+=o*2./uR*g.w;gl_Position=g;vU=sd*pad/hw;vH=hw;float sh=smoothstep(1.,2.2,hw/uW.x);if(uW.y>0.&&sh<=0.){${NOWHERE};return;}
 vec3 cc=mix(texelFetch(cA,i0,0).rgb,texelFetch(cB,i0,0).rgb,e0);vC=vec4(mix(uG,cc,k*mix(1.,.36,lt)),uW.y>0.?uW.z*sh:uW.z);}`,
    `in vec4 vC;in float vU;flat in float vH;uniform vec4 uW;uniform float uGl;out vec4 o;void main(){if(uW.y>0.){float a=1.-smoothstep(uGl>.5?0.:.2,1.,abs(vU)*vH/(vH+uW.y));o=uGl>.5?vec4(vC.rgb*a*a*vC.a,1.):vec4(vec3(1.-a*vC.a),1.);return;}float u=clamp(vU,-1.,1.),r=smoothstep(1.4,3.2,vH);o=vec4(vC.rgb*mix(1.,.84+.24*sqrt(1.-u*u)-.10*u,r),vC.a);}`,
  ),
  /* a lap: a small ball */
  bead: prog(
    `${PROJ}${WAY}uniform vec4 uW;uniform vec3 uG;uniform int uHov;uniform float uPass,uGl;out vec4 vC;flat out float vR;flat out float vS;
void main(){int n=gl_VertexID;ivec2 i=ivec2(n%${LAPS},n/${LAPS});${NOWHERE};gl_PointSize=1.;vC=vec4(0.);vR=0.;vS=0.;vec4 a=texelFetch(tA,i,0),b=texelFetch(tB,i,0);vec2 t=hour(i);float fd=float(i.y),e=mo(min(min(t.x,t.y),uEnd),fd),lt=late(t,e);if(lt*max(mix(uGone.x,uGone.y,e),uW.y)>.5)return;
 float w=mix(a.w,b.w,e);if(w<=0.||lt*uW.w>.5)return;vec3 p=way(a.xyz,b.xyz,e,fd);vec4 g=proj(p);float r=w*uW.x*${CAM.toFixed(1)}/g.w*mix(1.,.55,lt);if(n==uHov)r=r*1.35+2.*uW.x;if(uW.y>0.){if(r<2.6*uW.x)return;r+=uW.y;g.xy+=vec2(1.6,-3.)*uW.x*(1.-uGl)*(1.+9.*max(0.,p.z))*uPass*g.w;}else r*=mix(1.,uPass,1.-step(1.,uPass));
 gl_Position=g;gl_PointSize=2.*r+2.;vR=r;vec4 c=mix(texelFetch(cA,i,0),texelFetch(cB,i,0),e);vS=c.a;vC=vec4(mix(uG,c.rgb,mix(1.,.42,lt)),n==uHov?1.:0.);}`,
    `in vec4 vC;flat in float vR;flat in float vS;uniform vec4 uW;uniform float uGl;uniform vec3 uG,uI;out vec4 o;void main(){vec2 q=(gl_PointCoord-.5)*(2.*vR+2.)/vR;float d=length(q),w=1./vR,a=1.-smoothstep(1.-w,1.+w*.4,d);if(uW.y>0.){float h=uW.z*(1.-smoothstep(uGl>.5?.1:.35,1.,d));o=uGl>.5?vec4(vC.rgb*h*h*2.,1.):vec4(vec3(1.-h),1.);return;}if(a<.05)discard;
 vec3 c=vC.rgb;float ct=distance(c,uG);if(vS<.6){float k=max(.30,1.6*w);a*=smoothstep(1.-k-w,1.-k+w*.4,d);if(a<.05)discard;}else{float z=sqrt(max(0.,1.-d*d)),l=dot(vec3(q.x,-q.y,z),vec3(-.40,.56,.72)),b=smoothstep(2.4,5.,vR);c*=mix(1.,.86+.22*l,b);c+=b*.30*pow(max(0.,l),26.);float ring=smoothstep(.42,.22,ct)*smoothstep(1.-1.7*w-.10,1.-w,d);c=mix(c,uI,ring*.75);}
 if(vC.a>.5)c=mix(c,uI,smoothstep(1.-2.6*w-.02,1.-1.8*w,d));o=vec4(c,a);}`,
  ),
  /* the body of the road, which hides what is behind it */
  clay: prog(
    `${LIVE}${PROJ}layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aV;uniform mat4 uA;out vec3 n,w;out float vv;void main(){vec3 p=aP,m=aN;vec2 v=aV;float z;live(9,0,uBA,uCl,uLen.x,uPile.x,uNb.xy,p,m,v,z);vv=v.x;vec4 q=uA*vec4(p,1.);w=q.xyz;n=mat3(uA)*m;gl_Position=proj(q.xyz);}`,
    `${CFD}in vec3 n,w;in float vv;uniform vec3 cA,cB,c0,c1;uniform float uDis,uDpr,uCF;out vec4 o;void main(){vec2 c=fract(gl_FragCoord.xy/(5.*uDpr))-.5;if(length(c)<uDis*.78)discard;vec3 m=normalize(n),e=normalize(vec3(0.,0.,${CAM.toFixed(1)})-w);if(dot(m,e)<0.)m=-m;float l=dot(m,normalize(vec3(-.35,.8,.5)))*.5+.5;vec3 b=mix(cB,cA,l*l),q=uCF>.5?cfd(vv):mix(c0,c1,vv);o=vec4(mix(b,q*(.70+.42*l),vv<-.5?0.:.42),1.);}`,
  ),
  /* the dots of the road. Between two pictures they fly apart and gather in the laps, or in the road of another circuit */
  dots: prog(
    `${LIVE}${PROJ}${HALF}layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aV;layout(location=3)in vec3 bP;layout(location=4)in vec3 bN;layout(location=5)in vec2 bV;layout(location=6)in vec2 aS;
uniform mat4 uA,uB;uniform int uKA,uKB;uniform float uM,uPx,uFl;uniform vec2 uDk,uCF;uniform vec4 uRd;uniform vec3 k1,a1,b1,k2,a2,b2,uTm[${MAX}];out vec3 vC;
${CFD}
vec3 paint(vec2 v,vec3 p){if(v.x>8.6)return uTm[int(v.x+.5)-9];vec4 g=proj(p);bool n=local((g.xy/g.w*.5+.5)*uR)>.45;vec3 k=n?k2:k1;float cf=n?uCF.y:uCF.x;if(v.x<-.5)return k;if(v.x<=1.)return cf>.5?cfd(v.x):mix(n?a2:a1,n?b2:b1,smoothstep(0.,1.,v.x));return k;}
vec3 curl(vec3 p){return vec3(sin(p.y*1.7+uT*.6)+cos(p.z*1.3),sin(p.z*1.5-uT*.5)+cos(p.x*1.9),sin(p.x*1.6+uT*.7)+cos(p.y*1.4));}
void main(){vec3 a=aP,n=aN,b=bP,m=bN;vec2 va=aV,vb=bV;float za,zb;live(uKA,gl_VertexID,uBA,uCl,uLen.x,uPile.x,uNb.xy,a,n,va,za);live(uKB,gl_VertexID,uBB,uCm,uLen.y,uPile.y,uNb.zw,b,m,vb,zb);
 vec3 wa=(uA*vec4(a,1.)).xyz,wb=(uB*vec4(b,1.)).xyz;n=normalize(mat3(uA)*n);m=normalize(mat3(uB)*m);
 float q=clamp(uM*2.-aS.y*.45-aS.x*.55,0.,1.);q=q*q*(3.-2.*q);float k=sin(3.14159*q);
 vec3 p=mix(wa,wb,q);p.z-=k*(1.2+3.4*aS.x)*uFl;float g=k*(.7+1.1*aS.x)*uFl;mat2 r=rot(g);p.xy=r*p.xy*(1.+k*.26);p+=curl(p*.9+aS.x*2.)*k*.24*uFl;
 vec3 eye=normalize(vec3(0.,0.,${CAM.toFixed(1)})-p),L=normalize(vec3(-.35,.8,.5));float la=dot(n,L)*.5+.5,lb=dot(m,L)*.5+.5;
 float ta=uDk.x>.5?la:1.-la,tb=uDk.y>.5?lb:1.-lb,fa=mix(.46,1.,smoothstep(.15,.85,ta))*smoothstep(-.03,.14,dot(n,eye)),fb=mix(.46,1.,smoothstep(.15,.85,tb))*smoothstep(-.03,.14,dot(m,eye));if(va.x>1.5)fa=max(fa,.8*smoothstep(-.03,.14,dot(n,eye)));if(vb.x>1.5)fb=max(fb,.8*smoothstep(-.03,.14,dot(m,eye)));if(uKA==9)fa=1.;if(uKB==9)fb=1.;
 float size=mix(uRd.x*fa*za,uRd.y*fb*zb,q);size=mix(size,mix(uRd.x,uRd.y,q)*.62,k*.8)*uRd.z;
 vC=mix(paint(va,p),paint(vb,p),smoothstep(.35,.65,q));float co=clamp(mix(dot(n,eye),dot(m,eye),q),.3,1.);gl_Position=proj(p+eye*size*min(1.7,.12+sqrt(1.-co*co)/co));float s=2.*size*uPx/gl_Position.w;if(s<.35||gl_Position.w<.7)${NOWHERE};gl_PointSize=max(s,1.);}`,
    `in vec3 vC;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.,w=fwidth(d),a=1.-smoothstep(1.-w*1.5,1.,d);if(a<.06)discard;o=vec4(vC,a);}`,
  ),
  /* the field: every car is 260 dots, once in ink a little larger and once in its own colour. This and the trail are all that is drawn
     while a race plays */
  fleet: prog(
    `${PROJ}layout(location=0)in vec3 aP;layout(location=1)in float aC;uniform mat4 uA;uniform vec4 uCa[${MAX}];uniform float uSz[${MAX}],uFi[${MAX}],uPx,uOut;uniform vec3 uTm[${MAX}],uInk,uC;out vec3 vC;out float vR;void main(){int i=int(aC+.5);vec4 c=uCa[i];float s=uSz[i],a=cos(c.w),b=sin(c.w);vec3 p=aP*s;p=vec3(p.x*a-p.z*b,p.y,p.x*b+p.z*a)+c.xyz;vec4 g=proj((uA*vec4(p,1.)).xyz);gl_Position=g;float r=.34*s*length(uA[0].xyz)*uPx/g.w+uOut*(1.+.45*uFi[i]);gl_PointSize=r+1.;vR=r;if(s<=0.)${NOWHERE};vC=uOut>.01?mix(uInk,uC,uFi[i]):uTm[i];}`,
    `in vec3 vC;in float vR;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*(vR+1.);float a=clamp(vR*.5+.5-d,0.,1.);if(a<.03)discard;o=vec4(vC,a);}`,
  ),
  trail: prog(
    `${PROJ}uniform sampler2D uCl;uniform mat4 uA;uniform vec4 uS;uniform float uPx,uKm;out float vA;float h(float n){return fract(sin(n*91.7)*4373.5);}
vec4 cl(float s){float q=fract(s/uS.y)*${CN}.;int i=int(q);return mix(texelFetch(uCl,ivec2(i,0),0),texelFetch(uCl,ivec2((i+1)&${CN - 1},0),0),fract(q));}
void main(){float n=float(gl_VertexID),k=pow(h(n+.3),1.3),s=uS.x-6.-k*uS.w;vec4 c=cl(s),e=cl(s+4.);vec2 t=normalize(e.xz-c.xz);vec3 p=vec3(c.x*uKm,c.y*uKm*${HILL}+.032+uS.z,c.z*uKm)+vec3(-t.y,0.,t.x)*(h(n)-.5)*.115*(1.-k*.6);vec4 g=proj((uA*vec4(p,1.)).xyz);gl_Position=g;gl_PointSize=max(1.,mix(.034,.012,k)*length(uA[0].xyz)*uPx/g.w);vA=1.-k*.7;}`,
    `uniform vec3 uC;in float vA;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.,a=(1.-smoothstep(.7,1.,d))*vA;if(a<.04)discard;o=vec4(uC,a);}`,
  ),
  /* names and cars from the side: pieces of a picture that was drawn once */
  tag: prog(
    `uniform vec4 uAt[${MAX}];uniform vec2 uR,uCell;uniform float uRow[${MAX}],uFade;out vec2 q;out float vA;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);vec4 a=uAt[gl_InstanceID];vec2 p=(a.xy+(c-.5)*uCell*a.w);gl_Position=vec4(p/uR*2.-1.,0.,1.);q=vec2(c.x,(uRow[gl_InstanceID]+1.-c.y)/${MAX}.);vA=a.z*uFade;}`,
    `in vec2 q;in float vA;uniform sampler2D tN;out vec4 o;void main(){vec4 c=texture(tN,q);o=c*vA;if(o.a<.01)discard;}`,
  ),
});

/* ---------- small helpers of the card */
const buf = (d: AllowSharedBufferSource, t: number = gl.ARRAY_BUFFER) => {
  const b = gl.createBuffer()!;
  gl.bindBuffer(t, b);
  gl.bufferData(t, d, gl.STATIC_DRAW);
  return b;
};
/** A list of corners. The array of attributes must not remember it. */
const indexes = (x: Uint32Array) => {
  gl.bindVertexArray(none);
  const b = buf(x, gl.ELEMENT_ARRAY_BUFFER);
  gl.bindVertexArray(vao);
  return { b, n: x.length };
};
const tex = (f: number, w: number, h: number, lin = false) => {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h);
  soft(lin ? gl.LINEAR : gl.NEAREST);
  return t;
};
const soft = (f: number) => {
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, f);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
};
const up = (t: WebGLTexture, w: number, h: number, a: Float32Array | Uint8Array, one = false) => {
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texSubImage2D(
    gl.TEXTURE_2D,
    0,
    0,
    0,
    w,
    h,
    one ? gl.RED : gl.RGBA,
    a instanceof Uint8Array ? gl.UNSIGNED_BYTE : gl.FLOAT,
    a,
  );
};
const INT = new Set("uKA uKB uCl uCm uBA uBB tA tB cA cB hA hB tS tN uN uSt uHov".split(" "));
/** Hands values to the program that is on: a number, 2 to 4 numbers, a matrix, or a list as long as the field. */
const uni = (u: Record<string, WebGLUniformLocation | null>, o: Record<string, number | Numbers>) => {
  for (const k in o) {
    const l = u[k],
      v = o[k];
    if (l == null) continue;
    if (typeof v == "number") INT.has(k) ? gl.uniform1i(l, v) : gl.uniform1f(l, v);
    else if (v.length == 16) gl.uniformMatrix4fv(l, false, v);
    else if (v.length == 2) gl.uniform2fv(l, v);
    else if (v.length == 3 || v.length == MAX * 3) gl.uniform3fv(l, v);
    else if (v.length == MAX) gl.uniform1fv(l, v);
    else gl.uniform4fv(l, v);
  }
};
type Prog = ReturnType<typeof prog>;
const use = (p: Prog, o: Record<string, number | Numbers>) => {
  gl.useProgram(p.p);
  uni(p.u, o);
};
/** Textures for the units from `from` on. */
const bind = (from: number, ...a: WebGLTexture[]) =>
  a.forEach((t, i) => {
    gl.activeTexture(gl.TEXTURE0 + from + i);
    gl.bindTexture(gl.TEXTURE_2D, t);
  });
/** A model's place, the way it faces and its two numbers, for the attributes from `o` on. */
const attr = (b: WebGLBuffer, o: number) => {
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  for (const [l, n, f] of [
    [o, 3, 0],
    [o + 1, 3, 12],
    [o + 2, 2, 24],
  ]) {
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, f);
  }
};
const off = () => {
  for (let l = 0; l < 7; l++) gl.disableVertexAttribArray(l);
};
const lift = (mt: Float32Array) => Math.hypot(mt[0], mt[1], mt[2]);

/* ---------- a session on the card */
interface Show {
  /** the second of every point and of every lap; the centre line, with a lap on it */
  when: WebGLTexture;
  laps: WebGLTexture;
  way: WebGLTexture;
  road: { d: WebGLBuffer; m: WebGLBuffer; n: number; r: number } | null;
  /** metres round, cars, laps, points in the line of each car, seconds */
  len: number;
  cars: number;
  n: number;
  last: number[];
  span: number;
}
/** A picture on the card. mat, pile and at are kept from the last moment at which its session was on screen: where it is seen from,
    how high the laps are wound up, and which second counts as now. */
interface Side {
  n: FO.Name;
  g: Show;
  st: number;
  p: WebGLTexture;
  c: WebGLTexture;
  bp: WebGLTexture;
  bc: WebGLTexture;
  mat: Float32Array;
  pile: number;
  at: number;
}
let P: ReturnType<typeof programs>,
  vao: WebGLVertexArrayObject,
  none: WebGLVertexArrayObject,
  seeds: WebGLBuffer, // two numbers for each dot of the road, for the way it flies
  fleet: WebGLBuffer,
  now: Show,
  a: Side,
  b: Side,
  lap: Tel | null = null, // the one on the road
  tint3 = F32(MAX * 3);
const when = (g: Show) => {
  up(g.when, TW, TH, FO.TT, true);
  up(g.laps, LAPS, MAX, FO.BT, true);
  g.cars = Math.min(D.length, MAX);
  g.n = Math.min(R?.laps ?? 1, LAPS);
  g.last = D.slice(0, MAX).map(d => (d.run ? Math.min(d.last, LAPS) * FO.K : 0));
  g.span = FO.SPAN;
};
/** The session on screen, as the card has it. Before there is one: no cars, no circuit. */
function show(): Show {
  const g: Show = {
    when: tex(gl.R32F, TW, TH),
    laps: tex(gl.R32F, LAPS, MAX),
    way: tex(gl.RGBA32F, CN, 2),
    road: null,
    len: SHAPES.LEN,
    cars: 0,
    n: 1,
    last: [],
    span: 1,
  };
  when(g);
  if (R) {
    up(g.way, CN, 2, SHAPES.line(lap));
    const q = SHAPES.road(DOTS);
    g.road = { d: buf(q.dots), m: buf(q.mesh), n: q.mesh.length / 8, r: q.r };
  }
  return g;
}
const side = (): Side => ({
  n: "blank",
  g: now,
  st: 8,
  p: tex(gl.RGBA32F, TW, TH),
  c: tex(gl.RGBA8, TW, TH),
  bp: tex(gl.RGBA32F, LAPS, MAX),
  bc: tex(gl.RGBA8, LAPS, MAX),
  mat: F32(16),
  pile: 0,
  at: 0,
});
/** As long as its session is on screen a picture follows the clock and your hand. */
const follow = (s: Side) => {
  if (s.g != now) return;
  s.mat = mat(s.n);
  s.pile = FO.PILE();
  s.at = FO.form(s.n).full ? 1e10 : L.t >= TE ? 1e8 : L.t; // a lap nobody drove never comes
};
function load(s: Side, n: FO.Name) {
  const q = FO.fill(n),
    old = s.g;
  up(s.p, TW, TH, q.P);
  up(s.c, TW, TH, q.C);
  up(s.bp, LAPS, MAX, q.BP);
  up(s.bc, LAPS, MAX, q.BC);
  s.n = n;
  s.g = now;
  s.st = FO.form(n).st;
  follow(s);
  if (old != now && old != a.g && old != b.g) {
    for (const t of [old.when, old.laps, old.way]) gl.deleteTexture(t);
    if (old.road) for (const m of [old.road.d, old.road.m]) gl.deleteBuffer(m);
    forgetPieces(old);
  }
}
/* which pieces of the lines are drawn: only as many as the picture needs, and none after a car's last lap */
let IX: { st: number; x: Show; y: Show; b: WebGLBuffer; n: number }[] = [];
const forgetPieces = (g: Show) =>
  (IX = IX.filter(q => {
    const keep = q.x != g && q.y != g;
    if (!keep) gl.deleteBuffer(q.b);
    return keep;
  }));
const pieces = (st: number, x: Show, y: Show) => {
  const had = IX.find(q => q.st == st && q.x == x && q.y == y);
  if (had) return had;
  const j: number[] = [];
  for (let d = 0; d < MAX; d++)
    for (let i = 0, e = Math.max(x.last[d] ?? 0, y.last[d] ?? 0); i < e; i += st) j.push(d * NP + i);
  const o = new Uint32Array(j.length * 6);
  j.forEach((v, k) => o.set([v * 4, v * 4 + 1, v * 4 + 2, v * 4 + 2, v * 4 + 1, v * 4 + 3], k * 6));
  const q = { st, x, y, ...indexes(o) };
  IX.push(q);
  return q;
};
/* the thousand strands of the forecast. grow: how far they have come */
let strand: { p: WebGLTexture; t: WebGLTexture; c: WebGLTexture; b: WebGLBuffer; n: number } | null = null,
  grow = 1;
const strands = () => {
  if (!strand) {
    const x = new Uint32Array(SN * (SP - 1) * 6);
    let o = 0;
    for (let n = 0; n < SN; n++)
      for (let j = 0; j < SP - 1; j++, o += 6) {
        const v = (n * SP + j) * 4;
        x.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], o);
      }
    strand = { p: tex(gl.RGBA32F, SW, SH), t: tex(gl.R32F, SW, SH), c: tex(gl.RGBA8, SW, SH), ...indexes(x) };
    up(strand.t, SW, SH, FO.ST, true);
  }
  up(strand.p, SW, SH, FO.strands());
  const o = [0, 0, 0, 0, 0, 0, 0, 1],
    c = new Uint8Array(SW * SH * 4);
  FO.F.odds.dotN(0, o);
  for (let i = 0; i < c.length; i += 4) c.set([o[4], o[5], o[6], 255], i);
  up(strand.c, SW, SH, c);
  grow = 0;
};

/* ---------- size: the stage is a box on the page */
const st = { x: 0.5, y: 0.5, w: 0.6, h: 0.6 },
  go = { ...st };
let first = true,
  still: WebGLFramebuffer, // where the still picture is painted, with smooth edges
  flatten: WebGLFramebuffer, // and where it is kept
  parts: WebGLRenderbuffer[] = [],
  kept: WebGLTexture | null = null;
const size = () => {
  W = innerWidth;
  H = innerHeight;
  DPR = Math.min(1.75, devicePixelRatio || 1) * Q;
  const w = (cv!.width = Math.round(W * DPR)),
    h = (cv!.height = Math.round(H * DPR));
  U = (2 * CAM * FOV) / H;
  for (const r of parts) gl.deleteRenderbuffer(r);
  if (kept) gl.deleteTexture(kept);
  const s = Math.min(4, (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA8, gl.SAMPLES) || [4])[0]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, still);
  parts = [
    [gl.RGBA8, gl.COLOR_ATTACHMENT0],
    [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
  ].map(([f, to]) => {
    const r = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, r);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, f, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, to, gl.RENDERBUFFER, r);
    return r;
  });
  kept = tex(gl.RGBA8, w, h, true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, flatten);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, kept, 0);
  hard = true;
  names();
};
/* only while things fly: if more than half the frames are late, fewer pixels are drawn. If that did not help, it goes back and stops trying */
let qt = 0,
  qn = 0,
  ql = 0,
  qs = 0,
  lock = false;
const pace = (raw: number, n: number) => {
  if (lock) return;
  if (!qt || raw > 0.25) {
    qt = n + (qt ? 0 : 2500);
    qn = ql = 0;
    return;
  }
  qn++;
  ql += +(raw > 0.0235);
  if (n - qt < 1500) return;
  const late = ql / qn > 0.5,
    avg = (n - qt) / qn;
  if (qs && late && avg > qs * 0.9) {
    Q /= 0.75;
    lock = true;
    size();
  } else if (late && DPR > 0.8) {
    qs = avg;
    Q *= 0.75;
    size();
  } else qs = 0;
  qt = n;
  qn = ql = 0;
};

/* ---------- pieces that are drawn once into a picture, a row for each car. Moving 21 pieces of text through the page every frame
   costs more than drawing the race */
const cells = (old: WebGLTexture | null, w: number, h: number, f: (g: CanvasRenderingContext2D, d: Driver) => void) => {
  const c = document.createElement("canvas"),
    g = c.getContext("2d")!;
  c.width = w;
  c.height = h * MAX;
  D.slice(0, MAX).forEach((d, i) => {
    g.save();
    g.beginPath();
    g.rect(0, i * h, w, h);
    g.clip();
    g.translate(0, i * h);
    f(g, d);
    g.restore();
  });
  if (old) gl.deleteTexture(old);
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  soft(gl.LINEAR);
  return t;
};
const BODY = [
    "M150 -36L716 -36C734 -36 744 -28 744 -20L738 -12L164 -12C142 -12 138 -36 150 -36Z",
    "M92 -114C150 -150 212 -180 272 -206C330 -232 372 -262 408 -268C424 -271 440 -268 446 -258L454 -226C462 -206 476 -197 492 -193L600 -178C690 -166 806 -128 908 -74C932 -61 940 -51 932 -42C900 -36 860 -40 820 -46C760 -56 700 -50 660 -38L150 -34C120 -58 100 -84 92 -114Z",
    "M30 -250L116 -250C124 -250 127 -244 125 -234L112 -124C110 -110 98 -106 86 -112L54 -152C38 -178 27 -212 25 -240C25 -246 26 -250 30 -250Z",
    "M838 -18L966 -18C980 -18 985 -28 981 -42L974 -66C969 -76 958 -76 949 -69L904 -45C884 -34 860 -31 838 -29Z",
    "M934 -12L992 -12L992 -62C992 -76 979 -80 969 -73L938 -42Z",
  ],
  SEAM = ["M470 -200C486 -240 522 -254 558 -249C594 -244 626 -214 646 -172", "M126 -238C146 -214 156 -186 168 -154"];
type Pieces = { t: WebGLTexture | null; w: number; h: number; id: string };
const tagT: Pieces = { t: null, w: 1, h: 1, id: "" },
  carT: Pieces = { t: null, w: 1, h: 1, id: "" };
/** The cars seen from the side, for the timing road. */
const cars = () => {
  const t = p2,
    id = [t.n, DPR, Math.round(FO.CARW()), R.id].join();
  if (id == carT.id) return;
  const len = FO.CARW() * DPR,
    wheels = [
      [196, 69],
      [782, 67],
    ];
  carT.id = id;
  carT.w = Math.ceil(len * 1.06);
  carT.h = Math.ceil(len * 0.27);
  carT.t = cells(carT.t, carT.w, carT.h, (g, d) => {
    g.translate(len * 0.03, len * 0.235);
    g.scale(len / 1000, len / 1000);
    const low = (f: () => void) => {
        g.save();
        g.translate(0, -14);
        g.scale(1, 0.66);
        f();
        g.restore();
      },
      disc = (x: number, y: number, r: number, f: string) => {
        g.fillStyle = f;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      };
    g.lineJoin = g.lineCap = "round";
    g.strokeStyle = t.g;
    g.lineWidth = 64;
    low(() => BODY.forEach(q => g.stroke(new Path2D(q))));
    for (const [x, r] of wheels) disc(x, -r, r + 30, t.g);
    g.strokeStyle = t.k;
    g.lineWidth = 22;
    low(() => SEAM.forEach(q => g.stroke(new Path2D(q))));
    g.fillStyle = t.tm[d.i];
    low(() => BODY.forEach(q => g.fill(new Path2D(q))));
    disc(536, -152, 24, t.k);
    for (const [x, r] of wheels) {
      disc(x, -r, r, t.k);
      disc(x, -r, r * 0.3, t.tm[d.i]);
    }
  });
};
/** The names of the cars on the map. */
const names = () => {
  if (!p2) return;
  const t = p2,
    id = [t.n, DPR, document.fonts.check('760 14px "Science Gothic"'), R?.id].join();
  if (id == tagT.id) return;
  tagT.id = id;
  tagT.w = Math.ceil(62 * DPR);
  tagT.h = Math.ceil(24 * DPR);
  tagT.t = cells(tagT.t, tagT.w, tagT.h, (g, d) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.font = `760 ${14 * DPR}px "Science Gothic",sans-serif`;
    g.fontStretch = "semi-condensed";
    g.strokeStyle = t.g;
    g.lineWidth = 4.5 * DPR;
    g.strokeText(d.c, tagT.w / 2, tagT.h / 2);
    g.fillStyle = t.k;
    g.fillText(d.c, tagT.w / 2, tagT.h / 2);
  });
};
const tint = () => p2.tm.slice(0, MAX).forEach((c, i) => tint3.set(rgb(c), i * 3));

/* ---------- where we are on the way from a to b */
let clock = 0,
  m = 1, // 1: we are at b
  dur = 0.95,
  loose = 1, // everything flies on its own; 0: it slides straight to its new place
  want: { n: FO.Name; d: number; l: 0 | 1 } | null = null,
  lost = false,
  hard = true, // the still picture has to be painted again
  drag: [number, number] | null = null,
  orb = [0, 0],
  spin = [0, 0],
  zoomed = 1,
  zt = 1,
  held = false,
  shx = 0,
  shy = 0,
  painted = -1; // the second the still picture shows
/** From where a form is seen, so that it fills the stage. */
const mat = (n: FO.Name) => {
  const f = FO.form(n);
  if (!f.view || !f.box) return M4(orb[0], orb[1], U * zoomed, 0, 0);
  const [yaw, pit] = f.view,
    [x0, x1, y0, y1, z0, z1] = f.box();
  let l = 99,
    r = -99,
    d = 99,
    u = -99;
  for (const x of [x0, x1])
    for (const y of [y0, y1])
      for (const z of [z0, z1]) {
        const h = x * Math.cos(yaw) + z * Math.sin(yaw),
          k = -x * Math.sin(yaw) + z * Math.cos(yaw),
          v = y * Math.cos(pit) - k * Math.sin(pit);
        l = Math.min(l, h);
        r = Math.max(r, h);
        d = Math.min(d, v);
        u = Math.max(u, v);
      }
  const s = Math.min((st.w * U * 0.95) / (r - l), (st.h * U * 0.93) / (u - d)) * zoomed;
  return M4(yaw + orb[0], clamp(pit + orb[1], -0.1, 1.5), s, (-(l + r) / 2) * s, (-(d + u) / 2) * s);
};
const same = () => a.n == b.n && a.g == b.g; // new numbers in the same picture: the road under them stays whole
const lens = () => [1 / ((FOV * W) / H), 1 / FOV, shx, shy];
/* the ground, and how far the new colours have run over it */
const wave = (ht: number) => {
  const w = cv!.width,
    h = cv!.height,
    x = (shx * 0.5 + 0.5) * w,
    y = (shy * 0.5 + 0.5) * h;
  return [x, y, ht, Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) / h];
};
const ground = (ht: number, o: Record<string, number | Numbers>) => {
  use(P.ground, {
    uHt: wave(ht),
    uR: [cv!.width, cv!.height],
    uDpr: DPR,
    g1: p1.vg,
    l1: p1.vl,
    g2: p2.vg,
    l2: p2.vl,
    ...o,
  });
  gl.drawArrays(gl.TRIANGLES, 0, 3);
};

/* ---------- the still picture */
function paintStill(ht: number) {
  follow(a);
  follow(b);
  const w = cv!.width,
    h = cv!.height,
    fA = FO.form(a.n),
    fB = FO.form(b.n),
    t = ht > 0.55 ? p2 : p1,
    uPx = h / (2 * FOV),
    uR = [w, h],
    uP = lens();
  gl.bindFramebuffer(gl.FRAMEBUFFER, still);
  gl.viewport(0, 0, w, h);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(vao);
  off();
  ground(ht, { uAl: 0 });
  gl.clear(gl.DEPTH_BUFFER_BIT);
  const e = m,
    fl = (fA.flat && !fA.cars ? 1 - e : 0) + (fB.flat && !fB.cars ? e : 0), // shadows belong to flat pictures
    lines = {
      uP,
      uA: a.mat,
      uB: b.mat,
      uMo: [m, m < 1 && loose ? 1 : 0, loose && !calm ? 1 : 0, 0],
      uNow: [a.at, b.at],
      uGone: [fA.gone || 0, fB.gone || 0],
      uEnd: b.g.span,
      uR,
      uK: [fA.flat ? 1 : lift(a.mat) / U, fB.flat ? 1 : lift(b.mat) / U],
      uGl: +t.dark,
      uG: t.vg,
      uI: t.vk,
      tA: 0,
      tB: 1,
      cA: 2,
      cB: 3,
      hA: 4,
      hB: 5,
    },
    shade = () => (t.dark ? gl.blendFunc(gl.ONE, gl.ONE) : gl.blendFunc(gl.ZERO, gl.SRC_COLOR));
  /* 1. the lines and their shadow on the ground */
  const step = m < 1 ? Math.min(a.st, b.st) : b.st,
    x = pieces(step, m < 1 ? a.g : b.g, b.g),
    wires = () => {
      bind(0, a.p, b.p, a.c, b.c, a.g.when, b.g.when);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, x.b);
    };
  gl.bindVertexArray(none);
  if (!(b.n == "blank" && m >= 1)) {
    const o = { ...lines, uN: NP, uSt: step };
    wires();
    if (fl > 0.02) {
      gl.enable(gl.BLEND);
      shade();
      use(P.wire, { ...o, uW: t.dark ? [DPR, 11 * DPR, 0.5 * fl, L.hide] : [DPR, 3 * DPR, 0.07 * fl, L.hide] });
      gl.drawElements(gl.TRIANGLES, x.n, gl.UNSIGNED_INT, 0);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const al = fB.strands ? 1 : fA.strands ? 1 - clamp(m * 3) : 0;
    if (strand && al > 0) {
      const g = fB.strands ? grow : 1,
        mt = (fB.strands ? b : a).mat;
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      bind(0, strand.p, strand.p, strand.c, strand.c, strand.t, strand.t);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, strand.b);
      use(P.wire, {
        ...lines,
        uA: mt,
        uB: mt,
        uMo: [1, 0, 0, 0],
        uNow: [g * 1.02, g * 1.02],
        uK: [1, 1],
        uN: SP,
        uSt: 1,
        uW: [DPR, 0, al * (t.d ? 0.2 : 0.26), 1],
      });
      gl.drawElements(gl.TRIANGLES, strand.n, gl.UNSIGNED_INT, 0);
      gl.depthMask(true);
      wires();
    }
    gl.disable(gl.BLEND);
    use(P.wire, { ...o, uW: [DPR, 0, 1, L.hide] });
    gl.drawElements(gl.TRIANGLES, x.n, gl.UNSIGNED_INT, 0);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.bindVertexArray(vao);
  off();
  /* 2. the road */
  const kind = (s: Side) => (s.n == "track" && s.g.road ? 9 : 20),
    kA = kind(a),
    kB = kind(b),
    live = {
      uT: clock,
      uTrk: L.track,
      uPile: [a.pile, b.pile],
      uLen: [a.g.len, b.g.len],
      uNb: [a.g.cars, a.g.n, b.g.cars, b.g.n],
      uP,
      uDpr: DPR,
    },
    body = (s: Side, dis: number) => {
      if (dis >= 1 || !s.g.road) return;
      bind(6, s.g.way);
      use(P.clay, {
        ...live,
        uPile: [s.pile, 0],
        uLen: [s.g.len, 0],
        uCl: 6,
        cA: t.va,
        cB: t.vb,
        c0: t.v0,
        c1: t.v1,
        uCF: t.cf,
        uDis: dis,
        uA: s.mat,
      });
      attr(s.g.road.m, 0);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 3);
      gl.drawArrays(gl.TRIANGLES, 0, s.g.road.n);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    },
    mc = same() ? 1 : m;
  if (kA == 9 && mc < 1) body(a, clamp(mc * 3.2));
  if (kB == 9) body(b, clamp(1 - (mc - 0.7) / 0.28));
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  const any = b.g.road ?? a.g.road;
  if (any && (kB == 9 || (kA == 9 && m < 1))) {
    const rd = (s: Side, k: number) => (k == 9 && s.g.road ? s.g.road.r * lift(s.mat) * 0.6 : 2.1 * U);
    bind(6, a.g.way, b.g.way, a.bp, b.bp);
    use(P.dots, {
      ...live,
      uCl: 6,
      uCm: 7,
      uBA: 8,
      uBB: 9,
      uHt: wave(ht),
      uR,
      uPx,
      k1: p1.vk,
      a1: p1.v0,
      b1: p1.v1,
      k2: p2.vk,
      a2: p2.v0,
      b2: p2.v1,
      uDk: [p1.d, p2.d],
      uCF: [p1.cf, p2.cf],
      uTm: tint3,
      uKA: kA,
      uKB: kB,
      uM: mc,
      uFl: calm ? 0 : 1,
      uRd: [rd(a, kA), rd(b, kB), 1, 0],
      uA: a.mat,
      uB: b.mat,
    });
    attr((a.g.road ?? any).d, 0);
    attr((b.g.road ?? any).d, 3);
    gl.bindBuffer(gl.ARRAY_BUFFER, seeds);
    gl.enableVertexAttribArray(6);
    gl.vertexAttribPointer(6, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, DOTS);
    if (mc > 0.02 && mc < 0.98 && !calm)
      for (const [g, s] of [
        [1, 0.6],
        [2, 0.38],
      ]) {
        uni(P.dots.u, { uM: clamp(mc - g * 0.013), uPx: uPx * s });
        gl.drawArrays(gl.POINTS, 0, DOTS);
      } // two fading copies a moment behind: trails
  }
  gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  /* 3. the laps */
  off();
  bind(0, a.bp, b.bp, a.bc, b.bc, a.g.laps, b.g.laps);
  const o = { ...lines, uHov: m >= 1 ? L.hov : -1, uPass: 1 };
  if (fl > 0.02) {
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    shade();
    use(P.bead, {
      ...o,
      uPass: 2 / h,
      uW: t.dark ? [DPR, 6 * DPR, (fB.glow || 0.5) * fl, L.hide] : [DPR, 2.6 * DPR, 0.13 * fl, L.hide],
    });
    gl.drawArrays(gl.POINTS, 0, NB);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  if (m > 0.02 && m < 0.98 && loose && !calm)
    for (const [g, s] of [
      [2, 0.42],
      [1, 0.64],
    ]) {
      use(P.bead, { ...o, uW: [DPR, 0, 1, L.hide], uPass: s, uMo: [clamp(m - g * 0.02), 1, 1, 0] });
      gl.drawArrays(gl.POINTS, 0, NB);
    }
  use(P.bead, { ...o, uW: [DPR, 0, 1, L.hide] });
  gl.drawArrays(gl.POINTS, 0, NB);
  gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, still);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flatten);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  painted = L.t;
}

/* ---------- a frame: the still picture, then what moves */
const hasCars = (n: FO.Name) => n == "track" || n == "road";
/* turned or zoomed the picture grows past its place. It then fades out before the headline, the list and the words that lie on it, so
   that they can always be read */
let words: number[][] = [];
const room = (ht: number) => {
  const k =
    FO.form(b.n).flat || m < 1 || !words.length
      ? 0
      : clamp(Math.max((zoomed - 1) / 0.15, Math.abs(orb[0]) / 0.2, Math.abs(orb[1]) / 0.15));
  if (k <= 0) return;
  const keep = F32(20).fill(-1e5),
    px = (r: number[]) => [r[0] * DPR, (H - r[3]) * DPR, r[2] * DPR, (H - r[1]) * DPR];
  words.slice(1, 6).forEach((r, i) => keep.set(px(r), i * 4));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  ground(ht, { uAl: k, uBox: px(words[0]), uKeep: keep });
  gl.disable(gl.BLEND);
};
/** Pieces of the pictures above, put on the page. */
const tags = (l: { x: number; y: number; i: number }[], q: Pieces, fade: number, round: boolean) => {
  const n = Math.min(l.length, MAX);
  if (!n || !q.t) return;
  const at = F32(MAX * 4),
    row = F32(MAX);
  l.slice(0, n).forEach((o, i) => {
    const x = o.x * DPR,
      y = o.y * DPR; // letters sit on whole pixels, or they blur
    at.set(
      [round ? Math.round(x) + 0.5 * (q.w & 1) : x, cv!.height - (round ? Math.round(y) - 0.5 * (q.h & 1) : y), 1, 1],
      i * 4,
    );
    row[i] = o.i;
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  bind(0, q.t);
  use(P.tag, { uAt: at, uRow: row, uR: [cv!.width, cv!.height], uCell: [q.w, q.h], tN: 0, uFade: fade });
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  gl.disable(gl.BLEND);
};
function showCars(ht: number) {
  const at = hasCars(b.n) ? b : a,
    k = at == b ? (same() ? 1 : sm(0.62, 1, m)) : hasCars(a.n) && a.g == now ? 1 - sm(0, 0.25, m) : 0;
  if (k <= 0.01) return 0;
  if (at.n == "road") {
    if (L.side.length) cars();
    tags(L.side, carT, k, false);
    return 0;
  }
  const t = ht > 0.55 ? p2 : p1,
    uPx = cv!.height / (2 * FOV),
    uP = lens(),
    uA = at.mat;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  if (L.wake > 1) {
    bind(6, now.way);
    use(P.trail, { uP, uPx, uA, uCl: 6, uS: [L.s0, now.len, at.pile, L.wake], uKm: SHAPES.KM, uC: t.vs });
    gl.drawArrays(gl.POINTS, 0, 260);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, fleet);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
  use(P.fleet, {
    uP,
    uA,
    uCa: L.cars,
    uSz: L.size.map(v => v * k),
    uFi: L.fight,
    uC: t.vs,
    uTm: tint3,
    uPx,
    uInk: t.d ? t.vg : t.vk,
    uOut: 4 * DPR,
  });
  gl.drawArrays(gl.POINTS, 0, CARDOTS * MAX);
  uni(P.fleet.u, { uOut: 0 });
  gl.drawArrays(gl.POINTS, 0, CARDOTS * MAX);
  off();
  gl.disable(gl.BLEND);
  return k;
}
function display(ht: number) {
  L.place?.();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, cv!.width, cv!.height);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(vao);
  off();
  bind(0, kept!);
  use(P.copy, { tS: 0 });
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const seen = showCars(ht);
  room(ht);
  if (seen > 0.9) tags(L.names, tagT, 1, true);
}

/** One step. raw: seconds since the last one. Says whether anything is still on its way; if not, the page may stop asking for frames. */
export function frame(raw: number, ms: number) {
  if (!ok || lost) return false;
  const dt = Math.min(0.05, raw),
    e = first || calm ? 1 : 1 - Math.exp(-dt * 9);
  let away = 0;
  for (const k of ["x", "y", "w", "h"] as const) {
    const d = go[k] - st[k];
    st[k] += Math.abs(d) < 0.3 ? d : d * e;
    away += Math.abs(go[k] - st[k]);
  }
  first = false;
  clock += dt;
  let turning = false;
  for (const i of [0, 1])
    if (!drag) {
      orb[i] += spin[i] * dt;
      spin[i] *= Math.exp(-dt * 3.2);
      if (!held) {
        orb[i] *= Math.exp(-dt * 6);
        if (Math.abs(orb[i]) < 4e-4) orb[i] = 0;
      }
      turning ||= Math.abs(spin[i]) > 0.004 || (!held && orb[i] != 0);
    }
  const zd = zt - zoomed;
  zoomed = Math.abs(zd) < 0.002 ? zt : zoomed + zd * (1 - Math.exp(-dt * 9));
  if (pw < 1) {
    pw = Math.min(1, pw + dt / (calm ? 0.01 : 0.85));
    if (pw >= 1) {
      p1 = p2;
      hard = true;
    }
  }
  if (want && m >= 1) {
    [a, b] = [b, a];
    if (FO.form(want.n).strands) strands();
    load(b, want.n);
    dur = want.d;
    loose = want.l;
    m = 0;
    want = null;
  }
  if (m < 1) m = calm ? 1 : Math.min(1, m + dt / (want ? dur * 0.4 : dur));
  if (grow < 1) grow = calm ? 1 : Math.min(1, grow + dt / 1.1);
  const fly = m < 1 || pw < 1 || away > 0 || !!drag || turning || zoomed != zt || grow < 1,
    ht = p1 === p2 ? 0 : clamp(pw * pw * (3 - 2 * pw));
  shx = (st.x / W) * 2 - 1;
  shy = 1 - (st.y / H) * 2;
  if (fly) pace(raw, ms);
  if (pw < 1 || wornAt != pw) {
    wornAt = pw;
    for (const q of worn) {
      const r = q.getBoundingClientRect(),
        far = Math.hypot(r.left + r.width / 2 - st.x, r.top + r.height / 2 - st.y) / H;
      zone(q, !ht ? p1 : clamp(ht * (1 + 1.2 * 0.42) - far * 0.42) > 0.5 ? p2 : p1);
    }
  }
  if (fly || hard || Math.abs(L.t - painted) * FO.form(b.n).rate() > 0.3) {
    hard = false;
    paintStill(ht);
    display(ht);
  } else if ((hasCars(b.n) || L.names.length) && (L.on || L.stir)) display(ht);
  L.stir = false;
  return fly || !!want || hard;
}

/* ---------- what the page asks for */
/** Another picture. again: also if it is this one already, for new numbers in it. */
export function to(n: FO.Name, o: { again?: boolean; d?: number } = {}) {
  if (!ok) return;
  if (n == b.n && b.g == now && !want) {
    if (o.again) redo();
    return;
  }
  want = { n, d: o.d || 1.05, l: 1 };
  held = false;
  zt = 1;
}
/** The same picture with new numbers: everything slides straight to its place. */
export function redo(d = 0.5) {
  if (ok && !want) want = { n: b.n, d, l: 0 };
}
/** Other colours, which run over the page from the middle of the stage; now: at once. */
export function paint(t: Paint, at = false) {
  if (!t || t === p2) return;
  rule(t);
  p1 = at || calm || !ok || !p2 ? t : p2;
  p2 = t;
  FO.setPal(t);
  pw = p1 === t ? 1 : 0;
  wornAt = -1;
  if (!ok) {
    for (const e of worn) zone(e, t);
    return;
  }
  tint();
  names();
  hard = true;
}
/** The picture that is on the page, painted in other colours, for the wall of all backgrounds. Every one is drawn, handed to f and
    painted over again within this one step, so none of them is ever seen here. */
export function snap(list: Paint[], f: (picture: HTMLCanvasElement, i: number) => void) {
  if (!ok || lost || m < 1 || want || pw < 1 || b.g != now) return false;
  const mine = p2,
    wear = (t: Paint) => {
      p1 = p2 = t;
      FO.setPal(t);
      load(b, b.n);
      if (FO.form(b.n).strands) {
        strands();
        grow = 1;
      }
      tint();
      names();
      paintStill(0);
      display(0);
    };
  list.forEach((t, i) => {
    wear(t);
    f(cv!, i);
  });
  wear(mine);
  return true;
}
type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;
/** Where on the page the picture belongs. */
export function stage(r: Box, jump = false) {
  go.x = r.left + r.width / 2;
  go.y = r.top + r.height / 2;
  go.w = r.width;
  go.h = r.height;
  if (jump) Object.assign(st, go);
  hard = true;
}
/** Where on the page a point of the picture is, and how far from the eye. */
export function pt(p: number[]) {
  if (!ok || !b.mat[0]) return null;
  const q = b.mat,
    w = [0, 1, 2].map(r => q[r] * p[0] + q[4 + r] * p[1] + q[8 + r] * p[2] + q[12 + r]),
    d = CAM - w[2];
  return [((w[0] / ((FOV * W) / H) / d + shx) * 0.5 + 0.5) * W, (0.5 - (w[1] / FOV / d + shy) * 0.5) * H, d];
}
/** The words that a turned picture must not run into: the headline, and others that lie on the stage. */
export function keep(r: Box, l: DOMRect[]) {
  words = [[r.left - 30, r.top, 1e5, r.top + r.height], ...l.map(r => [r.left, r.top, r.right, r.bottom])];
}
/** The lap of this driver is on the road. */
export function line(d: Driver) {
  lap = laptel(d);
  if (!ok || !now.road) return;
  up(now.way, CN, 2, SHAPES.line(lap));
  hard = true;
}
export const dirty = () => {
  hard = true;
};
/** The letters have arrived. */
export function fonts() {
  if (!ok) return;
  names();
  hard = true;
}
export function grab(x: number, y: number) {
  drag = [x, y];
  held = true;
  spin = [0, 0];
}
export function pull(x: number, y: number) {
  if (!drag) return;
  const dx = (x - drag[0]) * 0.006,
    dy = (y - drag[1]) * 0.005;
  orb = [orb[0] + dx, clamp(orb[1] + dy, -0.7, 0.9)];
  spin = [dx * 40, dy * 20];
  drag = [x, y];
}
export function drop() {
  drag = null;
  if (ok && FO.form(b.n).flat) reset();
}
export function reset() {
  held = false;
  zt = 1;
  spin = [0, 0];
}
export function zoom(f: number) {
  if (!ok) return;
  held = !FO.form(b.n).flat;
  zt = clamp(zt * f, 0.6, 2.6);
}
export const cur = () => (!ok ? "" : m >= 0.5 ? b.n : a.n);
export const next = () => (!ok ? "" : want ? want.n : b.n);
export const busy = () => ok && (m < 1 || !!want);
export const turned = () => orb[0] != 0 || orb[1] != 0 || zoomed != 1;
export const stats = () => ({ W, H, DPR, Q, m, cur: cur(), want: !!want });

/** Another session is on screen, or the same one has grown. Must run after forms.fresh and in the new session's colours; the page
    then says whose lap is on the road, and which picture. */
export function fresh(again: boolean) {
  if (!ok) return;
  if (again) {
    when(now);
    forgetPieces(now);
  } else {
    const none = !now.road;
    lap = null;
    now = show();
    if (none) for (const s of [a, b]) load(s, "blank"); // the first one rises from below
  }
  names();
  hard = true;
}

/** Everything on the card, from nothing: at the start, and again after a computer slept and lost it. */
function build(n: FO.Name) {
  P = programs();
  vao = gl.createVertexArray()!;
  none = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  still = gl.createFramebuffer()!;
  flatten = gl.createFramebuffer()!;
  parts = [];
  kept = strand = tagT.t = carT.t = null;
  tagT.id = carT.id = "";
  IX = [];
  seeds = buf(Float32Array.from({ length: DOTS * 2 }, (_, i) => (i & 1 ? (i >> 1) / DOTS : Math.random())));
  const f = F32(CARDOTS * MAX * 4);
  for (let k = 0; k < MAX; k++)
    for (let i = 0; i < CARDOTS; i++) f.set([CAR[i * 3], CAR[i * 3 + 1], CAR[i * 3 + 2], k], (k * CARDOTS + i) * 4);
  fleet = buf(f);
  size();
  now = show();
  a = side();
  b = side();
  if (FO.form(n).strands) strands();
  for (const s of [a, b]) load(s, n);
  grow = m = 1;
  want = null;
}
/** The first colours have to be on. */
export function start() {
  if (!ok) return;
  build("blank");
  tint();
  names();
}
if (ok) {
  let wait = 0;
  cv!.addEventListener("webglcontextlost", e => {
    e.preventDefault();
    lost = true;
    wait = window.setTimeout(() => {
      // it did not come back: figures from now on
      ok = false;
      root.classList.add("nogl");
      pw = 1;
      p1 = p2;
      for (const e of worn) zone(e, p2);
      tell.card();
    }, 2500);
  });
  cv!.addEventListener("webglcontextrestored", () => {
    clearTimeout(wait);
    const n = want?.n ?? b.n,
      away = !ok;
    lost = false;
    ok = true;
    build(n);
    root.classList.remove("nogl");
    if (away) tell.card();
    tell.size(); // and paint it
  });
}
let sized = 0;
addEventListener("resize", () => {
  clearTimeout(sized);
  sized = window.setTimeout(() => {
    if (ok && !lost) size();
    tell.size();
  }, 90);
});
