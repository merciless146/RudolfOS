/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 29, items 1, 3, 6, 4 and 7; the owner, 2026-12-05): the taskbar's workspace buttons =====
   - The menu (item 1): right-click on a workspace's button (or its preview, or the menu key / Shift+F10 on the button):
     Set workspace priority… (Remove workspace priority when it has it), Set workspace to… (the monitors, the one showing it
     ticked; phones and TVs wait on the owner's decision of item 2), Suspend workspace (item 5, the next step: greyed until it
     is built), Open workspace / Close workspace.
   - More workspaces (item 3): a small + after the last button opens the next (4, 5, 6: six at most, then the + is greyed); with
     four or more buttons a small − is first: a click closes the highest-numbered workspace, a right-click lists them to choose
     which. Three buttons at least; at least one workspace open (with several monitors, one for each). Closing a workspace closes
     its windows as their own ✕ does (a window with unsaved work asks, and the workspace stays open while it does); its icons go
     back to every workspace. A closed workspace keeps its button (faded, dashed) while it is one of the first three, else its
     button goes; a click on it, or Open workspace, opens it again. Each monitor that showed a workspace being closed goes back to
     the one it showed before that is still open (its own history; else the lowest-numbered open one it can show).
   - The preview (item 6), instead of the tooltip: hovering a button shows the workspace small, its windows as they are, above
     the taskbar (below, or beside it, by where the taskbar is), centred on the button; inside it the tooltip says the memory its
     windows use ("Workspace 2 · 14.2 MB": each window's estimate as Task Manager makes it, a real tab's page memory from
     rudolfd). A click shows the workspace on that taskbar's monitor; a right-click gives the menu.
   - Priority (item 4): up to three workspaces; their buttons bright red, or the colour chosen in Display Properties › Taskbar ›
     Priority workspaces. A fourth: the menu says so and offers to take it from one.
   - Dragging (item 7): while an icon, a window (by its title bar) or a minimised window's taskbar button is dragged, a
     workspace button under the pointer shows its preview; let go inside it (or on the button) and the item moves there: a window
     centred on that workspace's desktop at its normal size, a minimised window still minimised with its button last on the
     taskbar, an icon into that workspace's icons at the next free place. The workspace shown stays; Esc cancels.
   Kept per account (bd163ws: the number of buttons, the closed ones, the priority ones; bd163wsic: the icons' workspaces).
   rudolf-native.c does the same on its own taskbar (Part 29's Native step). ===== */
const WS_MAX=6,WS_MIN=3,WS_PRI_MAX=3,WS_PRI_DEF='#ff2020';
Object.assign(DEFS.disp,{wspri:WS_PRI_DEF});
['wspri'].forEach(k=>{if(!DKEYS.includes(k))DKEYS.push(k);if(S[k]===undefined)S[k]=DEFS.disp[k];if(SC&&SC[k]===undefined)SC[k]=cln(S[k])});
var WSX={u:undefined,closed:[],pri:[],hist:{},ic:{}};
const wsK=()=>'bd163ws:'+uid(),wsIcK=()=>'bd163wsic:'+uid();
const wsIsOpen=n=>n>=1&&n<=NWS&&!WSX.closed.includes(n);
const wsOpenList=()=>{const a=[];for(let i=1;i<=NWS;i++)if(wsIsOpen(i))a.push(i);return a};
const wsMonOf=n=>MON_ON?monOfWs(n):(n==WS?0:-1);
const wsShownMain=()=>MON_ON&&MONS[0]?MONS[0].ws:WS;
const wsNeed=()=>MON_ON?MONS.length:1;
function wsPriColour(){const v=String(S.wspri||WS_PRI_DEF);return /^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():WS_PRI_DEF}
/* this account's: loaded when the account changes (the taskbar is drawn again then) */
function wsLoad(){const u=USER?uid():null;if(WSX.u===u)return;WSX.u=u;const o=u?ld(wsK(),{}):{};
 NWS=Math.max(WS_MIN,Math.min(WS_MAX,+o.n||WS_MIN));const ok=a=>(Array.isArray(a)?a:[]).map(Number).filter(i=>i>=1&&i<=NWS);
 WSX.closed=[...new Set(ok(o.closed))];WSX.pri=[...new Set(ok(o.pri))].filter(i=>!WSX.closed.includes(i)).slice(0,WS_PRI_MAX);WSX.hist={};WSX.ic=u?ld(wsIcK(),{}):{};
 if(WS>NWS)WS=1;[WS,...(MON_ON?MONS.map(m=>m.ws):[])].forEach(i=>{WSX.closed=WSX.closed.filter(x=>x!=i)});
 wins.forEach(o=>{if(o.ws>NWS)o.ws=NWS;WSX.closed=WSX.closed.filter(x=>x!=o.ws)});if(!wsOpenList().length)WSX.closed=[];wsTrim()}
function wsSave(){if(USER){svj(wsK(),{n:NWS,closed:WSX.closed,pri:WSX.pri});svj(wsIcK(),WSX.ic)}}
/* the buttons past the third go while their workspace is closed (the − closes the highest-numbered one) */
function wsTrim(){while(NWS>WS_MIN&&WSX.closed.includes(NWS)){WSX.closed=WSX.closed.filter(x=>x!=NWS);NWS--}}
/* each monitor's workspaces shown, the latest last (where it goes back to when one is closed) */
function wsHistNote(){const put=(k,n)=>{if(!(n>=1))return;const h=(WSX.hist[k]||[]).filter(x=>x!=n);h.push(n);WSX.hist[k]=h.slice(-12)};
 if(MON_ON)MONS.forEach((m,k)=>put(k,m.ws));else put(0,WS)}
function wsReopen(n){if(n>NWS&&n<=WS_MAX)NWS=n;if(WSX.closed.includes(n)){WSX.closed=WSX.closed.filter(x=>x!=n);wsSave()}}
/* showing, moving: a closed workspace opens again first */
(function(){const g=wsGo;wsGo=function(n){n=Math.max(1,Math.min(NWS,+n||1));wsReopen(n);const r=g(n);wsHistNote();return r};
 const ms=monShow;monShow=function(k,n){n=Math.max(1,Math.min(NWS,+n||1));wsReopen(n);const r=ms(k,n);wsHistNote();return r};
 const mv=wsMove;wsMove=function(W,n){n=Math.max(1,Math.min(NWS,+n||1));wsReopen(n);return mv(W,n)};
 wsHistNote()})();
/* show workspace N on monitor K (the taskbar's own); one monitor: wsGo */
function wsShowOn(k,n){if(MON_ON&&MONS[k])monShow(k,n);else wsGo(n)}
function wsOpenWs(n,k){wsReopen(n);wsShowOn(k||0,n);tbRefresh()}
function wsAdd(k){if(NWS>=WS_MAX)return false;NWS++;WSX.closed=WSX.closed.filter(x=>x!=NWS);wsSave();wsShowOn(k||0,NWS);tbRefresh();return true}
/* close workspace N: its windows closed as their ✕ does; false when it stays open (the last one, or a window still asking) */
function wsClose(n){if(!wsIsOpen(n))return false;
 if(wsOpenList().length<=wsNeed()){notify('Workspace '+n+' stays open',wsNeed()>1?'Each display shows a workspace, so '+wsNeed()+' stay open.':'At least one workspace stays open.',{toast:4000});return false}
 if(typeof wsSusp=='object'&&wsSusp&&wsSusp[n])return false;
 wins.filter(o=>o.ws==n).forEach(o=>{try{o.close()}catch(e){console.warn(e)}});
 const left=wins.filter(o=>o.ws==n);
 if(left.length){notify('Workspace '+n+' stays open',left.length==1?'A window there is asking before it closes. Close the workspace again once it has.':left.length+' windows there are asking before they close. Close the workspace again once they have.',{toast:6000});return false}
 /* each monitor showing it goes back to the one it showed before that is still open */
 const ks=[];if(MON_ON)MONS.forEach((m,k)=>{if(m.ws==n)ks.push(k)});else if(WS==n)ks.push(0);
 const shown=x=>MON_ON?MONS.some(m=>m.ws==x):WS==x;
 ks.forEach(k=>{const h=(WSX.hist[k]||[]).slice().reverse();let t=h.find(x=>x!=n&&wsIsOpen(x)&&!shown(x));if(!t)t=wsOpenList().find(x=>x!=n&&!shown(x));if(!t)return;
  if(MON_ON){MONS[k].ws=t;if(WS==n)WS=t}else{WS=t;wins.forEach(o=>{o.el.style.display=o.ws==WS&&!o.min?'flex':'none'});const top=MRU.find(o=>o.ws==WS&&!o.min);top&&top.focus()}});
 if(MON_ON){wins.forEach(monWin);monKeep()}
 WSX.closed.push(n);WSX.pri=WSX.pri.filter(x=>x!=n);for(const k in WSX.ic)if(WSX.ic[k]==n)delete WSX.ic[k];
 Object.values(WSX.hist).forEach(h=>{const i=h.indexOf(n);if(i>=0)h.splice(i,1)});wsTrim();wsSave();wsHistNote();tbRefresh();wsIcApply();
 notify('Workspace '+n+' closed','',{quiet:true,toast:1200});return true}
/* ---- priority (item 4) */
function wsPriSet(n,on,x,y){if(!on){WSX.pri=WSX.pri.filter(i=>i!=n);wsSave();tbRefresh();return true}
 if(WSX.pri.includes(n))return true;
 if(typeof wsSusp=='object'&&wsSusp&&wsSusp[n]&&typeof wsRestore=='function')wsRestore(n);   /* (item 5: restored first) */
 if(!wsIsOpen(n))wsReopen(n);
 if(WSX.pri.length>=WS_PRI_MAX){const r=x==null?WSW.getBoundingClientRect():{left:x,top:y};
  cmenu(r.left,r.top,WSX.pri.map(i=>['Take priority from workspace '+i,()=>{WSX.pri=WSX.pri.filter(z=>z!=i).concat(n);wsSave();tbRefresh()}]).concat(['-',['Cancel',()=>{}]]),{title:'Three workspaces have priority already',kbd:true});return false}
 WSX.pri.push(n);wsSave();tbRefresh();return true}
/* ---- the menu (item 1) */
function wsMenu(n,k,x,y,kbd){const open=wsIsOpen(n),pri=WSX.pri.includes(n),last=open&&wsOpenList().length<=wsNeed();
 const items=[pri?['Remove workspace priority',()=>wsPriSet(n,false)]:['Set workspace priority…',()=>wsPriSet(n,true,x,y),true,{icon:'★'}],
  ['Set workspace to…',()=>wsSetTo(n,k,x,y,kbd)],'-',
  typeof wsSusp=='object'&&wsSusp&&wsSusp[n]?['Restore workspace',()=>wsRestore(n),true]:['Suspend workspace',()=>typeof wsSuspend=='function'&&wsSuspend(n,k),open&&!last&&typeof wsSuspend=='function'],
  open?['Close workspace',()=>wsClose(n),!last]:['Open workspace',()=>wsOpenWs(n,k)]];
 return cmenu(x,y,items,{title:'Workspace '+n,kbd:!!kbd})}
/* Set workspace to…: the monitors (phones and TVs: Part 29, item 2, the owner's decision) */
function wsSetTo(n,k,x,y,kbd){const N=MON_ON?MONS.length:1,on=wsMonOf(n),items=[];
 for(let j=0;j<N;j++)items.push(['Monitor '+(j+1)+(N>1&&!j?' (main)':''),()=>{wsReopen(n);wsShowOn(j,n);tbRefresh()},true,{check:on==j}]);
 return cmenu(x,y,items,{title:'Set workspace '+n+' to',kbd:!!kbd})}
/* the −: a click closes the highest-numbered workspace; its right-click lists them */
function wsMinusMenu(x,y,kbd){const L=wsOpenList(),can=L.length>wsNeed();return cmenu(x,y,L.map(i=>['Close workspace '+i,()=>wsClose(i),can]),{title:'Close a workspace',kbd:!!kbd})}
/* ---- the buttons: the main taskbar's (K 0) and each other monitor's (mon61.js monBars) */
const wsKbd=e=>e.key=='ContextMenu'||(e.shiftKey&&e.key=='F10');
function wsCtx(b,fn){let kt=0;b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();if(performance.now()-kt<400)return;const r=b.getBoundingClientRect(),kb=!e.clientX&&!e.clientY;wsPrevHide(1);fn(kb?r.left:e.clientX,kb?r.top:e.clientY,kb)};
 b.addEventListener('keydown',e=>{if(!wsKbd(e))return;e.preventDefault();e.stopPropagation();kt=performance.now();const r=b.getBoundingClientRect();wsPrevHide(1);fn(r.left,r.top,true)})}
function wsBtns(box,k){wsLoad();const shown=k?(MONS[k]?MONS[k].ws:WS):wsShownMain(),has=i=>wins.some(o=>o.ws==i);
 document.documentElement.style.setProperty('--wspri',wsPriColour());
 if(NWS>=4){const m=document.createElement('button');m.className='wsminus';m.textContent='−';m.title='Close workspace '+Math.max(...wsOpenList())+' (right-click to choose)';m.setAttribute('aria-label','Close a workspace');
  m.onclick=()=>{const L=wsOpenList();wsClose(L[L.length-1])};wsCtx(m,(x,y,kb)=>wsMinusMenu(x,y,kb));box.appendChild(m)}
 for(let i=1;i<=NWS;i++){const b=document.createElement('button'),op=wsIsOpen(i),sus=typeof wsSusp=='object'&&wsSusp&&!!wsSusp[i];b.textContent=i;b.dataset.ws=i;
  b.setAttribute('aria-label','Workspace '+i+(op?'':' (closed)')+(sus?' (suspended)':'')+(WSX.pri.includes(i)?' (priority)':''));
  if(i==shown)b.classList.add('on');if(has(i))b.classList.add('has');if(!op)b.classList.add('wsc');if(sus)b.classList.add('wss');if(WSX.pri.includes(i))b.classList.add('wspri');
  b.onclick=()=>{wsPrevHide(1);wsShowOn(k,i)};wsCtx(b,(x,y,kb)=>wsMenu(i,k,x,y,kb));
  b.addEventListener('pointerenter',e=>{if(e.pointerType=='touch')return;wsPrevSoon(b,i,k)});b.addEventListener('pointerleave',()=>wsPrevLeave());box.appendChild(b)}
 const p=document.createElement('button');p.className='wsplus';p.textContent='+';p.setAttribute('aria-label','Open another workspace');
 if(NWS>=WS_MAX){p.disabled=true;p.title='Six workspaces at most'}else p.title='Open workspace '+(NWS+1);p.onclick=()=>wsAdd(k);box.appendChild(p)}
wswDraw=function(){WSW.innerHTML='';wsBtns(WSW,0);
 const ov=document.createElement('button');ov.textContent='▦';ov.title='Show all windows (Super+Tab)';ov.setAttribute('aria-label','Show all windows');ov.onclick=()=>overview();WSW.appendChild(ov);wsIcApply()};
/* ---- the preview (item 6) */
let WSP=null,WSP_T=0,WSP_H=0,WSP_IV=0;const WSP_MEM={};
function wsPrevSoon(b,n,k){clearTimeout(WSP_H);clearTimeout(WSP_T);if(WSP&&WSP.n==n&&WSP.b===b)return;WSP_T=setTimeout(()=>wsPrevShow(b,n,k),WSP?0:250)}
function wsPrevLeave(){clearTimeout(WSP_T);clearTimeout(WSP_H);WSP_H=setTimeout(()=>{if(WSP&&!WSP.el.matches(':hover')&&!WSD.on)wsPrevHide(1)},220)}
function wsPrevHide(now){clearTimeout(WSP_T);clearTimeout(WSP_H);clearInterval(WSP_IV);if(WSP){WSP.el.remove();WSP=null}}
/* the desk's size on the monitor showing it (the main one's for one not shown) */
function wsDeskSize(n){const k=MON_ON?monOfWs(n):-1;if(MON_ON&&k>0)return monDesk(k);const D=$('#desk');return{w:D?D.clientWidth:innerWidth,h:D?D.clientHeight:innerHeight}}
/* a window as it is, for the picture: its copy without ids, frames as plain pages, canvases drawn over */
function wsWinCopy(o){const c=o.el.cloneNode(true);c.removeAttribute('id');c.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));
 c.querySelectorAll('iframe,webview,object,embed,video').forEach(f=>{const r=document.createElement('div');r.className='wspvf';r.style.cssText=f.style.cssText+';background:#fff;flex:1 1 auto;min-height:20px';f.replaceWith(r)});
 const a=o.el.querySelectorAll('canvas'),b=c.querySelectorAll('canvas');a.forEach((x,i)=>{try{const y=b[i];if(y&&x.width&&x.height){y.width=x.width;y.height=x.height;y.getContext('2d').drawImage(x,0,0)}}catch(e){}});
 c.classList.remove('mon1','mon2','act');c.style.display='flex';c.style.translate='';c.style.pointerEvents='none';c.style.transition='none';c.style.animation='none';c.setAttribute('aria-hidden','true');c.inert=true;
 c.querySelectorAll('.rsz').forEach(x=>x.remove());return c}
