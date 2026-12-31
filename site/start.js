/* Runs before anything is shown. The page starts as plain words and pictures (the class "nogl"). Scripts turn the 3D on, and if one of them fails the plain page comes back. */
{const c=document.documentElement.classList;c.remove('nogl');
addEventListener('error',e=>{if(!window.LAP?.up&&/(site-data|lap-shapes|night(-ui)?)\.js/.test(e.filename||e.target.src)){c.add('nogl');window.PLAIN?.()}},true);
/* three helpers get up while the letters are still on their way, see the end of night.js */
try{window.HELP=[0,1,2].map(()=>{const w=new Worker('lap-worker.js');w.onerror=()=>w.bad=true;return w})}catch{}
/* the letters come in their own time: sky, gantry and lights do not wait for them, and the words stay out of sight until they are there, 2.5 s at most */
const on=()=>c.remove('mute');c.add('mute');setTimeout(on,2500);
window.LETTERS=Promise.all(["900 60px Anybody","500 20px 'Google Sans Flex'","900 20px 'Titillium Web'"].map(f=>document.fonts.load(f))).then(on,on)}
