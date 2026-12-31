/* One lap at night: the engine behind the Racecraft site. One WebGL2 canvas, no libraries.
   Black and red, like the app: a dark road with a racing stripe that runs from a red sun to your feet, and dots that carry all the light.
   The same dots are the car, every pixel of the app's screens, the ticket and the board.
   Ideas credited: a road of cards from MotionSites "Redline Works"; dots that swell into a picture from React Bits HalftoneReveal. */
{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,ease=x=>x<.5?4*x*x*x:1-(-2*x+2)**3/2,sm=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
const R=document.documentElement,calm=matchMedia('(prefers-reduced-motion: reduce)').matches,phone=()=>innerWidth<820,hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);

/* ---------- the paint: black, white and red, the same for the whole lap, so it is written straight into the shaders (Cg, Ce ...). The words have theirs in the page's CSS */
const C={g:'#050507',e:'#121216',l:'#2a2a32',n:'#e10600',w:'#f2f3f5',k:'#f6f7f9',h:'#000000', // sky, road, light at the horizon, sun and stripe, lines of the road, lines beside the stripe, shadow
 a:'#26262d',b:'#08080a',r:'#aab0bd',p:'#17171b',i:'#b4bbc8',f:'#9ea4b0',q:'#565d6b', // a body in the light and in the shade, the pale rim that cuts it out of the night, its paper, ink, frame of a screen, the sea of loose dots
 x:'#98a1b1',y:'#ffffff',z:'#ff2a1c'},V={}; // from slow to fast: steel, white, red. The red is also the signal
for(const c in C)V[c]=hex(C[c]);const INK=Object.keys(C).map(c=>`const vec3 C${c}=vec3(${V[c].map(v=>v.toFixed(6))});`).join('');

/* ---------- the stops: the car, ten screens of the app, then dust, ticket, dust and, if the page has one, the board */
const F=['replay','timing','pedals','review','strategy','tyres','prediction','crews','mates','quali'];
const ST=[{s:'car'},...F.map((n,i)=>({s:'screen',i})),{s:'dust'},{s:'plane'},{s:'dust'},{s:$('#b')?'tiles':'dust'}],LAST=F.length+1;ST[-1]={s:'dust'};

// no multisampling: it cost half of every frame. Dots, cards and road work out their own smooth edges, and the bodies get theirs apart (see target)
const cv=$('#gl'),gl=cv.getContext('webgl2',{antialias:false,depth:false,alpha:false,powerPreference:'high-performance'});
if(!gl)PLAIN();
else{gl.clearColor(...V.g,1);gl.clear(gl.COLOR_BUFFER_BIT);
/* ---------- small matrix kit, column major */
const M4=(yaw,pitch,s,x,y,z)=>{const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch);return new Float32Array([a*s,b*d*s,-b*c*s,0,0,c*s,d*s,0,b*s,-a*d*s,a*c*s,0,x,y,z,1])};
const CAM=9,FOV=.3057,FLOOR=1.75;let W=1,H=1,DPR=1,shx=0,shy=0,U=1; // U: world units per CSS pixel at the plane z=0

// the car is what everybody waits for: a helper starts on it before the drawing programs take the processor
const N=phone()?15000:32400,YAW=5.62,CAR=['car',N,[YAW,0,true,FLOOR]];let[pk,maker]=window.HELP||[];maker?.postMessage(CAR);

/* ---------- shaders */
// the wheels of the car turn. v says which wheel: 1 and 2 at the front, 3 and 4 at the back
const WHEEL=`uniform float uW;void turn(inout vec3 p,inout vec3 n,float v){if(v<.5)return;vec2 c=v<2.5?vec2(1.62,.345):vec2(-1.75,.355);float a=cos(uW),s=sin(uW);mat2 r=mat2(a,-s,s,a);p.xy=r*(p.xy-c)+c;n.xy=r*n.xy;}`;
const PROJ=`uniform vec4 uP;vec4 proj(vec3 w){float d=${CAM.toFixed(1)}-w.z;return vec4(w.x*uP.x+uP.z*d,w.y*uP.y+uP.w*d,d*1.0067-.4013,d);}`;
const RAMP=`${INK}vec3 ramp(float v){return v<.5?mix(Cx,Cy,smoothstep(0.,.5,v)):mix(Cy,Cz,smoothstep(.5,.82,v));}`;
const CLEAR=`uniform vec4 uBx;float clr(vec4 q){vec2 p=q.xy/q.w,d=max(uBx.xy-p,p-uBx.zw);return smoothstep(0.,.14,max(d.x,d.y));}`;
// is there a body in front of this dot? It asks the depth of the body where the dot's middle is, and answers softly: a dot is always a whole disc, and it never flickers at an edge
const SEE=`uniform vec2 uR;uniform highp sampler2D uDep;uniform vec4 uCl;uniform float uSee;float hid(vec4 q,float e){vec2 t=(q.xy/q.w*.5+.5)*uR;if(uSee<=0.||any(lessThan(t,uCl.xy))||any(greaterThanEqual(t,uCl.zw)))return 0.;float z=texelFetch(uDep,ivec2(t),0).r;return z>=1.?0.:uSee*smoothstep(e,e*2.2+.03,q.w-.4013/(2.0067-2.*z));}`;
const HEAD='#version 300 es\nprecision highp float;precision highp int;\n',ALL=`void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`;
// the programs are all handed over first and looked at when they are first used, so the graphics driver builds them side by side; the first frame waits for them without holding up the page
const SIDE=gl.getExtension('KHR_parallel_shader_compile'),news=[],prog=(v,f)=>{const p=gl.createProgram(),o=[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]].map(([t,s])=>{const o=gl.createShader(t);gl.shaderSource(o,HEAD+s);gl.compileShader(o);gl.attachShader(p,o);return o});gl.linkProgram(p);news.push(p);return{p,o}};
const use=g=>{const p=g.p;if(!g.u){if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(g.o.map(o=>gl.getShaderInfoLog(o)).join('')||gl.getProgramInfoLog(p)||'no program'); /* the page then shows itself in plain form */g.u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i).name.replace('[0]','');g.u[a]=gl.getUniformLocation(p,a)}}gl.useProgram(p);return g.u};