function wsPrevFill(n){if(!WSP)return;const d=wsDeskSize(n),PW=200,s=PW/Math.max(1,d.w),PH=Math.round(d.h*s);const el=WSP.el,pic=el.querySelector('.wspvp');
 pic.style.width=PW+'px';pic.style.height=PH+'px';const inner=document.createElement('div');inner.className='wspvi';
 inner.style.cssText=`width:${d.w}px;height:${d.h}px;transform:scale(${s});transform-origin:0 0;position:relative;overflow:hidden;background:${document.body.style.background||'#008080'}`;
 if(!wsIsOpen(n)){const t=document.createElement('div');t.className='wspvn';t.textContent='Closed';inner.appendChild(t)}
 else{const L=wins.filter(o=>o.ws==n&&!o.min&&o.el&&o.el.isConnected);const z=o=>+getComputedStyle(o.el).zIndex||0;L.sort((a,b)=>z(a)-z(b)||MRU.indexOf(b)-MRU.indexOf(a));
  L.slice(-10).forEach(o=>{try{inner.appendChild(wsWinCopy(o))}catch(e){}});if(!L.length){const t=document.createElement('div');t.className='wspvn';t.textContent='No windows';inner.appendChild(t)}}
 if(typeof wsSusp=='object'&&wsSusp&&wsSusp[n]&&wsSusp[n].pic){inner.innerHTML='';const im=document.createElement('img');im.src=wsSusp[n].pic;im.style.cssText='width:100%;height:100%';inner.appendChild(im)}
 pic.innerHTML='';pic.appendChild(inner);el.classList.toggle('wss',typeof wsSusp=='object'&&!!(wsSusp&&wsSusp[n]))}
