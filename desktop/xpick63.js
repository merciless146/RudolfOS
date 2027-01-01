/* ===== 1.6.3 (docs/plan-1.6.3.md Part 22, items 1 and 2): File Explorer is the one file chooser =====
   explorerPick({mode:'open'|'save', multiple, types:[[label,[EXT,...]],...] | accept:['image/png',...], name, title, who,
   start, outside, folder}) opens File Explorer itself -- its sidebar, folders, views, sort, search and preview -- in a window of its
   own above the asker, and answers a Promise: the chosen page paths (['C:',...] arrays), one or several, or null if it was
   cancelled. Nothing in it can be renamed, deleted, moved or created (a save's "New folder" is the one exception).

   Where it opens: a picture is asked for: Pictures; music: Music; a video: Videos; else the folder that asker last used
   (kept for the account in its settings, per asker), else o.start, else Documents. A save opens where that asker last saved,
   else Downloads when the asker is outside the page (a website, a Linux app), else Documents.

   o.outside (a website, a Linux app, Lite's pages): only the places a real file can be handed over from are offered -- the
   account's own folders as they are on disk (Desktop, Documents, Downloads, Music, Pictures, Videos). C:'s system folders
   (WINDOWS, PROGRAMS, USERS), another account's, the Trash, Home, Programs and the drives are greyed with the reason (a drive
   cannot be handed over yet). A save keeps the name as it is typed; only C:'s own names are upper-case. */
const XPK_HOME=[['DESKTOP','Desktop'],['DOCUMENTS','Documents'],['PICTURES','Pictures'],['MUSIC','Music'],['VIDEOS','Videos'],['DOWNLOADS','Downloads']];
const xpickK=()=>'bd95xpickwho:'+uid();
function xpickMemo(){return ld(xpickK(),{})}
function xpickMemoSet(who,which,p){if(!who||!Array.isArray(p)||!p.length)return;const m=xpickMemo(),k=who.toLowerCase();m[k]=m[k]||{};
 m[k][which]=p.slice();svj(xpickK(),m)}
/* the types asked for, as [[label,[EXT,...]],...]; an accept list of MIME types becomes the kinds it names */
const XPK_MIME={'image/png':['PNG'],'image/jpeg':['JPG','JPEG'],'image/gif':['GIF'],'image/webp':['WEBP'],'image/svg+xml':['SVG'],'image/bmp':['BMP'],
 'audio/mpeg':['MP3'],'audio/ogg':['OGG'],'audio/wav':['WAV'],'audio/flac':['FLAC'],'video/mp4':['MP4'],'video/webm':['WEBM'],'application/pdf':['PDF'],
 'application/zip':['ZIP'],'text/plain':['TXT'],'text/csv':['CSV'],'application/json':['JSON']};
