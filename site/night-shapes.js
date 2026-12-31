/* The 3D shapes of the site, built from code. No model files.
   A model is a triangle soup. It is drawn once as a clay body that hides what is behind it, and sampled into evenly spaced dots.
   Units are about a metre. The car points along +x, y is up, z is to its right.
   Dot value: -1 ink, 0..1 the speed ramp (blue is slow or low, red is fast or high), 2 signal colour, 3 paper with ink dots, 6 ink with paper dots, 7 solid paper, 8 solid ink. */
{
const TAU=Math.PI*2,mix=(a,b,t)=>a+(b-a)*t,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),sg=(v,e)=>Math.sign(v)*Math.abs(v)**e;
let seed=11;const rnd=()=>{let i=seed=seed+0x6D2B79F5|0;i=Math.imul(i^i>>>15,1|i);i^=i+Math.imul(i^i>>>7,61|i);return((i^i>>>14)>>>0)/4294967296};
const smooth=(P,t)=>{const n=P.length-1,k=clamp(t)*n,i=Math.min(n-1,Math.floor(k)),f=k-i,a=P[Math.max(0,i-1)],b=P[i],c=P[i+1],d=P[Math.min(n,i+2)];return b.map((_,j)=>.5*(2*b[j]+(c[j]-a[j])*f+(2*a[j]-5*b[j]+4*c[j]-d[j])*f*f+(3*b[j]-a[j]-3*c[j]+d[j])*f*f*f))}; // curve through every point

const kindOf=v=>v<-.5?0:v<=1?1:Math.round(v);
class Model{constructor(){this.v=[]}
 // a surface from two parameters; opt: val (number or function), part, skip(p), both (thin sheet seen from either side), flip
 patch(fn,nu,nv,o={}){const P=[];for(let i=0;i<=nu;i++){P.push([]);for(let j=0;j<=nv;j++)P[i].push(fn(i/nu,j/nv))}
  const nrm=(i,j)=>{const a=P[Math.min(nu,i+1)][j],b=P[Math.max(0,i-1)][j],c=P[i][Math.min(nv,j+1)],d=P[i][Math.max(0,j-1)],u=a.map((q,k)=>q-b[k]),w=c.map((q,k)=>q-d[k]);let n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];const l=Math.hypot(...n)||1;return n.map(q=>q/l*(o.flip?-1:1))};
  const Nn=P.map((r,i)=>r.map((_,j)=>nrm(i,j)));
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const q=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]];if(o.skip&&q.some(([a,b])=>o.skip(P[a][b],Nn[a][b])))continue;const T=[[0,1,2],[0,2,3]];
   for(const t of T){const vl=t.map(k=>{const[a,b]=q[k];return typeof o.val=='function'?o.val(P[a][b],Nn[a][b],a/nu,b/nv):o.val??-1}),same=vl.every(x=>kindOf(x)==kindOf(vl[0]));
    const put=s=>{for(const[w,k]of t.entries()){const[a,b]=q[k],p=P[a][b],n=Nn[a][b];this.v.push(p[0]+(o.both?n[0]*s*.006:0),p[1]+(o.both?n[1]*s*.006:0),p[2]+(o.both?n[2]*s*.006:0),n[0]*s,n[1]*s,n[2]*s,same?vl[w]:vl[0],typeof o.part=='function'?o.part(a/nu,b/nv):o.part||0)}};put(1);if(o.both)put(-1)}}return this}
 loft(S,nu,nv,o={}){return this.patch((u,v)=>{const[x,cy,cz,w,h,e]=smooth(S,u),a=v*TAU;return[x,cy+Math.max(.001,h)*sg(Math.sin(a),2/e),cz+Math.max(.001,w)*sg(Math.cos(a),2/e)]},nu,nv,{...o,flip:!o.flip})}
 tube(P,r,nu=14,nv=8,o={}){return this.patch((u,v)=>{const p=smooth(P,u),q=smooth(P,Math.min(1,u+.01)),s=smooth(P,Math.max(0,u-.01));let t=q.map((a,k)=>a-s[k]);const l=Math.hypot(...t)||1;t=t.map(a=>a/l);let a=Math.abs(t[1])>.9?[1,0,0]:[0,1,0],b=[t[1]*a[2]-t[2]*a[1],t[2]*a[0]-t[0]*a[2],t[0]*a[1]-t[1]*a[0]];const m=Math.hypot(...b);b=b.map(q=>q/m);const c=[t[1]*b[2]-t[2]*b[1],t[2]*b[0]-t[0]*b[2],t[0]*b[1]-t[1]*b[0]],g=v*TAU,R=typeof r=='function'?r(u):r;return p.map((q,k)=>q+R*(Math.cos(g)*b[k]+Math.sin(g)*c[k]))},nu,nv,{...o,flip:!o.flip})}
 // a profile of [radius, along] turned round an axis; axis 'y' stands up, 'z' lies like a wheel
 lathe(P,axis,c,nv=40,nu=0,o={}){return this.patch((u,v)=>{const[r,h]=nu?smooth(P,u):P[Math.round(u*(P.length-1))],a=v*TAU;return axis=='y'?[c[0]+r*Math.cos(a),c[1]+h,c[2]-r*Math.sin(a)]:[c[0]+r*Math.cos(a),c[1]+r*Math.sin(a),c[2]+h]},nu||P.length-1,nv,o)}
 box(x,y,z,w,h,d,o={}){const F=[[0,1,2],[0,1,-2],[1,2,0],[1,2,-1.5],[2,0,1],[2,0,-1]],s=[w/2,h/2,d/2],c=[x,y,z];for(const[a,b,k]of[[0,1,2],[1,2,0],[2,0,1]])for(const g of[1,-1])this.patch((u,v)=>{const p=[...c];p[a]+=(u*2-1)*s[a]*g;p[b]+=(v*2-1)*s[b];p[k]+=g*s[k];return p},o.n||1,o.n||1,o);return this}
}