/* where: above a taskbar at the bottom, below one at the top, beside one at the left or the right; centred on the button */
function wsPrevPlace(){if(!WSP)return;const el=WSP.el,r=WSP.b.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight,side=S.tb||'bottom',g=6;
 const bar=WSP.b.closest('#bar,.mbar'),R=bar?bar.getBoundingClientRect():r;let x,y;
 if(side=='left'){x=R.right+g;y=r.top+r.height/2-h/2}else if(side=='right'){x=R.left-w-g;y=r.top+r.height/2-h/2}else if(side=='top'){x=r.left+r.width/2-w/2;y=R.bottom+g}else{x=r.left+r.width/2-w/2;y=R.top-h-g}
 const vw=document.documentElement.clientWidth||innerWidth,vh=document.documentElement.clientHeight||innerHeight;
 if(!(MON_ON&&bar&&bar.classList.contains('mbar'))){x=Math.max(4,Math.min(vw-w-4,x));y=Math.max(4,Math.min(vh-h-4,y))}
 el.style.left=Math.round(x)+'px';el.style.top=Math.round(y)+'px';el.dataset.side=side}
async function wsMemText(n){if(!wsIsOpen(n))return 'Workspace '+n+' · closed';const L=wins.filter(o=>o.ws==n);if(!L.length)return 'Workspace '+n+' · no windows';
 let b=0;L.forEach(o=>{try{b+=(o.oaFake?+o.oaMb||0:domWeight(o.el).mb)*1048576}catch(e){}});
 if(typeof RD!='undefined'&&RD&&typeof tmTabs=='function'){try{const c=WSP_MEM.p&&Date.now()-WSP_MEM.t<3000?WSP_MEM.p:(WSP_MEM.p=await rd('processes'),WSP_MEM.t=Date.now(),WSP_MEM.p);
  const pages=c&&c.pages&&c.pages.pages||[];tmTabs(pages).forEach(x=>{if(x.t&&x.t.W&&x.t.W.ws==n&&x.used)b+=x.used})}catch(e){}}
 return 'Workspace '+n+' · '+fmtB(Math.round(b))}
