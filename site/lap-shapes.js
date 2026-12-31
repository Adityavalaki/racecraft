/* Every 3D model on the site, built from code and real race numbers. No model files.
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
 // move, turn and size what was added since index i
 since(i,f){for(let k=i;k<this.v.length;k+=8){const p=f([this.v[k],this.v[k+1],this.v[k+2]],0),n=f([this.v[k+3],this.v[k+4],this.v[k+5]],1),l=Math.hypot(...n)||1;for(let j=0;j<3;j++){this.v[k+j]=p[j];this.v[k+3+j]=n[j]/l}}return this}
 get at(){return this.v.length}}

/* evenly spaced dots: throw darts on the surface and keep one only if no other sits closer than r */
function sample(m,N){const v=m.v,nt=v.length/24,cum=new Float32Array(nt);let A=0;for(let t=0;t<nt;t++){const k=t*24,a=[v[k+8]-v[k],v[k+9]-v[k+1],v[k+10]-v[k+2]],b=[v[k+16]-v[k],v[k+17]-v[k+1],v[k+18]-v[k+2]];A+=Math.hypot(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])/2;cum[t]=A}
 let r=.82*Math.sqrt(A/N);const H=1<<17,head=new Int32Array(H).fill(-1),next=new Int32Array(N),out=new Float32Array(N*8);let n=0;const cell=(x,y,z)=>(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&(H-1);
 for(let tries=0;n<N&&tries<N*9;tries++){const q=rnd()*A;let lo=0,hi=nt-1;while(lo<hi){const c=(lo+hi)>>1;cum[c]<q?lo=c+1:hi=c}let a=rnd(),b=rnd();if(a+b>1){a=1-a;b=1-b}const k=lo*24,c=1-a-b,g=j=>v[k+j]*c+v[k+8+j]*a+v[k+16+j]*b,x=g(0),y=g(1),z=g(2),nx=g(3),ny=g(4),nz=g(5),X=Math.floor(x/r),Y=Math.floor(y/r),Z=Math.floor(z/r);let ok=true;
  if(tries<N*7)for(let i=-1;ok&&i<2;i++)for(let j=-1;ok&&j<2;j++)for(let l=-1;ok&&l<2;l++)for(let e=head[cell(X+i,Y+j,Z+l)];e>=0;e=next[e]){const o=e*8;if((out[o]-x)**2+(out[o+1]-y)**2+(out[o+2]-z)**2<r*r&&out[o+3]*nx+out[o+4]*ny+out[o+5]*nz>.2){ok=false;break}}
  if(!ok)continue;const o=n*8;out[o]=x;out[o+1]=y;out[o+2]=z;out[o+3]=nx;out[o+4]=ny;out[o+5]=nz;out[o+6]=v[k+6]===v[k+14]&&v[k+6]===v[k+22]?v[k+6]:g(6);out[o+7]=v[k+7];const h=cell(X,Y,Z);next[n]=head[h];head[h]=n++}
 for(;n<N;n++)out.copyWithin(n*8,(rnd()*n|0)*8,0),out.set(out.subarray((n*7%Math.max(1,n))*8,(n*7%Math.max(1,n))*8+8),n*8);
 // neighbours along x keep neighbouring numbers, so a change of shape moves as one wind and not as noise
 const id=Array.from({length:N},(_,i)=>i).sort((a,b)=>(out[a*8]+out[a*8+1]*.18)-(out[b*8]+out[b*8+1]*.18)),s=new Float32Array(N*8);id.forEach((k,i)=>s.set(out.subarray(k*8,k*8+8),i*8));s.r=r;return s}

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