// the night itself, worked out per pixel: a sky printed in dots, the sun, and the road with its stripe. The floor lies FLOOR below the eye, so a point p under the horizon is at x = FLOOR*p.x/|p.y|
const ground=prog(ALL,
`${INK}uniform vec2 uR,uVp;uniform float uTr,uDpr,uSun,uRoad;uniform vec4 uBx,uBn;uniform float uFt;uniform vec4 uSh;uniform vec2 uSy;out vec4 o;const float F=${FLOOR.toFixed(3)};
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float ink(vec2 px,float cs,float v){const mat2 m=mat2(.927,.375,-.375,.927);vec2 q=fract(m*px/(cs*uDpr))-.5;float r=sqrt(clamp(v,0.,1.))*.76;return v<=0.?0.:smoothstep(r+.08,r-.08,length(q));}
vec3 night(vec2 p,vec2 px){if(px.y<uFt)return px.y>uFt-3.*uDpr?Ck:Ce;float ay=max(abs(p.y),.0006),one=1.3/uR.y;
 vec3 c=mix(p.y>0.?Cg:Ce,Cl,ink(px,10.,1.02-ay*(p.y>0.?2.5:3.4)));
 c=mix(c,Cn,smoothstep(uSun+one,uSun-one,length(p))*step(.0001,uSun)*(p.y>0.?1.:1.-uRoad));if(p.y>0.)return c;
 float x=F*p.x/ay,ax=abs(x),d=F/(.6114*ay),aa=F/ay*one,ad=d/ay*one,near=smoothstep(.006,.05,ay)*uRoad,s=d+uTr*7.;vec2 bn=px/uR*2.-1.,bd=max(uBx.xy-bn,bn-uBx.zw),be=max(uBn.xy-bn,bn-uBn.zw);float line=near*smoothstep(0.,.12,max(bd.x,bd.y))*smoothstep(0.,.10,max(be.x,be.y));
 c=mix(c,Cn,smoothstep(.60+aa,.60-aa,ax)*uRoad);c=mix(c,Ck,smoothstep(.030+aa,.030-aa*.5,abs(ax-.73))*near);
 c=mix(c,Cw,smoothstep(.05+aa,.05-aa*.5,abs(ax-3.4))*line);float da=abs(fract(s/4.)-.5)*4.;c=mix(c,Cw,smoothstep(.06+aa,.06-aa*.5,abs(ax-2.05))*smoothstep(1.1+ad,1.1-ad,da)*line*smoothstep(2.,.6,ad));
 vec2 f=vec2(x,${CAM.toFixed(1)}-d-uSy.y),q=vec2(uSh.z*f.x-uSh.w*f.y,uSh.w*f.x+uSh.z*f.y),b=abs(q)-uSh.xy;float sd=length(max(b,0.))+min(max(b.x,b.y),0.);return mix(c,Ch,ink(px,5.5,smoothstep(.75,-.55,sd)*uSy.x*smoothstep(0.,.07,max(bd.x,bd.y)))*.82);}
void main(){vec2 px=gl_FragCoord.xy;o=vec4(night((px-uVp)/uR.y,px)+(h(px+fract(uTr))-.5)/200.,1.);}`);

// clay body under the dots: it hides the far side, so the model reads as solid
const clay=prog(`${WHEEL}${PROJ}layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aV;uniform mat4 uA;out vec3 n;out vec3 w;out float vv;void main(){vec3 p=aP,m=aN;turn(p,m,aV.y);vv=aV.x;vec4 q=uA*vec4(p,1.);w=q.xyz;n=mat3(uA)*m;gl_Position=proj(q.xyz);}`,
`${RAMP}in vec3 n;in vec3 w;in float vv;uniform vec3 uL;out vec4 o;void main(){vec3 m=normalize(n),e=normalize(vec3(0.,0.,${CAM.toFixed(1)})-w);if(dot(m,e)<0.)m=-m;float l=dot(m,uL)*.5+.5,rim=pow(1.-max(0.,dot(m,e)),3.);
 vec3 c=mix(mix(Cb,Ca,l*l),Cr,rim*.52),q=vv<=1.02?ramp(vv):vv<2.5?Cz:Cp;float a=vv<-.5?0.:vv<2.5?.30:.74;o=vec4(mix(c,q*(.70+.42*l),a),1.);}`);
// ... and laid over the road, dissolving in dots while the shape changes
const over=prog(ALL,`uniform sampler2D uTex;uniform float uDis,uDpr;out vec4 o;void main(){o=texelFetch(uTex,ivec2(gl_FragCoord.xy),0);if(uDis>0.){float c=5.*uDpr,r=uDis*.78;o*=smoothstep(r-.7/c,r+.7/c,length(fract(gl_FragCoord.xy/c)-.5));}}`);

/* the dots. Each is a small card that turns along its own way, so a moving dot is one soft streak and a resting one a clean disc.
   On the way from one shape to the next they fly as a sheet of air: every dot has its column and its row in it, so neighbours stay neighbours */