function wsPrevShow(b,n,k){if(!b||!b.isConnected)return;wsPrevHide(1);const el=document.createElement('div');el.className='wsprev';el.setAttribute('role','button');el.setAttribute('aria-label','Workspace '+n);el.tabIndex=-1;
 el.innerHTML=`<div class='wspvp'></div>`;document.body.appendChild(el);WSP={el,b,n,k};wsPrevFill(n);wsPrevPlace();
 const tip=()=>wsMemText(n).then(t=>{if(WSP&&WSP.el===el){el.title=t;el.dataset.mem=t}});tip();
 el.addEventListener('pointerenter',()=>{clearTimeout(WSP_H)});el.addEventListener('pointerleave',()=>{if(!WSD.on)wsPrevLeave()});
 el.onclick=e=>{e.stopPropagation();if(WSD.moved)return;wsPrevHide(1);wsShowOn(k,n)};
 el.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();wsPrevHide(1);wsMenu(n,k,e.clientX,e.clientY)};
 WSP_IV=setInterval(()=>{if(!WSP||WSP.el!==el||!b.isConnected){wsPrevHide(1);return}wsPrevFill(n);wsPrevPlace();tip()},1500)}
/* ---- dragging into another workspace (item 7) */
const WSD={arm:0,on:0,moved:0,kind:'',W:null,ic:null,sx:0,sy:0,x0:'',y0:'',esc:0};
function wsBtnAt(x,y){for(const b of document.querySelectorAll('#wsw > button[data-ws],.mbar [id^=mwsw] > button[data-ws]')){const r=b.getBoundingClientRect();if(r.width&&x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)return b}return null}
function wsInPrev(x,y){if(!WSP)return false;const r=WSP.el.getBoundingClientRect();return x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom}
const wsBarK=b=>{const m=b&&b.closest('.mbar');return m?+m.dataset.k:0};
document.addEventListener('pointerdown',e=>{WSD.arm=0;WSD.on=0;WSD.moved=0;if(e.button!==0||!e.target.closest)return;const t=e.target;let kind='',W=null,ic=null;
 const wel=t.closest('.win');
 if(wel&&t.closest('.tb')&&t.tagName!='BUTTON'&&!t.closest('button')&&!wel.classList.contains('max')){W=wins.find(o=>o.el===wel);if(W)kind='win'}
 else if(t.closest('#desk > .ic')){ic=t.closest('#desk > .ic');if(ic.dataset.n&&!ic.classList.contains('tr'))kind='icon'}
 else{const tb=t.closest('#tasks > button,.mbar [id^=mtasks] > button');if(tb){W=tb.__o||wins.find(o=>o.tb===tb);if(W&&W.min)kind='min'}}
 if(!kind)return;Object.assign(WSD,{arm:1,on:0,kind,W,ic,sx:e.clientX,sy:e.clientY,x0:W?W.el.style.left:'',y0:W?W.el.style.top:'',esc:0})},true);