/* ---------- the shapes of the lap */
const X=SITE.x,Y=SITE.y,Z=SITE.z,NP=X.length,cxm=(Math.min(...X)+Math.max(...X))/2,cym=(Math.min(...Y)+Math.max(...Y))/2,K=1/2050,zMax=Math.max(...Z);
const T=i=>{const n=NP-1,k=((i%n)+n)%n,a=Math.floor(k),f=k-a,b=(a+1)%n;return[(mix(X[a],X[b],f)-cxm)*K,mix(Z[a],Z[b],f)*K*2.1,-(mix(Y[a],Y[b],f)-cym)*K]},V=i=>{const n=NP-1,k=((i%n)+n)%n,a=Math.floor(k);return mix(SITE.v[a],SITE.v[(a+1)%n],k-a)};
const lane=(m,P,w,o)=>m.patch((u,v)=>{const p=smooth(P,u),a=smooth(P,Math.max(0,u-.004)),b=smooth(P,Math.min(1,u+.004)),x=b[0]-a[0],z=b[2]-a[2],l=Math.hypot(x,z)||1,k=(v-.5)*w;return[p[0]-z/l*k,p[1],p[2]+x/l*k]},o.nu,2,{...o,both:1});
const BUILD={
 car:m=>car(m),
 circuit:m=>{const n=360,side=i=>{const a=T(i/n*(NP-1)-.6),b=T(i/n*(NP-1)+.6),d=[b[0]-a[0],b[2]-a[2]],l=Math.hypot(...d)||1;return[-d[1]/l,d[0]/l]},sp=(p,q,u)=>clamp((V(u*(NP-1))-75)/250),w=.075;
  m.patch((u,v)=>{const p=T(u*(NP-1)),s=side(u*n),k=(v-.5)*2*w;return[p[0]+s[0]*k,p[1]+.02,p[2]+s[1]*k]},n,3,{val:(p,q,u)=>sp(p,q,u),flip:true});
  for(const g of[1,-1])m.patch((u,v)=>{const p=T(u*(NP-1)),s=side(u*n);return[p[0]+s[0]*w*g,mix(-.16,p[1]+.02,v),p[2]+s[1]*w*g]},n,12,{val:(p,q,u,v)=>v>.99?sp(p,q,u):-1,part:(u,v)=>v,flip:g<0})},
 tower:m=>{SITE.gap.forEach((q,i)=>{const l=.12+q[1]/90*3.4,y=1.55-i*.148;m.box(-1.75+l/2,y,-i*.045,l,.112,.42,{val:i==0?2:clamp(1-q[1]/70),part:i,n:3})})},
 ribbons:m=>{const L=71;SITE.pos.forEach(([c,g,f,p],n)=>{if(p.length<60)return;const V=c=='VER',y=V?.30:n*.007,P=[[-2.05,y,(g-11.5)*.14]];p.forEach((q,i)=>{if(i%2==0||i==p.length-1)P.push([-1.95+i/(L-1)*4,y,((q||22)-11.5)*.14])});lane(m,P,V?.2:.08,{nu:220,val:V?2:6,part:V?1:0})})},
 ridges:m=>{const S=SITE.spd,n=S.length;m.patch((u,v)=>{const k=v*(n-1),a=Math.floor(k),b=Math.min(n-1,a+1),q=u*109,i=Math.floor(q),j=Math.min(109,i+1),g=r=>mix(S[r][1][i],S[r][1][j],q-i);const s=mix(g(a),g(b),k-a);return[-2.05+u*4.1,-.75+(s-60)/270*1.35,-1.05+v*2.2]},218,60,{val:p=>clamp((p[1]+.7)/1.25),flip:true})},
 loom:m=>{for(const[c,g,f]of SITE.pos){const a=1.5-(g-1)*.143,b=1.5-(f-1)*.143,w=c=='VER';m.tube([[-1.95,a,0],[-1.5,a,0],[-.55,mix(a,b,.2),(f-g)*.022],[.55,mix(a,b,.8),(f-g)*.022],[1.5,b,0],[1.95,b,0]],w?.075:.033,60,10,{val:w?2:g>f?.8:g<f?.12:-1})}},
 valley:m=>{const C=SITE.cost,nl=38,at=(r,l)=>{const a=C[r][2],k=clamp(l+2,0,a.length-1),i=Math.floor(k);return Math.min(20,mix(a[i],a[Math.min(a.length-1,i+1)],k-i))};m.patch((u,v)=>{const r=v*(C.length-1),a=Math.floor(r),b=Math.min(C.length-1,a+1),h=mix(at(a,u*nl),at(b,u*nl),r-a);return[-2.05+u*4.1,-.95+h/20*1.75,-1.1+v*2.2]},90,34,{val:p=>clamp((p[1]+.95)/1.5),flip:true});
  const bx=-2.05+(44-25)/nl*4.1;m.patch((u,v)=>{const t=u*Math.PI,a=v*TAU;return[bx+.17*Math.sin(t)*Math.cos(a),-.78+.17*Math.cos(t),.45+.17*Math.sin(t)*Math.sin(a)]},16,24,{val:2,flip:true,part:1})},
 tyre:m=>{const r=1.32,w=.55;m.lathe([[.80,-w*.9],[.86,-w*1.0],[1.0,-w*1.05],[1.15,-w*1.02],[1.26,-w*.9],[r,-w*.68],[r,0],[r,w*.68],[1.26,w*.9],[1.15,w*1.02],[1.0,w*1.05],[.86,w*1.0],[.80,w*.9]],'z',[0,0,0],90,40,{flip:true,val:-1});
  for(const s of[1,-1]){m.patch((u,v)=>{const a=v*TAU,q=mix(1.03,1.13,u);return[q*Math.cos(a),q*Math.sin(a),s*(w*1.045+.012)]},2,110,{val:p=>{const a=(Math.atan2(p[1],p[0])/TAU+1)%.5;return a>.05&&a<.45?2:-1},flip:s<0});
   m.patch((u,v)=>{const a=v*TAU,q=mix(.12,.80,u);return[q*Math.cos(a),q*Math.sin(a),s*(w*.9-.2*Math.sin(u*2.9)*(1-.42*Math.max(0,Math.cos(a*10))))]},10,120,{val:-1,flip:s<0});m.lathe([[.0,w*.72*s],[.09,w*.72*s],[.12,w*.66*s],[.12,w*.5*s]],'z',[0,0,0],20,0,{val:2,flip:s<0})}
  m.lathe([[.78,-w*.9],[.74,0],[.78,w*.9]],'z',[0,0,0],70,8,{val:-1})},
 balls:m=>{const W=[516,380,38,27,15,24],x0=-1.85;let id=0;W.forEach((n,k)=>{const cx=x0+k*.76,sd=5;for(let i=0;i<n;i++){const L=Math.floor(i/(sd*sd)),a=i%sd,b=Math.floor(i/sd)%sd,r=.052,x=cx+(a-2)*.112,y=-1.35+L*.112,z=(b-2)*.112;if(a>0&&a<4&&b>0&&b<4&&L<Math.floor((n-1)/25))continue;m.patch((u,v)=>{const t=u*Math.PI,g=v*TAU;return[x+r*Math.sin(t)*Math.cos(g),y+r*Math.cos(t),z+r*Math.sin(t)*Math.sin(g)]},4,6,{val:k==0?2:k==1?.12:-1,flip:true,part:1+L%30})}});m.box(0,-1.46,0,4.5,.08,.9,{n:4})},
 flag:m=>{m.tube([[-1.7,-1.75,0],[-1.7,0,0],[-1.7,1.55,0]],.045,20,12,{val:-1});m.patch((u,v)=>[-1.64+u*3.2,1.42-v*2.0,0],128,80,{val:p=>(p[0]+1.64)/3.2+(1.42-p[1])/2<1.001?8:7,part:1,both:1})},
 trophy:m=>{m.lathe([[.0,-1.62],[.62,-1.62],[.62,-1.5],[.5,-1.44],[.5,-1.12],[.42,-1.06],[.2,-1.0],[.13,-.8],[.1,-.55],[.13,-.36],[.24,-.28],[.3,-.2],[.5,.05],[.68,.45],[.76,.95],[.80,1.4],[.86,1.5],[.82,1.52],[.74,1.42],[.62,.6],[.0,.1]],'y',[0,0,0],96,110,{flip:true,val:(p,n)=>p[1]<-1.05?-1:clamp(.5+.36*n[0]+.3*n[1])});for(const s of[1,-1])m.tube([[s*.74,1.2,0],[s*1.12,1.28,0],[s*1.3,.95,0],[s*1.12,.5,0],[s*.6,.22,0]],.05,30,10,{val:2})},
 pit:m=>car(m,{tyre:2,paint:p=>p[0]>2.2||p[0]<-2.1||(Math.abs(p[2])<.09&&p[1]>.36)?2:p[1]<.12?-1:6}),
 helmets:m=>{const S=(t,a,k=1)=>{const y=Math.cos(t),r=Math.sin(t)**.84,c=Math.cos(a),f=Math.max(0,c),low=clamp((.05-y)/.7);return[k*r*c*(1.02+.10*f)+low*f*.17,k*(y*(y<0?.98:1.05))-low*f*.10,k*r*Math.sin(a)*.86]};
  for(const s of[-1,1]){const i=m.at,A=s<0?2:.06,B=s<0?8:7,neck=p=>p[1]<-.80||p[1]>-.15&&p[1]<.33&&p[0]>0&&Math.abs(Math.atan2(p[2]/.86,p[0]))<1.1;
   m.patch((u,v)=>S(u*Math.PI,v*TAU),54,88,{val:p=>p[1]>.42&&Math.abs(p[2])<.17?B:p[1]<-.42&&p[1]>-.56?B:A,flip:true,skip:neck});
   m.patch((u,v)=>S(mix(1.18,1.80,u),mix(-1.22,1.22,v),1.018),12,44,{val:8,flip:true}); // visor
   for(const t of[1.16,1.82])m.tube([-1.24,-.8,-.4,0,.4,.8,1.24].map(a=>S(t,a,1.02)),.022,40,7,{val:B});
   for(const z of[-.24,0,.24])m.box(1.16-.12*z*z,-.60,z,.07,.07,.17,{val:-1,n:2}); // chin vents
   m.tube([[.42,1.02,-.13],[.52,1.05,0],[.42,1.02,.13]],.045,10,8,{val:-1});m.patch((u,v)=>[mix(-.62,-1.02,u),mix(.90,.80,u)+.02,(v-.5)*mix(.8,.62,u)],6,12,{val:B,both:1}); // top vent, small rear wing
   for(const z of[1,-1])m.tube([[-.18,-.36,z*.80],[-.18,-.36,z*.96]],.07,4,12,{val:B});
   m.patch((u,v)=>{const a=v*TAU,k=mix(.62,.60,u);return[k*Math.cos(a)*1.02+.06,-.80-.07*u,k*Math.sin(a)*.86]},2,44,{val:-1,flip:true});
   const w=s<0?.95:Math.PI-.95,c=Math.cos(w),d=Math.sin(w);m.since(i,(p,n)=>{const q=n?p:p.map(x=>x*1.02);return[q[0]*c-q[2]*d+(n?0:s*1.24),q[1],q[0]*d+q[2]*c]})}},
 lights:m=>{m.box(0,1.28,0,4.4,.16,.3,{n:4});for(let k=0;k<5;k++){const x=-1.7+k*.85;m.box(x,.55,0,.62,1.28,.26,{n:5});for(const y of[.86,.24]){m.lathe([[.0,.0],[.12,.02],[.2,.07],[.215,.12]],'z',[x,y,.19],30,8,{val:2,part:1+k});m.lathe([[.215,.12],[.25,.16],[.25,-.06]],'z',[x,y,.19],30,0,{val:-1})}}for(const s of[1,-1])m.tube([[s*2.12,1.3,0],[s*2.12,-1.6,0]],.07,20,10,{val:-1});for(let i=0;i<5;i++){const x=-1.4+i*.72,z=.9-i*.12,y=-1.6;m.patch((u,v)=>[x+(u-.5)*.46,y,z+(v-.5)*.9],3,3,{val:-1,both:1})}},
 watch:m=>{m.lathe([[.0,-.2],[1.1,-.2],[1.24,-.1],[1.26,.06],[1.2,.17],[1.1,.19],[1.08,.13],[.0,.13]],'z',[0,-.15,0],96,60,{val:(p,n)=>n[2]>.9&&p[2]<.15&&Math.hypot(p[0],p[1]+.15)<1.08?7:-1,flip:true});for(let k=0;k<60;k++){const a=k/60*TAU,l=k%5?.06:.14;m.box(0,0,0,.024+(k%5?0:.022),l,.02,{val:8});const i=m.v.length-6*2*3*8;m.since(i,(p,n)=>{const y=p[1]+(n?0:.95-l/2),c=Math.cos(a),s=Math.sin(a);return[p[0]*c+y*s,-p[0]*s+y*c+(n?0:-.15),p[2]+(n?0:.15)]})}
  m.tube([[0,-.15,.2],[0,.72,.2]],.034,14,8,{val:8,part:1});m.tube([[0,-.15,.2],[0,-.42,.2]],.05,8,8,{val:8,part:1});m.lathe([[.0,.25],[.1,.25],[.1,.14]],'z',[0,-.15,0],24,0,{val:8});m.tube([[0,1.08,0],[0,1.36,0]],.13,8,16,{val:-1});m.tube([[.62,.94,0],[.8,1.16,0]],.09,6,12,{val:-1});m.patch((u,v)=>{const a=v*TAU;return[.33*Math.cos(a)*(1+.13*Math.cos(u*TAU)),1.6+.3*Math.sin(a)*(1+.13*Math.cos(u*TAU)),.045*Math.sin(u*TAU)]},10,40,{val:-1})}
};
/* shapes that are only dots: a screen of pixels, drifting dust, a ticket, the board's tiles */
function flat(kind,N,asp=1.5824){const o=new Float32Array(N*8);if(kind=='screen'){const c=Math.floor(Math.sqrt(N*asp)),r=Math.floor(N/c);for(let i=0;i<N;i++){const k=i%(c*r),x=Math.floor(k/r),y=k%r;o.set([(x+.5)/c-.5,.5-(y+.5)/r,0,0,0,1,4,0],i*8)}}
 else if(kind=='dust'){for(let i=0;i<N;i++){const a=rnd()*TAU,r=1.5+rnd()**.6*6.5;o.set([Math.cos(a)*r*1.35,Math.sin(a)*r*.8,-rnd()*22+4,0,0,1,i%23?-1:rnd(),1],i*8)}}
 else if(kind=='tiles'){const C=22,R=9;for(let i=0;i<N;i++){const k=i%(C*R),x=k%C,y=Math.floor(k/C);o.set([(x+.09+rnd()*.82)/C-.5,.5-(y+.07+rnd()*.86)/R,0,0,0,1,5,0],i*8)}}
 else for(let i=0;i<N;i++)o.set([rnd()-.5,rnd()-.5,0,0,0,1,rnd()<.25?2:-1,0],i*8);return o}
globalThis.SHAPES={make(name,N,split=1,view){seed=11+name.length*97;if(!BUILD[name])return{dots:flat(name,N),mesh:null};const m=new Model();BUILD[name](m);const mesh=new Float32Array(m.v),M=Math.round(N/split),few=view?even(m,M,N,...view):sample(m,M),dots=split==1?few:new Float32Array(N*8);if(split!=1)for(let i=0;i<N;i++){const k=Math.min(M-1,Math.floor(i*M/N))*8;dots.set(few.subarray(k,k+8),i*8)}const b=[1/0,1/0,1/0,-1/0,-1/0,-1/0];if(view)for(let i=0;i<mesh.length;i+=8)for(let k=0;k<3;k++){const p=mesh[i+k];if(p<b[k])b[k]=p;if(p>b[3+k])b[3+k]=p}return{dots,mesh,r:few.r,b}},names:Object.keys(BUILD),track:T,speed:V,count:NP,BUILD,Model,lane,sample,car};
}
