/* The words, the ticket and the board of the Racecraft site. The ticket and the flaps are ported from React Bits (TearTicket, SplitFlapText):
   Copyright (c) 2026 David Haz, MIT + Commons Clause, https://reactbits.dev */
{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),calm=matchMedia('(prefers-reduced-motion: reduce)').matches,mob=()=>innerWidth<820;
const HOME='https://racecraftapp.vercel.app/',ZIP='download'; // the site's own address for the file. It forwards straight to it, so nobody passes through a page full of code
const FORM='https://formspree.io/f/mljnvlnz'; // where the board sends a message: the address of a form service. Empty in the prototype: nothing is sent, and the page says so
const WIN=/Windows/.test(navigator.userAgent);let rs=5;const rnd=()=>(rs=(rs*16807)%2147483647)/2147483647;
const GL3D=!!document.createElement('canvas').getContext('webgl2');

/* ---------- ten turns: name, what the screen does, picture. The app has four more screens: race trace, stewards, standings and starts */
const TURNS=[['Replay','Watch any session since 2023 at up to 30 times speed, with every car on the map.','replay'],
['Timing','Gaps, sectors, tyres and stops for all 22 cars, at any second you stop on.','timing'],
['Pedals','Lay one driver’s lap over another’s and see which corner cost the time.','pedals'],
['Race review','Who passed whom on track, and what every pit stop cost in places.','review'],
['Strategy','When each car should stop, and where it would come out. The model leans about five laps later than real teams do.','strategy'],
['Tyres','Wear for every compound, each car on its own curve, and the sets it has left.','tyres'],
['Prediction','Chances for every driver, from Friday, Saturday and their form, then scored against what happened.','prediction'],
['Pit crews','Every stop by every team, so you can tell quick from lucky.','crews'],
['Teammates','Same car, two drivers. Qualifying, race pace, results and points, side by side.','mates'],
['Qualifying','Add up a driver’s three best sectors and you get the lap they missed.','quali']];
$('#lap').insertAdjacentHTML('beforeend',TURNS.map((t,i)=>`<div class="cap" data-i="${i}" data-n="${t[0]}"><div class="gate"><h2 class="sign">${t[0]}</h2><div class="frame"></div></div><div class="row"><p>${t[1]}</p></div><img class="shot" src="img/r-${t[2]}.webp" alt="The ${t[0].toLowerCase()} screen in Racecraft" width="1800" height="1138" loading="lazy"></div>`).join(''));
$$('.races').forEach(e=>e.innerHTML=Array.from({length:20},(_,i)=>`<i style="--n:${i}"${i<14?' class="y"':''}></i>`).join(''));
if(!calm&&GL3D){const o=new IntersectionObserver(q=>q.forEach(e=>{if(e.isIntersecting){e.target.classList.remove('wait');o.unobserve(e.target)}}),{threshold:.35});$$('.vs').forEach(e=>{e.classList.add('wait');o.observe(e)})}

/* ---------- the letters are as wide as the gate they stand on: measure at three widths, then set the one that fits */
window.SIGNS=()=>{const m=mob(),L=[];for(const s of $$('.sign'))for(const e of m&&s.children.length?s.children:[s])L.push({e,w:s.parentElement.clientWidth,f:[]});
 for(const e of $$('.sign,.sign>span'))e.style.fontSize=e.style.fontStretch='';
 for(const p of[50,100,150]){for(const q of L)q.e.style.fontStretch=p+'%';for(const q of L)q.f.push(q.e.offsetWidth)}
 for(const{e,w,f:[a,b,c]}of L){const p=w<b?50+50*(w-a)/(b-a):100+50*(w-b)/(c-b);e.style.fontStretch=clamp(p,50,150).toFixed(1)+'%';if(p<50)e.style.fontSize=`calc(var(--fs)*${(w/a).toFixed(3)})`}};

/* ---------- the plain page: there is no 3D here, the graphics card gave up, or the engine never arrived. Words, pictures and ticket have to work whatever happens */
window.PLAIN=()=>{document.documentElement.classList.add('nogl');for(const e of $$('.cap,.gate,.row,.row p,#hd,#lap,#trust,#ticket,#install,#talk'))e.removeAttribute('style');$$(':is(#trust,#ticket,#install,#talk)>*').forEach(e=>e.style.opacity='');$('#tt').inert=false;SIGNS();LETTERS.then(SIGNS)};
if(!GL3D)PLAIN();