/* which triangles can ever be seen? Look at the model from the sides it is shown from, depth only and small, and ask for the middle and the corners of each. A dot inside a body is a dot wasted: they are half of the timing tower */
function seen(v,yaw,pitch,turns,low){const nt=v.length/24,on=new Uint8Array(nt),w=420,h=280,k=h/.6114,Z=new Float32Array(w*h),P=new Float32Array(nt*9),cb=Math.cos(pitch),sb=Math.sin(pitch);
 for(const y of turns?[0,1,2,3,4,5,6,7].map(i=>yaw+i*TAU/8):[yaw-.2,yaw,yaw+.2]){const ca=Math.cos(y),sa=Math.sin(y);Z.fill(99);
  for(let t=0;t<nt;t++)for(let c=0;c<3;c++){const o=t*24+c*8,X=v[o],Y=v[o+1],q=v[o+2],r=sa*X-ca*q,d=9-(sb*Y-cb*r),p=t*9+c*3;P[p]=w/2+(ca*X+sa*q)*k/d;P[p+1]=h/2-(cb*Y+sb*r-low)*k/d;P[p+2]=d}
  for(let p=0;p<P.length;p+=9){const x=P[p],y=P[p+1],a=P[p+3]-x,b=P[p+4]-y,c=P[p+6]-x,e=P[p+7]-y,ar=a*e-c*b;if(Math.abs(ar)<1e-6)continue;const x1=Math.min(w-1,Math.ceil(Math.max(x,x+a,x+c))),y1=Math.min(h-1,Math.ceil(Math.max(y,y+b,y+e)));
   for(let j=Math.max(0,Math.floor(Math.min(y,y+b,y+e)));j<=y1;j++)for(let i=Math.max(0,Math.floor(Math.min(x,x+a,x+c)));i<=x1;i++){const X=i+.5-x,Y=j+.5-y,s=(X*e-c*Y)/ar,u=(a*Y-X*b)/ar;if(s<0||u<0||s+u>1)continue;const z=P[p+2]+s*(P[p+5]-P[p+2])+u*(P[p+8]-P[p+2]);if(z<Z[j*w+i])Z[j*w+i]=z}}
  for(let t=0;t<nt;t++)for(let c=0;c<4&&!on[t];c++){const p=t*9,g=j=>{const s=P[p+j]+P[p+j+3]+P[p+j+6];return c<3?s*.15+P[p+j+c*3]*.55:s/3},x=Math.floor(g(0)),y=Math.floor(g(1));if(x<0||y<0||x>=w||y>=h||g(2)<Z[y*w+x]+.06)on[t]=1}}
 return on}