document.addEventListener('pointermove',e=>{if(!WSD.arm)return;if(!WSD.on){if(Math.hypot(e.clientX-WSD.sx,e.clientY-WSD.sy)<8)return;WSD.on=1;WSD.moved=1}
 if(WSD.esc)return;const b=wsBtnAt(e.clientX,e.clientY);
 if(b){const n=+b.dataset.ws;clearTimeout(WSP_H);if(!WSP||WSP.b!==b){clearTimeout(WSP_T);wsPrevShow(b,n,wsBarK(b))}}
 else if(WSP&&!wsInPrev(e.clientX,e.clientY)){clearTimeout(WSP_H);WSP_H=setTimeout(()=>{if(WSD.on&&WSP&&!WSP.el.matches(':hover'))wsPrevHide(1)},400)}},true);
document.addEventListener('pointerup',e=>{if(!WSD.arm)return;const d={...WSD};WSD.arm=0;WSD.on=0;setTimeout(()=>{WSD.moved=0},0);if(!d.on)return;
 if(d.esc){if(d.kind=='win'&&d.W){const W=d.W;setTimeout(()=>{W.el.style.left=d.x0;W.el.style.top=d.y0},0)}wsPrevHide(1);return}
 const b=wsBtnAt(e.clientX,e.clientY),n=b?+b.dataset.ws:WSP&&wsInPrev(e.clientX,e.clientY)?WSP.n:0;if(!n)return;
 wsPrevHide(1);setTimeout(()=>wsDrop(d,n),0)},true);