const dots=prog(`${WHEEL}${PROJ}${SEE}layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aV;layout(location=3)in vec3 bP;layout(location=4)in vec3 bN;layout(location=5)in vec2 bV;layout(location=6)in vec3 aS;
uniform mat4 uA,uB;uniform int uKA,uKB;uniform float uT,uM,uDM,uPx,uFl,uGust,uFree,uDpr,uMid,uGt,uDim;uniform vec2 uOr,uSea;uniform vec4 uRd,uCA,uCB;uniform vec3 uL,uPa;uniform sampler2D uTex;flat out vec4 vC;flat out vec2 vS;out vec2 vQ;
${RAMP}${CLEAR}
vec3 paint(vec2 v){if(v.x<-.5)return Ci;if(v.x<=1.)return ramp(v.x);if(v.x<2.5)return Cz;return v.x>4.5&&v.x<7.5?uPa:Ci;}
vec3 curl(vec3 p){return vec3(sin(p.y*1.7+uT*.6)+cos(p.z*1.3),sin(p.z*1.5-uT*.5)+cos(p.x*1.9),sin(p.x*1.6+uT*.7)+cos(p.y*1.4));}
// loose dots are a slow sea along the road, still in their columns and rows: a dot is large on a crest and small in a trough, like a print
vec4 sea(){float d=mix(4.3,27.,pow(aS.z,1.35)),t=uT*.55,x=(aS.y-.5)*(9.+d*1.05)*clamp(uR.x/uR.y*.5,.34,1.3),z=9.-d,h=sin(x*.55+z*.35+t)+.6*sin(x*.9-z*.6-t*1.3)+.35*sin(z*1.3+t*1.7);return vec4(x,-1.72+.15*h,z,(.30+.70*smoothstep(-1.1,1.5,h))*smoothstep(27.,17.,d));}
vec3 wa,wb;float when(float m){float o=abs(uOr.x),q=clamp(m*(1.+o+uOr.y)-(uOr.x<0.?1.-aS.y:aS.y)*o-aS.x*uOr.y,0.,1.); /* the left columns go first, or the right ones if uOr.x is below 0 */return q*q*q*(q*(q*6.-15.)+10.);}
vec3 way(float q){float k=sin(3.14159*q),t=uT*.35+uM*1.9,x=aS.y*6.2832;vec3 s=vec3((aS.y-.5)*7.6,uMid+(.5-aS.z)*(1.7+.8*sin(x*.8+t*1.3))+.58*sin(x+t*1.7)+.2*sin(x*2.3-t*2.1+aS.z*3.),-1.2+1.5*sin(x*.9+aS.z*2.6+t)+(aS.x-.5)*.14);
 vec3 p=mix(wa,wb,q);p+=(s-.5*(wa+wb))*k*k*uFl+curl(p*.9)*k*.14*uFl;return p+curl(p*.6)*uGust*vec3(.5,.35,1.2)*(.4+aS.x);}
void main(){gl_Position=vec4(9.,9.,9.,1.);vC=vec4(0.);vS=vec2(0.);vQ=vec2(0.);vec3 a=aP,n=aN,b=bP,m=bN;vec2 va=aV,vb=bV;if(uKA>0)turn(a,n,va.y);if(uKB>0)turn(b,m,vb.y);
 vec4 o=vec4(0.);if(uSea.x+uSea.y>.5)o=sea();wa=uSea.x>.5?o.xyz:(uA*vec4(a,1.)).xyz;wb=uSea.y>.5?o.xyz:(uB*vec4(b,1.)).xyz;n=normalize(mat3(uA)*n);m=normalize(mat3(uB)*m);
 float q=when(uM),k=sin(3.14159*q);vec3 p=way(q);vec4 c=proj(p),d=proj(way(when(uM-uDM)));if(c.w<.4||d.w<.4)return;
 vec3 eye=normalize(vec3(0.,0.,${CAM.toFixed(1)})-p);float la=dot(n,uL)*.5+.5,lb=dot(m,uL)*.5+.5,ea=dot(n,eye),eb=dot(m,eye),ia=smoothstep(-.03,.14,ea),ib=smoothstep(-.03,.14,eb);
 float fa=mix(.40,1.,smoothstep(.10,1.,la))*ia,fb=mix(.40,1.,smoothstep(.10,1.,lb))*ib;
 if(va.x>1.5)fa=max(fa,.8*ia);if(vb.x>1.5)fb=max(fb,.8*ib);if(va.x>3.5&&va.x<5.5)fa=1.;if(vb.x>3.5&&vb.x<5.5)fb=1.;
 if(uSea.x>.5)fa=o.w;if(uSea.y>.5)fb=o.w;
 float s=mix(uRd.x*fa,uRd.y*fb,q);s=mix(s,mix(uRd.x,uRd.y,q)*.56,k*.85);s*=mix(uRd.z,uRd.w,q)*mix(1.,mix(.18,1.,clr(c)),max(k,step(.5,uFree)));
 float co=clamp(mix(ea,eb,q),.12,1.);s*=1.-hid(c,.012+.008*sqrt(1.-co*co)/co)*(1.-k);float gt=(p.x*.86+p.y*.5-uGt)*1.7;gt=abs((q<.5?va.x:vb.x)-4.)<.5?0.:exp(-gt*gt)*(1.-k);float r=s*(1.+.22*gt)*uPx/c.w;if(r<.12)return; // gt: a glint that runs over a resting model, and faintly over the sea, where words stand in front of it
 vec2 u=(c.xy/c.w*.5+.5)*uR,t=u-(d.xy/d.w*.5+.5)*uR;float L=length(t);if(L>30.*uDpr){t*=30.*uDpr/L;L=30.*uDpr;}
 float al=min(1.,r*r/.72);r=max(r,.85);al*=mix(1.,2.*r/(2.*r+L),.75);vec2 e=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.,x=L>.01?t/L:vec2(1.,0.);vQ=e*vec2(r+L*.5+1.,r+1.);
 gl_Position=vec4((u-t*.5+x*vQ.x+vec2(-x.y,x.x)*vQ.y)/uR*2.-1.,0.,1.);
 vec3 ca=va.x>3.5&&va.x<4.5?textureLod(uTex,uCA.xy+(vec2(aP.x,-aP.y)+.5)*uCA.zw,uCA.z>.5?2.:0.).rgb:uSea.x>.5?Cq:paint(va),cb=vb.x>3.5&&vb.x<4.5?textureLod(uTex,uCB.xy+(vec2(bP.x,-bP.y)+.5)*uCB.zw,uCB.z>.5?2.:0.).rgb:uSea.y>.5?Cq:paint(vb);
 // light and shade are in the dots themselves
 if(uSea.x<.5&&(va.x<3.5||va.x>4.5))ca*=mix(.24,1.12,smoothstep(.18,.90,la));if(uSea.y<.5&&(vb.x<3.5||vb.x>4.5))cb*=mix(.24,1.12,smoothstep(.18,.90,lb));
 ca=mix(ca,cb,smoothstep(.35,.65,q));
 // the app is dark, so its dots light up while they fly. From screen to screen only some do, the other dark ones fade: what rushes past are the lines, words and colours of the screen
 float dk=smoothstep(.42,.06,dot(ca,vec3(.3,.59,.11))),on=step(uDim,aS.x);ca=mix(ca,mix(Cx,Cy,aS.x),k*.9*dk*on);al*=1.-(1.-on)*dk*smoothstep(.02,.30,q);
 vC=vec4(mix(ca,vec3(1.),gt*(uSea.x+uSea.y>.5?.12:.6)),al);vS=vec2(r,L*.5);}`,
`flat in vec4 vC;flat in vec2 vS;in vec2 vQ;out vec4 o;void main(){o=vec4(vC.rgb,vC.a*clamp(vS.x+.5-length(vec2(max(abs(vQ.x)-vS.y,0.),vQ.y)),0.,1.));}`);

// the air: over the car it follows the body, elsewhere it runs down the tunnel
const air=prog(`${PROJ}${SEE}layout(location=0)in vec4 aL;layout(location=1)in float aK;uniform mat4 uA;uniform float uT,uH,uTr,uPx,uAmt,uGust;out vec4 vC;
${INK}${CLEAR}
float body(float x){return .17*exp(-pow((x-2.45)/.5,2.))+.56*exp(-pow((x-.15)/1.25,2.))+.44*exp(-pow((x+1.55)/.95,2.));}
void main(){float s=fract(aL.z+uT*.13*(.75+.5*aL.w)-aK*.0042),x=mix(4.6,-5.6,s),R=body(x),r=sqrt(aL.x*aL.x+R*R),t=mix(-.12,1.12,aL.y)*3.14159;float wk=smoothstep(-2.,-5.,x);
 vec3 c=vec3(x,.40+r*sin(t)*.92,r*cos(t)*1.22);c.yz+=wk*.20*vec2(sin(x*3.1+aL.z*40.+uT*5.),cos(x*2.7+aL.w*30.+uT*4.))*(.3+aL.x);c.y=max(c.y,.03);
 float z=mix(7.5,-26.,fract(aL.z+uT*.045+uTr*.06*(1.+uGust)-aK*.0035*(1.+uGust*2.))),q=aL.y*6.28318+z*.03,rr=2.5+aL.x*2.6;vec3 d=vec3(cos(q)*rr*1.35,sin(q)*rr*.82,z);
 vec3 w=mix(d,(uA*vec4(c,1.)).xyz,uH);gl_Position=proj(w);float tail=1.-aK/22.,sp=clamp(R/r*1.15-.12,0.,1.);float ends=smoothstep(0.,.16,s)*smoothstep(1.,.86,s);
 float sz=mix(.011,.0105+.006*sp,uH)*tail*mix(1.,ends,uH)*uAmt;float px=2.*sz*uPx/gl_Position.w*clr(gl_Position)*(1.-hid(gl_Position,.03));vC=vec4(mix(Cx,Cz,sp*uH),min(1.,px*px/2.2));if(px<.3||gl_Position.w<.6)gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=max(px,1.5)+1.;}`,
`in vec4 vC;out vec4 o;void main(){float s=1./fwidth(gl_PointCoord.x);o=vec4(vC.rgb,vC.a*clamp(s*(.5-length(gl_PointCoord-.5)),0.,1.));}`);

