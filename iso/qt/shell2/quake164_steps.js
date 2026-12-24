// 1.6.4, track Q: Quake Engine's steps in the desktop page for the WebKit engines, as quake164_t.js takes them in Chromium (the
// baseline): Lite (iso/qt/webkit/quake164_ci.py, the real rudolf-webkit) and Quake's window on Native (iso/qt/native/quake164_t.js,
// the real rudolf-native). Their tests click and press keys as a person does (xdotool); these read the page.
// A module: STEPS is the page's code, as a string (no // comments in it: Native's test gives it as one line).
//   await __q164free()   Get free game data, Download in its question: {asked, says, files, games}
//   await __q164play()   Play, then a new game (Single Player › New Game): {start, level, fps, nz, n, frames}
//   __q164box()          the game's screen in the page [x, y, w, h];   __q164lock() {lock, say}   __q164pix() a hash of the picture
//   __q164fit()          the picture's size and the game's screen's {cw, ch, sw, sh, fs, fills: 4:3 and as large as it allows}
//   __q164fsb()          the full screen button (⛶) in the page [x, y, w, h]
//   await __q164pack()   (after __q164modfiles) Import ZIP of a made-up map pack (q164pack/maps/q164m.bsp, q164n.bsp alone) through the
//                        button's own file input, then Play ID1 and load both maps: {say, maps, top, pak0, start, game, q164m, q164n, alive}
//   await __q164replace() files already in ID1 replaced only when the person says so (made-up files): Import ZIP of id1/pak0.pak, Add data of
//                        PAK0.PAK, Get free game data over a PAK1.PAK of another size, Add mod folder of a folder holding ID1\PAK0.PAK, each
//                        answered Cancel; a map added again the same (nothing asked), then changed (asked, Replace): {zip, add, free, mod, same, map}
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=f()}catch(e){}if(r)return r;await wait(60)}return null};
 const W=()=>QAPP.W&&wins.includes(QAPP.W)?QAPP.W:quakeApp();
 const say=()=>W().body.querySelector('.qkst').textContent;
 const cv=()=>W().body.querySelector('.qcv');
 window.__q164box=()=>{const r=cv().getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)};
 window.__q164lock=()=>({lock:!!document.pointerLockElement&&document.pointerLockElement==cv(),say:say(),menu:QAPP.Q?QAPP.Q.state().keyDest==3:null});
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
 const pakRead=u=>{const v=new DataView(u.buffer,u.byteOffset,u.byteLength),o=v.getInt32(4,true),l=v.getInt32(8,true),out={};for(let i=o;i<o+l;i+=64){let n='';for(let k=0;k<56&&u[i+k];k++)n+=String.fromCharCode(u[i+k]);out[n]=u.subarray(v.getInt32(i+56,true),v.getInt32(i+56,true)+v.getInt32(i+60,true))}return out};
 const pakMake=fl=>{let size=12;fl.forEach(([,b])=>size+=b.length);const u=new Uint8Array(size+64*fl.length),v=new DataView(u.buffer);u.set([80,65,67,75]);let o=12;
  fl.forEach(([n,b],i)=>{u.set(b,o);const e=size+64*i;for(let k=0;k<n.length;k++)u[e+k]=n.charCodeAt(k);v.setInt32(e+56,o,true);v.setInt32(e+60,b.length,true);o+=b.length});v.setInt32(4,size,true);v.setInt32(8,64*fl.length,true);return u};
 const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
 window.__q164modfiles=async()=>{const id=node(QROOT).ID1;let bsp=null;for(const k of ['PAK0.PAK','PAK1.PAK','PAK2.PAK'])if(!bsp&&id[k]){const m=pakRead(await qBytes(id[k]));bsp=m['maps/start.bsp']||null}
  if(!bsp)return null;const pak=pakMake([['maps/q164.bsp',bsp]]);window.__q164mf={'PAK0.PAK':pak,'MAPS/Q164B.BSP':bsp,'README.TXT':new TextEncoder().encode('LQMOD: a made-up test mod (LibreQuake start map, BSD-3-Clause)\n'),'SETUP.EXE':new Uint8Array([77,90,0,0])};
  return {pak:b64(pak),bsp:b64(bsp),pak0:(await qBytes(id['PAK0.PAK'])).length}};
 const dirH=(name,tree)=>{const h={kind:'directory',name,async *entries(){for(const k in tree)yield [k,tree[k] instanceof Uint8Array?{kind:'file',name:k,async getFile(){return new File([tree[k]],k)}}:dirH(k,tree[k])]}};h[Symbol.asyncIterator]=h.entries;return h};
 window.__q164modadd=async()=>{const w=W(),f=window.__q164mf,tree={'PAK0.PAK':f['PAK0.PAK'],'MAPS':{'Q164B.BSP':f['MAPS/Q164B.BSP']},'README.TXT':f['README.TXT'],'SETUP.EXE':f['SETUP.EXE']};
  const sdp=window.showDirectoryPicker;window.showDirectoryPicker=async()=>dirH('lqmod',tree);w.say('');try{w.body.querySelector('.qmod').click();await until(()=>/^Added|no Quake|too /.test(say()),30000)}finally{window.showDirectoryPicker=sdp}return say()};
 window.__q164modstate=async()=>{const w=W(),r=node(QROOT),m=r.LQMOD||{};return {say:say(),games:qGames(),chosen:w.body.querySelector('.qg').value,mod:Object.keys(m).sort(),maps:Object.keys(m.MAPS||{}),pak0:(await qBytes(r.ID1['PAK0.PAK'])).length,modpak:m['PAK0.PAK']?(await qBytes(m['PAK0.PAK'])).length:0}};
 window.__q164modplay=async()=>{const w=W();if(w.running())w.stop();await wait(300);w.body.querySelector('.qp').click();
  const s0=await until(()=>w.running()&&QAPP.Q&&QAPP.Q.state().frames>30&&QAPP.Q.state(),30000);const r={start:!!s0,game:QC.game};
  await maps(w,r,['q164','q164b']);r.alive=w.running();w.stop();return r};
 const maps=async(w,r,ms)=>{for(const m of ms){QAPP.Q.cmd('disconnect');await until(()=>QAPP.Q.state().server==0,10000);w.log='';QAPP.Q.cmd('map '+m);
   const s=await until(()=>{const s=QAPP.Q.state();return s.server==1&&s.cls==2&&s.health>0&&s},30000);await wait(800);const p=__q164pix(),lg=String(w.log||'');
   r[m]={title:QAPP.Q.mapname(),ok:!!s&&!/Couldn't spawn|not found|can't find maps/i.test(lg),nz:p.nz,n:p.n,log:lg.split('\n').filter(l=>/map|spawn|find/i.test(l)).slice(0,4)}}};
 window.__q164pack=async()=>{const w=W(),f=window.__q164mf;if(!f)return null;if(w.running())w.stop();await wait(300);
  const id=node(QROOT).ID1,pak0=(await qBytes(id['PAK0.PAK'])).length,z=new JSZip();
  z.file('q164pack/maps/q164m.bsp',f['MAPS/Q164B.BSP']);z.file('q164pack/readme.txt','Q164PACK: a made-up test map pack (LibreQuake start map, BSD-3-Clause)\n');z.file('q164n.bsp',f['MAPS/Q164B.BSP']);
  const zf=new File([await z.generateAsync({type:'uint8array'})],'q164pack.zip',{type:'application/zip'}),inp=w.body.querySelector('.qzf'),dt=new DataTransfer();dt.items.add(zf);
  w.say('');inp.files=dt.files;inp.dispatchEvent(new Event('change'));await until(()=>/^Imported|ZIP|not available/.test(say()),30000);
  const r={say:say(),maps:Object.keys(id.MAPS||{}).sort(),top:Object.keys(id).filter(k=>/\.BSP$/i.test(k)),readme:typeof id['README.TXT']=='string',pak0:(await qBytes(id['PAK0.PAK'])).length==pak0};
  const sel=w.body.querySelector('.qg');sel.value='id1';sel.dispatchEvent(new Event('change'));w.body.querySelector('.qp').click();
  r.start=!!await until(()=>w.running()&&QAPP.Q&&QAPP.Q.state().frames>30,30000);r.game=QC.game;if(r.start)await maps(w,r,['q164m','q164n']);r.alive=w.running();w.stop();return r};
 const sig=async v=>{const u=await qBytes(v);let h=0;for(let i=0;i<u.length;i+=997)h=(h*31+u[i])>>>0;return u.length+':'+h};
 const fileIn=async(sel,files)=>{const inp=W().body.querySelector(sel),dt=new DataTransfer();files.forEach(f=>dt.items.add(f));inp.files=dt.files;inp.dispatchEvent(new Event('change'))};
 const answer=async(btn,done)=>{const d=await until(()=>W().body.querySelector('.sdlg'),15000);const t=d?d.innerText.replace(/\s+/g,' '):null;
  if(d){const b=[...d.querySelectorAll('button')].find(x=>x.textContent==btn);b&&b.click()}await until(()=>done.test(say()),30000);return {asked:t,say:say(),left:!!W().body.querySelector('.sdlg')}};
 window.__q164replace=async()=>{const w=W();if(w.running())w.stop();await wait(300);const sel=w.body.querySelector('.qg');sel.value='id1';sel.dispatchEvent(new Event('change'));
  const id=()=>node(QROOT).ID1,fake=new Uint8Array(64);fake.set([80,65,67,75,12,0,0,0,0,0,0,0]);const p0=await sig(id()['PAK0.PAK']),r={p0};
  const z=new JSZip();z.file('q164rel/id1/pak0.pak',fake);z.file('q164rel/id1/q164r.txt','made up');w.say('');
  await fileIn('.qzf',[new File([await z.generateAsync({type:'uint8array'})],'q164rel.zip',{type:'application/zip'})]);
  r.zip=await answer('Cancel',/Nothing was added|Imported/);r.zip.kept=await sig(id()['PAK0.PAK'])==p0;r.zip.txt=!('Q164R.TXT' in id());
  w.say('');await fileIn('.qf',[new File([fake],'PAK0.PAK')]);r.add=await answer('Cancel',/Nothing was added|added to/);r.add.kept=await sig(id()['PAK0.PAK'])==p0;
  const p1v=id()['PAK1.PAK'],p1=await sig(p1v);await qStoreFile(id(),'PAK1.PAK',fake);const own=await sig(id()['PAK1.PAK']);w.say('');w.body.querySelector('.qfree').click();
  const nd=await until(()=>document.querySelector('.natdlg')||w.body.querySelector('.sdlg'),15000);if(nd&&nd.classList.contains('natdlg')){const b=[...nd.querySelectorAll('button')].find(x=>/Download/.test(x.textContent));b&&b.click()}
  r.free=await answer('Cancel',/Nothing was added|Installed|not/);r.free.kept=await sig(id()['PAK1.PAK'])==own;r.free.p0=await sig(id()['PAK0.PAK'])==p0;id()['PAK1.PAK']=p1v;fsSave();r.free.back=await sig(id()['PAK1.PAK'])==p1;
  const sdp=window.showDirectoryPicker;window.showDirectoryPicker=async()=>dirH('q164rel',{ID1:{'PAK0.PAK':fake},Q164X:{'PROGS.DAT':new Uint8Array([1,2,3])}});w.say('');
  try{w.body.querySelector('.qmod').click();r.mod=await answer('Cancel',/Nothing was added|^Added|no Quake/)}finally{window.showDirectoryPicker=sdp}r.mod.kept=await sig(id()['PAK0.PAK'])==p0;r.mod.games=qGames();
  const m1=new Uint8Array([29,0,0,0,7,7,7]),m2=new Uint8Array([29,0,0,0,8,8,8,8]);w.say('');await fileIn('.qf',[new File([m1],'q164r.bsp')]);await until(()=>/added to|Nothing/.test(say()),15000);
  w.say('');await fileIn('.qf',[new File([m1],'q164r.bsp')]);await wait(300);await until(()=>/added to|Nothing/.test(say()),15000);r.same={say:say(),asked:!!w.body.querySelector('.sdlg')};
  w.say('');await fileIn('.qf',[new File([m2],'q164r.bsp')]);r.map=await answer('Replace',/added to|Nothing/);r.map.len=(await qBytes(id().MAPS['Q164R.BSP'])).length;delete id().MAPS['Q164R.BSP'];fsSave();
  r.end=await sig(id()['PAK0.PAK'])==p0;return r};
})()`;
module.exports = {STEPS};
