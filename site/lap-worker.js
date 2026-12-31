// Builds the 3D models away from the page, so nothing stutters while they are made, and unpacks the pictures for night.js at the size they are shown. The page does both itself if a worker is not allowed.
importScripts('site-data.js','lap-shapes.js');
const pic=async q=>{try{const b=await createImageBitmap(await(await fetch(q.src)).blob()),c=new OffscreenCanvas(q.w,q.h).getContext('2d',{willReadFrequently:true});c.imageSmoothingQuality='high';c.drawImage(b,0,0,q.w,q.h);const d=c.getImageData(0,0,q.w,q.h).data.buffer;postMessage({...q,px:d},[d])}catch{postMessage(q)}};
onmessage=e=>{if(e.data.src){pic(e.data);return}const[n,N,split,view]=e.data,s=SHAPES.make(n,N,split,view);postMessage({n,dots:s.dots,mesh:s.mesh,r:s.r,b:s.b},[s.dots.buffer,...(s.mesh?[s.mesh.buffer]:[])])};