addEventListener('keydown',e=>{if(e.key=='Escape'&&WSD.arm&&WSD.on&&!WSD.esc){WSD.esc=1;wsPrevHide(1);if(WSD.kind=='win'&&WSD.W){WSD.W.el.style.left=WSD.x0;WSD.W.el.style.top=WSD.y0}}},true);
function wsDrop(d,n){if(!(n>=1&&n<=NWS))return false;
 if(d.kind=='icon'){const ic=d.ic;if(!ic||!ic.isConnected)return false;const name=ic.dataset.n;WSX.ic[name]=n;
  /* the next free place among that workspace's icons */
  const all=IC,mine=all.filter(x=>x===ic||wsIcOf(x)==n||!wsIcOf(x));delete cells[name];try{IC=mine.filter(x=>x!==ic).concat(ic);layIcons()}finally{IC=all}
  wsSave();wsIcApply();try{layIcons()}catch(e){}return true}
 const W=d.W;if(!W||!wins.includes(W)||W.ws==n)return false;
 if(d.kind=='min'){wsMove(W,n);if(W.tb&&W.tb.parentNode)W.tb.parentNode.appendChild(W.tb);tbRefresh();return true}
 /* a window: centred on that workspace's desktop, its normal size */
 if(W.el.classList.contains('max')&&typeof maxToggle=='function')maxToggle(W);const ds=wsDeskSize(n),w=W.el.offsetWidth,h=W.el.offsetHeight;
 W.el.style.left=Math.max(0,Math.round((ds.w-w)/2))+'px';W.el.style.top=Math.max(0,Math.round((ds.h-h)/2))+'px';
 wsMove(W,n);const top=MRU.find(o=>o.ws==WS&&!o.min&&o!==W);if(W.el.classList.contains('act')){W.el.classList.remove('act');if(top)top.el.classList.add('act')}tbRefresh();return true}