/* the evenest dots a surface can hold (night.js): throw three times too many (four are hardly more even and take twice as long), then keep taking away the most crowded one (sample elimination, Yuksel 2015).
   Then put them in the order of a screen's pixels, seen from the camera: columns from left to right, each from top to bottom. A change of shape then moves like cloth, not like dust */
function even(m,N,all,yaw,pitch,turns,low){const v=Float32Array.from(m.v),nt=v.length/24,K=N*3,cum=new Float64Array(nt),on=seen(v,yaw,pitch,turns,low);let A=0;for(let t=0;t<nt;t++){if(!on[t]){cum[t]=A;continue}const k=t*24,a=v[k+8]-v[k],b=v[k+9]-v[k+1],c=v[k+10]-v[k+2],d=v[k+16]-v[k],e=v[k+17]-v[k+1],f=v[k+18]-v[k+2];A+=Math.sqrt((b*f-c*e)**2+(c*d-a*f)**2+(a*e-b*d)**2)/2;cum[t]=A}
 const R=1.0746*Math.sqrt(A/N),S=new Float32Array(K*8),kd=new Int8Array(K);for(let i=0,t=0;i<K;i++){const q=(i+rnd())/K*A;while(t<nt-1&&cum[t]<q)t++;let a=rnd(),b=rnd();if(a+b>1){a=1-a;b=1-b}const c=1-a-b,k=t*24,o=i*8;for(let j=0;j<6;j++)S[o+j]=v[k+j]*c+v[k+8+j]*a+v[k+16+j]*b;S[o+6]=v[k+6]===v[k+14]&&v[k+6]===v[k+22]?v[k+6]:v[k+6]*c+v[k+14]*a+v[k+22]*b;S[o+7]=v[k+7];kd[i]=kindOf(v[k+6])}
 // every pair that crowds each other, found once: only on the same side of a sheet, and less where the colour changes, so edges and rings stay crisp
 const H=1<<17,head=new Int32Array(H).fill(-1),next=new Int32Array(K),cap=K*24,pal=new Int32Array(cap),more=new Int32Array(cap),load=new Float32Array(cap),mine=new Int32Array(K).fill(-1),W=new Float32Array(K);let np=0;
 for(let i=0;i<K;i++){const o=i*8,x=S[o],y=S[o+1],z=S[o+2],nx=S[o+3],ny=S[o+4],nz=S[o+5],X=Math.floor(x/R),Y=Math.floor(y/R),Z=Math.floor(z/R);for(let a=X-1;a<=X+1;a++)for(let b=Y-1;b<=Y+1;b++)for(let c=Z-1;c<=Z+1;c++)for(let e=head[(Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791))&(H-1)];e>=0;e=next[e]){const p=e*8,dx=S[p]-x,dy=S[p+1]-y,dz=S[p+2]-z,q=dx*dx+dy*dy+dz*dz;if(q>=R*R||S[p+3]*nx+S[p+4]*ny+S[p+5]*nz<.2||np+2>cap)continue;const d=Math.sqrt(q)*(kd[e]==kd[i]?1:1.6);if(d>=R)continue;let w=1-Math.max(d,.3*R)/R;w*=w;w*=w;w*=w;W[i]+=w;W[e]+=w;pal[np]=e;load[np]=w;more[np]=mine[i];mine[i]=np++;pal[np]=i;load[np]=w;more[np]=mine[e];mine[e]=np++}
  const h=(Math.imul(X,73856093)^Math.imul(Y,19349663)^Math.imul(Z,83492791))&(H-1);next[i]=head[h];head[h]=i}
 const hp=new Int32Array(K),at=new Int32Array(K);let n=K;for(let i=0;i<K;i++)hp[i]=at[i]=i;const down=i=>{const e=hp[i],w=W[e];for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&W[hp[c+1]]>W[hp[c]])c++;if(W[hp[c]]<=w)break;hp[i]=hp[c];at[hp[i]]=i;i=c}hp[i]=e;at[e]=i};for(let i=(K>>1)-1;i>=0;i--)down(i);
 while(n>N){const t=hp[0];at[t]=-1;hp[0]=hp[--n];at[hp[0]]=0;down(0);for(let q=mine[t];q>=0;q=more[q]){const e=pal[q];if(at[e]>=0){W[e]-=load[q];down(at[e])}}}
 const ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(pitch),sb=Math.sin(pitch),X=new Float32Array(K),Y=new Float32Array(K),id=hp.slice(0,N),rows=Math.floor(all/Math.floor(Math.sqrt(all*1.5824)))*N/all,out=new Float32Array(N*8);for(const i of id){const x=S[i*8],y=S[i*8+1],z=S[i*8+2];X[i]=ca*x+sa*z;Y[i]=cb*y+sb*(sa*x-ca*z)}
 id.sort((a,b)=>X[a]-X[b]);for(let c=0;c*rows<N;c++)id.subarray(Math.round(c*rows),Math.round((c+1)*rows)).sort((a,b)=>Y[b]-Y[a]);id.forEach((k,i)=>out.set(S.subarray(k*8,k*8+8),i*8));out.r=.9*Math.sqrt(A/N);return out}