// a screen: a bent card whose picture grows out of its own dots
const card=prog(`${PROJ}layout(location=0)in vec2 aU;uniform mat4 uA;uniform float uBend;out vec2 u;out vec3 n;void main(){u=aU;vec2 p=aU-.5;float a=p.x*uBend;vec3 q=vec3(uBend<.001?p.x:sin(a)/uBend,p.y,uBend<.001?0.:(1.-cos(a))/uBend);n=mat3(uA)*vec3(-sin(a),0.,cos(a));gl_Position=proj((uA*vec4(q,1.)).xyz);}`,
`${INK}in vec2 u;in vec3 n;uniform sampler2D uTex;uniform vec4 uC;uniform vec2 uG;uniform float uV,uFog,uGl,uUp;out vec4 o;void main(){vec2 p=(u-.5)*vec2(1.5824,1.),h=vec2(.7912,.5)-.028;float d=length(max(abs(p)-h,0.))-.028;float w=fwidth(d);if(d>w)discard;float a=1.;
 if(uV<1.){vec2 g=u*uG;float r=uV*.78,e=.7*fwidth(g.x);a=smoothstep(r+e,r-e,length(fract(g)-.5));}vec2 t=vec2(u.x,1.-u.y);vec3 c=texture(uTex,uC.xy+t*uC.zw,-.55).rgb;c=mix(c,sqrt(c),uUp);c=mix(c,Cf,smoothstep(-.0095-w,-.0095+w*.5,d));float g=u.x*.85+u.y*.4-uGl;c+=.10*exp(-60.*g*g);c+=.05*pow(1.-abs(normalize(n).z),2.);o=vec4(mix(c,mix(Cg,Cl,.35),uFog),a*(1.-smoothstep(-w,w,d)));}`);

/* ---------- buffers */
const COLS=Math.floor(Math.sqrt(N*1.5824)),ROWS=Math.floor(N/COLS),buf=d=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);return b},vao=gl.createVertexArray(),vaoD=gl.createVertexArray();
const seeds=new Float32Array(N*3);for(let i=0;i<N;i++)seeds.set([Math.random(),i/N,(i%ROWS)/ROWS],i*3); // a chance, the column, the row
buf(seeds);gl.bindVertexArray(vaoD);for(let i=0;i<7;i++){gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,1)}gl.vertexAttribPointer(6,3,gl.FLOAT,false,0,0);gl.bindVertexArray(vao);
const LN=phone()?150:300,TR=22,ab=new Float32Array(LN*TR*5);{let o=0;for(let i=0;i<LN;i++){const l=[.03+Math.random()**1.5*1.25,Math.random(),Math.random(),Math.random()];for(let k=0;k<TR;k++){ab.set(l,o);ab[o+4]=k;o+=5}}}const aBuf=buf(ab);
const cg=[];for(let i=0;i<40;i++){const a=i/40,b=(i+1)/40;cg.push(a,0,b,0,b,1,a,0,b,1,a,1)}const cBuf=buf(new Float32Array(cg)),SH={};
// anything big goes to the graphics card in slices, two with every frame, so that loading is never felt
const SL=1<<18,jobs=[];
function*sendBuf(d,ok){const b=gl.createBuffer(),q=new Uint8Array(d.buffer,d.byteOffset,d.byteLength);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,q.length,gl.STATIC_DRAW);for(let o=0;o<q.length;o+=SL){gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferSubData(gl.ARRAY_BUFFER,o,q,o,Math.min(SL,q.length-o));yield}ok(b)}
function*sendPic(f,w,h,q){if(f.gone||w!=PW)return;f.t=POOL.pop()||room();const n=Math.ceil(SL/w/4);for(let y=0;y<h;y+=n){if(f.gone)return; /* passed already, and its texture may belong to another picture by now */gl.bindTexture(gl.TEXTURE_2D,f.t);gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,w,Math.min(n,h-y),gl.RGBA,gl.UNSIGNED_BYTE,q,y*w*4);yield}if(f.gone)return;gl.bindTexture(gl.TEXTURE_2D,f.t);gl.generateMipmap(gl.TEXTURE_2D);f.ok=true}
const born=[];
// ticket and board are printed like a screen, column by column: paper, map and stub, or two header rows and the tiles
const tile=(v,n,g)=>(Math.floor(v*n)+g+(v*n%1)*(1-2*g))/n,PRINT={plane:(x,y)=>{const a=phone()?y-.02:x;return[x-.5,.5-y,a<.455?7:a<.76?0:2]},tiles:(x,y)=>[tile(x,phone()?16:22,.09)-.5,.5-tile(y,9,.07),y<2/9?2:5]};
const keep=(n,s)=>{if(PRINT[n])for(let i=0;i<COLS*ROWS;i++){const[x,y,v]=PRINT[n]((Math.floor(i/ROWS)+.5)/COLS,(i%ROWS+.5)/ROWS);s.dots[i*8]=x;s.dots[i*8+1]=y;s.dots[i*8+6]=v}if(!s.mesh)for(let i=COLS*ROWS;i<N;i++)s.dots.copyWithin(i*8,(i-ROWS)*8,(i-ROWS)*8+8);
 const o={n:s.mesh?s.mesh.length/8:0,r:s.r||.012,b:s.b},done=()=>{o.t=tm;SH[n]=o;for(const f of born.splice(0))f(n)};jobs.push(sendBuf(s.dots,b=>{o.d=b;if(!s.mesh)done()}));if(s.mesh)jobs.push(sendBuf(s.mesh,b=>{o.m=b;done()}))};
const make=n=>{if(!SH[n])keep(n,SHAPES.make(n,N,CAR[2]))},shape=n=>SH[n]||SH.dust;
/* ---------- pictures: one small sheet at once, full size only for the screens near you */
const tex=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([16,16,18,255]));return t},aniso=gl.getExtension('EXT_texture_filter_anisotropic');
const fine=()=>{gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,8)};
const load=(t,src,cb)=>{const im=new Image();im.decoding='async';im.onload=()=>{(im.decode?im.decode():Promise.resolve()).then(()=>{if(!gl.isTexture(t))return 0;gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);fine();return 1}).catch(()=>0).then(k=>cb?.(k))};im.onerror=()=>cb?.(0);im.src=src};
// a worker unpacks each picture at the size it is shown; without it the page does so itself. Four textures go round, made while the start lights are on: a new one in the middle of the lap held everything up for 30 ms
let PW=0,PH=0;const POOL=[],room=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(PW))+1,gl.RGBA8,PW,PH);fine();return t};
const atlas=tex(),cell=i=>[(i%4)/4,Math.floor(i/4)/3,.25,1/3],FULL={},full=i=>{if(i<0||i>=F.length||FULL[i])return FULL[i];const src=`img/r-${F[i]}.webp`,f=FULL[i]={ok:false,slow:()=>{f.own=true;load(f.t=tex(),src,k=>f.ok=!!k&&!f.gone)}};pk?pk.postMessage({src,i,w:PW,h:PH}):f.slow();return f},
 drop=k=>{const f=FULL[k];f.gone=true;if(f.t)f.own?gl.deleteTexture(f.t):POOL.push(f.t);delete FULL[k]},
 // a larger window needs larger pictures: throw the small ones away and ask again
 fitPics=()=>{const w=Math.min(1800,Math.ceil(PIC.w/U*DPR*1.3/64)*64);if(w<=PW||lost)return;for(const k in FULL)drop(k);for(const t of POOL.splice(0))gl.deleteTexture(t);PW=w;PH=Math.round(w*1138/1800);for(let i=0;i<4;i++)POOL.push(room());ui.n=null},
 got=q=>{const f=FULL[q.i];if(!f||f.busy)return;f.busy=true;q.px?jobs.push(sendPic(f,q.w,q.h,new Uint8Array(q.px))):f.slow()};