/* ---------- the circuit, for the lap map and for the ticket */
const fit=(w,h,pad,rot=0)=>{const a=rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a),Q=SITE.x.map((x,i)=>[x*c-SITE.y[i]*s,-(x*s+SITE.y[i]*c)]),X=Q.map(q=>q[0]),Y=Q.map(q=>q[1]),x0=Math.min(...X),x1=Math.max(...X),y0=Math.min(...Y),y1=Math.max(...Y),k=Math.min((w-2*pad)/(x1-x0),(h-2*pad)/(y1-y0)),ox=(w-k*(x1-x0))/2,oy=(h-k*(y1-y0))/2,f=(x,y)=>[ox+(x*c-y*s-x0)*k,oy+(-(x*s+y*c)-y0)*k],P=SITE.x.map((x,i)=>f(x,SITE.y[i]));
 return{f,P,d:'M'+P.map(p=>p.map(v=>v.toFixed(1)).join(' ')).join('L')+'Z'}};
const tme=(()=>{const n=SITE.x.length-1,c=[0];for(let i=1;i<=n;i++)c.push(c[i-1]+1/Math.max(60,SITE.v[i]));return c.map(v=>v/c[n])})();
{const m=fit(148,150,12,-12);$('#nav').innerHTML=`<svg viewBox="0 0 148 150"><path class="bg" d="${m.d}"/><path class="go" d="${m.d}"/>${TURNS.map((t,i)=>{const[x,y]=m.f(SITE.cor[i][1],SITE.cor[i][2]).map(v=>v.toFixed(1));return`<a href="#turn-${i+1}" aria-label="Turn ${i+1}, ${t[0]}"><title>${t[0]}</title><circle class="hit" cx="${x}" cy="${y}" r="10"/><circle cx="${x}" cy="${y}" r="3.5"/></a>`}).join('')}<circle class="me" r="7"/></svg><div id="where">On the grid</div>`}
const go=q=>{const t=q.match(/^turn-(\d+)$/),b=calm?'auto':'smooth';if(t&&window.LAP){LAP.feature(t[1]-1);return}if(t){$$('.cap')[+t[1]].scrollIntoView({behavior:b});return}const e=q=='top'?0:document.getElementById(q);if(e===null)return;scrollTo({top:e?e.getBoundingClientRect().top+scrollY:0,behavior:b})};
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;e.preventDefault();go(a.getAttribute('href').slice(1))});

let ly=0;addEventListener('scroll',()=>{const y=scrollY,d=y-ly,past=$('#trust').getBoundingClientRect().top<90;$('#hd').classList.toggle('bar',past);if(Math.abs(d)<6)return;$('#hd').classList.toggle('off',past&&d>0);ly=y},{passive:true});

/* ---------- the start lights show real loading, then go out; they stay on the gantry */
window.LAPLOAD=k=>{const L=$('#lights');if(!L)return;if(k<6)$$('i',L).forEach((e,i)=>e.classList.toggle('on',i<k));else $$('i',L).forEach(e=>e.classList.remove('on'))};

