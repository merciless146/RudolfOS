// 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 11): one window for every archive, and one file out of a
// big one. Archive Manager's window for an archive kept on the disk had Extract here and Extract to… only: no ticks, no Extract selected,
// no preview, no Open… (a big archive could only be extracted whole); the page's window had no preview. Now (desktop/arcone165.js) the disk's
// window ticks files, sends Extract selected's names to rudolfd (dl/unzip's body, one a line) and previews one file (dl/zip's entry=),
// and the page's window previews too. The steps taken in the desktop page, the same in Chromium (arcone165_t.js) and on Lite
// (iso/qt/webkit/arcone165_ci.py). rudolfd is a stand-in here, in the page (rd replaced): its own half, and dlzip.sh's, are
// iso/qt/host/dlzip161api_t.sh's and dlzip161_t.sh's. A module: STEPS is the page's code, as a string. (no // comments in the page's code)
//   await __ao165(dir) -> {checks: [[name, ok, detail]...]}  (COUNT checks). The page must have been loaded with window.RUDOLFD set.
const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const COUNT = 18;
const STEPS = String.raw`(function(){
 const PNG1=${JSON.stringify(PNG1)};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||10000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const closeAll=()=>wins.slice().forEach(w=>{try{w.close()}catch(e){}});
 const enc=new TextEncoder(),HOSTILE='<img src=x onerror="window.__ao165=1">.txt';
 const B={'Docs/read me.txt':enc.encode('Read me first.\nA second line.\n'),'pic.png':Uint8Array.from(atob(PNG1),c=>c.charCodeAt(0)),'bin.dat':new Uint8Array([0,1,2,3,0,255]),'x[1].txt':enc.encode('bracket'),[HOSTILE]:enc.encode('<b>not bold</b>')};
 B['err.txt']=null;
 const RLO='photo'+String.fromCharCode(0x202e)+'gpj.exe',JA=String.fromCharCode(0x65e5,0x672c,0x8a9e)+'.txt';B[JA]=enc.encode('konnichiwa');B[RLO]=enc.encode('MZ');
 const items=()=>[{name:'Docs/',size:0,dir:true},...Object.keys(B).map(n=>({name:n,size:B[n]?B[n].length:5,dir:false})),{name:'huge.png',size:9*1048576,dir:false}];
 const S={calls:[],bodies:[],job:null,damaged:null};
 const stub=async(p,o)=>{o=o||{};const post=(o.method||(o.body!=null?'POST':'GET'))=='POST',a=String(p).split('?')[0],q=new URLSearchParams(String(p).split('?')[1]||'');
  if(/^dl\/(zip|unzip|unzipped)$|^job$/.test(a))S.calls.push((post?'POST ':'')+p);
  if(a=='dl/zip'){const en=q.get('entry');if(en!=null){if(!(en in B))throw Object.assign(new Error('That file is not in the archive.'),{status:422});if(B[en]==null)throw Object.assign(new Error('That file is not in the archive.'),{status:422});
    const n=Math.min(+q.get('len')||1048576,8388608);return new Response(B[en].slice(0,n),{headers:{'content-type':'application/octet-stream'}})}
   const it=items();return Object.assign({ok:true,items:it,more:false,total:it.length,bytes:it.reduce((s,x)=>s+x.size,0)},S.damaged||{})}
  if(a=='dl/unzip'){if(!post)throw new Error('use POST');S.bodies.push(o.body===undefined?null:o.body);
   const names=o.body?String(o.body).split('\n'):Object.keys(B).filter(n=>B[n]);S.job={names,n:0};return {ok:true,message:'started'}}
  if(a=='job'){const j=S.job;if(!j)return {ok:true,name:'',running:false,status:0,log:''};j.n++;const N=j.names.length;
   if(j.n<2)return {ok:true,name:'dl-unzip',running:true,status:-1,log:'total '+N+' 0\nprogress 1 '+N+' '+j.names[0]+'\n'};
   j.done=1;return {ok:true,name:'dl-unzip',running:false,status:0,log:'total '+N+' 0\ndone '+N+' 0\n'}}
  if(a=='dl/unzipped'){if(post){S.job=null;return {ok:true}}const j=S.job||{names:[]};
   return {ok:true,running:false,acct:'',dest:'/media/USB/big',dirs:[],files:j.names.map(n=>({path:n,disk:n,size:(B[n]||[]).length})),end:'done '+j.names.length+' 0',skipped:0,links:0}}
  return {ok:true}};
 const btn=(W,c)=>W.body.querySelector(c);
 const diskWin=async before=>until(()=>wins.find(w=>!before.has(w)&&w.body&&w.body.querySelector('.dlzl table')),8000);
 const openDisk=async p=>{const before=new Set(wins);openPath(p);const W=await diskWin(before);if(W)await until(()=>!/^Reading/.test(W.body.querySelector('.dlzs').textContent),5000);return W};
 /* (1.6.5, track A2 item 13: the list is a tree, a row's whole name in its data-path) */
 const rowOf=(W,n)=>{const rs=[...W.body.querySelectorAll('.dlzl tbody tr[data-i]')];return rs.find(r=>r.dataset.path==n)||rs.find(r=>r.textContent.includes(n))};
 const tick=(W,ns)=>{W.body.querySelectorAll('.dlzl input.dlzck').forEach(c=>{const on=ns.some(n=>rowOf(W,n)&&rowOf(W,n).contains(c));if(c.checked!=on){c.checked=on;c.dispatchEvent(new Event('change',{bubbles:true}))}})};
 const peekWin=async before=>until(()=>wins.find(w=>!before.has(w)&&w.body&&w.body.querySelector('.arcpvs')&&!/^Reading/.test(w.body.querySelector('.arcpvs').textContent)),8000);
 const peekBy=async f=>{const before=new Set(wins);await f();const P=await peekWin(before);return P?{P,st:P.body.querySelector('.arcpvs').textContent,txt:(P.body.querySelector('.arcpvt')||{}).textContent,img:P.body.querySelector('.arcpvi')}:{P:null}};
 window.__ao165=async function(base){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);try{
  closeAll();window.rd=stub;SECC.av.on=false;const NT=[];window.notify=(t,b)=>{NT.push(t+': '+b)};
  const D=node(base);D['BIG.ZIP']=dlMkRef('/media/USB/big.zip',5000000,'full');fsSave();const p=[...base,'BIG.ZIP'];
  let W=await openDisk(p);
  const lab=W?[...W.body.querySelectorAll('.xb button')].map(b=>b.textContent+(b.disabled?' (off)':'')):[];
  ok('1. an archive on the disk: one window with Open…, Extract here, Extract to…, Extract selected and Preview (it had the two Extracts only); the last two off until a file is ticked',W&&lab.join('|')=='Open…|Extract here|Extract to…|Extract selected (off)|Preview (off)',lab);
  const cks=W?W.body.querySelectorAll('.dlzl input.dlzck').length:-1,files=items().filter(x=>!x.dir).length;
  ok('2. ...a tick for each file, none for a folder; names are text (a name that is markup makes no element)',cks==files&&W.body.querySelectorAll('.dlzl img').length==0&&!!rowOf(W,HOSTILE),{cks,files});
  tick(W,['Docs/read me.txt']);
  ok('3. ...one file ticked: Extract selected and Preview on',!btn(W,'.dlzes').disabled&&!btn(W,'.dlzpv').disabled);
  let r=await peekBy(()=>btn(W,'.dlzpv').click());const call=S.calls.filter(c=>/entry=/.test(c)).pop()||'';
  ok('4. Preview: the file\'s own text, read by rudolfd (dl/zip entry=, its first 1 MB and a byte)',r.P&&r.txt=='Read me first.\nA second line.\n'&&/^dl\/zip\?path=%2Fmedia%2FUSB%2Fbig\.zip&entry=Docs%2Fread%20me\.txt&len=1048577$/.test(call)&&/^read me\.txt · /.test(r.st),{st:r.st,txt:r.txt,call});r.P&&r.P.close();
  r=await peekBy(()=>rowOf(W,HOSTILE).dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));
  ok('5. a double-click previews too; a markup name and markup text stay text (nothing made, nothing run)',r.P&&r.txt=='<b>not bold</b>'&&!r.P.body.querySelector('.arcpv b,.arcpv img')&&typeof window.__ao165=='function'&&r.P.body.querySelector('.arcpvs').textContent.includes(HOSTILE),{st:r.st,txt:r.txt});r.P&&r.P.close();
  tick(W,['pic.png']);r=await peekBy(()=>btn(W,'.dlzpv').click());const ld=r.img?await until(()=>r.img.complete&&r.img.naturalWidth,4000):0;
  ok('6. an image: shown as the image',r.P&&r.img&&/^data:image\/png;base64,/.test(r.img.src)&&ld==1,{st:r.st,ld});r.P&&r.P.close();
  tick(W,['bin.dat']);r=await peekBy(()=>btn(W,'.dlzpv').click());
  ok('7. a binary file: no preview, said',r.P&&r.st=='There is no preview of bin.dat (6 B): extract it to open it.'&&!r.txt,r.st);r.P&&r.P.close();
  const nc=S.calls.length;tick(W,['huge.png']);r=await peekBy(()=>btn(W,'.dlzpv').click());
  ok('8. an image over 8 MB: too large, said, and nothing asked of rudolfd',r.P&&/^huge\.png \(9(\.0+)? MB\) is too large to preview\. Extract it to open it\.$/.test(r.st)&&S.calls.length==nc,{st:r.st,calls:S.calls.slice(nc)});r.P&&r.P.close();
  tick(W,['err.txt']);r=await peekBy(()=>btn(W,'.dlzpv').click());
  ok('9. what rudolfd refuses is said in the preview',r.P&&r.st=='That file is not in the archive.',r.st);r.P&&r.P.close();
  tick(W,['Docs/read me.txt','x[1].txt']);
  ok('10. two ticked: Preview off, Extract selected on',btn(W,'.dlzpv').disabled&&!btn(W,'.dlzes').disabled);
  btn(W,'.dlzes').click();const ex=await until(()=>NT.find(x=>/^Extracted/.test(x)),8000);
  ok('11. Extract selected: rudolfd is sent exactly the two names, one a line (the request\'s body), and the two are said extracted',S.bodies.at(-1)=='Docs/read me.txt\nx[1].txt'&&ex=='Extracted: 2 file(s) from BIG.ZIP are in /media/USB/big.',{body:S.bodies.at(-1),ex,NT});
  await wait(1700);closeAll();W=await openDisk(p);btn(W,'.dlzx').click();await until(()=>NT.filter(x=>/^Extracted/.test(x)).length>1,8000);
  ok('12. Extract here, nothing ticked: no names sent (the whole archive, as before)',S.bodies.at(-1)===null&&S.bodies.length==2,S.bodies);
  await wait(1700);closeAll();S.damaged={damaged:1,damagedNames:'pic.png'};W=await openDisk(p);tick(W,['Docs/read me.txt']);
  ok('13. a damaged archive: Extract selected and Preview stay off, ticked or not',W&&btn(W,'.dlzes').disabled&&btn(W,'.dlzpv').disabled&&/is damaged/.test(W.body.querySelector('.dlzs').textContent));S.damaged=null;
  const z=new JSZip();z.file('a.txt','in the page\n');z.file('sub/b.txt','b');const zb=await z.generateAsync({type:'base64'});D['SMALL.ZIP']='data:application/zip;base64,'+zb;fsSave();const sp=[...base,'SMALL.ZIP'];
  window.pickVfsFile=async()=>sp;const before=new Set(wins);btn(W,'.dlzo').click();
  const PW=await until(()=>wins.find(w=>!before.has(w)&&w.body&&w.body.querySelector('.al table')&&w.body.querySelector('.pv')),8000);
  ok('14. Open… in the disk\'s window: the archive chosen opens (an archive in the page, in the page\'s window), the disk\'s window closed',PW&&!wins.includes(W),{pw:!!PW});
  const tk=n=>{PW.body.querySelectorAll('.al tr[data-f] input[type=checkbox]').forEach(c=>{const row=c.closest('tr'),on=n.some(x=>row&&row.textContent.includes(x));if(c.checked!=on){c.checked=on;c.dispatchEvent(new Event('change',{bubbles:true}))}})};
  tk(['a.txt']);r=await peekBy(()=>PW.body.querySelector('.pv').click());
  ok('15. the page\'s window previews the same way',r.P&&r.txt=='in the page\n'&&/^a\.txt · /.test(r.st),{st:r.st,txt:r.txt});r.P&&r.P.close();
  tk(['a.txt','b.txt']);PW.body.querySelector('.pv').click();await wait(200);
  ok('16. ...two ticked there: Preview off (as in the disk\'s window, track A2 item 13), no preview',PW.body.querySelector('.pv').disabled&&!PW.body.querySelector('.es').disabled&&!wins.some(w=>w.body&&w.body.querySelector('.arcpvs')),PW.body.querySelector('.stat').textContent);
  closeAll();
  /* names in any script (the owner, 2026-12-27), and one that hides what it is by turning the reading direction */
  closeAll();W=await openDisk(p);tick(W,[JA]);r=await peekBy(()=>btn(W,'.dlzpv').click());
  ok('17. a Japanese name: shown, previewed, and sent to rudolfd as it is',r.P&&r.txt=='konnichiwa'&&r.st.startsWith(JA+' · ')&&S.calls.some(c=>c.includes('entry='+encodeURIComponent(JA)+'&')),{st:r.st,c:S.calls.slice(-2)});r.P&&r.P.close();
  tick(W,['gpj.exe']);const sh='photo'+String.fromCharCode(0xfffd)+'gpj.exe',tr=rowOf(W,'gpj.exe');r=await peekBy(()=>btn(W,'.dlzpv').click());btn(W,'.dlzes').click();await until(()=>S.bodies.at(-1)==RLO,5000);
  ok('18. a name with a character that turns the reading direction: a mark is drawn in its place (list, tick, preview); rudolfd is sent the name itself',tr&&tr.textContent.includes(sh)&&!W.body.textContent.includes(RLO)&&tr.querySelector('input').getAttribute('aria-label')=='Select '+sh&&r.P&&r.st.startsWith(sh)&&S.bodies.at(-1)==RLO,{t:tr&&tr.textContent,st:r.st,b:S.bodies.at(-1)});r.P&&r.P.close();
 }catch(e){ok('the steps ran without an error',false,String(e&&e.stack||e))}return {checks:C}};
})()`;
module.exports = {STEPS, COUNT, PNG1};
