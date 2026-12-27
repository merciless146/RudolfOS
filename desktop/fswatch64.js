/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 4): live updates in File Explorer and on the desktop =====
   A file a Linux app, Wine, a download or another window saves, renames or deletes shows at once wherever its folder is open. rudolfd
   watches the folders (POST fs/watch, rudolfd-fswatch.inc: inotify, as the account's own user) and tells what changed, a JSON object a
   line, on an answer that stays open. This page asks for ONE such stream for all of its windows and its desktop (an engine has only six
   connections to rudolfd, and with them all held the whole desktop stalls; rudolfd allows three streams on the computer):
   - the folders: the desktop's own (the main page, or the native desktop's hidden page), then each File Explorer window's: the panes of
     its tab in view first, then its other tabs'; a drive's or a share's folder by its path, a folder of C:\ by where the account's home
     on the disk has it (fsperm64.js's permOfC; what is not on the disk is not watched). At most 32. Another account's folder, opened
     with the window's permission (grant=), in a stream of its own.
   - when that set changes (a folder opened, a window closed), the new stream is asked for first, and the old one closed once the new
     one's first line ("ready") came, so nothing falls in between; every folder new in it is read again after that line;
   - "changed": a drive's folder in view is read again (fs/list) and drawn again only if what it holds changed, its scroll, focus and
     the selection of what is still there kept; a folder of the home: that folder read again (home56.js's hdRefresh, 1.6.5), which redraws C:\
     and the desktop; a name being typed in a window holds its redraw until it is done;
   - "gone": a window showing that folder goes up a level and says why (deleted, moved or renamed, no longer this account's to open); a
     drive's top folder unmounted: the window goes to the home and says the drive is no longer there; a folder of C:\ gone from the
     home: the nearest folder above it that is still there, said the same way;
   - "end": "again" (an hour is over, or the answer stopped without an end line: rudolfd started again) asks again (after a pause that
     grows while it keeps failing); "session", "released", "locked", "gone", "error": no stream until the folders change (or, for
     "session" and "error", a little later);
   - no stream (429: three windows already watch; another error), and a network share or a phone ("remote": rudolfd sees only this
     computer's own changes there): the window's folders are read again when it is used (clicked or focused), as before 1.6.4, at
     most every 2 s; the home's 15-second reading (home56.js) stays as it was.
   No prompts, nothing kept in the page's storage. The web edition has no rudolfd, so nothing of this runs there. ===== */
const FW={st:new Map(),nx:new Map(),off:new Map(),t:0,back:2000,homeT:0};
const fwHomeRoot=()=>typeof hdOn=='function'&&hdOn()&&typeof HD=='object'&&HD.acct?HD_ROOT+HD.acct:'';
const fwUnder=(p,r)=>!!r&&(p==r||p.startsWith(r+'/'));
/* a folder of C:\: where rudolfd has it, or '' */
function fwCPath(p){const h=fwHomeRoot();if(!h||typeof permOfC!='function')return'';try{const o=permOfC(p);return o&&o.path&&fwUnder(o.path,h)?o.path:''}catch(e){return''}}
const fwWins=()=>(typeof wins!='undefined'?wins:[]).filter(W=>W.__fw&&W.el&&W.el.isConnected);
const fwShown=W=>{const A=W.__fw,t=A.tabs()[A.ti()];return t?t.panes:[]};
const fwPanes=W=>{const A=W.__fw,t=A.tabs(),i=A.ti();return[...fwShown(W),...t.filter((x,k)=>k!=i).flatMap(x=>x.panes)]};
function fwOf(pn){if(!pn||pn.special||(pn.filt&&pn.deep))return null;if(pn.remote&&(pn.remote.all||pn.remote.hid))return null;   /* (1.6.5: the disk's places, a hidden folder: looked at, not followed) */
 if(pn.remote)return pn.remote.path?{path:pn.remote.path,grant:pn.remote.grant||''}:null;const p=fwCPath(pn.path);return p?{path:p,grant:''}:null}
/* the desktop's folder: this page draws the desktop (not an app's own window of the native desktop, but its hidden page, which tells
   the shell: oneapp59.js) */
function fwDesk(){const app=typeof ONEAPP!='undefined'&&ONEAPP,svc=typeof OA_SVC!='undefined'&&OA_SVC;return(!app||svc)&&typeof homePath=='function'?fwCPath(homePath('DESKTOP')):''}
function fwWant(){const m=new Map();if(typeof RD=='undefined'||!RD||!RD.token||typeof USER=='undefined'||!USER||(typeof HOMELOCKED!='undefined'&&HOMELOCKED))return m;
 const add=(p,g)=>{if(!p)return;g=g||'';if(!m.has(g))m.set(g,[]);const a=m.get(g);if(a.length<32&&!a.includes(p))a.push(p)};
 try{add(fwDesk(),'');for(const W of fwWins())for(const pn of fwPanes(W)){const f=fwOf(pn);if(f)add(f.path,f.grant)}}catch(e){console.warn('fs/watch',e)}return m}
function fwKick(ms){clearTimeout(FW.t);FW.t=setTimeout(fwSync,ms==null?120:ms)}
/* (asked again at a time set by an earlier answer, whatever kicks come between) */
function fwKickAt(t){if(FW.at&&FW.at<=t+5)return;clearTimeout(FW.t2);FW.at=t;FW.t2=setTimeout(()=>{FW.at=0;fwSync()},Math.max(0,t-Date.now()+10))}
function fwSync(){const want=fwWant(),now=Date.now();
 for(const [g,a] of want){const key=a.join('\n'),cur=FW.nx.get(g)||FW.st.get(g);if(cur&&cur.key==key)continue;const o=FW.off.get(g);if(o&&o.key==key&&now<o.until){if(o.until<1e14)fwKickAt(o.until);continue}FW.off.delete(g);fwOpen(g,a,key)}
 for(const g of new Set([...FW.st.keys(),...FW.nx.keys()]))if(!want.has(g))fwStop(g)}
function fwStop(g){for(const M of [FW.nx,FW.st]){const s=M.get(g);if(s){s.quit=1;s.ctl.abort();M.delete(g)}}}
async function fwOpen(g,a,key,again){const prev=FW.nx.get(g);if(prev){prev.quit=1;prev.ctl.abort()}
 const s={g,key,a,ctl:new AbortController(),live:new Set(),remote:new Set(),ready:0,t:Date.now()};FW.nx.set(g,s);let r;
 try{r=await fetch('/api/'+'fs/watch'+(g?'?grant='+encodeURIComponent(g):''),{method:'POST',headers:{'X-Rudolf-Token':RD.token,'Content-Type':'text/plain'},body:a.join('\n')+'\n',signal:s.ctl.signal})}catch(e){return fwDone(s,null)}
 if(!r.ok||!r.body){const j=await r.json().catch(()=>({}));if(s.quit)return;const old=FW.st.get(g);
  /* (the computer's three are taken, one of them by this page's own stream about to be replaced: that one given up first, and asked again
     once its end can have been seen) */
  if(r.status==429&&old&&!again){old.quit=1;old.ctl.abort();FW.st.delete(g);await new Promise(z=>setTimeout(z,400));if(s.quit)return;return fwOpen(g,a,key,1)}
  if(FW.nx.get(g)===s)FW.nx.delete(g);
  FW.off.set(g,{key,code:r.status,why:j.error||'',until:Date.now()+(r.status==409?30000:r.status==429||r.status>=500?60000:1e15)});
  if(r.status==409||r.status==429||r.status>=500)fwKick(r.status==409?30100:60100);return}
 const rdr=r.body.getReader(),dec=new TextDecoder();let buf='',end=null;
 try{for(;;){const {value,done}=await rdr.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
   while((i=buf.indexOf('\n'))>=0){const l=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!l)continue;let o;try{o=JSON.parse(l)}catch(e){continue}const e=fwLine(s,o);if(e)end=e}}}catch(e){}
 fwDone(s,end)}
/* one line of the stream: what ends it, or null */
function fwLine(s,o){if(s.quit)return null;
 if(o.ready){s.ready=1;for(const f of o.folders||[])(f.remote?s.remote:s.live).add(f.path);s.refused=o.refused||[];
  const was=FW.st.get(s.g);if(FW.nx.get(s.g)===s)FW.nx.delete(s.g);FW.st.set(s.g,s);if(was&&was!==s){was.quit=1;was.ctl.abort()}
  /* (the folders listed after it: those this stream watches and the last one did not) */
  const had=new Set(was&&was!==s&&was.ready?[...was.live,...was.remote]:[]);for(const p of [...s.live,...s.remote])if(!had.has(p))fwChanged(s.g,p);return null}
 if(Array.isArray(o.changed)){for(const c of o.changed)if(c&&c.path)fwChanged(s.g,c.path);return null}
 if(o.gone){s.live.delete(o.gone);s.remote.delete(o.gone);fwGone(s.g,o.gone,o.why);return null}
 return o.end?String(o.end):null}
function fwDone(s,end){for(const M of [FW.nx,FW.st])if(M.get(s.g)===s)M.delete(s.g);if(s.quit)return;const life=Date.now()-s.t;
 if(!end||end=='again'){if(life>60000)FW.back=2000;let ms=300;if(!end){ms=FW.back;FW.back=Math.min(60000,FW.back*2)}FW.off.set(s.g,{key:s.key,until:Date.now()+ms-20});fwKick(ms);return}
 FW.off.set(s.g,{key:s.key,end,until:end=='session'?Date.now()+5000:end=='error'?Date.now()+60000:1e15});if(end=='session'||end=='error')fwKick(end=='session'?5100:60100)}
/* is this folder told of by a stream now: watched, and not a share's or a phone's */
const fwLive=f=>{const s=FW.st.get(f.grant);return!!(s&&s.ready&&s.live.has(f.path))};
/* a name being typed in a File Explorer window: no redraw under it */
const fwTyping=()=>{const a=document.activeElement;return!!(a&&a.tagName=='INPUT'&&a.closest('.xc'))};
function fwChanged(g,p){const h=fwHomeRoot();if(!g&&fwUnder(p,h)){fwHome(null,p.slice(h.length+1));hidTold(p)}
 for(const W of fwWins())for(const pn of fwShown(W))if(pn.remote&&pn.remote.path==p&&(pn.remote.grant||'')==g)fwRead(W,pn)}
/* the home read again (home56.js), once for many lines, never while it is being read or written */
/* (1.6.5, track A2 item 7(c)) a folder that changed (rel: its place in the home): that folder alone read again (one level, as it is
   watched); with none named (a folder gone, a window used without a stream), every folder the page has read */
function fwHome(ms,rel){if(rel==null)FW.homeAll=1;else(FW.homeRels||(FW.homeRels=new Set())).add(rel);fwHomeGo(ms)}
function fwHomeGo(ms){clearTimeout(FW.homeT);FW.homeT=setTimeout(async()=>{if(fwTyping()||typeof HD!='object'||HD.busy)return fwHomeGo(400);
  const all=FW.homeAll,rels=[...(FW.homeRels||[])];FW.homeAll=0;FW.homeRels=null;
  try{await HD.chain;if(HD.busy){if(all)FW.homeAll=1;else rels.forEach(r=>(FW.homeRels||(FW.homeRels=new Set())).add(r));return fwHomeGo(400)}
   await hdRefresh(all?{}:{only:rels})}catch(e){}fwLostAll()},ms==null?150:ms)}
/* a drive's folder in view read again; drawn again only when what it holds changed */
const fwSig=a=>JSON.stringify((a||[]).map(i=>[i.name,!!i.dir,i.size||0,i.mtime||0,!!i.bad]).sort());
async function fwRead(W,pn){const A=W.__fw,at=pn.remote&&pn.remote.path;if(!at)return;if(A.reading==pn){pn.fwAgain=1;return}
 if(Date.now()-(A.down||0)<450||fwTyping()){setTimeout(()=>fwRead(W,pn),450);return}
 A.reading=pn;pn.fwAgain=0;let r=null;try{r=await rd('fs/list?path='+encodeURIComponent(at))}catch(e){}finally{A.reading=null}
 if(pn.fwAgain){pn.fwAgain=0;return fwRead(W,pn)}   /* (it changed again while being read) */
 if(!r||!W.el.isConnected||!pn.remote||pn.remote.path!=at||!fwShown(W).includes(pn))return;
 if(fwSig(r.items)==fwSig(pn.rItems))return;
 if(Date.now()-(A.down||0)<450||fwTyping()){setTimeout(()=>fwRead(W,pn),450);return}
 const there=new Set((r.items||[]).map(i=>'R:'+i.name));pn.sel=new Set([...pn.sel].filter(k=>there.has(k)));pn.pre=r;fwRedraw(W)}
/* drawn again, keeping where each pane was scrolled to and which had the keyboard */
function fwRedraw(W){const A=W.__fw,el=A.panes(),kids=()=>[...el.children],sc=kids().map(b=>b.scrollTop),f=kids().findIndex(b=>b.contains(document.activeElement));
 A.draw();kids().forEach((b,i)=>{if(sc[i])b.scrollTop=sc[i]});if(f>=0&&el.children[f])el.children[f].focus({preventScroll:true})}
const FWWHY={deleted:n=>`“${n}” was deleted: this is the folder it was in.`,moved:n=>`“${n}” was moved or renamed: this is the folder it was in.`,
 refused:n=>`You may no longer open “${n}”: this is the folder it was in.`};
function fwGone(g,p,why){if(!g&&fwUnder(p,fwHomeRoot()))fwHome();
 for(const W of fwWins()){let ch=0;
  for(const pn of fwPanes(W)){const R=pn.remote;if(!R||R.path!=p||(R.grant||'')!=g)continue;ch=1;pn.sel=new Set();pn.pre=null;const nm=p.split('/').pop()||p;
   if(p==R.root||why=='unmounted'){pn.msg=why=='refused'?`You may no longer open ${R.label}.`:`${R.label} is no longer there.`;pn.remote=null;pn.special=null;pn.path=W.__fw.home()}
   else{pn.remote=Object.assign({},R,{path:p.replace(/\/[^/]+$/,'')||'/'});pn.msg=(FWWHY[why]||FWWHY.deleted)(nm)}}
  if(ch)fwRedraw(W)}}
/* a folder of C:\ shown in a pane and no longer there (the home read again): the nearest one above it that is, and why. true: moved */
function fwLostC(pn){if(!pn||pn.remote||pn.special||!Array.isArray(pn.path)||typeof node!='function'||isDir(node(pn.path)))return false;
 const nm=pn.path.at(-1);let p=pn.path.slice(0,-1);while(p.length>1&&!isDir(node(p)))p=p.slice(0,-1);if(!isDir(node(p)))p=USER?homePath():['C:'];
 pn.path=p;pn.sel=new Set();pn.anchor=null;pn.msg=`“${nm}” is no longer there: this is the folder it was in.`;return true}
function fwLostAll(){for(const W of fwWins()){let ch=0;for(const pn of fwShown(W))ch|=fwLostC(pn);if(ch)fwRedraw(W)}}
/* no stream for a folder in view (none could be had, or a share or a phone): read again when the window is used */
function fwUse(W){const A=W.__fw,now=Date.now();if(!A||now-(A.used||0)<2000)return;A.used=now;let home=0;
 for(const pn of fwShown(W)){const f=fwOf(pn);if(!f||fwLive(f))continue;if(pn.remote)fwRead(W,pn);else home=1}if(home)fwHome(0)}
/* files25.js's File Explorer window: A = {tabs(), ti(), panes() (its panes' element), draw(), home()} */
function fwWindow(W,A){if(typeof RD=='undefined'||!RD)return;W.__fw=A;
 W.el.addEventListener('pointerdown',()=>{A.down=Date.now();fwUse(W)},true);W.el.addEventListener('focusin',()=>fwUse(W));fwKick()}
if(typeof RD!='undefined'&&RD){addEventListener('focus',()=>fwWins().forEach(fwUse));document.addEventListener('visibilitychange',()=>{if(document.visibilityState=='visible')fwWins().forEach(fwUse)});
 /* (a sign-in, a sign-out, the home opened or locked: the set checked again now and then; nothing is asked when it is the same) */
 setInterval(()=>fwKick(0),5000)}
