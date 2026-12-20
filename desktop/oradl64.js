/* ===== Rudolf OS 1.6.4 (the owner, 2026-12-19): Oracle's download notice =====
   "give the Oracle browser a notification in the bottom-right of its window that shows when a download is started/in-progress,
   with the progress showing in its own loading bar. Clicking the notification should go to the "downloads" page in Oracle.
   Clicking the "Close" function on the notification closes it."
   - Which window: the Oracle window in front when the download was asked for (dlNative), else Oracle's last used window (as the
     taskbar's fill, tbprog61.js). Downloads that arrive with no request seen (a real tab's own) go to that last used window.
   - What it says: one download, its name; several, how many. Its own bar: the bytes of the whole when every one says its size
     (with the speed and the time left, as about:downloads, dlrm61.js), else a moving bar; "Checking the file…" while the
     firewall, the file type and the antivirus look at it; "Waiting for an administrator" for a program file.
   - When the last one ends: "Downloaded NAME" (or why it stopped) for 5 s, then it goes.
   - Clicking it (or Enter on it): the window's about:downloads tab, or a new one (W.oShowTab, base_v24.html). Close (✕): it goes
     until a new download starts in that window.
   - Data from websites (a file's name) is only ever text here (textContent), never HTML. The same page on all three desktops
     (Native's Oracle window is this page's; Lite's too). ===== */
const ORDL={own:new WeakMap(),cards:new Map(),t:0};
const ordlOra=()=>{const ws=typeof wins!='undefined'?wins:[];return ws.filter(W=>W&&W.app=='browser'&&W.el&&W.el.isConnected)};
function ordlFront(){const o=ordlOra();return o.find(W=>W.el.classList.contains('act')&&!W.min)||null}
function ordlLast(){const o=ordlOra();if(!o.length)return null;const m=typeof MRU!='undefined'&&Array.isArray(MRU)?MRU.find(W=>o.includes(W)):null;
 if(m)return m;if(typeof ONEAPP!='undefined'&&ONEAPP&&typeof OA=='object'&&OA.main&&o.includes(OA.main))return OA.main;return o.at(-1)}
if(typeof dlNative=='function'){const o=dlNative;dlNative=function(){const r=o.apply(this,arguments);try{const W=ordlFront();if(W&&r)ORDL.own.set(r,W)}catch(e){}return r}}
const ordlLive=r=>r&&(r.st=='wait'||r.st=='check'||r.st=='approve');
function ordlWinOf(r){const W=ORDL.own.get(r);return W&&W.el&&W.el.isConnected?W:ordlLast()}
/* the card's words and bar for a set of downloads (r: the records still going) */
function ordlState(rs){const n=rs.length,one=n==1?rs[0]:null;
 const title=one?'Downloading '+String(one.n||'a file'):'Downloading '+n+' files';
 if(rs.some(r=>r.st=='approve'))return{title,sub:'Waiting for an administrator to allow a program file',pct:null};
 if(rs.every(r=>r.st=='check'))return{title:one?'Checking '+String(one.n||'the file'):'Checking '+n+' files',sub:'Checking the file (firewall, file type, antivirus)…',pct:null};
 const got=rs.reduce((a,r)=>a+(+r.sz||0),0),sized=rs.every(r=>r.st=='check'||+r.tot>0),tot=rs.reduce((a,r)=>a+(r.st=='check'?(+r.sz||0):(+r.tot||0)),0),sp=rs.reduce((a,r)=>a+(+r.sp||0),0);
 const B=typeof dlFmtB=='function'?dlFmtB:(x=>Math.round(x/1024)+' KB'),L=typeof dlLeft=='function'?dlLeft:(s=>Math.round(s)+' s left');
 if(sized&&tot>0){const pct=Math.min(100,got/tot*100);return{title,sub:`${B(got)} of ${B(tot)} (${Math.floor(pct)}%)${sp>0&&tot>got?' · '+B(sp)+'/s · '+L((tot-got)/sp):''}`,pct}}
 if(got>0)return{title,sub:`${B(got)} so far${sp>0?' · '+B(sp)+'/s':''}`,pct:null};
 return{title,sub:'Starting…',pct:null}}