function xpickTypes(o){if(o.types&&o.types.length)return o.types.map(t=>[t[0],[...(t[1]||[])].map(e=>String(e).toUpperCase())]);
 const acc=o.accept||[];const exts=[];acc.forEach(t=>{(XPK_MIME[t]||(/^image\//.test(t)?['PNG','JPG','JPEG','GIF','WEBP']:/^audio\//.test(t)?['MP3','OGG','WAV','FLAC']:/^video\//.test(t)?['MP4','WEBM']:[])).forEach(e=>exts.includes(e)||exts.push(e))});
 return exts.length?[['Files',exts]]:[]}
function xpickKind(types){const all=types.flatMap(t=>t[1]);if(!all.length)return '';
 const n=k=>all.filter(e=>k.test(e)).length, tot=all.length;
 if(n(/^(PNG|JPE?G|GIF|WEBP|BMP|SVG|HEIC|TIFF?|ICO|AVIF)$/)==tot)return 'PICTURES';
 if(n(/^(MP3|OGG|WAV|FLAC|M4A|AAC|OPUS|MIDI?)$/)==tot)return 'MUSIC';
 if(n(/^(MP4|WEBM|MKV|MOV|AVI|M4V|OGV)$/)==tot)return 'VIDEOS';
 return ''}
function xpickDir(p){let c=Array.isArray(p)&&p.length?p.slice():null;if(!c)return null;while(c.length>1&&!isDir(node(c)))c=c.slice(0,-1);return isDir(node(c))?c:null}
function xpickStart(o){const save=o.mode=='save',who=(o.memo||o.who||'').toLowerCase(),m=(xpickMemo()[who]||{});
 const want=save?m.save:m.open;if(!want&&!save){const k=xpickKind(xpickTypes(o));if(k)return homePath(k)}
 const d=xpickDir(want);if(d)return d;
 const s=xpickDir(o.start);if(s)return s;
 if(save)return o.outside?downloadsPath():homePath('DOCUMENTS');
 /* an open with no types and no history: the asker's own folder if it said one, else Documents (the brief's order) */
 return homePath('DOCUMENTS')}
function xpickTitle(o){const save=o.mode=='save';return (o.title||(save?'Save a file':'Choose a file'))+(o.who?' for '+o.who:'')}
/* (what a website or a Linux app may be handed: the account's own folders as they are on disk, and the drives) */
const XPK_WHY='A website or a Linux app can only be handed files from your own folders (Desktop, Documents, Downloads, Music, Pictures and Videos). A drive cannot be handed over yet.';
function xpickRealOk(path){return XPK_HOME.some(([k])=>{const h=homePath(k);return pkey(h)==pkey(path.slice(0,h.length))})}
function xpickAllowed(path,remote){if(remote)return{ok:true};if(path.length==1)return{ok:true};if(xpickRealOk(path))return{ok:true};
 return{ok:false,why:XPK_WHY}}
/* a page file's bytes or text, for the page's own pickers (a data: URL holds the bytes) */
function xpickValue(p){const v=typeof p=='string'?p:node(p);if(typeof v!='string')return null;
 if(!/^data:/.test(v))return{text:v,mime:''};
 const c=v.indexOf(','),head=v.slice(5,c),b64=/;base64$/i.test(head),mime=head.replace(/;base64$/i,'')||'application/octet-stream',body=v.slice(c+1);
 if(!b64)return{text:decodeURIComponent(body),mime};
 const s=atob(body),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return{bytes:u,mime}}
function xpickTextOf(p){const d=xpickValue(p);if(!d)return null;return d.text!=null?d.text:new TextDecoder().decode(d.bytes)}
function xpickFileOf(p){const d=xpickValue(p);if(!d)return null;return new File([d.bytes||d.text||''],Array.isArray(p)?p.at(-1):'file',{type:d.mime||'text/plain'})}
/* the question a website's or an app's chooser cannot answer for itself: "Replace it?" */
function xpickAsk(text){return new Promise(res=>{const o=document.createElement('div');o.className='rmodal';
 o.innerHTML=ttUi`<div class='rmbox' role='dialog' aria-label='Replace it?' style='max-width:420px'><h3>Replace it?</h3><p class='msg'></p><div class='rmrow'><button class='xpk-no'>Cancel</button><button class='pri xpk-yes'>Replace</button></div></div>`;
 o.querySelector('.msg').textContent=text;document.body.appendChild(o);typeof promptFront=='function'&&promptFront(o);
 const end=v=>{o.remove();res(v)};o.querySelector('.xpk-no').onclick=()=>end(false);o.querySelector('.xpk-yes').onclick=()=>end(true);
 o.addEventListener('keydown',e=>{e.stopPropagation();if(e.key=='Escape')end(false);else if(e.key=='Enter')end(true)});o.querySelector('.xpk-yes').focus()})}
/* a folder the disk itself holds: a drive, or (with the account's folder unlocked) a folder under its home -- there a name keeps its
   own capitals, as every other file written there does */
function xpickOnDisk(P){try{if(!P)return false;if(P.remote)return true;
 return typeof hdOn=='function'&&hdOn()&&typeof homePath=='function'&&Array.isArray(P.path)&&
  homePath().every((x,i)=>P.path[i]==x)&&P.path.length>=homePath().length}catch(e){return false}}
/* ---------- the chooser's bar, mounted into a File Explorer window (files25.js's explorer(start,{pick:...})) ---------- */
function xpickMount(W,o){const mode=o.mode=='save'?'save':'open',save=mode=='save',types=xpickTypes(o),multiple=!!o.multiple&&!save,fold=!!o.folder&&!save;
 const st={o,mode,save,multiple,types,ty:0,done:false,res:o.resolve,fold};
 W.__xpk=st;
 /* (the commands that change files are not offered; a save keeps New folder, as File Explorer's Save as does) */
 const cmd=W.body.querySelector('.xcmd');if(cmd){cmd.hidden=true;cmd.style.display='none'}
 const bar=document.createElement('div');bar.className='xpk';bar.setAttribute('role','group');bar.setAttribute('aria-label',save?'Save':'Open');if(o.pickId!=null)bar.dataset.pick=o.pickId;   /* (its asker's request: a withdrawn request closes only this one) */
 bar.innerHTML=ttUi`<div class='xpk-r'><span class='xpk-what' role='status'></span>${save?ttUi`<label class='xpk-l xpk-nl'>Name<input class='xpk-nm' spellcheck='false' autocomplete='off'></label>`:''}<label class='xpk-l xpk-tl'>Type<select class='xpk-ty'></select></label></div>
 <div class='xpk-r xpk-end'>${save?ttUi`<button class='xpk-new' title='New folder here'>📁 New folder</button>`:''}<button class='xpk-c'>Cancel</button><button class='pri xpk-ok'></button></div>`;
 const stat=W.body.querySelector('.stat');W.body.insertBefore(bar,stat);
 if(o.note){const nt=document.createElement('div');nt.className='xpk-note msg';nt.style.cssText='padding:4px 8px;color:#374151;font-size:12px';nt.textContent=String(o.note);bar.prepend(nt)}
 const q=s=>bar.querySelector(s),ty=q('.xpk-ty'),nm=q('.xpk-nm'),ok=q('.xpk-ok'),what=q('.xpk-what');
 const setMsg=t=>{what.textContent=t||'';what.classList.remove('bad')};
 types.concat([['All files',['*']]]).forEach((t,i)=>{const op=document.createElement('option');op.value=i;op.textContent=t[0];ty.appendChild(op)});
 /* the list is filtered by the chosen type, in an open as in a save (a folder is always shown) */
 /* (1.6.4 Part 9, item 6: o.folder, a folder is chosen: only folders are shown, and the button takes the folder chosen in the list, else the one open) */
 if(fold)q('.xpk-tl').hidden=true;
 st.match=n=>{if(fold)return false;if(!types.length)return true;const t=types[st.ty];if(!t||t[1][0]=='*')return true;const e=(n.split('.').pop()||'').toUpperCase();return n.includes('.')&&t[1].includes(e)};
 const withExt=n=>{const t=types[st.ty];if(!t||t[1][0]=='*'||!n)return n;const e=(n.split('.').pop()||'').toUpperCase();if(t[1].includes(e))return n;
  const known=types.some(x=>x[1].includes(e));return(known?n.replace(/\.[^.]*$/,''):n)+'.'+(o.outside?t[1][0].toLowerCase():t[1][0])};
 if(save&&o.name){nm.value=o.name;const x=(o.name.split('.').pop()||'').toUpperCase(),i=types.findIndex(t=>t[1].includes(x));if(i>=0)st.ty=i}
 const P=()=>W.__pick.pn();
 const selPaths=()=>W.__pick.selPaths();
 const finish=v=>{if(st.done)return;st.done=true;try{W.close()}catch(e){}st.res&&st.res(v)};
 st.finish=finish;
 const okName=()=>{let v=(nm.value||'').trim();if(!v)return setMsg(save?'Type a name for the file.':'Choose a file.');
  if(/[\\/]/.test(v))return setMsg('A name cannot contain \\ or /.');
  if(save&&!/\.[A-Za-z0-9]{1,5}$/.test(v))v=withExt(v);
  /* (1.6.3 Part 22: C:'s own names are upper-case; a Linux app's Save keeps the name typed. A folder that is on the disk -- the
     signed-in account's own, or a drive -- is the disk's: it keeps the name as it was typed, as a download or an extraction there
     does, and the file the person looks for is named as they typed it) */
  if(!o.outside&&!xpickOnDisk(P()))v=v.toUpperCase();
  if(!(typeof validName=='function'?validName(v):v.length<=60))return setMsg('That name is not allowed (no \\ / : * ? " < > |, at most 60 characters).');
  const p=[...P().path,v],n=node(p);
  if(n!==undefined){xpickAsk('“'+v+'” already exists here. Replace it?').then(yes=>{if(!yes)return;xpickTake(p)});return}
  xpickTake(p)};
 const xpickTake=p=>{xpickMemoSet(o.memo!=null?o.memo:o.who,'save',p.slice(0,-1));finish([p])};
 const folderNow=()=>{const s=selPaths(),one=s.length==1&&isDir(node(s[0]))?s[0]:P().path;if(!one||one.length<2)return setMsg('Open or choose a folder first.');
  xpickMemoSet(o.who,'open',one);finish([one])};
 const openNow=()=>{if(fold)return folderNow();const s=selPaths();if(!s.length)return setMsg('Choose a file first.');
  if(!multiple&&s.length!=1)return setMsg('Choose one file.');
  const one=s[0];if(s.length==1&&isDir(node(one)))return W.__pick.go(P(),one);
  xpickMemoSet(o.who,'open',one.slice(0,-1));finish(multiple?s:[one])};
 ok.textContent=save?'Save':fold?'Choose this folder':'Open';ok.disabled=save||fold?false:true;
 const sync=()=>{if(fold){const s=selPaths(),one=s.length==1&&isDir(node(s[0]))?s[0]:P().path;what.textContent=one&&one.length>1?pName(one):'Open or choose a folder.';what.classList.remove('bad');return}
  if(!save){const s=selPaths();ok.disabled=!(s.length&&(multiple||s.length==1));
   what.textContent=s.length? s.map(p=>pName(p)).join(', ') : 'Choose a file.';what.classList.toggle('bad',!s.length)}};
 st.sync=sync;
 /* the window's own drawing calls this after each draw: the bar's state and the type filter */
 W.__pick.bar=sync;
 q('.xpk-c').onclick=()=>finish(null);
 ok.onclick=()=>save?okName():openNow();
 if(save)q('.xpk-new').onclick=()=>W.__pick.create(1);
 ty.onchange=()=>{st.ty=+ty.value;if(save&&nm.value.trim())nm.value=withExt(nm.value.trim());W.__pick.draw()};
 if(nm)nm.addEventListener('input',()=>st.done||setMsg(''));
 /* Enter is Open/Save, Esc is Cancel; the arrows and typing stay File Explorer's */
 W.el.addEventListener('keydown',e=>{const k=e.key,t=e.target;
  if(k=='Escape'){if(t.tagName=='INPUT'&&!t.classList.contains('xpk-nm'))return;   /* (a new folder's name box: its own Escape) */e.preventDefault();e.stopPropagation();finish(null)}
  else if(k=='Enter'&&!(t.tagName=='BUTTON'||t.tagName=='SELECT'||t.tagName=='A')){if(t.tagName=='INPUT'&&!t.classList.contains('xpk-nm'))return;   /* (the address bar's and the search box's own Enter stay theirs) */
   e.preventDefault();e.stopPropagation();save?okName():openNow()}},true);
 o.match=st.match;   /* (files25's names() filters by PICK.match: the chooser's type list) */
 sync();W.__pick.draw();setTimeout(()=>{(save?nm:W.body.querySelector('.xc'))?.focus()},60);
}
/* a double-click in a chooser: a folder opens (File Explorer's own), a file is chosen (an open) or named (a save) */
function xpickEnter(W,p){const st=W.__xpk;if(!st)return false;
 if(isDir(node(p)))return W.__pick.go(W.__pick.pn(),p);
 const nm=W.body.querySelector('.xpk-nm');
 if(st.save){if(nm){nm.value=p.at(-1);st.sync&&st.sync()}return true}
 st.finish([p]);return true}
/* the keys a chooser keeps: moving, choosing and typing a name's first letters (xkeys165.js xkLooks), Enter, Backspace, Ctrl+A, Escape; nothing that changes files */
function xpickKeys(e,W){if(e.target.tagName=='INPUT'||e.target.tagName=='SELECT')return;const k=e.key,c=e.ctrlKey||e.metaKey;
 if(c&&k.toLowerCase()=='a'){const pn=W.__pick.pn(),st=W.__xpk;pn.sel=new Set(W.__pick.rows().filter(r=>isDir(r.v)||!st.match||st.match(r.n)).map(r=>pkey(r.p)));W.__pick.markSel();st.sync();e.preventDefault();return}
 if(/^(Enter|Backspace|Tab|F5)$/.test(k)||xkLooks(e))return false;   /* (File Explorer's own) */
 e.preventDefault()}
/* the right-click menu for a chooser: look, do not touch */
function xpickCtx(x,y,W){const pn=W.__pick.pn();const s=W.__pick.selPaths(),one=s.length==1?s[0]:null;
 cmenu(x,y,[[one&&isDir(node(one))?'Open':'Open',()=>{if(one)W.__pick.go(pn,isDir(node(one))?one:one.slice(0,-1))},!!one,{icon:'↗'}],'-',
  ['View as details',()=>{pn.view='list';W.__pick.draw()},true,{check:pn.view=='list'}],['View as icons',()=>{pn.view='icons';W.__pick.draw()},true,{check:pn.view=='icons'}],
  ['View as thumbnails',()=>{pn.view='thumbs';W.__pick.draw()},true,{check:pn.view=='thumbs'}],'-',['Refresh',()=>W.__pick.draw(),true,{key:'F5'}],
  ['Folder properties',()=>W.__pick.props(pn.path),!pn.special&&!pn.remote]],{title:pn.remote?pn.remote.label:pShow(pn.path)})}
/* the sidebar: what a website or an app may not be handed is greyed, with the reason */
function xpickSide(side,W){const st=W.__xpk;if(!st||!st.o.outside)return;
 const deny=new Set(['Home','Programs','Trash','Recent','Games (Emu library)']);
 side.querySelectorAll('.xsi:not(.xch)').forEach(d=>{
  if(deny.has(d.dataset.lab)||d.dataset.drv){d.dataset.no='1';d.style.opacity='.45';d.title=XPK_WHY;d.setAttribute('aria-disabled','true')}
  else{d.removeAttribute('data-no');d.style.opacity='';d.removeAttribute('aria-disabled')}})}
/* ---------- Native: the picker is File Explorer's own window (#app=explorer), and its answer comes back through the
   account's storage (the shell's page, an app's page and that window are the same origin; 1.6.3 Part 22) ---------- */
const XPK_NQ=id=>'bd95xpickq:'+id,XPK_NA=id=>'bd95xpicka:'+id;
function xpickNative(){try{return typeof oaNative=='function'&&oaNative()&&typeof ONEAPP!='undefined'&&!!ONEAPP}catch(e){return false}}
function xpickNativeAsker(){return xpickNative()&&ONEAPP.k!='explorer'}
/* (1.6.3 Part 22: no time limit -- someone reading through their folders is not cancelled -- and a request withdrawn closes
   only its own chooser: o.pick is the asker's request, and xpickAbort(that id) withdraws that one, never every chooser open) */
const XPK_ABORT=new Map();
function xpickAbort(pid){const f=XPK_ABORT.get(String(pid));if(f)f()}
function xpickNativeAsk(o){return new Promise(res=>{const id=Math.random().toString(36).slice(2,10)+Date.now().toString(36),pid=o.pick!=null?String(o.pick):null;
 try{localStorage.setItem(XPK_NQ(id),JSON.stringify({o,at:Date.now()}))}catch(e){return res(null)}
 const stop=()=>{clearInterval(iv);try{localStorage.removeItem(XPK_NQ(id));localStorage.removeItem(XPK_NA(id))}catch(e){}};
 let done=false;
 const end=v=>{if(done)return;done=true;stop();if(pid&&XPK_ABORT.get(pid)===abort)XPK_ABORT.delete(pid);res(v)};
 const abort=()=>{try{localStorage.removeItem(XPK_NQ(id))}catch(e){}end(null)};   /* (the chooser sees its request gone and closes) */
 if(pid)XPK_ABORT.set(pid,abort);
 const iv=setInterval(()=>{let a=null,rq='1';try{a=JSON.parse(localStorage.getItem(XPK_NA(id)));rq=localStorage.getItem(XPK_NQ(id))}catch(e){}
  if(rq==null)end(null);   /* (the request is gone: withdrawn, or the chooser closed without answering) */
  else if(a)end(a.v==null?null:a.v)},150);
 /* 1.6.4 (the owner's Vivobook, 2026-12-21, r2026122104: every chooser closed itself, "its question never came"): a window's page
    starts from rudolfd's copy of the storage and, when that copy is newer than the pages' own, drops what it lacks -- the question,
    written a moment before and not sent yet (lsync waits 1.5 s). So it is sent first (at most 3 s), and the window opened after */
 Promise.race([Promise.resolve(window.__rudolfLsFlush&&window.__rudolfLsFlush()).catch(()=>{}),new Promise(r=>setTimeout(r,3000))]).then(()=>{
  if(done)return;try{oaPost({op:'open',app:'explorer',file:'@pick:'+id})}catch(e){end(null)}})})}
/* 1.6.4 (the owner's Vivobook, 2026-12-20: ChatGPT's "Add files" opened a plain File Explorer some 15 s later, whose double-click
   opened the file instead of choosing it). The chooser's window is a page of its own, which starts its app only once the
   account's folders are read -- seconds on a home of 200,000 files -- and it found no question then, so oneapp59.js opened an
   ordinary File Explorer after waiting 6 s for a folder called "@pick:...". Now the question is read as this page starts (and
   waited for, up to 15 s, if it is not there yet); a window opened for a question is a chooser or nothing, never an ordinary
   File Explorer: with no question it answers "cancelled", says why in the log, and closes. */
function xpickNativeId(){try{if(!xpickNative()||ONEAPP.k!='explorer')return null;const m=/^@pick:([a-z0-9]{6,40})$/i.exec(String(ONEAPP.file||'').trim());return m?m[1]:null}catch(e){return null}}
const XPK_T0=Date.now();let XPK_EARLY=null,XPK_LATE=0;
(()=>{const id=xpickNativeId();if(!id)return;
 const rd=()=>{if(XPK_EARLY)return true;try{const q=JSON.parse(localStorage.getItem(XPK_NQ(id)));if(q&&q.o){XPK_EARLY=q;if(Date.now()-XPK_T0>50)XPK_LATE=Date.now()-XPK_T0;return true}}catch(e){}return false};
 if(rd())return;addEventListener('storage',e=>{if(e.key==XPK_NQ(id))rd()});
 const iv=setInterval(()=>{if(rd()||Date.now()-XPK_T0>15000)clearInterval(iv)},100)})();
function xpickNativeGiveUp(id,why){console.warn('xpick: the chooser '+id+' closed without opening: '+why+' ('+(Date.now()-XPK_T0)+' ms after its page began)');
 try{localStorage.setItem(XPK_NA(id),JSON.stringify({v:null,at:Date.now()}))}catch(e){}
 setTimeout(()=>{try{oaPost({op:'close'})}catch(e){try{window.close()}catch(x){}}},80)}
function xpickNativeOpen(){const id=xpickNativeId();if(!id)return false;
 let q=XPK_EARLY;if(!q){try{q=JSON.parse(localStorage.getItem(XPK_NQ(id)))}catch(e){}}
 if(!q||!q.o){   /* (not come yet: waited for, then given up) */
  (async()=>{for(let i=0;i<50&&!XPK_EARLY;i++)await new Promise(r=>setTimeout(r,100));
   if(XPK_EARLY)xpickNativeOpen1(id,XPK_EARLY);else xpickNativeGiveUp(id,'its question never came')})();return true}
 if(XPK_LATE)console.warn('xpick: the chooser '+id+'\'s question came '+XPK_LATE+' ms after its page began');
 xpickNativeOpen1(id,q);return true}
function xpickNativeOpen1(id,q){const m=[null,id];
 const o=q.o;let W=null,done=false;
 const answer=v=>{if(done)return;done=true;try{localStorage.setItem(XPK_NA(m[1]),JSON.stringify({v:v==null?null:v,at:Date.now()}))}catch(e){}
  setTimeout(()=>{try{oaPost({op:'close'})}catch(e){try{window.close()}catch(x){}}},80)};
 W=explorer(xpickStart(o),{pick:true,mode:o.mode=='save'?'save':'open',multiple:!!o.multiple&&o.mode!='save',folder:!!o.folder&&o.mode!='save',types:xpickTypes(o),name:o.name,title:xpickTitle(o),who:o.who,memo:o.memo,outside:!!o.outside,pickId:o.pick!=null?String(o.pick):null,resolve:answer});
 if(!W){xpickNativeGiveUp(id,'File Explorer did not open');return}
 /* (the window fills the window it was given) */
 setTimeout(()=>{try{W.el.style.cssText='left:0;top:0;width:'+innerWidth+'px;height:'+innerHeight+'px;z-index:1'}catch(e){}},60);
 /* (Escape anywhere in this window cancels: it holds only the chooser) */
 document.addEventListener('keydown',e=>{if(e.key=='Escape'&&W.__xpk&&!W.__xpk.done){e.preventDefault();W.__xpk.finish(null)}},true);
 /* (its window closed without answering -- the shell took the app's window, the page went away -- answers null, so the
    asker is never left waiting) */
 addEventListener('pagehide',()=>{if(done)return;done=true;try{localStorage.setItem(XPK_NA(m[1]),JSON.stringify({v:null,at:Date.now()}))}catch(e){}});
 /* (its app went away, or the request was withdrawn: the request key is gone) */
 const iv=setInterval(()=>{if(done)return clearInterval(iv);let still=null;try{still=localStorage.getItem(XPK_NQ(m[1]))}catch(e){still='1'}
  if(!still){clearInterval(iv);if(W.__xpk&&!W.__xpk.done){console.warn('xpick: the chooser '+id+' closed: its question was withdrawn ('+(Date.now()-XPK_T0)+' ms after its page began)');W.__xpk.finish(null)}}},600)}
/* explorerPick: the answer is the chosen page paths, or null */
function explorerPick(o){o=o||{};if(xpickNativeAsker())return xpickNativeAsk(o);const mode=o.mode=='save'?'save':'open',start=xpickStart(o),types=xpickTypes(o);
 return new Promise(res=>explorer(start,{pick:true,mode,multiple:!!o.multiple&&mode!='save',folder:!!o.folder&&mode!='save',types,name:o.name,title:xpickTitle(o),who:o.who,memo:o.memo,outside:!!o.outside,note:o.note,pickId:o.pick!=null?String(o.pick):null,resolve:res}))}
