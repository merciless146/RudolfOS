// 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 13): the archive window's small things. Archive Manager
// listed an archive as flat paths in its own order, with no sort, filter, Select all or count; the page's window had Extract selected and
// Preview on with nothing ticked, Add took one file, New archive one, nothing could be taken out, and no window said the totals. Now
// (desktop/arctree165.js) both windows draw a tree, sorted and filtered, ticks counted, Enter extracts, Add and New take several, Remove
// asks and takes ticked files out, and the title says the packed and unpacked totals. The steps taken in the desktop page, the same in
// Chromium (arctree165_t.js) and on Lite (iso/qt/webkit/arctree165_ci.py). rudolfd is a stand-in here, in the page (rd replaced), for the
// disk's window. A module: STEPS is the page's code, as a string (no // comments in the page's code).
//   await __at165(dir) -> {checks: [[name, ok, detail]...]}  (COUNT checks). The page must have been loaded with window.RUDOLFD set.
const COUNT = 25;
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||10000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const closeAll=()=>wins.slice().forEach(w=>{try{w.close()}catch(e){}});
 const HOSTILE='<img src=x onerror="window.__at165=1">.txt';
 const rows=W=>[...W.body.querySelectorAll('.arctw tbody tr')];
 const shown=W=>rows(W).map(r=>r.children[1]&&r.children[1].textContent.trim()).filter(Boolean);
 const rowOf=(W,p)=>rows(W).find(r=>r.dataset.path==p);
 const tickRow=(W,p,on)=>{const r=rowOf(W,p),c=r&&r.querySelector('input[type=checkbox]');if(!c)return false;if(c.checked!=on){c.checked=on;c.dispatchEvent(new Event('change',{bubbles:true}))}return true};
 const cnt=W=>W.body.querySelector('.arctn').textContent;
 const title=W=>W.el.querySelector('.t').textContent;
 const zipNames=async at=>{const z=await JSZip.loadAsync(dataToBlob(node(at)));return Object.keys(z.files).filter(k=>!z.files[k].dir).sort()};
 const zipText=async(at,n)=>{const z=await JSZip.loadAsync(dataToBlob(node(at)));const f=z.file(n);return f?f.async('string'):null};
 const flat=(o,pre)=>{const r={};for(const[k,v]of Object.entries(o||{})){if(isDir(v))Object.assign(r,flat(v,pre+k+'/'));else r[(pre+k).toUpperCase()]=v}return r};
 const openPage=async at=>{const W=await archiveApp(at),st=W.body.querySelector('.stat');await until(()=>st.textContent&&!/^Reading/.test(st.textContent)&&W.body.querySelector('.arctw table'),8000);return W};
 const mkZip=async(D,nm,files)=>{const z=new JSZip();for(const[k,v]of Object.entries(files))v==null?z.folder(k):z.file(k,v);D[nm]='data:application/zip;base64,'+await z.generateAsync({type:'base64'});fsSave()};
 const S={bodies:[]};
 const big=[];for(let i=0;i<5000;i++)big.push({name:'many/f'+i+'.txt',size:i,dir:false});
 const DISK=()=>[{name:'Docs/',size:0,dir:true},{name:'Docs/read me.txt',size:30,dir:false},{name:'Docs/b.txt',size:4,dir:false},{name:'top.txt',size:7,dir:false},{name:'bad'+String.fromCharCode(10)+'name.txt',size:2,dir:false}];
 let LIST=DISK;
 const stub=async(p,o)=>{o=o||{};const post=(o.method||(o.body!=null?'POST':'GET'))=='POST',a=String(p).split('?')[0];
  if(a=='dl/zip'){const it=LIST();return {ok:true,items:it,more:false,total:it.length,bytes:it.reduce((s,x)=>s+x.size,0)}}
  if(a=='dl/unzip'){S.bodies.push(o.body===undefined?null:o.body);S.job=1;return {ok:true,message:'started'}}
  if(a=='job')return {ok:true,name:'dl-unzip',running:false,status:0,log:'done'};
  if(a=='dl/unzipped'){if(post)return {ok:true};return {ok:true,running:false,acct:'',dest:'/media/USB/big',dirs:[],files:[{path:'x',disk:'x',size:1}],end:'done 1 0',skipped:0,links:0}}
  return {ok:true}};
 window.__at165=async function(base){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);try{
  closeAll();SECC.av.on=false;const NT=[];window.notify=(t,b)=>{NT.push(t+': '+b)};const D=node(base);
  await mkZip(D,'T.ZIP',{'b.txt':'bee','a.txt':'aaaaaaaaaa','sub/two.txt':'two!!','sub/deep/three.txt':'3','Zed/':null,['sub/'+HOSTILE]:'<b>x</b>'});const at=[...base,'T.ZIP'];
  let W=await openPage(at);
  let s=shown(W);
  ok('1. the page\'s window: folders as a tree, first and by name (an implied folder drawn too), the files under them by name, no flat path',
   W&&s.join('|')==['▾ 📁 sub','▾ 📁 deep','📄 three.txt','📄 '+HOSTILE,'📄 two.txt','▾ 📁 Zed','📄 a.txt','📄 b.txt'].join('|')&&!s.some(x=>x.includes('sub/'))&&rowOf(W,'sub/deep/three.txt'),s);
  ok('2. ...a name that is markup stays text (no element made, nothing run)',!W.body.querySelector('.arctw img')&&typeof window.__at165=='function');
  const off=()=>['.es','.pv','.rm'].map(c=>W.body.querySelector(c).disabled);
  ok('3. nothing ticked: Extract selected, Preview and Remove off; the count says none',off().join()=='true,true,true'&&cnt(W)=='5 file(s) · none ticked',[off(),cnt(W)]);
  ok('4. the title says the totals: packed (the ZIP\'s own size) and unpacked',new RegExp('^Archive Manager - T\\.ZIP \\('+fmtB(zipSizeOf(node(at))).replace('.','\\.')+' packed, 27 B unpacked\\)$').test(title(W)),title(W));
  W.body.querySelector('.arcss-h').click();s=shown(W);
  ok('5. Size\'s heading: sorted by size, smallest first (folders first still)',s.slice(-2).join('|')=='📄 b.txt|📄 a.txt'&&s.indexOf('📄 three.txt')<s.indexOf('📄 two.txt')&&/▲/.test(W.body.querySelector('.arcss-h').textContent),s);
  W.body.querySelector('.arcss-h').click();s=shown(W);
  ok('6. ...again: largest first',s.slice(-2).join('|')=='📄 a.txt|📄 b.txt'&&/▼/.test(W.body.querySelector('.arcss-h').textContent),s);
  W.body.querySelector('.arcsn-h').click();
  const fi=W.body.querySelector('.arctf');fi.value='TWO';fi.dispatchEvent(new Event('input'));s=shown(W);
  ok('7. the filter: only the names that hold it (any case), with their folders',s.join('|')=='▾ 📁 sub|📄 two.txt',s);
  fi.value='zzz';fi.dispatchEvent(new Event('input'));
  ok('8. ...one nothing holds: said',W.body.querySelector('.arctnone')&&W.body.querySelector('.arctnone').textContent=='No name holds “zzz”.',rows(W).map(r=>r.textContent));
  fi.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  ok('9. ...Escape clears it: every row again',fi.value==''&&shown(W).length==8,shown(W));
  W.body.querySelector('.arcsa').click();
  ok('10. Select all: every file ticked, the count and their size said, Extract selected and Remove on, Preview off (more than one)',cnt(W)=='5 of 5 file(s) ticked · 27 B'&&off().join()=='false,true,false',[cnt(W),off()]);
  W.body.querySelector('.arcsn').click();
  ok('11. Select none: none ticked, all off again',cnt(W)=='5 file(s) · none ticked'&&off().join()=='true,true,true'&&!W.body.querySelector('.arctw input:checked'),cnt(W));
  tickRow(W,'sub',true);const sc=rowOf(W,'sub').querySelector('input');
  ok('12. a folder\'s tick ticks all in it, deeper folders too',cnt(W)=='3 of 5 file(s) ticked · 14 B'&&['sub/two.txt','sub/deep/three.txt','sub/'+HOSTILE].every(p=>rowOf(W,p).querySelector('input').checked)&&rowOf(W,'sub/deep').querySelector('input').checked,cnt(W));
  tickRow(W,'sub/two.txt',false);
  ok('13. ...one of them unticked: the folder shows it is partly ticked',sc.indeterminate&&!sc.checked&&cnt(W)=='2 of 5 file(s) ticked · 9 B',[sc.indeterminate,sc.checked,cnt(W)]);
  rowOf(W,'sub').querySelector('.arctg').click();s=shown(W);
  ok('14. ▾ folds a folder: its rows go, its ticks stay',s.join('|')=='▸ 📁 sub|▾ 📁 Zed|📄 a.txt|📄 b.txt'&&cnt(W)=='2 of 5 file(s) ticked · 9 B',[s,cnt(W)]);
  rows(W)[2].dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  const out=await until(()=>{const k=Object.keys(D).find(x=>/^T( \(\d\))?$/.test(x)&&isDir(D[x]));return k&&D[k]},6000);const ff=flat(out,'');
  ok('15. Enter in the list extracts what is ticked, folded or not: those two files, where they were in the archive',out&&Object.keys(ff).length==2&&ff['SUB/DEEP/THREE.TXT']=='3'&&Object.keys(ff).some(k=>/^SUB\/[^/]+$/.test(k)&&ff[k]=='<b>x</b>'),ff&&Object.keys(ff));
  for(const k of Object.keys(D))if(/^T( \(\d\))?$/.test(k)&&isDir(D[k]))delete D[k];fsSave();
  W.body.querySelector('.arcsn').click();rowOf(W,'sub').querySelector('.arctg').click();tickRow(W,'a.txt',true);
  W.body.querySelector('.rm').click();let ask=await until(()=>document.querySelector('.arcrmn'),4000);
  const msg=ask&&ask.closest('.body').querySelector('.msg').textContent;ask&&ask.click();await wait(300);
  ok('16. Remove asks first; Cancel: the ZIP as it was, "Nothing was removed."',msg=='Take this file out of T.ZIP? It is not kept anywhere else: extract it first to keep it.'&&(await zipNames(at)).length==5&&W.body.querySelector('.stat').textContent=='Nothing was removed.',{msg,st:W.body.querySelector('.stat').textContent});
  tickRow(W,'a.txt',true);tickRow(W,'Zed',true);W.body.querySelector('.rm').click();ask=await until(()=>document.querySelector('.arcrmy'),4000);ask&&ask.click();
  await until(async()=>!(await zipNames(at)).includes('a.txt'),6000);await until(()=>/file\(s\) in T\.ZIP/.test(W.body.querySelector('.stat').textContent),6000);
  const z1=await JSZip.loadAsync(dataToBlob(node(at)));
  ok('17. ...Remove: the ticked file taken out, every other file kept byte for byte, the list drawn again',!z1.file('a.txt')&&await zipText(at,'b.txt')=='bee'&&await zipText(at,'sub/two.txt')=='two!!'&&(await zipNames(at)).length==4&&!rowOf(W,'a.txt'),await zipNames(at));
  await mkZip(D,'EMPTY.ZIP',{'a.txt':'aye','b.txt':'bee','empty/':null,'keep/in/':null});const atE=[...at.slice(0,-1),'EMPTY.ZIP'];W.close();W=await openPage(atE);
  tickRow(W,'a.txt',true);W.body.querySelector('.rm').click();ask=await until(()=>document.querySelector('.arcrmy'),4000);ask&&ask.click();
  const zE=await until(async()=>{const z=await JSZip.loadAsync(dataToBlob(node(atE)));return !z.file('a.txt')&&z},8000),nE=zE?Object.keys(zE.files).sort():[];
  ok('17b. ...and an empty folder nobody ticked is still in the ZIP',nE.includes('empty/')&&nE.includes('keep/in/')&&nE.includes('b.txt'),nE);
  W.close();W=await openPage(at);
  D.ADDS={'ONE.TXT':'one','TWO.TXT':'two',FOLD:{'IN.TXT':'in',DEEP:{'X.TXT':'x'}},'b.txt':'new bee'};fsSave();
  window.arcPickMany=async()=>window.__atPick;window.__atPick=[[...base,'ADDS','ONE.TXT'],[...base,'ADDS','TWO.TXT'],[...base,'ADDS','FOLD']];
  W.body.querySelector('.ad').click();await until(async()=>(await zipNames(at)).length==8,6000);let n=await zipNames(at);
  ok('18. Add files…: two files and a folder at once, the folder\'s own folders kept, nothing asked (no name there)',['ONE.TXT','TWO.TXT','FOLD/IN.TXT','FOLD/DEEP/X.TXT'].every(x=>n.includes(x))&&n.length==8&&!document.querySelector('.dlzk'),n);
  await until(()=>/8 file\(s\) in T\.ZIP/.test(W.body.querySelector('.stat').textContent),4000);
  window.__atPick=[[...base,'ADDS','ONE.TXT'],[...base,'ADDS','b.txt']];W.body.querySelector('.ad').click();ask=await until(()=>document.querySelector('.dlzk'),4000);
  const m2=ask&&ask.closest('.body').querySelector('.msg').textContent;ask&&ask.click();await until(async()=>(await zipNames(at)).length==10,6000);n=await zipNames(at);
  ok('19. ...two names already there: asked once for both; Keep both keeps the old ones and adds the new under free names',m2=='T.ZIP already holds 2 of these names. What should happen to them?'&&n.length==10&&await zipText(at,'b.txt')=='bee'&&await zipText(at,'ONE.TXT')=='one'&&n.includes('ONE - COPY.TXT')&&n.includes('B - COPY.TXT'),{m2,n});
  closeAll();
  window.__atPick=[[...base,'ADDS','ONE.TXT'],[...base,'ADDS','FOLD']];W=archiveApp();W.body.querySelector('.nw').click();
  const nz=await until(()=>Object.keys(D.ADDS).find(k=>/^ONE\.ZIP$/i.test(k)),6000);const nn=nz?await zipNames([...base,'ADDS',nz]):[];
  ok('20. New archive from files…: several at once (a file and a folder), one ZIP named after the first',nn.join('|')==['FOLD/DEEP/X.TXT','FOLD/IN.TXT','ONE.TXT'].join('|'),{nz,nn});
  closeAll();
  window.rd=stub;LIST=DISK;D['BIG.ZIP']=dlMkRef('/media/USB/big.zip',5000000,'full');fsSave();const p=[...base,'BIG.ZIP'];
  const before=new Set(wins);openPath(p);W=await until(()=>wins.find(w=>!before.has(w)&&w.body&&w.body.querySelector('.dlzl .arctw table')),8000);
  s=W?shown(W):[];
  ok('21. the disk\'s window: the same tree and title totals (the file\'s size packed, rudolfd\'s unpacked); a name that cannot be sent has no tick',W&&s.join('|')==['▾ 📁 Docs','📄 b.txt','📄 read me.txt','📄 bad\nname.txt','📄 top.txt'].join('|')&&title(W)=='Archive Manager - BIG.ZIP (4.77 MB packed, 43 B unpacked)'&&!rowOf(W,'bad\nname.txt').querySelector('input')&&cnt(W)=='3 file(s) · none ticked',W&&{s,t:title(W),c:cnt(W)});
  W.body.querySelector('.arcsa').click();
  ok('22. ...Select all ticks only what can be sent',cnt(W)=='3 of 3 file(s) ticked · 41 B'&&!W.body.querySelector('.dlzes').disabled,cnt(W));
  W.body.querySelector('.arcsn').click();tickRow(W,'Docs',true);rows(W)[0].dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  await until(()=>S.bodies.length,6000);
  ok('23. ...a folder ticked and Enter: rudolfd is sent exactly the folder\'s files, one a line',S.bodies[0]=='Docs/read me.txt\nDocs/b.txt',S.bodies);
  await wait(1700);closeAll();LIST=()=>[{name:'many/',size:0,dir:true},...big,{name:'z.txt',size:1,dir:false}];
  const b2=new Set(wins);openPath(p);W=await until(()=>wins.find(w=>!b2.has(w)&&w.body&&w.body.querySelector('.dlzl .arctw table')),8000);
  const n0=W?rows(W).length:-1;W&&rowOf(W,'many').querySelector('.arctg').click();const more=W&&W.body.querySelector('.arctmore');
  ok('24. 5,001 files: the folder opens folded (2 rows); opened, 3,000 rows drawn and the rest said',n0==2&&rows(W).length==3001&&more&&more.textContent=='2,002 more not drawn: fold folders or filter the names to see them.',{n0,n:W&&rows(W).length,m:more&&more.textContent});
  closeAll();
 }catch(e){ok('the steps ran without an error',false,String(e&&e.stack||e))}return {checks:C}};
})()`;
module.exports = {STEPS, COUNT};
