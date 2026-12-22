// 1.6.4, track Q: Quake Engine's steps in the desktop page for the WebKit engines, as quake164_t.js takes them in Chromium (the
// baseline): Lite (iso/qt/webkit/quake164_ci.py, the real rudolf-webkit) and Quake's window on Native (iso/qt/native/quake164_t.js,
// the real rudolf-native). Their tests click and press keys as a person does (xdotool); these read the page.
// A module: STEPS is the page's code, as a string (no // comments in it: Native's test gives it as one line).
//   await __q164free()   Get free game data, Download in its question: {asked, says, files, games}
//   await __q164play()   Play, then a new game (Single Player › New Game): {start, level, fps, nz, n, frames}
//   __q164box()          the game's screen in the page [x, y, w, h];   __q164lock() {lock, say}   __q164pix() a hash of the picture
//   __q164fit()          the picture's size and the game's screen's {cw, ch, sw, sh, fs, fills: 4:3 and as large as it allows}
//   __q164fsb()          the full screen button (⛶) in the page [x, y, w, h]
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=f()}catch(e){}if(r)return r;await wait(60)}return null};
 const W=()=>QAPP.W&&wins.includes(QAPP.W)?QAPP.W:quakeApp();
 const say=()=>W().body.querySelector('.qkst').textContent;
 const cv=()=>W().body.querySelector('.qcv');
 window.__q164box=()=>{const r=cv().getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)};
 window.__q164lock=()=>({lock:!!document.pointerLockElement&&document.pointerLockElement==cv(),say:say()});
 window.__q164fit=()=>{const w=W(),c=[...w.body.querySelectorAll('.qcv,.qgpu')].find(x=>x.style.display!='none'),r=c.getBoundingClientRect(),g=w.body.querySelector('.qstage').getBoundingClientRect(),k=Math.min(r.width/c.width,r.height/c.height),cw=Math.round(c.width*k),ch=Math.round(c.height*k),sw=Math.round(g.width),sh=Math.round(g.height);
  return {cw,ch,sw,sh,fs:!!(document.fullscreenElement||document.webkitFullscreenElement),fills:Math.abs(cw/ch-4/3)<0.02&&(cw>=sw-8||ch>=sh-8),page:[innerWidth,innerHeight],run:w.running()}};
 window.__q164fsb=()=>{const r=W().body.querySelector('.qfs').getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)};
 window.__q164pix=()=>{const c=cv(),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=0,nz=0;for(let i=0;i<d.length;i+=40){h=(h*31+d[i]+d[i+1]*7+d[i+2]*13)>>>0;if(d[i]|d[i+1]|d[i+2])nz++}return {h,nz,n:d.length/40}};
 window.__q164free=async()=>{const w=W();w.say('');w.body.querySelector('.qfree').click();
  const d=await until(()=>document.querySelector('.natdlg'),15000);const asked=d?d.innerText:null;
  if(d){const b=[...d.querySelectorAll('button')].find(x=>/Download/.test(x.textContent));b&&b.click()}
  const says=[];await until(()=>{const s=say();if(says.at(-1)!=s)says.push(s);return /Installed|not downloaded|not available|Could not|damaged|cannot/.test(s)&&!/Downloading/.test(s)},240000);
  return {asked,says:says.slice(0,2).concat(says.slice(-2)),files:Object.keys(node(QROOT).ID1||{}).sort(),games:qGames(),play:!w.body.querySelector('.qp').disabled}};
 window.__q164play=async()=>{const w=W();if(!w.running())w.body.querySelector('.qp').click();
  const s0=await until(()=>w.running()&&QAPP.Q&&QAPP.Q.state().frames>60&&QAPP.Q.state(),30000);
  QAPP.Q.cmd('map start');const s1=await until(()=>{const s=QAPP.Q.state();return s.server==1&&s.cls==2&&s.health>0&&s},30000);await wait(1500);
  const p=__q164pix();return {start:s0,level:s1&&{map:QAPP.Q.mapname(),health:s1.health},fps:w.fps,nz:p.nz,n:p.n,frames:QAPP.Q.state().frames}};
})()`;
module.exports = {STEPS};