/* ---------- the ticket: every paper bridge stretches, then snaps */
let TK=null;function ticket(){const vert=mob();if(TK&&TK.vert==vert){TK.fit();return}
 const W=vert?360:1060,H=vert?560:372,ST=vert?150:262,RA=18,NO=vert?9:11,HO=9,NT=11,main=vert?H:W,cr=vert?W:H,x0=main-ST,fx=n=>n.toFixed(2),pt=(u,v)=>vert?`${fx(v)},${fx(u)}`:`${fx(u)},${fx(v)}`,arc=(r,s,u,v)=>`A${fx(r)},${fx(r)} 0 0 ${vert?1-s:s} ${pt(u,v)}`,at2=(u,v)=>vert?{x:v,y:u}:{x:u,y:v};
 const br=(cr-2*NT-NO*HO)/(NO+1),bs=[];for(let i=0;i<=NO;i++){const a=NT+i*(br+HO),pts=[];for(let k=1;k<6;k++)pts.push([x0+(rnd()-.5)*2.6,a+br*k/6]);bs.push({y1:a+br,y0:a,mid:a+br/2,pts,...at2(x0,a+br/2)})}
 let bd=`M${pt(RA,0)}L${pt(x0-NT,0)}${arc(NT,0,x0,NT)}`;bs.forEach((b,i)=>{b.pts.forEach(p=>bd+=`L${pt(...p)}`);bd+=`L${pt(x0,b.y1)}`;if(i<NO)bd+=arc(HO/2,0,x0,b.y1+HO)});bd+=`${arc(NT,0,x0-NT,cr)}L${pt(RA,cr)}${arc(RA,1,0,cr-RA)}L${pt(0,RA)}${arc(RA,1,RA,0)}Z`;
 let sb=`M${pt(x0+NT,0)}L${pt(main-RA,0)}${arc(RA,1,main,RA)}L${pt(main,cr-RA)}${arc(RA,1,main-RA,cr)}L${pt(x0+NT,cr)}${arc(NT,0,x0,cr-NT)}`;for(let i=NO;i>=0;i--){const b=bs[i];for(let k=b.pts.length-1;k>=0;k--)sb+=`L${pt(...b.pts[k])}`;sb+=`L${pt(x0,b.y0)}`;if(i)sb+=arc(HO/2,0,x0,b.y0-HO)}sb+=`${arc(NT,0,x0+NT,0)}Z`;
 const el=$('#tt'),box_=(l,t,wd,ht)=>`left:${l}px;top:${t}px;width:${wd}px;height:${ht}px`;
 el.innerHTML=`<div class="tt-s" style="width:${W}px;height:${H}px"><div class="tt-p"><div class="tt-b"><div class="tt-f"><div class="paper" style="clip-path:path('${bd}')"><div class="inf" style="${vert?box_(24,24,312,236):box_(36,32,410,306)}"><h3>Admit one<br>Every race<br>since 2023</h3><dl><div><dt>Seat</dt><dd>Pit wall</dd></div><div><dt>Price</dt><dd>Free</dd></div><div><dt>Gate</dt><dd>Windows 10, 11</dd></div><div><dt>Size</dt><dd>141 MB</dd></div></dl></div><div class="art" style="${vert?box_(0,276,360,134):box_(478,0,320,372)}"><svg viewBox="0 0 ${vert?'360 134':'320 372'}" role="img" aria-label="The Interlagos circuit with a car going round it"></svg></div></div></div><i class="run" style="${vert?box_(0,276,19,19)+';margin:-9.5px;border-width:3px':box_(478,0,31,31)+';margin:-15.5px;border-width:5px'}"></i></div><svg class="fib" viewBox="0 0 ${W} ${H}" aria-hidden="true">${bs.map(()=>'<path/><path/>').join('')}</svg><button class="tt-t" aria-label="Tear off the stub to download Racecraft for Windows"><div class="paper" style="clip-path:path('${sb}')"><div class="stb" style="${vert?box_(24,H-ST+22,312,ST-44):box_(x0+30,32,ST-58,306)}"><div><strong>Tear here to download</strong><span style="margin-top:10px">Pull it, or just press it</span></div>${vert?'':'<div class="bars"></div>'}</div></div></button></div></div>`;
 const map=vert?fit(360,134,16,-72):fit(320,372,42),way=map.P.map((p,i)=>({transform:`translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`,offset:tme[i]}));$('.art svg',el).innerHTML=`<path d="${map.d}" fill="none" stroke="var(--tr,#fff)" stroke-width="${vert?6:9}" stroke-linejoin="round"/>`;
 // the graphics card drives the car round. Moved by script, it made the browser sort out the whole page again for every frame
 if(calm)$('.run',el).style.transform=way[40].transform;else $('.run',el).animate(way,{duration:77e3,iterations:Infinity}).currentTime=2e4;
 const stg=$('.tt-s',el),pl=$('.tt-p',el),bo=$('.tt-b',el),sE=$('.tt-t',el),fb=$$('.fib path',el),lim=.5,STR=34;let k=1,used=false,s;
 const rst=()=>{s={raf:0,ph:'idle',id:null,sg:1,hx:0,hy:0,hv:0,gx:0,gy:0,st:null,pt:null,a0:0,th:0,tv:0,sx:0,sy:0,vx:0,vy:0,sp:0,pvx:0,pvy:0,tm:0,fd:1,ag:0,bx:0,bv:0,sn:[],sa:[],sl:[]};sE.style.visibility='';pnt(0)};
 const shift=()=>stg.style.transform=`translate${vert?'Y':'X'}(${used?ST*k/2:0}px) scale(${k})`,ft=()=>{k=Math.min(1,(innerWidth-36)/W,innerHeight*(vert?.66:.46)/H);el.style.width=W*k+'px';el.style.height=H*k+'px';shift()};
 function pnt(now){sE.style.transform=`translate(${s.sx.toFixed(2)}px,${s.sy.toFixed(2)}px) rotate(${(s.th*s.sg*57.2958).toFixed(3)}deg)`;sE.style.opacity=s.fd;bo.style.transform=`translate${vert?'Y':'X'}(${s.bx.toFixed(2)}px)`;const co=Math.cos(s.th*s.sg),si=Math.sin(s.th*s.sg);let busy=false;
  bs.forEach((b,i)=>{const dx=b.x-s.hx,dy=b.y-s.hy,tx=s.hx+dx*co-dy*si+s.sx,ty=s.hy+dx*si+dy*co+s.sy,ox=b.x+(vert?0:s.bx),oy=b.y+(vert?s.bx:0),gx=tx-ox,gy=ty-oy,gp=Math.hypot(gx,gy),A=fb[i*2],Z=fb[i*2+1],lv=s.ph!='idle';
   if(!s.sn[i]){if(!lv||gp<.35){A.style.opacity=Z.style.opacity=0;return}const q=clamp(gp/STR),sg=gp*.18,wd=(2.4-1.5*q).toFixed(2),e=2;A.setAttribute('d',`M${fx(ox-(vert?e:0))},${fx(oy-(vert?0:e))}q${fx(gx/2)},${fx(gy/2+sg)} ${fx(gx)},${fx(gy)}`);Z.setAttribute('d',`M${fx(ox+(vert?e:0))},${fx(oy+(vert?0:e))}q${fx(gx/2)},${fx(gy/2-sg)} ${fx(gx)},${fx(gy)}`);A.style.strokeWidth=Z.style.strokeWidth=wd;A.style.opacity=Z.style.opacity=1;s.sl[i]=gp;return}
   const u=(now-s.sa[i])/170;if(!lv||u>=1){A.style.opacity=Z.style.opacity=0;return}busy=true;const L=(s.sl[i]||STR)*.5*(1-u)**2,ux=gp?gx/gp:1,uy=gp?gy/gp:0;A.setAttribute('d',`M${fx(ox)},${fx(oy)}l${fx(ux*L)},${fx(uy*L)}`);Z.setAttribute('d',`M${fx(tx)},${fx(ty)}l${fx(-ux*L)},${fx(-uy*L)}`);A.style.opacity=Z.style.opacity=(1-u)**2});return busy}
 function tick(now){const dt=clamp((now-s.lt)/1000,.001,.034),E=a=>1-Math.exp(-dt/a);s.lt=now;
  if(s.ph=='held'){const al=bs.filter((b,i)=>!s.sn[i]).length/bs.length,a=Math.atan2(s.pt.y-s.hy,s.pt.x-s.hx)-s.a0,wt=clamp(Math.atan2(Math.sin(a),Math.cos(a))*s.sg*.92*(1-.4*al),0,lim+.1);s.th+=(wt-s.th)*E(.035);const al2=clamp((vert?s.pt.y-s.st.y:s.pt.x-s.st.x)*.07,-2,9),sd=clamp((vert?s.pt.x-s.st.x:s.pt.y-s.st.y)*.05,-3,3);s.sx+=((vert?sd:al2)-s.sx)*E(.05);s.sy+=((vert?al2:sd)-s.sy)*E(.05);
   const sl=Math.hypot(s.sx,s.sy),pull=vert?s.pt.y-s.st.y:s.pt.x-s.st.x;let lf=0;bs.forEach((b,i)=>{if(s.sn[i])return;const d=Math.abs(b.mid-s.hv);if(2*d*Math.sin(s.th/2)+sl>STR||s.th>=lim||pull>90+i*9){s.sn[i]=1;s.sa[i]=now;s.bv-=46}else lf++});if(!lf){s.ph='free';s.bv-=150;got()}}
  else if(s.ph=='free'){const co=Math.cos(s.th*s.sg),si=Math.sin(s.th*s.sg),gx=s.gx-s.hx,gy=s.gy-s.hy;s.sx+=(s.pt.x-s.hx-(gx*co-gy*si)-s.sx)*E(.045);s.sy+=(s.pt.y-s.hy-(gx*si+gy*co)-s.sy)*E(.045);s.th+=(lim*.55+clamp(s.pvx*.0009*s.sg,-.3,.3)-s.th)*E(.12)}
  else if(s.ph=='drop'){s.ag+=dt;s.vy+=2400*dt;s.sx+=s.vx*dt;s.sy+=s.vy*dt;s.th+=s.sp*dt;if(s.ag>.2)s.fd=clamp(1-(s.ag-.2)/.42);if(!s.fd){s.ph='idle';sE.style.visibility='hidden'}}
  else if(s.ph=='back'){s.tv+=(-300*s.th-24*s.tv)*dt;s.th+=s.tv*dt;s.sx-=s.sx*E(.07);s.sy-=s.sy*E(.07);if(Math.abs(s.th)<.0008&&Math.hypot(s.sx,s.sy)<.05){s.th=s.tv=s.sx=s.sy=0;s.sn=[];s.ph='idle'}}
  s.bv+=(-520*s.bx-30*s.bv)*dt;s.bx+=s.bv*dt;const busy=pnt(now);if(s.ph!='idle'||busy||Math.abs(s.bx)>.02||Math.abs(s.bv)>.5)s.raf=requestAnimationFrame(tick);else{s.bx=s.bv=0;pnt(now);s.raf=0}}
 const go=()=>{if(!s.raf){s.lt=performance.now();s.raf=requestAnimationFrame(tick)}},loc=e=>{const r=stg.getBoundingClientRect();return{x:(e.clientX-r.left)/k,y:(e.clientY-r.top)/k}};
 const hinge=p=>{const far=(vert?p.x:p.y)<cr/2,v=far?cr-NT:NT,q=at2(x0,v);s.sg=(far?1:-1)*(vert?-1:1);s.hx=q.x;s.hy=q.y;s.hv=v;sE.style.transformOrigin=`${q.x}px ${q.y}px`};
 function drop(vx,vy){s.vx=vx;s.vy=vy;s.sp=clamp(vx*.004,-6,6)+1.2*s.sg;s.ag=0;s.ph='drop';done();go()}
 function done(){got();shift();setTimeout(()=>$('#dn').scrollIntoView({block:'nearest',behavior:calm?'auto':'smooth'}),calm?0:700)}
 // the download starts the moment the last bridge of paper breaks, while the stub is still in the hand: waiting for the drop would be waiting for nothing
 function got(){if(used)return;used=true;sE.tabIndex=-1;window.LAP?.gust(2.6);
  if(WIN)bring(ZIP);
  const dn=$('#dn');dn.innerHTML=(!WIN?`<p><strong>You are in.</strong> Racecraft runs on a Windows PC, so send yourself the link and open it there.</p><button class="btn" id="sl">Send the link</button>`:`<p><strong>You are in. The download has started.</strong> If nothing happened, <a href="${ZIP}">use this link</a>.</p>`)+`<button class="btn q">Tear it again</button>`;dn.classList.add('on');if(!WIN)$('#sl').onclick=async e=>{const b=e.target;try{if(navigator.share)await navigator.share({title:'Racecraft for Windows',url:HOME});else{await navigator.clipboard.writeText(HOME);b.textContent='Link copied'}}catch(x){if(x.name!='AbortError')b.outerHTML=`<a href="${HOME}">${HOME.slice(8,-1)}</a>`}};$('button:last-child',dn).onclick=()=>{used=false;sE.tabIndex=0;cancelAnimationFrame(s.raf);rst();shift();dn.classList.remove('on');sE.focus({preventScroll:true})}}
 const press=()=>{if(used)return;if(calm){sE.style.visibility='hidden';done();return}hinge(vert?{x:W,y:H}:{x:W,y:0});bs.forEach((b,i)=>{s.sn[i]=1;s.sa[i]=performance.now()});s.bv=-420;drop(vert?60:340,vert?60:-420)};
 sE.onpointerdown=e=>{if(used||e.button||s.ph=='drop')return;sE.setPointerCapture(e.pointerId);const p=loc(e);if(s.ph=='back')rst();s.id=e.pointerId;s.st=s.pt=p;s.tm=performance.now();s.mv=0;hinge(p);s.gx=p.x;s.gy=p.y;s.a0=Math.atan2(p.y-s.hy,p.x-s.hx);s.ph='held';pl.style.transform='';go()};
 if(WIN)sE.onpointerenter=sE.onfocus=()=>{if(!met)bring(met='https://release-assets.githubusercontent.com/')};
 // a button that came up somewhere else, say over the browser's own save window, counts as letting go
 sE.onpointermove=e=>{if(s.id!=e.pointerId)return;if(!e.buttons){sE.onpointerup(e);return}const p=loc(e),n=performance.now(),dt=Math.max(.004,(n-s.tm)/1000);s.pvx+=((p.x-s.pt.x)/dt-s.pvx)*.35;s.pvy+=((p.y-s.pt.y)/dt-s.pvy)*.35;s.tm=n;s.pt=p;s.mv=Math.max(s.mv,Math.hypot(p.x-s.st.x,p.y-s.st.y))};
 sE.onpointerup=sE.onpointercancel=e=>{if(s.id!=e.pointerId)return;s.id=null;if(s.ph=='free')drop(clamp(s.pvx,-1600,1600),clamp(s.pvy,-1600,1200));else{s.ph='back';go();s.tap=e.type=='pointerup'&&s.mv<6}};
 sE.onclick=e=>{if(e.detail===0||s.tap){s.tap=false;press()}};
 if(!calm&&!vert)el.onpointermove=e=>{if(s.id!==null)return;const r=el.getBoundingClientRect();pl.style.transform=`perspective(1300px) rotateY(${(((e.clientX-r.left)/r.width-.5)*8).toFixed(2)}deg) rotateX(${((.5-(e.clientY-r.top)/r.height)*7).toFixed(2)}deg)`};el.onpointerleave=()=>pl.style.transform='';pl.style.transition='transform .25s ease-out';
 rst();TK={vert,fit:ft};ft();$('#dn').classList.remove('on')}