/* ---------- size */
const size=()=>{const w=innerWidth,h=cv.clientHeight||innerHeight;if(w==W&&Math.abs(h-H)<110&&cv.width>1)return;W=w;H=h;DPR=Math.min(phone()?2:1.75,devicePixelRatio||1)*Q;cv.width=W*DPR;cv.height=H*DPR;gl.viewport(0,0,cv.width,cv.height);target();shy=phone()?.26:.20;R.style.setProperty('--hz',(.5-shy/2)*H+'px');U=2*CAM*FOV/H;lay();words();fitPics()};
// where a body is drawn: two samples a pixel for its edges (four look the same under the dots and cost a millisecond), then one plain picture of it, colour and depth
let FB=null;const target=()=>{if(FB){for(const k of['ms','one'])gl.deleteFramebuffer(FB[k]);for(const k of['c','d'])gl.deleteRenderbuffer(FB[k]);for(const k of['col','dep'])gl.deleteTexture(FB[k])}const w=cv.width,h=cv.height,n=Math.min(2,gl.getParameter(gl.MAX_SAMPLES));
 const rb=f=>{const r=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,r);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,f,w,h);return r},tx=f=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,f,w,h);for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);return t};
 FB={ms:gl.createFramebuffer(),one:gl.createFramebuffer(),c:rb(gl.RGBA8),d:rb(gl.DEPTH_COMPONENT24),col:tx(gl.RGBA8),dep:tx(gl.DEPTH_COMPONENT24)};
 gl.bindFramebuffer(gl.FRAMEBUFFER,FB.ms);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,FB.c);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,FB.d);
 gl.bindFramebuffer(gl.FRAMEBUFFER,FB.one);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,FB.col,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,FB.dep,0);gl.bindFramebuffer(gl.FRAMEBUFFER,null)};
// the stage is what the gate and the words leave free, and the picture fills it
let PIC={w:5,y:0,z:1},CARS=1,CZ=0,NB=[9,9,9,9];const words=()=>{window.SIGNS?.();const p=phone(),row=$$('.row'),[g1,g2]=$$('.gate');g1.style.height='';g1.style.height=Math.min(g1.offsetHeight,row[0].offsetTop-30-g1.offsetTop)+'px'; // its feet stand above the first words
 const under=g=>g.offsetTop+g.querySelector('.sign').offsetHeight+(p?14:24),t1=under(g1),top=under(g2)+(p?0:12),at=y=>(H/2-y)*U-shy*CAM*FOV,road=z=>((1-shy)/2+FLOOR/(2*FOV*(CAM-z)))*H;
 // the words stand under the picture, or beside it where that leaves it more room: it may then be as tall as the window allows
 const col=v=>{for(const e of row.slice(1))e.style.maxWidth=v};col('');let low=Math.min(...row.slice(1).map(e=>e.offsetTop))-(p?26:16),most=W*(p?1:.65);const side=Math.min(most,(H*.962-top)*1.5824,W*.928-496);if(!p&&side>(low-top)*1.5824){low=H*.962;most=side;col((W-side)/2-W*.036-28+'px')}
 NB=p?NB:[(nav.offsetLeft-70)/W*2-1,1-(nav.offsetTop+nav.offsetHeight)/H*2,1,1-nav.offsetTop/H*2];BX=row.map(e=>[e.offsetLeft/W*2-1,1-(e.offsetTop+e.offsetHeight)/H*2,(e.offsetLeft+e.offsetWidth)/W*2-1,1-e.offsetTop/H*2]);
 const w=Math.min((low-top)*1.5824,most,g2.offsetWidth-(p?22:70)),y=mix(top+w/3.16,low-w/3.16,p?.4:.5);PIC={w:w*U,y:at(y),z:p?1:CAM-FLOOR/(2*FOV*((y+w/3.16)/H-(1-shy)/2))}; // z: where its lower edge meets the road, for the shadow
 // the car rolls back until its wheels stand above the first words
 CZ=Math.min(0,CAM-FLOOR/(FOV*Math.max(.2,((row[0].offsetTop-(p?34:26))/H*2-1+shy)))-(p?.9:0));const k=(CAM-CZ)/CAM;CARS=p?W*U*k/4.8:Math.min(1.12,W*U*k/8.3,(road(CZ)-t1)*U*k/1.9)};
// more than half the frames of a second and a half were late: draw at three quarters of the size. If that did not help, the display itself is slow, so go back and stop trying
let Q=1,qt=0,qn=0,ql=0,qs=0,lock=0;const pace=(raw,n)=>{if(!out||lock)return;if(!qt||raw>.25){qt=n+(qt?0:2500);qn=ql=0;return}qn++;ql+=raw>.0235;if(n-qt<1500)return;const late=ql/qn>.5,avg=(n-qt)/qn;if(qs&&late&&avg>qs*.9){Q/=.75;lock=1;W=0;size()}else if(late&&DPR>.8){qs=avg;Q*=.75;W=0;size()}else qs=0;qt=n;qn=ql=0};
let STEP=600,runH=0;const lay=()=>{STEP=H*(phone()?.52:.56);runH=STEP*LAST;$('#lap').style.height=runH+H*(phone()?.5:.35)+'px'};

/* ---------- where we are on the lap */
let cur=-1,sv=0,out=false,vel=0,zl=-1,zv=0,lt=0,tm=0,trav=0,gust=0,mx=0,my=0,tx=0,ty=0,drag=0,dyaw=0,vy=0;
const box=e=>e.getBoundingClientRect(),tk=$('#tt'),bd=$('#b'),hold=f=>{f=clamp((f-.10)/.82);return f*f*f*(f*(f*6-15)+10)};
// a stop holds you for a moment, then lets go. Whoever stops scrolling between two stops is taken to the next one in the direction they were going
let ys=0,yt=0,yd=0;function goal(){if(!out)return-1;const y=scrollY,now=performance.now();if(y!=ys){yd=Math.sign(y-ys);ys=y;yt=now}if(y<runH){const r=y/STEP,i=Math.floor(r);const g=i+hold(r-i);return now-yt>190?Math.round(g+.3*yd):g}const a=box($('#ticket')),b=$('#talk');const tin=clamp((H*.92-a.top)/(H*.62)),tout=clamp((H*.92-a.bottom)/(H*.42)),bin=b?clamp((H*.9-box(b).top)/(H*.52)):0;return LAST+ease(tin)+ease(tout)+ease(bin)}
const gate=()=>[tx*.09+(calm?0:Math.sin(tm*.5)*.010),-ty*.05,PIC.w,0,PIC.y,0],soft=x=>{x=clamp(x);return x*x*x*(x*(x*6-15)+10)};
const mat=k=>{const s=ST[k].s;if(s=='screen')return wide(M4(...gate()));if(s=='dust')return M4(0,0,1,0,0,0);if(s=='car')return M4(YAW-(phone()?.47:0)+tx*.10+dyaw,0,CARS,0,-FLOOR,CZ);
 const r=box(s=='plane'?tk:bd),x=(r.left+r.width/2-W/2)*U-shx*CAM*FOV*W/H,y=(H/2-r.top-r.height/2)*U-shy*CAM*FOV,m=M4(0,0,1,x,y,0);m[0]=r.width*U;m[5]=r.height*U;m[10]=1;return m};