function ordlEnd(r){const nm=String(r&&r.n||'the file');if(!r)return{title:'Download finished',sub:'',ok:1};
 if(r.st=='saved')return{title:'Downloaded '+nm,sub:'In Downloads. Click to see your downloads.',ok:1};
 if(r.st=='quarantined')return{title:nm+' was quarantined',sub:String(r.why||'The antivirus found something in it.'),ok:0};
 return{title:'Download stopped: '+nm,sub:String(r.why||'It did not finish.'),ok:0}}
/* the card of one Oracle window */
function ordlCard(W){let c=ORDL.cards.get(W);if(c&&c.el.isConnected)return c;
 const el=document.createElement('div');el.className='ordl';el.setAttribute('role','button');el.tabIndex=0;el.title='Show your downloads (about:downloads)';
 const ic=document.createElement('span');ic.className='ordli';ic.setAttribute('aria-hidden','true');ic.textContent='⬇';
 const tx=document.createElement('div');tx.className='ordlt';const h=document.createElement('div');h.className='ordlh';const s=document.createElement('div');s.className='ordls';tx.append(h,s);
 const x=document.createElement('button');x.className='ordlx';x.type='button';x.title='Close';x.setAttribute('aria-label','Close');x.textContent='✕';
 const bar=document.createElement('div');bar.className='ordlb';bar.setAttribute('role','progressbar');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');bar.setAttribute('aria-label','Download progress');
 const fill=document.createElement('div');fill.className='ordlf';bar.appendChild(fill);
 el.append(ic,tx,x,bar);W.el.appendChild(el);
 c={el,h,s,bar,fill,shown:new Set(),closed:null,end:null,endAt:0,last:null};ORDL.cards.set(W,c);
 const open=()=>{try{W.focus&&W.focus()}catch(e){}try{if(typeof W.oShowTab=='function')W.oShowTab('about:downloads');else if(typeof W.oNewTab=='function')W.oNewTab('about:downloads');else browser('about:downloads')}catch(e){}};
 x.onclick=e=>{e.stopPropagation();c.closed=new Set(c.shown);c.end=null;ordlHide(c)};
 x.onkeydown=e=>e.stopPropagation();
 el.onclick=()=>open();el.onkeydown=e=>{if(e.key=='Enter'||e.key==' '){e.preventDefault();open()}};
 el.addEventListener('pointerdown',e=>e.stopPropagation());   /* (not a click on the page under it) */
 return c}
function ordlHide(c){c.el.hidden=true;c.el.classList.remove('on')}
/* placed in the window's bottom-right, above Oracle's status line */
function ordlPlace(W,c){try{const st=W.body&&W.body.querySelector('.stat'),wr=W.el.getBoundingClientRect();let b=10;if(st){const sr=st.getBoundingClientRect();if(sr.height>0&&sr.top<wr.bottom)b=Math.max(10,Math.round(wr.bottom-sr.top+8))}c.el.style.bottom=b+'px'}catch(e){}}
function ordlPaint(W,c,v,pct,ok){c.h.textContent=v.title;c.s.textContent=v.sub||'';c.el.classList.toggle('done',ok!=null);c.el.classList.toggle('bad',ok===0);
 if(pct==null){c.bar.removeAttribute('aria-valuenow');c.bar.classList.add('busy');c.fill.style.width=''}
 else{c.bar.classList.remove('busy');c.bar.setAttribute('aria-valuenow',String(Math.round(pct)));c.fill.style.width=Math.max(2,Math.min(100,pct)).toFixed(1)+'%'}
 ordlPlace(W,c);if(c.el.hidden||!c.el.classList.contains('on')){c.el.hidden=false;c.el.classList.add('on')}}