ticket();addEventListener('resize',()=>{clearTimeout(ticket.t);ticket.t=setTimeout(ticket,160)});
/* the file comes through a hidden frame, so the visitor stays on this page whatever the answer is.
   WHY the file server's bare address above: on a far line, opening the connection takes twice as long as the answer. Browsers share a connection only among frames of one kind,
   so a first frame opens it when the hand reaches for the stub, and after the tear the file answers at once. That address itself has nothing to show.
   WHY a frame for each: asked for in the first frame while that was just getting its answer, the file was lost (1 of 41 new visitors) */
let met='';function bring(to){const f=document.createElement('iframe');f.hidden=true;f.src=to;document.body.append(f)}
// ask where the file lies while the visitor is still on the way to the ticket: the answer then waits in the server nearest to them
if(WIN)new IntersectionObserver(q=>{if(q[q.length-1].isIntersecting)fetch(ZIP,{redirect:'manual'}).catch(()=>{})},{rootMargin:'150% 0px'}).observe($('#ticket'));

/* ---------- the board. One canvas, so two hundred flaps can turn at once and the page has nothing to lay out: as elements they took up to 40 ms of a frame */
if($('#b')){const COLS=mob()?16:22,ROWS=9,CELLS=COLS*ROWS,AZ='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',bEl=$('#b'),face=document.createElement('canvas'),bx=face.getContext('2d'),type=document.createElement('canvas'),tx=type.getContext('2d');document.documentElement.style.setProperty('--cols',COLS);bEl.append(face);
const now_=Array(CELLS).fill(' '),want=[...now_],turn=new Map(),cast=new Map(),ink={};let cw=1,ch=2,quiet=true,raf=0;
// a letter is printed on its tile once, after that the tile is only copied: the first two rows in the signal colour, the board's own question in a quiet one
const tile=(q,i)=>{const s=i<COLS*2?'y':quiet?'q':'n',id=s+q;let n=cast.get(id);if(n===undefined){if(cast.size==240)cast.clear();n=cast.size;cast.set(id,n);const x=n%20*cw,y=Math.floor(n/20)*ch;tx.save();tx.beginPath();tx.roundRect?tx.roundRect(x,y,cw,ch,cw*.1):tx.rect(x,y,cw,ch);tx.clip();
 for(const[k,o]of[[s=='y'?'ty2':'tile2',0],[s=='y'?'ty':'tile',ch/2]]){tx.fillStyle=ink[k];tx.fillRect(x,y+o,cw,ch/2)}tx.fillStyle=ink[s=='q'?'bi':'bk'];tx.translate(x+cw/2,y+ch/2);tx.scale(Math.min(1,cw*.9/(tx.measureText(q).width||1)),1);tx.fillText(q,0,ink.cap/2);tx.restore()}return[n%20*cw,Math.floor(n/20)*ch]};
// p of the way from letter a to letter b: the upper leaf falls to the middle, then the lower one lands
const cell=(i,a,b,p)=>{const X=Math.round((i%COLS+.5)*face.width/COLS-cw/2),Y=Math.round((Math.floor(i/COLS)+.5)*face.height/ROWS-ch/2),h=ch/2,[u,v]=tile(b,i),leaf=(x,y,s,o)=>{const t=s>0?0:h,k=h*Math.abs(s);bx.drawImage(type,x,y+t,cw,h,X,Y+h-(s>0?k:0),cw,k);bx.fillStyle=`rgb(0 0 0/${o.toFixed(3)})`;bx.fillRect(X,Y+h-(s>0?k:0),cw,k)};bx.clearRect(X,Y,cw,ch);
 if(p>=1)bx.drawImage(type,u,v,cw,ch,X,Y,cw,ch);else{const[x,y]=tile(a,i);bx.drawImage(type,u,v,cw,h,X,Y,cw,h);bx.drawImage(type,x,y+h,cw,h,X,Y+h,cw,h);if(p<.5){const e=(2*p)**3;leaf(x,y,Math.cos(e*1.571),.28*e)}else{const e=(2-2*p)**3;leaf(u,v,-Math.cos(e*1.571),.22*e)}}bx.fillStyle=ink.bl;bx.fillRect(X,Y+h-ink.ln/2,cw,ink.ln)};
const all=()=>{for(let i=0;i<CELLS;i++)cell(i,now_[i],now_[i],1)},hush=v=>{if(quiet!=v){quiet=v;all()}};
const run=n=>{raf=0;for(const[i,f]of turn){if(n<f.t)continue;let ms;while(f.q.length&&n-f.t>=(ms=f.q[1]?70:130)){f.t+=ms;now_[i]=f.q.shift()}if(f.q.length)cell(i,now_[i],f.q[0],(n-f.t)/ms);else{turn.delete(i);cell(i,now_[i],now_[i],1)}}if(turn.size)raf=requestAnimationFrame(run)};
const flap=(i,q,n,wait)=>{want[i]=q;if(calm){now_[i]=q;cell(i,q,q,1);return}turn.set(i,{q:[...Array.from({length:n},()=>AZ[Math.random()*36|0]),q],t:performance.now()+wait});raf||=requestAnimationFrame(run)};
// size and colours: again whenever the column or the letters have changed
const dress=()=>{const d=Math.min(2,devicePixelRatio||1),w=Math.round(face.clientWidth*d),h=Math.round(face.clientHeight*d),g=(mob()?3:4)*d,s=getComputedStyle(bEl);if(!w)return;face.width=w;face.height=h;cw=Math.floor(w/COLS-g);ch=2*Math.floor((h/ROWS-g)/2);type.width=cw*20;type.height=ch*12;cast.clear();for(const k of['tile','tile2','ty','ty2','bk','bi','bl'])ink[k]=s.getPropertyValue('--'+k).trim();
 tx.font=`850 ${Math.round(cw*1.14)}px Anybody,"Arial Narrow",sans-serif`;tx.fontStretch='extra-condensed';tx.textAlign='center';ink.cap=tx.measureText('H').actualBoundingBoxAscent;ink.ln=2*Math.max(1,Math.round(.7*d));all()};
new ResizeObserver(dress).observe(face);LETTERS.then(dress);
const wrap=s=>{const r=[];let l='';for(let q of s.split(/\s+/).filter(Boolean)){while(q.length>COLS){if(l){r.push(l);l=''}r.push(q.slice(0,COLS));q=q.slice(COLS)}if((l+' '+q).trim().length>COLS){r.push(l);l=q}else l=(l+' '+q).trim()}if(l)r.push(l);return r};
const show=(rows,slow)=>{for(let y=0;y<ROWS;y++){const s=[...(rows[y]||'').toUpperCase()].slice(0,COLS);for(let x=0;x<COLS;x++){const i=y*COLS+x,q=s[x]||' ';if(want[i]!=q)flap(i,q,slow?3:1,slow?x*26+y*70:0)}}};
const val=()=>({n:$('#nm').value.trim(),t:$('#tp :checked')?.value||'',m:$('#ms').value.trim()}),lamps=n=>$$('#li i').forEach((l,i)=>l.classList.toggle('on',i<n));let busy=false;
function sync(slow){const{n,t,m}=val();hush(!m);show([n?'FROM '+n:'TO THE PIT WALL',t||'ABOUT',...(m?wrap(m).slice(-(ROWS-2)):['',...wrap('WHAT WOULD YOU ASK IF YOU COULD STAND ON THE PIT WALL')])],slow);if(!busy)lamps(m?Math.min(5,(t?2:1)+Math.ceil(Math.min(60,m.length)/20)):t?1:0)}
let begun=false;const start=()=>{if(begun)return;begun=true;window.LAP?.board(null);if(calm){sync();return}busy=true;let n=0;const go=()=>{n++;if(n<=5){lamps(n);setTimeout(go,300)}else{busy=false;sync(1)}};setTimeout(go,150)};
$('#fm').oninput=()=>{$('#er').textContent='';for(const e of $$('#fm [aria-invalid]'))e.removeAttribute('aria-invalid');sync()};
const oops=(s,e)=>{$('#er').textContent=s;if(e){e.setAttribute('aria-invalid','true');e.focus()}};
// without this script the form goes to the same address the plain way, checked by the browser
$('#fm').noValidate=true;
$('#fm').onsubmit=async e=>{e.preventDefault();const{n,m}=val(),em=$('#em'),k=$('#fm .btn'),mail='That e-mail address does not look right. Correct it, or leave it empty.';if(k.disabled)return;if(!m)return oops('Write a message first, then press the button again.',$('#ms'));if(!em.validity.valid)return oops(mail,em);
 k.disabled=true;lamps(5);let r={ok:!FORM},field;if(FORM)try{r=await fetch(FORM,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(Object.fromEntries([...new FormData($('#fm'))].filter(q=>q[1].trim()))),signal:AbortSignal.timeout(15e3)});field=(await r.json()).errors?.[0]?.field}catch{}k.disabled=false;
 // the words stay in the form until the service has said yes
 if(!r.ok){lamps(0);if(field=='email')return oops(mail,em);return oops('It did not go through. Your words are still here, so please try again in a minute.')}
 setTimeout(()=>{lamps(0);hush(false);show(['LIGHTS OUT',n?'THANKS '+n:'THANK YOU','',...wrap(FORM?'YOUR MESSAGE IS ON ITS WAY TO THE PIT WALL':'THIS IS THE PROTOTYPE SO NOTHING WAS SENT')],1)},calm?0:600);
 if(!FORM){$('#oh').textContent='Nothing was sent';$('#ok p').textContent='This is the prototype. On the website this button sends your message to the maker of Racecraft.'}$('#bd').classList.add('sent');$('#oh').focus({preventScroll:true});$('#ok').scrollIntoView({block:'center'})}; // the page is shorter without the form: unscrolled, the thanks would stand above the window
$('#ed').onclick=()=>{$('#ms').value='';$('#bd').classList.remove('sent');sync(1);$('#ms').focus()};

addEventListener('load',()=>{if(window.LAP)LAP.board(start);else start()})}
}