/* ---------- the car. Our own drawing: no team, no sponsor, no real livery */
const press=(p,n)=>clamp(.34+.72*n[0]-.30*Math.max(0,n[1])+.1*(p[0]<-2?1:0)); // like a wind tunnel plot: red where the air is stopped, blue where it runs fast
function wheel(m,x,z,r,w,part,c=2){const s=Math.sign(z),y=r;m.lathe([[r*.62,-w*.98],[r*.80,-w*1.02],[r*.95,-w*.93],[r,-w*.72],[r,0],[r,w*.72],[r*.95,w*.93],[r*.80,w*1.02],[r*.62,w*.98]],'z',[x,y,z],44,0,{part,flip:true,val:-1});
 const f=z+s*w*.99;m.patch((u,v)=>{const q=mix(r*.72,r*.79,u),a=v*TAU;return[x+q*Math.cos(a),y+q*Math.sin(a),f+s*.012]},1,48,{part,val:c,flip:s<0});
 m.patch((u,v)=>{const q=mix(.03,r*.62,u),a=v*TAU,d=.055*Math.sin(u*3.1)*(1+.35*Math.cos(a*9));return[x+q*Math.cos(a),y+q*Math.sin(a),f-s*(.075-d)]},5,72,{part,val:-1,flip:s<0});
 m.patch((u,v)=>{const q=mix(.0,.045,u),a=v*TAU;return[x+q*Math.cos(a),y+q*Math.sin(a),f-s*.01]},1,12,{part,val:2,flip:s<0})}
function wing(m,x0,x1,y,span,th,cam,o={}){ // one element: a curved plate from front x0 to back x1
 m.patch((u,v)=>{const z=(v*2-1)*span,k=Math.abs(z)/span,Y=typeof y=='function'?y(k):y;return[mix(x0,x1,u)-(o.sweep||0)*k*k,Y+cam*u*u+th*Math.sin(u*Math.PI)*.4,z]},5,o.nv||30,{val:o.val||press,flip:x0<x1,skip:o.skip});
 m.patch((u,v)=>{const z=(v*2-1)*span,k=Math.abs(z)/span,Y=typeof y=='function'?y(k):y;return[mix(x0,x1,u)-(o.sweep||0)*k*k,Y+cam*u*u-th*Math.sin(u*Math.PI)*.6-.004,z]},5,o.nv||30,{val:o.val||press,flip:x0>x1,skip:o.skip})}