// the shadow on the road: half length, half width, turn; strength, and how far in front it falls
const age=o=>calm?1:sm(0,.6,tm-o.t),shade=(k,m)=>{const s=ST[k].s;return s=='screen'?[PIC.w*.044*(CAM-PIC.z),.05,1,0,.55,PIC.z]:s=='car'?[2.55*CARS,.82*CARS,m[0]/CARS,-m[2]/CARS,SH.car?age(SH.car):0,CZ]:[1,1,1,0,0,0]},sunAt=k=>({car:phone()?.20:.27,screen:phone()?.17:.33,plane:.30})[ST[k].s]??0;
const kind=k=>+(ST[k].s=='car');
// screen dots and cards share proportions, so squash the unit square to the picture's shape
const wide=m=>{for(const i of[4,5,6])m[i]/=1.5824;return m};
const attr=(b,o)=>{gl.bindBuffer(gl.ARRAY_BUFFER,b);for(const[l,n,f]of[[o,3,0],[o+1,3,12],[o+2,2,24]]){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,32,f)}};
// where the car is on the picture, in pixels
const reach=(o,m,X,Y)=>{const r=[1e9,1e9,-1e9,-1e9];for(let q=0;q<8;q++){const p=[0,1,2].map(a=>o.b[q>>a&1?3+a:a]),w=[0,1,2].map(j=>m[j]*p[0]+m[4+j]*p[1]+m[8+j]*p[2]+m[12+j]),d=CAM-w[2];if(d<.5)return[0,0,cv.width,cv.height];const x=((w[0]*X/d+shx)*.5+.5)*cv.width,y=((w[1]*Y/d+shy)*.5+.5)*cv.height;r[0]=Math.min(r[0],x);r[1]=Math.min(r[1],y);r[2]=Math.max(r[2],x);r[3]=Math.max(r[3],y)}
 return r.map((v,j)=>clamp(Math.round(v)+(j<2?-3:3),0,j%2?cv.height:cv.width))};
const hero=()=>clamp(1-Math.max(0,cur)*1.6);let fix=null;
let BX=[],BS=[9,9,9,9],FT=0,lost=false;const box4=z=>z>LAST-.4?[9,9,9,9]:BX[Math.max(0,Math.round(z))]||[9,9,9,9];