/* the icons' workspaces: an icon moved into one shows only there (the main monitor's workspace); the others in every one */
const wsIcOf=d=>{const n=WSX.ic[d&&d.dataset&&d.dataset.n];return n>=1&&n<=NWS&&wsIsOpen(n)?n:0};
function wsIcApply(){const D=$('#desk');if(!D)return;const s=wsShownMain();let ch=0;D.querySelectorAll(':scope > .ic').forEach(d=>{const n=wsIcOf(d),off=!!n&&n!=s;if(d.classList.contains('wsoff')!=off){d.classList.toggle('wsoff',off);ch=1}})}
/* layIcons among the icons shown (an icon of another workspace keeps its place there) */
(function(){const o=layIcons;layIcons=function(){const all=IC;if(!all||!all.length)return o.apply(this,arguments);const s=wsShownMain();try{IC=all.filter(d=>{const n=wsIcOf(d);return !n||n==s});return o.apply(this,arguments)}finally{IC=all}}})();
/* ---- Display Properties › Taskbar: the priority workspaces' colour */
(function(){dispPanelS=__after(dispPanelS,function(c,W){const tg=c.querySelector('.tbgrp');if(!tg||c.querySelector('#dwspri'))return;
 const l=document.createElement('label');l.htmlFor='dwspri';l.textContent='Priority workspaces';const d=document.createElement('div');
 d.innerHTML=`<div class='wsprow'><input type='color' id='dwspri' aria-label='Priority workspaces colour'> ${['#ff2020','#f59e0b','#16a34a','#2563eb','#9333ea','#db2777'].map(x=>`<button class='swb' data-c='${x}' style='background:${x}' aria-label='Priority colour ${x}'></button>`).join('')}</div>
  <div class='msg'>The colour of a workspace's button when it has priority (its menu: Set workspace priority…). Up to three workspaces have it.</div>`;
 tg.append(l,d);const cc=d.querySelector('#dwspri');cc.value=wsPriColour();
 const set=v=>{liveSet(c,'wspri',v);cc.value=wsPriColour();document.documentElement.style.setProperty('--wspri',wsPriColour());tbRefresh()};
 cc.oninput=()=>set(cc.value);d.querySelectorAll('.swb').forEach(b=>b.onclick=()=>set(b.dataset.c))},'ws163.js')})();