function ordlTick(){clearTimeout(ORDL.t);ORDL.t=0;
 const pend=typeof DLN=='object'&&DLN&&Array.isArray(DLN.pend)?DLN.pend.filter(ordlLive):[];const by=new Map();
 pend.forEach(r=>{const W=ordlWinOf(r);if(!W)return;if(!by.has(W))by.set(W,[]);by.get(W).push(r)});
 for(const W of ordlOra()){const rs=by.get(W)||[],c=rs.length||ORDL.cards.has(W)?ordlCard(W):null;if(!c)continue;
  if(rs.length){const fresh=rs.some(r=>!c.closed||!c.closed.has(r));rs.forEach(r=>c.shown.add(r));c.last=rs[rs.length-1];c.end=null;
   if(!fresh){ordlHide(c);continue}c.closed=null;const v=ordlState(rs);ordlPaint(W,c,v,v.pct,null);continue}
  /* nothing going: the end of what it showed, for 5 s, then gone (closed meanwhile: gone) */
  if(c.shown.size&&!c.end&&!c.closed){c.end=ordlEnd(c.last);c.endAt=Date.now();ordlPaint(W,c,c.end,100,c.end.ok)}
  if(c.end&&Date.now()-c.endAt>5000){c.end=null;c.shown.clear();c.closed=null;ordlHide(c)}
  if(!c.end&&!c.shown.size)ordlHide(c)}
 for(const [W,c] of ORDL.cards)if(!W.el||!W.el.isConnected){c.el.remove();ORDL.cards.delete(W)}
 ORDL.t=setTimeout(ordlTick,pend.length?500:1000)}
setTimeout(ordlTick,800);
{const st=document.createElement('style');st.textContent=`
.win .ordl{position:absolute;right:12px;bottom:34px;z-index:30;width:300px;max-width:calc(100% - 24px);box-sizing:border-box;display:grid;grid-template-columns:auto 1fr auto;gap:2px 10px;align-items:start;padding:10px 10px 10px 12px;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.18);cursor:pointer;font:13px/1.35 system-ui,sans-serif;opacity:0;transform:translateY(6px);transition:opacity .18s,transform .18s}
.win .ordl.on{opacity:1;transform:none}
.win .ordl:hover{border-color:#93c5fd}.win .ordl:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
.ordl .ordli{grid-row:1;font-size:18px;line-height:1.1;color:#2563eb}.ordl.done .ordli{color:#16a34a}.ordl.bad .ordli{color:#dc2626}
.ordl .ordlt{min-width:0}.ordl .ordlh{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ordl .ordls{color:#4b5563;font-size:12px;margin-top:1px}
.ordl .ordlx{grid-row:1;border:0;background:transparent;color:#4b5563;font-size:13px;line-height:1;padding:3px 5px;border-radius:4px;cursor:pointer}.ordl .ordlx:hover{background:#f3f4f6;color:#111827}
.ordl .ordlb{grid-column:1/-1;height:6px;margin-top:6px;border-radius:3px;background:#e5e7eb;overflow:hidden;position:relative}
.ordl .ordlf{height:100%;width:0;background:#2563eb;border-radius:3px;transition:width .5s linear}.ordl.done .ordlf{background:#16a34a}.ordl.bad .ordlf{background:#dc2626}
.ordl .ordlb.busy .ordlf{width:30%;position:absolute;animation:ordlmv 1.6s linear infinite}
@keyframes ordlmv{from{transform:translateX(-100%)}to{transform:translateX(340%)}}
html.rmotion .ordl,html.rmotion .ordl .ordlf{transition:none!important}html.rmotion .ordl .ordlb.busy .ordlf{animation:none;width:100%;opacity:.35}
html.hc .ordl{border:2px solid currentColor}`;document.head.appendChild(st)}