function frame(n){if(lost||R.classList.contains('nogl'))return;if(news.length){if(SIDE&&!news.every(p=>gl.getProgramParameter(p,SIDE.COMPLETION_STATUS_KHR))){gl.clearColor(...V.g,1);gl.clear(gl.COLOR_BUFFER_BIT);requestAnimationFrame(frame);return}news.length=0}const dt=lt?clamp((n-lt)/1000,.001,.05):.016; /* never 0: some browsers round the clock, and 0/0 would stay for good */if(lt)pace((n-lt)/1000,n);lt=n;requestAnimationFrame(frame);if(document.hidden)return;if(!calm)tm+=dt;
 gl.activeTexture(gl.TEXTURE0);for(let k=out?2:999;k--&&jobs.length;)if(jobs[0].next().done)jobs.shift();
 // the view follows the scroll like a damped spring: it gathers speed and runs out softly, whatever the wheel does
 const g=goal(),was=cur;if(fix!==null){cur=fix;sv=0}else if(calm)cur=out?Math.round(g):0;else if(cur<0&&out){cur=g>.05?g:Math.min(0,cur+dt/2);sv=0}else{const w=g>LAST?17:7.5,x=cur-g,h=(sv+w*x)*dt,e=Math.exp(-w*dt);cur=g+(x+h)*e;sv=(sv-w*h)*e}if(Math.abs(g-cur)<.0004&&Math.abs(sv)<.002)cur=g;
 vel+=((cur-was)/dt-vel)*(1-Math.exp(-dt*12));tx+=(mx-tx)*(1-Math.exp(-dt*3.5));ty+=(my-ty)*(1-Math.exp(-dt*3.5));gust*=Math.exp(-dt*1.6);trav+=calm?0:dt*gust*1.5+(cur-was)*1.15;if(!drag){dyaw+=vy*dt;vy*=Math.exp(-dt*2.5);dyaw+=calm?0:Math.sin(tm*.35)*dt*.05}
 const z=cur<0?ease(cur+1)-1:Math.min(cur,ST.length-1),i=Math.min(ST.length-2,Math.floor(z)),f=z-i,A=ST[i],B=ST[i+1];zv+=((z-zl)/dt-zv)*(1-Math.exp(-dt*20));zl=z;ui(Math.max(0,z));{const b=box4(z);BS=b[0]>8||BS[0]>8?b:BS.map((v,q)=>v+(b[q]-v)*(1-Math.exp(-dt*7)))}const bx=BS;
 const X=1/(FOV*W/H),Y=1/FOV,px=cv.height/(2*FOV);
 // the lamp wanders a little
 const L=[calm?-.35:-.35+Math.sin(tm*.45)*.25,.8,.5],ll=Math.hypot(...L),lamp_=u=>gl.uniform3f(u.uL,L[0]/ll,L[1]/ll,L[2]/ll);
 const mA=mat(i),mB=mat(i+1),swing=i>0&&B.s=='screen'; // swing: from one screen to the next
 /* 1. the clay body, drawn apart: see target */let bo=null;for(const[s,m,dis]of[[A,mA,clamp(f*3.4)],[B,mB,clamp(1-(f-.72)/.26)]]){const o=SH[s.s];if(!o?.n)continue;const d=Math.max(dis,1-age(o));if(d>=1)continue;const c=reach(o,m,X,Y),w=c[2]-c[0],h=c[3]-c[1];if(w<1||h<1)continue;bo={d,c};
  gl.bindFramebuffer(gl.FRAMEBUFFER,FB.ms);gl.enable(gl.SCISSOR_TEST);gl.scissor(c[0],c[1],w,h);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const u=use(clay);gl.uniform4f(u.uP,X,Y,shx,shy);gl.uniform1f(u.uW,trav*26);lamp_(u);gl.uniformMatrix4fv(u.uA,false,m);attr(o.m,0);gl.drawArrays(gl.TRIANGLES,0,o.n);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,FB.one);gl.blitFramebuffer(c[0],c[1],c[2],c[3],c[0],c[1],c[2],c[3],gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);break}
 /* 2. sky, sun and road */gl.disable(gl.BLEND);let u=use(ground);gl.uniform2f(u.uVp,(shx*.5+.5)*cv.width,(shy*.5+.5)*cv.height);gl.uniform2f(u.uR,cv.width,cv.height);gl.uniform4fv(u.uBx,bx);gl.uniform4fv(u.uBn,NB);{const t=phone()&&bx[3]<8?Math.round(((bx[3]*.5+.5)*H+16)*DPR):0;FT=Math.abs(t-FT)<1?t:FT+(t-FT)*(1-Math.exp(-dt*9));gl.uniform1f(u.uFt,FT)}gl.uniform1f(u.uTr,trav);gl.uniform1f(u.uDpr,DPR);gl.uniform1f(u.uRoad,clamp((LAST-.1-z)*2.5));gl.uniform1f(u.uSun,mix(sunAt(i),sunAt(i+1),ease(f)));{const j=Math.round(z),q=shade(j,j==i?mA:mB);gl.uniform4f(u.uSh,q[0],q[1],q[2],q[3]);gl.uniform2f(u.uSy,q[4]*clamp(1-Math.abs(z-j)*2.6),q[5])}gl.drawArrays(gl.TRIANGLES,0,3);
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 /* 3. the screens. The next ones wait as boards beside the road. The first of them leaves it and swings into the gate, while you drive through the dots of the one before */const vA=A.s=='screen'?clamp(1-f*7):0,vB=swing?1:B.s=='screen'?clamp((f-.88)/.12):0;
 if(z<LAST-.5){u=use(card);gl.uniform4f(u.uP,X,Y,shx,shy);gl.uniform2f(u.uG,COLS,ROWS);gl.uniform1i(u.uTex,0);gl.bindBuffer(gl.ARRAY_BUFFER,cBuf);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.disableVertexAttribArray(1);gl.disableVertexAttribArray(2);
  const show=(j,m,v,up,fog,bend,glint,P)=>{if(v<=0)return;gl.bindTexture(gl.TEXTURE_2D,P?.ok?P.t:atlas);gl.uniform4fv(u.uC,P?.ok?[0,0,1,1]:cell(j));gl.uniform1f(u.uV,v);gl.uniform1f(u.uUp,up);gl.uniform1f(u.uFog,fog);gl.uniform1f(u.uBend,bend);gl.uniform1f(u.uGl,glint);gl.uniformMatrix4fv(u.uA,false,m);gl.drawArrays(gl.TRIANGLES,0,240)};
  const h=hero(),p=phone(),bend=.16+Math.min(.5,Math.abs(vel)*.3),haze=q=>clamp(Math.max(sm(-3,-30,q[5])*.9,(1-h)*.16)),
   stand=(j,d)=>{const s=j%2?1:-1;return[-s*.42,0,p?1.15:1.9,s*(p?1.75:3.95),-FLOOR+(p?.62:.98),1.6-d*mix(3.4,2.9,h)]}, // turn, tilt, width, place
   free=q=>{const D=CAM-q[5],x=q[3]*X/D+shx,y=q[4]*Y/D+shy,w=.86*X/D,l=.62*Y/D;return Math.min(sm(0,.16,Math.max(bx[0]-x-w,x-w-bx[2],bx[1]-y-l,y-l-bx[3])),sm(-.03,.09,1-140/H-y-l))}; // it keeps clear of the words
  for(let j=F.length-1;j>Math.max(0,i);j--){const d=j-z+1,q=stand(j,d);if(d<7.5)show(j,wide(M4(...q)),free(q),.45,haze(q),bend,-1)}
  if(swing){const e=soft((f-.1)/.84),a=stand(i,1-f),q=a.map((v,k)=>mix(v,gate()[k],e));q[5]+=Math.sin(e*Math.PI)*1.2;show(i,wide(M4(...q)),mix(free(a),1,clamp(e*5)),mix(.45,.16,e),mix(haze(a),0,e),mix(bend,0,e),-1,full(i))}
  if(A.s=='screen')show(A.i,mA,vA,.16,0,0,((tm*.35)%2.6)-.5,full(A.i));if(!swing&&B.s=='screen')show(B.i,mB,vB,.16,0,0,-1,full(B.i))}
 /* 4. the body, laid over the road */if(bo){const c=bo.c;gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.SCISSOR_TEST);gl.scissor(c[0],c[1],c[2]-c[0],c[3]-c[1]);u=use(over);gl.bindTexture(gl.TEXTURE_2D,FB.col);gl.uniform1i(u.uTex,0);gl.uniform1f(u.uDis,bo.d);gl.uniform1f(u.uDpr,DPR);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.SCISSOR_TEST);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)}
 /* what stands in front of a dot */gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,FB.dep);gl.activeTexture(gl.TEXTURE0);const see=u=>{gl.uniform2f(u.uR,cv.width,cv.height);gl.uniform1i(u.uDep,1);gl.uniform4fv(u.uCl,bo?bo.c:[0,0,0,0]);gl.uniform1f(u.uSee,bo?1-bo.d:0)};
 /* 5. dots */const go=swing?clamp(f*1.4):f;if(!(vA>=1&&f<.001)&&!(swing&&go==1)){const a=shape(A.s),b=shape(B.s),mD=swing?M4(0,0,PIC.w,0,PIC.y,8.7):mB;if(swing)wide(mD);u=use(dots);see(u);lamp_(u);gl.uniform4f(u.uP,X,Y,shx,shy);gl.uniform1f(u.uT,tm);gl.uniform1f(u.uW,trav*26);gl.uniform1f(u.uDpr,DPR);gl.uniform1f(u.uMid,PIC.y);gl.uniform1f(u.uDim,swing?.8:0);gl.uniform1i(u.uKA,kind(i));gl.uniform1i(u.uKB,kind(i+1));gl.uniform1f(u.uM,go);gl.uniform1f(u.uDM,calm||i>=LAST?0:clamp(zv*.014,-.05,.05));gl.uniform1f(u.uPx,px);gl.uniform1f(u.uFl,swing?0:i>=LAST?.25:calm?0:1);gl.uniform2fv(u.uOr,swing?[i%2?-.55:.55,.30]:B.s=='screen'?[.85,.03]:A.s=='screen'?[.70,.04]:[.55,.05]);gl.uniform1f(u.uGt,calm?99:(tm*1.9)%14-5);gl.uniform1f(u.uGust,swing?go:gust*(A.s=='dust'||B.s=='dust'||A.s=='plane'?1:0));gl.uniform2f(u.uSea,a===SH.dust?1:0,b===SH.dust?1:0);
  const rad=(s,o,m)=>s.s=='screen'?m[0]/COLS*.68:s.s=='tiles'?.028:s.s=='plane'?.017:s.s=='dust'?.014:o.r*CARS*.4368;const endT=s=>s.s=='plane'?tk.v||0:s.s=='tiles'?bd.v||0:0;
  gl.uniform4f(u.uRd,rad(A,a,mA),rad(B,b,mD),A.s=='screen'?1-clamp(vA*1.4-.4):(1-endT(A))*age(a),B.s=='screen'?1-clamp(vB*1.4-.4):(1-endT(B))*age(b));gl.uniform4fv(u.uBx,bx);gl.uniform1f(u.uFree,A.s=='dust'?1:0);
  gl.uniform3fv(u.uPa,i<LAST?V.p:A.s=='plane'||B.s=='plane'?V.i:V.q); // paper is white only where it is the ticket
  const pi=A.s=='screen'?A.i:B.s=='screen'?B.i:0,ft=full(A.s=='screen'||B.s=='screen'?pi:-1),big=ft?.ok;gl.bindTexture(gl.TEXTURE_2D,big?ft.t:atlas);gl.uniform1i(u.uTex,0);gl.uniform4fv(u.uCA,big?[0,0,1,1]:cell(A.i||0));gl.uniform4fv(u.uCB,big?[0,0,1,1]:cell(swing?A.i:B.i||0));gl.uniformMatrix4fv(u.uA,false,mA);gl.uniformMatrix4fv(u.uB,false,mD);
  gl.bindVertexArray(vaoD);attr(a.d,0);attr(b.d,3);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,N);gl.bindVertexArray(vao)}
 /* 6. air */if(!calm){u=use(air);see(u);gl.uniform4f(u.uP,X,Y,shx,shy);gl.uniform1f(u.uT,tm);gl.uniform1f(u.uTr,trav);gl.uniform1f(u.uH,sm(0,1,hero()));gl.uniform1f(u.uPx,px);gl.uniform1f(u.uAmt,z<0?clamp((z+1)*1.6):mix(clamp(.35+Math.abs(vel)*.7+gust*.4,0,1),1,hero()));gl.uniform4fv(u.uBx,bx);gl.uniform1f(u.uGust,Math.min(3,gust*2+Math.abs(vel)*.5));gl.uniformMatrix4fv(u.uA,false,i==0?mA:mat(0));gl.bindBuffer(gl.ARRAY_BUFFER,aBuf);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,20,16);gl.disableVertexAttribArray(2);gl.drawArrays(gl.POINTS,0,LN*TR)}
 if(!LAP.up){LAP.up=1;cv.style.animation='say .6s'} // one whole frame is out: from here on an error no longer means the plain page
}