function car(m,o={}){const pv=o.paint||press,v={val:pv};
 const inPit=p=>p[0]>-.16&&p[0]<.62&&Math.abs(p[2])<.2&&p[1]>.6;
 m.loft([[2.74,.215,0,.03,.02,2],[2.62,.225,0,.085,.045,2.3],[2.3,.27,0,.125,.075,2.6],[1.9,.335,0,.155,.11,2.8],[1.45,.415,0,.195,.15,3],[1,.465,0,.245,.185,3],[.6,.485,0,.30,.205,3],[.2,.49,0,.335,.215,3],[-.15,.5,0,.335,.235,2.8],[-.5,.53,0,.30,.28,2.4],[-.95,.5,0,.24,.27,2.2],[-1.45,.44,0,.17,.215,2.1],[-1.95,.385,0,.10,.14,2],[-2.35,.36,0,.05,.075,2]],54,34,{...v,skip:inPit});
 m.loft([[-.14,.875,0,.10,.075,2.2],[-.2,.885,0,.115,.09,2.2],[-.42,.865,0,.105,.105,2.1],[-.8,.78,0,.075,.125,2],[-1.3,.665,0,.045,.12,2],[-1.85,.55,0,.022,.08,2]],22,22,v); // air intake and spine
 m.patch((u,w)=>{const x=mix(-.75,-2.05,u);return[x,mix(mix(.80,.52,u),mix(.94,.80,u**1.6),w),0]},16,6,{...v,both:1}); // fin
 for(const s of[1,-1]){const sp=[[.5,.545,s*.50,.10,.085,3.2],[.42,.53,s*.53,.185,.12,3.4],[.1,.49,s*.565,.225,.155,3.2],[-.35,.445,s*.555,.22,.15,2.8],[-.85,.36,s*.47,.175,.115,2.5],[-1.35,.275,s*.34,.115,.07,2.3],[-1.8,.215,s*.23,.06,.04,2]];m.loft(sp,34,26,v);
  m.patch((u,w)=>{const a=w*TAU;return[.505,.545+.07*u*sg(Math.sin(a),.62),s*.50+.085*u*sg(Math.cos(a),.62)]},2,20,{val:-1,flip:true}); // cooling inlet
  m.patch((u,w)=>{const x=mix(1.0,-1.95,u),W=x>.55?mix(.30,.72,(1-x)/.45):x<-1.35?mix(.76,.46,(-1.35-x)/.6):mix(.72,.76,(.55-x)/1.9);return[x,.055+.03*Math.max(0,w-.86)*7+(x<-1.6?(-1.6-x)*.34:0),s*mix(.12,W,w)]},40,9,{...v,both:1}); // floor
  m.patch((u,w)=>[mix(.86,-.1,u),mix(.08,mix(.34,.13,u),w),s*(.60+.05*Math.sin(u*3))],10,4,{...v,both:1}); // turning vane
  m.tube([[.80,.60,0],[.70,.72,0],[.58,.815,0]],.021,6,8,v);m.tube([[.60,.812,0],[.52,.835,s*.12],[.28,.838,s*.225],[-.02,.80,s*.262],[-.26,.715,s*.27]],.025,20,9,v); // halo
  m.box(.56,.655,s*.47,.075,.075,.15,{...v,n:2});m.tube([[.54,.60,s*.31],[.55,.645,s*.40]],.011,3,6,v); // mirror
  const hub=[1.62,.34,s*.66],rh=[-1.75,.35,s*.60];for(const[a,b]of[[[1.95,.40,s*.16],[1.64,.46,s*.66]],[[1.30,.44,s*.21],[1.60,.46,s*.66]],[[2.0,.27,s*.14],[1.64,.22,s*.66]],[[1.28,.28,s*.2],[1.60,.22,s*.66]],[[1.42,.52,s*.16],[1.6,.25,s*.64]],[[-1.35,.42,s*.16],[-1.72,.48,s*.6]],[[-2.0,.40,s*.09],[-1.78,.48,s*.6]],[[-1.35,.22,s*.2],[-1.72,.22,s*.6]],[[-2.05,.26,s*.1],[-1.78,.22,s*.6]]])m.tube([a,b],.0135,6,7,v);
  wheel(m,1.62,s*.80,.345,.145,s>0?1:2,o.tyre??2);wheel(m,-1.75,s*.775,.355,.19,s>0?3:4,o.tyre??2);
  m.patch((u,w)=>{const x=mix(2.86,2.12,u);return[x,mix(.045,mix(.20,.34,u),w),s*(.955-.03*w*u)]},9,6,{...v,both:1}); // front endplate
  m.patch((u,w)=>{const x=mix(-2.18,-2.78,u),c=.09*(1-Math.sqrt(1-Math.min(1,Math.max(0,(w-.8)/.2))**2));return[x-(w<.4?-(.4-w)*.35*(1-u):0),mix(.36,.965,w),s*(.505-c)]},8,14,{...v,both:1})} // rear endplate
 wing(m,2.86,2.62,k=>.085+.06*k**3,.94,.02,.012,{val:pv,sweep:.12});wing(m,2.62,2.42,k=>.13+.07*k**2,.94,.016,.05,{val:pv,sweep:.12,skip:p=>Math.abs(p[2])<.10});wing(m,2.44,2.24,k=>.205+.05*k**2,.94,.014,.07,{val:pv,sweep:.12,skip:p=>Math.abs(p[2])<.14});
 wing(m,-2.2,-2.52,k=>.80-.03*k*k,.5,.026,.06,{val:pv,nv:18});wing(m,-2.5,-2.70,k=>.875-.02*k*k,.5,.02,.085,{val:pv,nv:18});wing(m,-2.24,-2.44,.44,.42,.02,.05,{val:pv,nv:14});m.tube([[-2.1,.40,0],[-2.22,.62,0],[-2.34,.80,0]],.02,8,8,v);
 helmet(m,[.10,.685,0],.62)}
