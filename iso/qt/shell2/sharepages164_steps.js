// 1.6.4 (docs/plan-1.6.4.md Part 23, item 8): sharing a folder's pages (desktop/share164.js): File Explorer's Properties ›
// Sharing, the shared-folder mark, the tray note, Settings › Network › Sharing and Help. The steps are the same in Chromium
// (sharepages164_t.js), on Lite and on Native, against the stand-in iso/qt/host/fixtures/smbui_rd.py. A module: STEPS is the
// page's code, as a string.
//   (in the page, signed in as the administrator ME, whose password is PW) await __sp164(ME, PW) -> {checks: [[name, ok, detail]...]}
//   await __sp164show(NAME) -> Properties › Sharing of that folder open, for a picture: its window's box
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const T=async o=>(await(await fetch('/api/test/sharepages',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||9000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const type=(i,t)=>{i.focus();i.value=t;i.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:t}));i.dispatchEvent(new Event('change',{bubbles:true}))};
 const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,1000)]);
 let AUTO_PW='',APPROVED=[],ASKED=[],ANSWERS=[],NOTE=[];
 const watcher=setInterval(()=>{
  const ms=[...document.querySelectorAll('body>.rmodal')];
  const q=ms.find(m=>m.querySelector('.shyes')&&!m.__seen);
  if(q){q.__seen=1;ASKED.push(q.querySelector('.shq').textContent);NOTE.push((q.querySelector('.shq').nextElementSibling||{}).textContent||'');const a=ANSWERS.shift()||'yes';(a=='yes'?q.querySelector('.shyes'):q.querySelector('.shno')).click();return}
  const p=ms.find(m=>m.querySelector('.ep')&&m.querySelector('.ey')&&!m.__seen);
  if(p&&AUTO_PW){p.__seen=1;APPROVED.push(p.querySelector('.rmr').textContent);type(p.querySelector('.ep'),AUTO_PW);p.querySelector('.ey').click()}
 },25);
 window.__sp164stop=()=>clearInterval(watcher);
 let X=null;const HOME=()=>homePath();
 const homeFolder=n=>HOME().concat([n]);
 const ensure=async()=>{
  const h=node(HOME());if(h&&typeof h=='object'&&h['ShareMe']==null)h['ShareMe']={};if(h&&typeof h=='object'&&h['SecretFolder']==null)h['SecretFolder']={};if(h&&typeof h=='object'&&h['.Hidden']==null)h['.Hidden']={};
  if(h&&typeof h=='object'&&h['note.txt']==null)h['note.txt']='hello';
  try{if(typeof fsSave=='function')fsSave()}catch(e){}
 };
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(HOME());await until(()=>X.body.querySelector('.xc table,.xc .xg,.xc .xempty'));return X};
 const shut=()=>wins.filter(w=>w!==X&&/^Properties/.test((w.el.querySelector('.t')||{}).textContent||'')).forEach(w=>w.close());
 const openProps=async(path)=>{shut();fileProps(path);const W=await until(()=>wins.find(w=>w!==X&&/^Properties/.test((w.el.querySelector('.t')||{}).textContent||'')));return W};
 const tabsOf=W=>[...W.body.querySelectorAll('[role=tab]')].map(b=>b.textContent).join(',');
 const openShare=async(path)=>{const W=await openProps(path);const t=[...W.body.querySelectorAll('[role=tab]')].find(b=>b.textContent=='Sharing');if(!t)return W;t.click();await until(()=>W.body.querySelector('.shpane'));await wait(80);return W};
 const box=W=>W.body.querySelector('.shpane');
 const callCount=async(noBody)=>{const s=await T();return s.calls.filter(c=>!noBody||!/^GET$/.test(c.m)).length};
 const starts=async()=>(await T()).calls.filter(c=>c.a=='share/serve'&&c.m=='POST');
 const stopAll=async()=>{try{await rdPost('share/unserve')}catch(e){}};
 window.__sp164win=()=>X;
 window.__sp164show=async n=>{await ensure();await exp();const W=await openShare(homeFolder(n));await wait(250);const r=W.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__sp164=async function(ME,PW){
  AUTO_PW=PW;APPROVED=[];ASKED=[];ANSWERS=[];
  try{
   await ensure();
   const s0=await T();ok('1. after sign-in nothing is shared and nothing asked to share: no share/serve sent, no tray note',(await starts()).length==0&&!TRAYX.share&&!s0.running,s0);
   /* the tab only for a folder inside the account home (not home, hidden, file, drive) */
   await exp();
   let W=await openProps(HOME());const th=tabsOf(W);
   await shut();W=await openProps(['C:']);const td=tabsOf(W);
   await shut();W=await openProps(homeFolder('.Hidden'));const thi=tabsOf(W);
   await shut();W=await openProps(homeFolder('note.txt'));const tf=tabsOf(W);
   await shut();W=await openProps(homeFolder('ShareMe'));const te=tabsOf(W);
   ok('2. Sharing tab only for an eligible folder: not the home, a drive, a hidden folder or a file',te=='General,Permissions,Sharing'&&th=='General,Permissions'&&td=='General,Permissions'&&thi=='General,Permissions'&&tf=='General,Permissions',[th,td,thi,tf,te]);
   /* (Claude's review of #1402) a folder whose name holds a tab or a line break would split share/serve's lines: never offered */
   {const H=HOME(),bad=['Evil\tDocuments\t1\t1','Evil\nshare X\tDocuments\t1\t1','Ctl\u0001x','Pct%d','Q"q'];bad.forEach(n=>{const o=node(H);if(isDir(o))o[n]={}});
    const rels=bad.map(n=>shareRel164(H.concat([n]))),elig=bad.map(n=>share164Eligible(H.concat([n])));
    const nest=(()=>{const o=node(H);o['Ok']={'bad\nname':{}};return shareRel164(H.concat(['Ok','bad\nname']))})();
    bad.forEach(n=>{const o=node(H);delete o[n]});delete node(H)['Ok'];
    ok('2b. a folder named with a tab, a line break, a control character, % or " (also deeper down) is never offered for sharing',rels.every(r=>r==='')&&elig.every(e=>!e)&&nest==='',{rels,elig,nest})}
   W=await openShare(homeFolder('ShareMe'));let b=box(W);
   const labels=[...b.querySelectorAll('label')].map(l=>l.textContent.trim());
   ok('3. Sharing tab: the controls and words, off by default; share name and sign-in name filled in; password is a password field',labels.includes('Share this folder on the network')&&labels.includes('Share name')&&labels.includes('Sign-in name')&&labels.includes('Share password')&&labels.includes('Other computers can change files')&&labels.includes('Anyone on the network can read it, without a password')&&b.querySelector('.shstart').textContent=='Start sharing'&&!b.querySelector('.shon').checked&&!b.querySelector('.shrw').checked&&!b.querySelector('.shguest').checked&&b.querySelector('#shpw').type=='password'&&b.querySelector('#shname').value=='ShareMe'&&b.querySelector('#shsign').value=='ann'&&!wins.some(w=>w.__spPrompt),[labels]);
   b.querySelector('.shon').click();b.querySelector('.shguest').click();
   let warn=b.querySelector('.shwarn').textContent,rwd=b.querySelector('.shrw').disabled,rwc=b.querySelector('.shrw').checked;
   ok('4. guest share: change-files off and disabled, a plain warning that anyone on the network can read it',/Anyone on the network can read/.test(warn)&&rwd&&!rwc,warn);
   b.querySelector('.shguest').click();
   ok('5. guest unticked: change-files enabled again',!b.querySelector('.shrw').disabled&&!b.querySelector('.shwarn').textContent);
   /* bad names refused before sending */
   const secret='correct horse battery';
   type(b.querySelector('#shname'),'ShareMe');type(b.querySelector('#shsign'),'ann');type(b.querySelector('#shpw'),secret);
   let n0=(await starts()).length;
   const badShare=[' bad','bad ','global','homes','printers','print$','ipc$','bad/name','x'.repeat(41)];
   const badLogin=['Ann','root','nobody','guest','admin','administrator','rudolf','rudolf-smb','daemon','bin','sys','.ann','-ann','bad name','a'.repeat(33)];
   for(const v of badShare){type(b.querySelector('#shname'),v);b.querySelector('.shstart').click();await wait(15)}
   for(const v of badLogin){type(b.querySelector('#shname'),'ShareMe');type(b.querySelector('#shsign'),v);b.querySelector('.shstart').click();await wait(15)}
   type(b.querySelector('#shsign'),'ann');type(b.querySelector('#shpw'),'short');b.querySelector('.shstart').click();await wait(30);
   const badMsg=b.querySelector('.shmsg').textContent;
   ok('6. bad share names, sign-in names and short passwords refused before any request',(await starts()).length==n0&&/8 to 127/.test(badMsg),badMsg);
   /* first share: admin prompt, the network question, then Yes -> private */
   type(b.querySelector('#shname'),'ShareMe');type(b.querySelector('#shsign'),'ann');type(b.querySelector('#shpw'),secret);
   b.querySelector('.shrw').click();ANSWERS=['yes'];b.querySelector('.shstart').click();
   let st=await until(()=>TRAYX.share,12000);
   let calls=await T(),ss=await starts();
   const sh1=ss[0]||{},sh2=ss[1]||{};
   ok('7. first share asks an administrator, asks the network question (exact words), then sends share/serve again with network private',!!st&&ASKED[0]=='Is HomeNet a private network (your home or work), where the other computers are ones you trust?'&&ss.length==2&&(sh1.lines||[]).includes('name ann')&&(sh1.lines||[]).includes('share ShareMe\tShareMe\t1\t0')&&!(sh1.lines||[]).some(x=>x.startsWith('network '))&&(sh2.lines||[]).includes('network private')&&APPROVED.length>=2&&calls.profile=='private'&&calls.running&&calls.shares.length==1,{st:!!st,ASKED,ss,APPROVED,calls});
   const L1=sh1.lines||[],L2=sh2.lines||[];
   ok('8. the share password: only in the POST body when no share password is set yet, cleared from the field, never in a URL, request log or storage',sh1.pw===true&&sh1.pwlen===secret.length&&sh2.pw===true&&sh2.pwlen===secret.length&&box(W).querySelector('#shpw').value===''&&!JSON.stringify(calls.calls).includes(secret)&&!JSON.stringify(Object.entries(localStorage)).includes(secret)&&!location.href.includes(secret)&&!/password /.test(secret)&&(L1.some(x=>x==='password <redacted>'))&&(L2.some(x=>x==='password <redacted>')),{calls:calls.calls.slice(-4)});
   /* the mark, tray note, flyout, Stop */
   const K=HOME().join('/')+'/ShareMe';await until(()=>X.body.querySelector('tr[data-k="'+K+'"] .shmk'));
   const markRow=!!X.body.querySelector('tr[data-k="'+K+'"] .shmk');
   try{favToggle(homeFolder('ShareMe'))}catch(e){}
   X.refresh();await until(()=>X.body.querySelector('.xsi[data-lab="ShareMe"] .shmk'));
   const markSide=!!X.body.querySelector('.xsi[data-lab="ShareMe"] .shmk');
   const vw=X.body.querySelector('.vw');vw.value='icons';vw.dispatchEvent(new Event('change',{bubbles:true}));await wait(100);
   const markGrid=!!X.body.querySelector('.xc .xg [data-k="'+K+'"] .shmk');
   vw.value='list';vw.dispatchEvent(new Event('change',{bubbles:true}));
   const store=localStorage.getItem('bd95share:'+uid())||'';
   ok('9. the shared folder has a small ⇄ mark (list, icons and favourites), and the account list is kept beside favourites',markRow&&markSide&&markGrid&&/ShareMe/.test(store)&&FAVK().startsWith('bd95fav:')&&('bd95share:'+uid()).startsWith('bd95share:')&&!store.includes(secret),{markRow,markSide,markGrid,store});
   ok('10. tray: Sharing 1 folder on the network; flyout has the computer name, \\ADDR\\NAME and Stop',(TRAYX.share.getAttribute('title')||'')=='Sharing 1 folder on the network'&&(()=>{TRAYX.share.click();const p=document.getElementById('shpop');const t=p&&p.textContent||'';return /Sharing 1 folder on the network/.test(t)&&/Rudolf-A1B2/.test(t)&&t.includes('\\\\192.168.1.50\\ShareMe')&&/Stop/.test(t)})());
   /* paused when the screen locks (the server stops, the list kept), then Stop in the tray */
   await T({running:false,paused:true});await shareSync164();await until(()=>TRAYX.share&&TRAYX.share.title=='Sharing 1 folder on the network');
   let p=document.getElementById('shpop');if(p)p.remove();TRAYX.share.click();const ptxt=(document.getElementById('shpop')||{}).textContent||'';
   document.querySelector('#shpop .shstopt').click();
   st=await until(()=>!TRAYX.share);
   calls=await T();
   const markGone=!X.body.querySelector('tr[data-k="'+HOME().join('/')+'/ShareMe"] .shmk');
   ok('11. paused while the screen is locked; Stop sends share/unserve, removes the tray note and the mark',/Paused while the screen is locked/.test(ptxt)&&!!st&&calls.calls.some(c=>c.a=='share/unserve'&&c.m=='POST')&&markGone&&!calls.running&&!calls.shares.length,{ptxt,st:!!st,markGone,calls});
   /* public network through No */
   await T({reset:true});APPROVED=[];ASKED=[];
   W=await openShare(homeFolder('ShareMe'));b=box(W);b.querySelector('.shon').click();type(b.querySelector('#shname'),'ShareMe');type(b.querySelector('#shsign'),'ann');type(b.querySelector('#shpw'),'PublicPass123');
   ANSWERS=['no'];b.querySelector('.shstart').click();
   const pub=await until(()=>/marked public/.test((box(W).querySelector('.shmsg')||{}).textContent||''));
   calls=await T();ss=await starts();
   const pubbtn=box(W).querySelector('.shgoset');
   ok('12b. the question says what No does (marks it public, until Settings), and that Escape decides nothing',/No marks it public/.test(NOTE[NOTE.length-1]||'')&&/Escape decides nothing/.test(NOTE[NOTE.length-1]||''),NOTE);
   ok('12. No to the network question sends network public; a public network is refused with its words and a link to Settings › Network › Sharing',!!pub&&ss.length==2&&(ss[1].lines||[]).includes('network public')&&calls.profile=='public'&&!calls.running&&/marked public/.test(box(W).querySelector('.shmsg').textContent)&&pubbtn&&pubbtn.textContent=='Settings › Network › Sharing',{calls:calls.profile,ss,pubbtn:pubbtn&&pubbtn.textContent,msg:box(W).querySelector('.shmsg').textContent});
   pubbtn.click();await until(()=>wins.some(w=>w.app=='settings'&&/Network Settings/.test(w.sec||'')));
   const openedNet=wins.some(w=>w.app=='settings');wins.filter(w=>w.app=='settings').forEach(w=>w.close());
   ok('13. the link opens Settings on Network',openedNet);
   /* guest share on a private network */
   await T({reset:true,profile:'private'});APPROVED=[];
   W=await openShare(homeFolder('ShareMe'));b=box(W);b.querySelector('.shon').click();type(b.querySelector('#shname'),'GuestShare');type(b.querySelector('#shsign'),'ann');b.querySelector('.shguest').click();
   const gw=b.querySelector('.shwarn').textContent;b.querySelector('.shstart').click();
   st=await until(()=>TRAYX.share,12000);calls=await T();ss=await starts();
   const gsh=ss[0]||{};
   ok('14. guest share starts without a password; no password line, read-only (RW 0, GUEST 1), warning shown',!!st&&gsh.pw!==true&&(gsh.lines||[]).includes('share GuestShare\tShareMe\t0\t1')&&calls.shares.length==1&&calls.shares[0].guest&&!calls.shares[0].rw&&/Anyone on the network can read/.test(gw),{gw,ss,calls});
   TRAYX.share.click();const gtxt=(document.getElementById('shpop')||{}).textContent||'';document.querySelector('#shpop .shstopt').click();await until(()=>!TRAYX.share);
   ok('15. guest share\'s tray flyout says anyone, read only; Stop removes it',/Anyone, read only/.test(gtxt),gtxt);
   /* Set password: POST share/password, body only; then share/serve omits password when one is set */
   await T({reset:true,profile:'private'});APPROVED=[];
   W=await openShare(homeFolder('ShareMe'));b=box(W);b.querySelector('.shon').click();type(b.querySelector('#shname'),'ShareMe');type(b.querySelector('#shsign'),'ann');type(b.querySelector('#shpw'),'NewPass12345');
   b.querySelector('.shsetpw').click();
   const hint=await until(()=>/share password is set/i.test(b.querySelector('.shpwhint').textContent));
   calls=await T();const pc=calls.calls.filter(c=>c.a=='share/password').pop()||{};
   ok('16. Set password sends POST share/password (password only in its body), clears the field and says one is set',!!hint&&pc.pw===true&&pc.pwlen==12&&!JSON.stringify(calls.calls).includes('NewPass12345')&&b.querySelector('#shpw').value===''&&calls.password===true,{pc,hint});
   type(b.querySelector('#shname'),'ShareMe');type(b.querySelector('#shsign'),'ann');type(b.querySelector('#shpw'),'');b.querySelector('.shstart').click();
   st=await until(()=>TRAYX.share,12000);ss=await starts();
   ok('17. when a share password is already set, share/serve has no password line',!!st&&ss.length==1&&(ss[0].lines||[]).includes('share ShareMe\tShareMe\t0\t0')&&(ss[0].lines||[]).some(x=>x==='name ann')&&ss[0].pw!==true,ss);
   b.querySelector('.shstop').click();await until(()=>!TRAYX.share);
   /* Settings › Network › Sharing */
   await T({reset:true,profile:''});APPROVED=[];
   settings('net');const SW=wins.find(w=>w.app=='settings');await SW;await until(()=>SW.body.querySelector('#shstopon')&&SW.body.querySelector('.shnets .shnetn')&&/Rudolf-A1B2/.test(SW.body.querySelector('#shcomp').placeholder)&&SW.body.querySelector('.shlist'));
   const q=s=>SW.body.querySelector(s),labelsS=[...SW.body.querySelectorAll('label')].map(l=>l.textContent.trim()),heads=[...SW.body.querySelectorAll('h4')].map(h=>h.textContent.trim());
   const opts=[...q('#shstopon').options].map(o=>o.textContent);
   ok('18. Settings › Network › Sharing: its labels, stop-sharing drop-down (default sign out), network and computer name',heads.includes('Sharing')&&labelsS.includes('Stop sharing when')&&labelsS.includes('This network')&&labelsS.includes('Computer name')&&labelsS.includes('Who may connect')&&opts.join('|')=='I sign out|the screen locks'&&q('#shstopon').value=='signout'&&/HomeNet/.test(q('.shnetn').textContent)&&/Not marked yet/.test(q('.shnetn').textContent)&&q('#shcomp').placeholder=='Default (Rudolf-A1B2)',{labelsS,opts,net:q('.shnetn').textContent});
   const modeOpts=[...q('#shmode').options].map(o=>o.textContent).join('|');
   ok('19. Who may connect offers Any computer on this network / Only these computers',modeOpts=='Any computer on this network|Only these computers'&&q('#shmode').value=='any',modeOpts);
   q('#shstopon').value='lock';q('#shstopon').dispatchEvent(new Event('change',{bubbles:true}));await until(async()=>false,0);await until(()=>false,120);
   const stLock=await until(async()=>(await T()).stopon=='lock');
   let c1=await T();
   ok('20. Stop sharing when the screen locks: POST share/stopon?v=lock',!!stLock&&c1.calls.some(c=>c.a=='share/stopon'&&c.m=='POST'&&c.q=='v=lock'),c1.stopon);
   q('.shpub').click();await until(async()=>(await T()).profile=='public');await wait(120);
   let ntxt=q('.shnetn').textContent;
   q('.shforget').click();await until(async()=>(await T()).profile==='');await wait(120);
   q('.shpriv').click();const stPriv=await until(async()=>(await T()).profile=='private');await until(()=>/Private/.test(q('.shnetn').textContent));
   c1=await T();
   ok('21. this network: Public and Forget (free), Private (administrator prompt): mark changed, shown',!!stPriv&&/Public/.test(ntxt)&&/Private/.test(q('.shnetn').textContent)&&c1.calls.some(c=>c.a=='share/network'&&c.q=='v=private')&&c1.calls.some(c=>c.a=='share/network'&&c.q=='v=public')&&c1.calls.some(c=>c.a=='share/network'&&c.q=='v=forget'),{ntxt,now:q('.shnetn').textContent});
   const nBefore=(await starts()).length;
   type(q('#shcomp'),'-bad-');q('.shcompsave').click();await wait(60);const badComp=q('.shsetmsg').textContent;
   type(q('#shcomp'),'StudyPC');q('.shcompsave').click();const stComp=await until(async()=>(await T()).computer=='StudyPC');
   type(q('#shcomp'),'');q('.shcompdef').click();const stDef=await until(async()=>(await T()).computer=='Rudolf-A1B2');
   c1=await T();const compCalls=c1.calls.filter(c=>c.a=='share/computer'&&c.m=='POST');
   ok('22. Computer name: bad name refused before sending; Save and Default ask an administrator and change it',!!stComp&&!!stDef&&/1 to 15/.test(badComp)&&compCalls.length==2&&compCalls[0].body=='StudyPC'&&compCalls[1].body===''&&!q('#shcomp').value&&q('#shcomp').placeholder=='Default (Rudolf-A1B2)',{badComp,compCalls,heads});
   q('#shmode').value='only';q('#shmode').dispatchEvent(new Event('change',{bubbles:true}));
   await until(async()=>(await T()).allow_mode=='only');await until(()=>q('.shaddrow .shseen'));
   const seenTxt=[...q('.shseen').options].map(o=>o.textContent).join('|');
   type(q('.shname'),'Phone');q('.shaddb').click();
   const stAdd=await until(async()=>(await T()).computers.length==1);
   c1=await T();const ac=c1.calls.filter(c=>c.a=='share/allow/add').pop()||{};
   const listTxt=q('.shlist').textContent;
   q('.shlrow button').click();const stRem=await until(async()=>(await T()).computers.length==0);
   c1=await T();const rem=c1.calls.filter(c=>c.a=='share/allow/remove').pop()||{};
   ok('23. Only these computers: Add from the seen addresses with a name (administrator prompt, MAC<TAB>NAME), Remove free',!!stAdd&&!!stRem&&/192.168.1.20/.test(seenTxt)&&ac.body=='aa:bb:cc:dd:ee:01\tPhone'&&/Phone/.test(listTxt)&&/aa:bb:cc:dd:ee:01/.test(listTxt)&&/mac=aa%3Abb/.test(rem.q||''),{seenTxt,ac,listTxt,rem});
   q('#shmode').value='any';q('#shmode').dispatchEvent(new Event('change',{bubbles:true}));
   const stAny=await until(async()=>(await T()).allow_mode=='any');
   c1=await T();
   ok('24. Any computer on this network asks an administrator (share/allow/any)',!!stAny&&c1.calls.some(c=>c.a=='share/allow/any'&&c.m=='POST'),c1.allow_mode);
   SW.close();
   /* Help */
   const hw=helpApp('sharing');await wait(120);const ht=hw.body.querySelector('.hc').textContent;
   const hw2=helpApp('files');await wait(120);const ft=hw2.body.querySelector('.hc').textContent;const fbtn=hw2.body.querySelector('[data-help="sharing"]');
   ok('25. Help has "Sharing a folder": what is shared, guest shares, password, private/public, only these computers, when it stops; Files links to it',HELP.some(h=>h[0]=='sharing'&&h[1]=='Sharing a folder')&&/What is shared/.test(ht)&&/Guest shares/.test(ht)&&/The share password/.test(ht)&&/Private and public networks/.test(ht)&&/Only these computers/.test(ht)&&/When it stops/.test(ht)&&/Settings/.test(ht)&&!!fbtn&&!/does not share folders/.test(ft),{head:ht.slice(0,200),ft:ft.slice(0,200)});
   hw.close();hw2.close();
   /* no password anywhere in storage, page state (wins/dom text) or URLs after everything */
   const all=JSON.stringify(Object.entries(localStorage))+location.href+document.body.textContent;
   ok('26. the share password is nowhere in storage, the page or a URL at the end',!all.includes(secret)&&!all.includes('NewPass12345')&&!all.includes('PublicPass123'),JSON.stringify(Object.entries(localStorage)).slice(0,300));
  }catch(e){ok('the steps ran',0,(e&&e.message?e.message+' ':'')+(e&&e.stack||e))}
  finally{AUTO_PW='';clearInterval(watcher);try{wins.filter(w=>w.app=='settings').forEach(w=>w.close())}catch(e){}try{await stopAll()}catch(e){}}
  return{checks:C};
 };
})()`;
module.exports={STEPS};