/* ---------- words and the lap map follow the same number. Nothing is written that has not changed: every write makes the browser work */
const set=(e,k,v)=>{const c=e.w0||(e.w0={});if(c[k]!==v){c[k]=v;k[1]=='-'?e.style.setProperty(k,v):e.style[k]=v}};
const caps=$$('.cap'),nav=$('#nav'),dot=$('#nav circle.me'),path=$('#nav path.go');
let PL=0,PT=[],MAP=[];if(path){PL=path.getTotalLength();path.style.strokeDasharray=PL;PT=Array.from({length:601},(_,i)=>path.getPointAtLength(PL*i/600));
 // which of these points is nearest to the dot of each turn? There the marker stands while you look at that screen
 MAP=[0,...$$('#nav .hit').map(c=>{const x=+c.getAttribute('cx'),y=+c.getAttribute('cy'),d=PT.map(p=>Math.hypot(p.x-x,p.y-y));return d.indexOf(Math.min(...d))}),600]}
function ui(z){
 // a gate comes up the road, stands before its picture swings in, and goes over your head; it grows from the point where the road ends, as anything you drive towards does
 for(const e of caps){const out=z-1-e.dataset.i,far=clamp((-out-.38)/.5),by=clamp(out/.5);if(far==1||by==1){set(e,'visibility','hidden');continue}
  const G=e.firstElementChild,T=e.children[1],o=clamp(1-Math.abs(out)*5);set(e,'visibility','visible');set(G,'transform',calm||!out?'':`scale(${(out<0?1/(1+far*7):1/(1-by*.8)).toFixed(4)})`);set(G,'opacity',(calm?1-Math.max(far,by):out<0?clamp((1-far)*2.6):clamp((1-by)*2.2)).toFixed(3));
  set(T,'opacity',o.toFixed(3));set(T,'transform',o==1?'':`translateY(${((1-o)*(out<0?22:-22)).toFixed(1)}px)`);set(T,'visibility',o>0?'':'hidden')}

 const lap=clamp((z-.4)/(LAST-.8)),j=Math.min(F.length,Math.floor(z)),q=Math.round(mix(MAP[j],MAP[j+1],clamp(j?z-j:(z-.4)/.6)));if(path&&!phone()&&ui.l!==q){ui.l=q;path.style.strokeDashoffset=(PL*(1-q/600)).toFixed(1);dot.setAttribute('transform',`translate(${PT[q].x.toFixed(1)} ${PT[q].y.toFixed(1)})`)}const now_=z<.6?-1:z>LAST-.4?F.length:Math.min(F.length-1,Math.floor(z-.5));if(now_!=ui.n){ui.n=now_;$$('#nav a').forEach((a,k)=>k==now_?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'));$('#where').textContent=now_<0?'On the grid':now_==F.length?'Chequered flag':phone()?`Turn ${now_+1} of ${F.length}`:`Turn ${now_+1}, ${caps[now_+1].dataset.n}`;for(const k in FULL)if(Math.abs(k-now_)>2)drop(k);for(const k of[now_,now_+1,now_-1])full(k)}
 set(nav,'opacity',z>LAST-.45||z<.55?'0':'1');if(phone())set(nav,'--lap',lap.toFixed(4));if(nav.inert!=z>LAST-.45)nav.inert=z>LAST-.45;
 const pin=clamp((z-LAST-.8)/.2),tv=pin,bv=clamp((z-LAST-2.82)/.18);if(tk){tk.v=tv;set(tk,'opacity',tv>.02?tv.toFixed(3):'0');set(tk,'visibility',tv>.02?'visible':'hidden');if(tk.inert!=tv<.5)tk.inert=tv<.5}if(bd){bd.v=bv;set(bd,'opacity',bv.toFixed(3));set(bd,'visibility',bv>0?'visible':'hidden');if(bv>.9)onboard?.()}
 for(const[e,k]of SEC)if(e){const o=clamp(1.45-Math.abs(z-k)*2.4);if(e.o!==o){e.o=o;for(const c of e.children)if(c!=tk)c.style.opacity=o}}}
let onboard=null;const SEC=[[$('#trust'),LAST],[$('#ticket'),LAST+1],[$('#install'),LAST+2],[$('#talk'),LAST+3]];
// the graphics card took the canvas away: carry on as the plain page
cv.addEventListener('webglcontextlost',()=>{lost=true;PLAIN();onboard?.()});

/* ---------- pointer: look round a little, and turn the car by hand. The dots take no notice of it */
addEventListener('pointermove',e=>{if(e.pointerType=='touch'&&!drag)return;mx=e.clientX/innerWidth*2-1;my=1-e.clientY/innerHeight*2;if(drag){const d=(e.clientX-drag)*.0062;dyaw+=d;vy=d*50;drag=e.clientX}},{passive:true});addEventListener('pointerup',()=>drag=0);addEventListener('pointercancel',()=>drag=0);document.addEventListener('pointerleave',()=>{mx=my=0});
$('#lap').addEventListener('pointerdown',e=>{if(cur<.4&&!e.target.closest('a,button')){drag=e.clientX;vy=0}});
const jump=k=>scrollTo({top:k*STEP+STEP*.05,behavior:calm?'auto':'smooth'});
window.LAP={jump,feature:i=>jump(1+i),gust:v=>gust=v,board:f=>{onboard=f;if(lost)f?.()},set:v=>scrollTo(0,v*STEP+(v%1?0:2)),at:v=>fix=v,q:v=>{Q=v;lock=1;W=0;size()},get cur(){return cur},stats:()=>({N,cur,W,H,DPR})};

/* ---------- start: the lights come on as the real work gets done */
size();addEventListener('resize',()=>{clearTimeout(size.t);size.t=setTimeout(size,120)});gl.clearColor(0,0,0,1);
const lamp=k=>window.LAPLOAD?.(k);for(const n of new Set(ST.map(q=>q.s)))if(n!='car')make(n);lamp(1);
// one helper builds the car and goes home, one unpacks the pictures. Without them the page does both itself
let alone=false;const solo=()=>{if(alone)return;alone=true;for(const w of[pk,maker])w?.terminate();pk=null;setTimeout(make,40,'car');for(const k in FULL)got({i:k})};
if(!maker||pk.bad||maker.bad)solo();else{pk.onmessage=e=>got(e.data);pk.onerror=maker.onerror=solo;maker.onmessage=e=>{keep('car',e.data);maker.terminate()}}
requestAnimationFrame(frame);
const car_=new Promise(r=>{const f=n=>n=='car'||SH.car?r():born.push(f);born.push(f)});let lit=1;const next=()=>lamp(++lit);
const soon=p=>Promise.race([p,new Promise(r=>setTimeout(r,6000))]); // nothing that is slow or never answers may hold the start: the car then comes in behind the others
Promise.all([soon(LETTERS.then(words)).then(next),soon(car_).then(next),soon(new Promise(r=>load(atlas,'img/r-sheet.webp',r))).then(next),new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{next();r()})))]).then(()=>setTimeout(()=>{lamp(6);out=true},calm?0:Math.max(280,1500-performance.now())));
}
}