applySet=__after(applySet,function(){document.documentElement.style.setProperty('--wspri',wsPriColour())},'ws163.js');
/* ---- the looks */
(function(){const st=document.createElement('style');st.id='ws163';st.textContent=`
#bar #wsw button.wsplus,#bar #wsw button.wsminus{flex:0 0 14px;width:14px;font-weight:700}
#bar #wsw button.wsplus:disabled{opacity:.35;cursor:default}
#bar #wsw button.wsc{opacity:.45;border:1px dashed currentColor!important}
#bar #wsw button.wss{opacity:.5}
#bar #wsw button.wspri{background:var(--wspri,${WS_PRI_DEF})!important;color:#fff!important}
#bar #wsw button.wspri.on{box-shadow:inset 0 0 0 2px #fff,0 0 0 1px var(--wspri,${WS_PRI_DEF})!important}
html.tablet #bar #wsw button.wsplus,html.tablet #bar #wsw button.wsminus{flex-basis:28px;width:28px}
.wsprev{position:fixed;z-index:1000002;padding:4px;border-radius:8px;background:#111827f2;border:1px solid #475569;box-shadow:0 8px 24px #0008;cursor:pointer}
.wsprev .wspvp{overflow:hidden;border-radius:4px;position:relative}
.wsprev.wss .wspvp{opacity:.45}
.wsprev .wspvn{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 64px system-ui,sans-serif;color:#fffc;text-shadow:0 2px 8px #000}
#desk > .ic.wsoff{display:none!important}
.wsprow{display:flex;gap:4px;align-items:center;flex-wrap:wrap}`;document.head.appendChild(st)})();
setTimeout(()=>{try{tbRefresh()}catch(e){}},0);