function helmet(m,c,k,o={}){const vz=(p,a)=>{const x=(p[0]-c[0])/k,y=(p[1]-c[1])/k;return x>.075&&y>-.02&&y<.105?3:o.val??2};
 m.patch((u,v)=>{const t=u*Math.PI,a=v*TAU,y=Math.cos(t),r=Math.sin(t)**.86,x=Math.cos(a);return[c[0]+k*(.185*r*x*(x>0?1.08:1)+(y<-.3?.02*x:0)),c[1]+k*(.205*y*(y<0?.92:1)),c[2]+k*(.155*r*Math.sin(a))]},30,44,{val:vz,flip:true,part:o.part,skip:p=>(p[1]-c[1])/k<-.172})}

/* shapes that are only dots: a screen of pixels, drifting dust, a ticket, the board's tiles */
function flat(kind,N,asp=1.5824){const o=new Float32Array(N*8);if(kind=='screen'){const c=Math.floor(Math.sqrt(N*asp)),r=Math.floor(N/c);for(let i=0;i<N;i++){const k=i%(c*r),x=Math.floor(k/r),y=k%r;o.set([(x+.5)/c-.5,.5-(y+.5)/r,0,0,0,1,4,0],i*8)}}
 else if(kind=='dust'){for(let i=0;i<N;i++){const a=rnd()*TAU,r=1.5+rnd()**.6*6.5;o.set([Math.cos(a)*r*1.35,Math.sin(a)*r*.8,-rnd()*22+4,0,0,1,i%23?-1:rnd(),1],i*8)}}
 else if(kind=='tiles'){const C=22,R=9;for(let i=0;i<N;i++){const k=i%(C*R),x=k%C,y=Math.floor(k/C);o.set([(x+.09+rnd()*.82)/C-.5,.5-(y+.07+rnd()*.86)/R,0,0,0,1,5,0],i*8)}}
 else for(let i=0;i<N;i++)o.set([rnd()-.5,rnd()-.5,0,0,0,1,rnd()<.25?2:-1,0],i*8);return o}
// a car as seen from view (turn, tilt, all round, height), or one of the flat ones
globalThis.SHAPES={make(name,N,view){seed=11+name.length*97;if(name!='car')return{dots:flat(name,N),mesh:null};const m=new Model();car(m);const mesh=new Float32Array(m.v),dots=even(m,N,N,...view),b=[1/0,1/0,1/0,-1/0,-1/0,-1/0];for(let i=0;i<mesh.length;i+=8)for(let k=0;k<3;k++){const p=mesh[i+k];if(p<b[k])b[k]=p;if(p>b[3+k])b[3+k]=p}return{dots,mesh,r:dots.r,b}}};
}
