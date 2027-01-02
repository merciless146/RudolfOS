/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 29, items 1, 3, 6, 4 and 7; the owner, 2026-12-05): the taskbar's workspace buttons =====
   - The menu (item 1): right-click on a workspace's button (or its preview, or the menu key / Shift+F10 on the button):
     Set workspace priority… (Remove workspace priority when it has it), Set workspace to… (the monitors, the one showing it
     ticked; phones and TVs wait on the owner's decision of item 2), Suspend workspace / Restore workspace (item 5, below),
     Open workspace / Close workspace.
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
/* (item 5) a workspace that can be shown: open and not suspended */
var wsSusp={};const wsUsable=n=>wsIsOpen(n)&&!wsSusp[n];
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
 if(wsOpenList().filter(x=>x==n||wsUsable(x)).length<=wsNeed()){notify('Workspace '+n+' stays open',wsNeed()>1?'Each display shows a workspace, so '+wsNeed()+' stay open.':'At least one workspace stays open.',{toast:4000});return false}
 if(wsSusp[n])wsRestore(n,-1);   /* (item 5: its programs let go first, so they can be asked to close) */
 wins.filter(o=>o.ws==n).forEach(o=>{try{o.close()}catch(e){console.warn(e)}});
 const left=wins.filter(o=>o.ws==n);
 if(left.length){notify('Workspace '+n+' stays open',left.length==1?'A window there is asking before it closes. Close the workspace again once it has.':left.length+' windows there are asking before they close. Close the workspace again once they have.',{toast:6000});return false}
 /* each monitor showing it goes back to the one it showed before that is still open */
 const ks=[];if(MON_ON)MONS.forEach((m,k)=>{if(m.ws==n)ks.push(k)});else if(WS==n)ks.push(0);
 const shown=x=>MON_ON?MONS.some(m=>m.ws==x):WS==x;
 ks.forEach(k=>{const h=(WSX.hist[k]||[]).slice().reverse();let t=h.find(x=>x!=n&&wsUsable(x)&&!shown(x));if(!t)t=wsOpenList().find(x=>x!=n&&wsUsable(x)&&!shown(x));if(!t)return;
  if(MON_ON){MONS[k].ws=t;if(WS==n)WS=t}else{WS=t;wins.forEach(o=>{o.el.style.display=o.ws==WS&&!o.min?'flex':'none'});const top=MRU.find(o=>o.ws==WS&&!o.min);top&&top.focus()}});
 if(MON_ON){wins.forEach(monWin);monKeep()}
 WSX.closed.push(n);WSX.pri=WSX.pri.filter(x=>x!=n);for(const k in WSX.ic)if(WSX.ic[k]==n)delete WSX.ic[k];
 Object.values(WSX.hist).forEach(h=>{const i=h.indexOf(n);if(i>=0)h.splice(i,1)});wsTrim();wsSave();wsHistNote();tbRefresh();wsIcApply();
 notify('Workspace '+n+' closed','',{quiet:true,toast:1200});return true}
/* ---- suspend and restore (item 5; the design is docs/plan-1.6.3.md Part 29's status) ----
   Suspending workspace N soft-closes it and gives its memory back, keeping what it was at that moment:
   - its windows stay as they are (not closed): their places, sizes, minimised and maximised state, its icons, kept in wsSusp[N] and
     put back on Restore; its button is faded, its preview shows ⏸ over it;
   - Oracle's windows there: every tab sleeps (its page closed, its address, title and scroll kept: orasleep63.js's sleep), the one
     shown too; a tab playing sound or video, or holding typed text, stays awake (named before);
   - Linux apps, Windows and Debian programs whose windows are all there: held by rudolfd (apps/hold: frozen by the kernel's freezer,
     their memory pushed out to the compressed swap; rudolfd-wshold.inc), let go on Restore (apps/release). One with a window in
     another workspace is left running (named after);
   - the desktop's own windows (Notepad, File Explorer...) are the desktop page's: hidden, as any workspace not shown (their memory is
     the page's, and small: the preview's figure);
   - its priority goes; each monitor that showed it goes back to the one it showed before that is still in use.
   Never suspended: a closed workspace, the last one in use (with several monitors, one each), while a question of the desktop's is
   open (an administrator's prompt, two-step sign-in...), while another is being suspended; the menu says why. What keeps running
   (sound or video, the microphone in use (a call, a recording), a game full screen, a download) is named first and the person
   chooses. Restoring (its menu, its button, a window there brought to the front, priority set, an item dragged there) lets the
   programs go, wakes each window's shown tab and shows it on the monitor asked (the menu's, else the main one). */
const WSS={busy:0};
/* (rudolfd, as the page reaches it; the page test puts stand-ins in their place) */
function wsRd(){return typeof RD!='undefined'&&!!RD}
function wsApi(p,body){return rdPost(p,body)}
function wsSuspWhy(n){if(!wsIsOpen(n))return 'it is closed';if(wsSusp[n])return 'suspended already';if(WSS.busy)return 'one is being suspended';
 if(wsOpenList().filter(i=>i!=n&&wsUsable(i)).length<wsNeed())return wsNeed()>1?'each display shows one':'the only one in use';
 if(document.querySelector('body>.rmodal'))return 'a question is open';return ''}
/* what would keep running: [text] */
async function wsSuspWho(n){const L=[],W=wins.filter(o=>o.ws==n);
 if(typeof RT!='undefined')for(const [tid,w] of RT){if(!w||!w.W||w.W.ws!=n||typeof w.sleep!='function')continue;let t='';try{t=w.title()}catch(e){}
  if(typeof GAME_FS!='undefined'&&GAME_FS.has(tid)){L.push((t||'A tab')+' (full screen) stays awake');continue}
  const b=await rtBusy(tid);if(b.m)L.push((t||'A tab')+' (sound or video) stays awake');else if(b.f)L.push((t||'A tab')+' (text typed and not sent) stays awake')}
 W.forEach(o=>{try{if([...o.el.querySelectorAll('audio,video')].some(m=>!m.paused&&!m.ended))L.push((o.el.querySelector('.t')||{}).textContent+' (playing) is paused with it')}catch(e){}});
 if(wsRd()&&W.some(o=>o.xf)){try{const m=await rd('media');if(m&&m.mic>0)L.push('The microphone is in use (a call or a recording): a program of this workspace using it is paused');if(m&&m.playing>0)L.push('Sound is playing: a program of this workspace playing it is paused')}catch(e){}}
 try{if(typeof DLN=='object'&&DLN&&(DLN.busy||DLN.ing>0)&&W.some(o=>o.app=='browser'))L.push('A download goes on (Downloads keeps it)')}catch(e){}
 return L}
/* the windows from outside the page (rudolfd's apps/windows): "I" for workspace N's, "O" for the others' (a window with no frame of the
   page's is counted as another workspace's: its app is then left running) */
function wsHoldLines(n){if(typeof LX!='object'||!LX.wins)return '';const fr=id=>typeof XF=='object'&&XF.map?XF.map.get(id):null,c=v=>String(v||'').replace(/[\t\r\n]/g,' ').replace(/[^\x20-\x7e]/g,'?').slice(0,64);
 return LX.wins.filter(w=>w&&/^[0-9a-f]{1,16}$/i.test(String(w.win||'').replace(/^0x/i,''))&&!w.web&&(w.class||w.instance)).map(w=>{const F=fr(w.win);return (F&&F.W&&F.W.ws==n?'I':'O')+'\t'+String(w.win).replace(/^0x/i,'')+'\t'+c(w.class)+'\t'+c(w.instance)}).join('\n')}
/* what keeps running, named before (a menu, as the native desktop's shell shows it too): Suspend or Cancel */
function wsSuspAsk(n,L,k){const r=WSW.getBoundingClientRect(),b=document.querySelector('#wsw > button[data-ws="'+n+'"]'),q=b?b.getBoundingClientRect():r;
 return cmenu(q.left,q.top,L.map(t=>[t,()=>{},false]).concat(['-',['Suspend',()=>wsSuspend(n,k,1),true,{icon:'⏸'}],['Cancel',()=>{}]]),{title:'Suspend workspace '+n+'? This keeps running or stops:',kbd:true})}
async function wsSuspend(n,k,asked){const why=wsSuspWhy(n);if(why){notify('Workspace '+n+' is not suspended',why.replace(/^./,c=>c.toUpperCase())+'.',{toast:4000});return false}
 WSS.busy=1;try{
 if(!asked){const who=await wsSuspWho(n);if(who.length){WSS.busy=0;wsSuspAsk(n,who,k);return false}}
 if(wsSuspWhy(n).replace('one is being suspended',''))return false;   /* (changed while it asked) */
 const before=await wsMemBytes(n,1),Wn=wins.filter(o=>o.ws==n);
 const S0={t:Date.now(),before,after:null,pri:WSX.pri.includes(n),tabs:0,held:null,kept:[],
  wins:Wn.map(o=>({W:o,left:o.el.style.left,top:o.el.style.top,width:o.el.style.width,height:o.el.style.height,min:!!o.min,max:o.el.classList.contains('max')})),
  ic:Object.keys(WSX.ic).filter(d=>WSX.ic[d]==n)};
 wsSusp[n]=S0;WSX.pri=WSX.pri.filter(x=>x!=n);wsSave();
 /* each monitor that showed it: the one it showed before that is still in use */
 const ks=[];if(MON_ON)MONS.forEach((m,j)=>{if(m.ws==n)ks.push(j)});else if(WS==n)ks.push(0);
 const shown=x=>MON_ON?MONS.some(m=>m.ws==x):WS==x;
 ks.forEach(j=>{const h=(WSX.hist[j]||[]).slice().reverse();let t=h.find(x=>x!=n&&wsUsable(x)&&!shown(x));if(!t)t=wsOpenList().find(x=>x!=n&&wsUsable(x)&&!shown(x));if(!t)return;
  if(MON_ON){MONS[j].ws=t;if(WS==n)WS=t}else{WS=t;wins.forEach(o=>{o.el.style.display=o.ws==WS&&!o.min?'flex':'none'});const top=MRU.find(o=>o.ws==WS&&!o.min);top&&top.focus()}});
 if(MON_ON){wins.forEach(monWin);monKeep()}
 Object.values(WSX.hist).forEach(h=>{const i=h.indexOf(n);if(i>=0)h.splice(i,1)});wsHistNote();tbRefresh();
 /* Oracle's tabs there sleep, the shown one too (not a busy one) */
 if(typeof RT!='undefined')for(const [tid,w] of [...RT]){if(!w||!w.W||w.W.ws!=n||typeof w.sleep!='function')continue;if(typeof GAME_FS!='undefined'&&GAME_FS.has(tid))continue;
  const b=await rtBusy(tid);if(b.m||b.f||!wsSusp[n])continue;try{if(w.sleep(b.y||0,true))S0.tabs++}catch(e){}}
 /* its programs held */
 const lines=wsHoldLines(n);
 if(wsRd()&&lines.includes('I\t')&&wsSusp[n]===S0){try{const r=await wsApi('apps/hold?ws='+n,lines);S0.held=r;S0.kept=r.kept||[]}catch(e){S0.holdErr=e.message}}
 notify('Workspace '+n+' suspended',wsSuspSaid(S0.held,S0.holdErr),{quiet:true,toast:4000});
 /* what it uses now (a moment later: the memory has gone back) */
 setTimeout(async()=>{if(wsSusp[n]!==S0)return;let a=await wsMemBytes(n,1);if(S0.held&&S0.held.held)a=Math.max(0,a-(S0.held.before||0)+(S0.held.after||0));S0.after=Math.min(a,S0.before);tbRefresh()},2500);
 return true}finally{WSS.busy=0;tbRefresh()}}
/* what the notification says (the native desktop's shell says the same: rudolf-native.c ws_susp_said) */
function wsSuspSaid(h,err){const a=[];if(h&&h.held&&h.held.length)a.push(h.held.map(x=>x.name).join(', ')+' paused'+(h.before>h.after?', '+fmtB(h.before-h.after)+' of memory given back':''));
 if(h&&h.kept&&h.kept.length)a.push(h.kept.map(x=>x.name+' runs on ('+x.why+')').join('; '));if(err)a.push('Its programs were not paused: '+err);a.push("Restore it from its button's menu");return a.join('. ')+'.'}
/* restore N: its programs let go, its windows as they were, each Oracle window's shown tab awake; shown on monitor K (-1: not shown) */
function wsRestore(n,k){const S0=wsSusp[n];if(!S0)return false;delete wsSusp[n];
 if(S0.held&&S0.held.held&&S0.held.held.length&&wsRd())wsApi('apps/release?ws='+n).catch(e=>notify('Workspace '+n+"'s programs were not let go",e.message+'. Try Restore again, or end them in Task Manager.',{kind:'error'}));
 S0.wins.forEach(x=>{const o=x.W;if(!wins.includes(o)||o.ws!=n)return;if(!x.max&&!o.el.classList.contains('max')){if(x.left)o.el.style.left=x.left;if(x.top)o.el.style.top=x.top;if(x.width)o.el.style.width=x.width;if(x.height)o.el.style.height=x.height}if(o.tile)tileFit(o)});
 if(typeof RT!='undefined')for(const [,w] of RT){if(w&&w.W&&w.W.ws==n&&typeof w.wake=='function')try{w.wake()}catch(e){}}
 if(k!==-1)wsShowOn(k>=0?k:0,n);tbRefresh();return true}
/* showing it, moving a window into it, bringing one of its windows to the front: it is restored first */
(function(){const g=wsGo;wsGo=function(n){n=Math.max(1,Math.min(NWS,+n||1));if(wsSusp[n])wsRestore(n,-1);return g(n)};
 const ms=monShow;monShow=function(k,n){n=Math.max(1,Math.min(NWS,+n||1));if(wsSusp[n])wsRestore(n,-1);return ms(k,n)};
 const mv=wsMove;wsMove=function(W,n){n=Math.max(1,Math.min(NWS,+n||1));if(wsSusp[n])wsRestore(n,-1);return mv(W,n)}})();
/* the desktop starting again (or another account): nothing it held stays held */
function wsSuspReset(){for(const k in wsSusp)delete wsSusp[k];if(wsRd()&&typeof USER!='undefined'&&USER&&!ONEAPP)wsApi('apps/release?ws=all').catch(()=>{})}
(function(){const l=wsLoad;wsLoad=function(){const u=USER?uid():null,ch=WSX.u!==u;const r=l.apply(this,arguments);if(ch)wsSuspReset();return r}})();
/* the native desktop's Oracle windows (rudolf-launch "hold"/"wake", the shell's suspend): this window's tabs sleep, or its shown one wakes */
window.__oaWsHold=on=>{let n=0;try{if(typeof RT=='undefined')return 0;const go=async()=>{for(const [tid,w] of [...RT]){if(!w||typeof w.sleep!='function')continue;
  if(on){if(typeof GAME_FS!='undefined'&&GAME_FS.has(tid))continue;const b=await rtBusy(tid);if(b.m||b.f)continue;if(w.sleep(b.y||0,true))n++}else if(typeof w.wake=='function')w.wake()}return n};return go()}catch(e){return 0}};
/* ---- priority (item 4) */
function wsPriSet(n,on,x,y){if(!on){WSX.pri=WSX.pri.filter(i=>i!=n);wsSave();tbRefresh();return true}
 if(WSX.pri.includes(n))return true;
 if(wsSusp[n])wsRestore(n,0);   /* (item 5: restored first, and shown) */
 if(!wsIsOpen(n))wsReopen(n);
 if(WSX.pri.length>=WS_PRI_MAX){const r=x==null?WSW.getBoundingClientRect():{left:x,top:y};
  cmenu(r.left,r.top,WSX.pri.map(i=>['Take priority from workspace '+i,()=>{WSX.pri=WSX.pri.filter(z=>z!=i).concat(n);wsSave();tbRefresh()}]).concat(['-',['Cancel',()=>{}]]),{title:'Three workspaces have priority already',kbd:true});return false}
 WSX.pri.push(n);wsSave();tbRefresh();return true}
/* ---- the menu (item 1) */
function wsMenu(n,k,x,y,kbd){const open=wsIsOpen(n),pri=WSX.pri.includes(n),last=open&&wsOpenList().filter(i=>i==n||wsUsable(i)).length<=wsNeed(),why=wsSuspWhy(n);
 const items=[pri?['Remove workspace priority',()=>wsPriSet(n,false)]:['Set workspace priority…',()=>wsPriSet(n,true,x,y),true,{icon:'★'}],
  ['Set workspace to…',()=>wsSetTo(n,k,x,y,kbd)],'-',
  wsSusp[n]?['Restore workspace',()=>wsRestore(n,k),true,{icon:'▶'}]:['Suspend workspace'+(open&&why?' ('+why+')':''),()=>wsSuspend(n,k),open&&!why,{icon:'⏸'}],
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
 for(let i=1;i<=NWS;i++){const b=document.createElement('button'),op=wsIsOpen(i),sus=!!wsSusp[i];b.textContent=i;b.dataset.ws=i;
  b.setAttribute('aria-label','Workspace '+i+(op?'':' (closed)')+(sus?' (suspended)':'')+(WSX.pri.includes(i)?' (priority)':''));
  if(i==shown)b.classList.add('on');if(has(i))b.classList.add('has');if(!op)b.classList.add('wsc');if(sus)b.classList.add('wss');if(WSX.pri.includes(i))b.classList.add('wspri');if(!op)b.title='Workspace '+i+' (closed)';   /* (1.6.5 Part 24: no preview of a closed one) */
  b.onclick=()=>{wsPrevHide(1);wsShowOn(k,i)};wsCtx(b,(x,y,kb)=>wsMenu(i,k,x,y,kb));
  b.addEventListener('pointerenter',e=>{if(e.pointerType=='touch')return;wsPrevSoon(b,i,k)});b.addEventListener('pointerleave',()=>wsPrevLeave());box.appendChild(b)}
 const p=document.createElement('button');p.className='wsplus';p.textContent='+';p.setAttribute('aria-label','Open another workspace');
 if(NWS>=WS_MAX){p.disabled=true;p.title='Six workspaces at most'}else p.title='Open workspace '+(NWS+1);p.onclick=()=>wsAdd(k);box.appendChild(p)}
wswDraw=function(){WSW.replaceChildren();wsBtns(WSW,0);
 const ov=document.createElement('button');ov.textContent='▦';ov.title='Show all windows (Super+Tab)';ov.setAttribute('aria-label','Show all windows');ov.onclick=()=>overview();WSW.appendChild(ov);wsIcApply()};
/* ---- the preview (item 6), and what one looks like (docs/plan-1.6.5.md Part 24, item 2; the owner's notes, 2026-12-30): suspended,
   darkened (black at 55 % over its picture) with ⏸ in full white; closed, none (its button says so in a plain tooltip); priority, a border in
   the button's own colour */
let WSP=null,WSP_T=0,WSP_H=0,WSP_IV=0;const WSP_MEM={};
function wsPrevSoon(b,n,k){clearTimeout(WSP_H);clearTimeout(WSP_T);if(WSA){wsAllHi(n,k);return}if(!wsIsOpen(n)){wsPrevHide(1);return}if(WSP&&WSP.n==n&&WSP.b===b)return;WSP_T=setTimeout(()=>wsPrevShow(b,n,k),WSP?0:250)}
function wsPrevLeave(){clearTimeout(WSP_T);clearTimeout(WSP_H);if(WSA){wsAllHi(0);return}WSP_H=setTimeout(()=>{if(WSP&&!WSP.el.matches(':hover')&&!WSD.on)wsPrevHide(1)},220)}
function wsPrevHide(now){clearTimeout(WSP_T);clearTimeout(WSP_H);clearInterval(WSP_IV);if(WSP){WSP.el.remove();WSP=null;wsWatchOff()}}
/* never over the lock screen, the sign-in screen, the screen saver, the setup or a question of the desktop's */
function wsPrevMay(){if(!USER||LOCKED||SAVER||typeof ONEAPP!='undefined'&&ONEAPP)return false;if(document.querySelector('#lockov,#saver,#oobe'))return false;
 return !['#login','#off'].some(q=>{const e=$(q);return e&&getComputedStyle(e).display!='none'})}
/* the desk's size on the monitor showing it (the main one's for one not shown) */
function wsDeskSize(n){const k=MON_ON?monOfWs(n):-1;if(MON_ON&&k>0)return monDesk(k);const D=$('#desk');return{w:D?D.clientWidth:innerWidth,h:D?D.clientHeight:innerHeight}}
/* a window as it is, for the picture: its copy without ids and names (a copied radio button with its name would take the tick from the window's
   own), frames as plain pages, canvases drawn over */
function wsWinCopy(o){const c=o.el.cloneNode(true);c.removeAttribute('id');c.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));c.querySelectorAll('[name]').forEach(x=>x.removeAttribute('name'));c.querySelectorAll('[autofocus]').forEach(x=>x.removeAttribute('autofocus'));
 c.querySelectorAll('iframe,webview,object,embed,video').forEach(f=>{const r=document.createElement('div');r.className='wspvf';r.style.cssText=f.style.cssText+';background:#fff;flex:1 1 auto;min-height:20px';f.replaceWith(r)});c.querySelectorAll('audio').forEach(x=>x.remove());
 const cv=[],a=o.el.querySelectorAll('canvas'),b=c.querySelectorAll('canvas');a.forEach((x,i)=>{const y=b[i];if(y)cv.push([x,y])});wsCanvas(cv);
 c.classList.remove('mon1','mon2','act');c.style.display='flex';c.style.translate='';c.style.pointerEvents='none';c.style.transition='none';c.style.animation='none';c.setAttribute('aria-hidden','true');c.inert=true;
 c.querySelectorAll('.rsz').forEach(x=>x.remove());return{el:c,cv,v:wsVals(o)}}
function wsCanvas(cv){for(const [x,y] of cv)try{if(!x.width||!x.height)continue;if(y.width!=x.width||y.height!=x.height){y.width=x.width;y.height=x.height}const g=y.getContext('2d');g.clearRect(0,0,y.width,y.height);g.drawImage(x,0,0)}catch(e){}}
/* what is typed and ticked in a window: a change there is no change of the page's own tree */
const wsVals=o=>[...o.el.querySelectorAll('input,textarea,select')].map(x=>x.type=='checkbox'||x.type=='radio'?x.checked:x.value);
/* which windows changed since they were copied (Part 24, item 1: six previews must not cost six times one): watched only while a preview is
   shown, and only a window that changed is copied again */
const WSQ=new Map();   /* window -> {ob, g: how often it has changed} */
function wsWatch(o){let q=WSQ.get(o);if(!q){q={g:0,ob:null};q.ob=new MutationObserver(()=>{q.g++});q.ob.observe(o.el,{subtree:true,childList:true,attributes:true,characterData:true});WSQ.set(o,q)}return q.g}
function wsWatchOff(){if(WSP||WSA)return;for(const q of WSQ.values())q.ob.disconnect();WSQ.clear()}
const wsSameV=(a,b)=>a.length==b.length&&a.every((x,i)=>x===b[i]);
/* a preview: its box, and workspace N's picture in it */
function wsCard(n,k){const el=document.createElement('div');el.className='wsprev';el.setAttribute('role','button');el.setAttribute('aria-label','Workspace '+n);el.tabIndex=-1;
 el.innerHTML=ttUi`<div class='wspvp'><div class='wspvi'></div></div>`;return{n,k,el,pic:el.firstChild,inner:el.firstChild.firstChild,size:'',L:null,copies:new Map()}}
const wsCardH=(n,PW)=>{const d=wsDeskSize(n);return Math.round(d.h*PW/Math.max(1,d.w))};
function wsCardFill(c,PW){const n=c.n,d=wsDeskSize(n),s=PW/Math.max(1,d.w),PH=wsCardH(n,PW),size=[PW,PH,d.w,d.h].join(),bg=document.body.style.background||'#346395';let did=0;
 if(c.size!=size){c.size=size;c.pic.style.width=PW+'px';c.pic.style.height=PH+'px';c.inner.style.width=d.w+'px';c.inner.style.height=d.h+'px';c.inner.style.transform=`scale(${s})`}
 if(c.bg!==bg){c.bg=bg;c.inner.style.background=bg}
 const z=o=>+getComputedStyle(o.el).zIndex||0,L=wins.filter(o=>o.ws==n&&!o.min&&o.el&&o.el.isConnected).map(o=>[z(o),o]).sort((a,b)=>a[0]-b[0]||MRU.indexOf(b[1])-MRU.indexOf(a[1])).slice(-10).map(x=>x[1]);
 const same=!!c.L&&L.length==c.L.length&&L.every((o,i)=>o===c.L[i]);
 L.forEach(o=>{const g=wsWatch(o),h=c.copies.get(o);if(h&&h.g==g&&wsSameV(h.v,wsVals(o))){wsCanvas(h.cv);return}try{const x=wsWinCopy(o);x.g=g;if(h&&same)h.el.replaceWith(x.el);c.copies.set(o,x);did++}catch(e){}});
 if(!same){const k=L.map(o=>c.copies.get(o)).filter(Boolean).map(x=>x.el);if(!k.length){const t=document.createElement('div');t.className='wspvn';t.textContent='No windows';k.push(t)}
  c.inner.replaceChildren(...k);for(const o of [...c.copies.keys()])if(!L.includes(o))c.copies.delete(o);c.L=L}
 const sus=!!wsSusp[n];if(sus!=!!c.dim){if(sus){c.dim=document.createElement('div');c.dim.className='wspvz';c.dim.setAttribute('aria-hidden','true');c.pic.appendChild(c.dim)}else{c.dim.remove();c.dim=null}}
 c.el.classList.toggle('wss',sus);c.el.classList.toggle('wspri',WSX.pri.includes(n));return did}
/* places are in the page's own units: what the browser measures counts the zoom of Display scaling (Chromium; not every WebKit), a place given in
   px does not. At 125 % and 150 % the preview used to be drawn past the taskbar, off the screen */
const wsZf=()=>parseFloat(document.documentElement.style.zoom)||1;
const wsPx=()=>{const B=$('#bar');return B&&B.offsetWidth?Math.round(B.getBoundingClientRect().width/B.offsetWidth*100)/100||1:1};
function wsRect(e){const r=e.getBoundingClientRect(),k=wsPx();return{left:r.left/k,top:r.top/k,right:r.right/k,bottom:r.bottom/k,width:r.width/k,height:r.height/k}}
/* monitor K's place, where its previews stay */
function wsView(k){if(MON_ON&&MONS[k]){const b=monBox(k);return[b.x,b.y,b.w,b.h]}const f=wsZf();return[0,0,innerWidth/f,innerHeight/f]}
/* where: above a taskbar at the bottom, below one at the top, beside one at the left or the right; centred on the button */
function wsPrevPlace(){if(!WSP)return;const el=WSP.el,r=wsRect(WSP.b),w=el.offsetWidth,h=el.offsetHeight,side=S.tb||'bottom',g=6;
 const bar=WSP.b.closest('#bar,.mbar'),R=bar?wsRect(bar):r;let x,y;
 if(side=='left'){x=R.right+g;y=r.top+r.height/2-h/2}else if(side=='right'){x=R.left-w-g;y=r.top+r.height/2-h/2}else if(side=='top'){x=r.left+r.width/2-w/2;y=R.bottom+g}else{x=r.left+r.width/2-w/2;y=R.top-h-g}
 if(!(MON_ON&&bar&&bar.classList.contains('mbar'))){const [vx,vy,vw,vh]=wsView(0);x=Math.max(vx+4,Math.min(vx+vw-w-4,x));y=Math.max(vy+4,Math.min(vy+vh-h-4,y))}
 el.style.left=Math.round(x)+'px';el.style.top=Math.round(y)+'px';el.dataset.side=side}
async function wsMemText(n){const s=wsSusp[n];
 if(s)return 'Workspace '+n+' · suspended'+(s.before!=null?' · '+fmtB(s.before)+' before, '+(s.after!=null?fmtB(s.after)+' now':'…'):'');
 if(!wins.some(o=>o.ws==n))return 'Workspace '+n+' · no windows';
 return 'Workspace '+n+' · '+fmtB(await wsMemBytes(n))}
/* the memory workspace N's windows use: each window's estimate as Task Manager makes it, a real tab's page memory (rudolfd's
   processes), and (item 5) each Linux program whose windows are all there (rudolfd's apps/running: what is in memory) */
async function wsMemBytes(n,fresh){const L=wins.filter(o=>o.ws==n);let b=0;L.forEach(o=>{try{b+=(o.oaFake?+o.oaMb||0:domWeight(o.el).mb)*1048576}catch(e){}});
 if(typeof RD!='undefined'&&RD&&typeof tmTabs=='function'){try{const c=!fresh&&WSP_MEM.p&&Date.now()-WSP_MEM.t<3000?WSP_MEM.p:(WSP_MEM.p=await rd('processes'),WSP_MEM.t=Date.now(),WSP_MEM.p);
  const pages=c&&c.pages&&c.pages.pages||[];tmTabs(pages).forEach(x=>{if(x.t&&x.t.W&&x.t.W.ws==n&&x.used)b+=x.used})}catch(e){}}
 if(typeof RD!='undefined'&&RD&&typeof apps57=='function'&&typeof XF=='object'){try{const a=!fresh&&WSP_MEM.a&&Date.now()-WSP_MEM.at<3000?WSP_MEM.a:(WSP_MEM.a=await apps57(),WSP_MEM.at=Date.now(),WSP_MEM.a);
  const ws=id=>{const F=XF.map.get(id);return F&&F.W?F.W.ws:0};(a||[]).forEach(x=>{const w=(x.wins||[]).map(ws);if(w.length&&w.every(v=>v==n))b+=x.rss||0})}catch(e){}}
 return Math.round(b)}
function wsPrevShow(b,n,k){if(!b||!b.isConnected)return;wsPrevHide(1);if(WSA||!wsIsOpen(n)||!wsPrevMay())return;const c=wsCard(n,k),el=c.el;document.body.appendChild(el);WSP={el,b,n,k,c};wsCardFill(c,200);wsPrevPlace();
 const tip=()=>wsMemText(n).then(t=>{if(WSP&&WSP.el===el){el.title=t;el.dataset.mem=t}});tip();
 el.addEventListener('pointerenter',()=>{clearTimeout(WSP_H)});el.addEventListener('pointerleave',()=>{if(!WSD.on)wsPrevLeave()});
 el.onclick=e=>{e.stopPropagation();if(WSD.moved)return;wsPrevHide(1);wsShowOn(k,n)};
 el.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();wsPrevHide(1);wsMenu(n,k,e.clientX,e.clientY)};
 WSP_IV=setInterval(()=>{if(!WSP||WSP.el!==el||!b.isConnected||!wsIsOpen(n)||!wsPrevMay()){wsPrevHide(1);return}wsCardFill(c,200);wsPrevPlace();tip()},1500)}
/* ---- every preview at once (docs/plan-1.6.5.md Part 24, item 1; the owner's notes: "Super + Shift + W will be the shortcut that toggles/holds
   workspace previews open"): a tap opens them until the next tap; held for longer than 0.4 s, they close when the keys are let go.
   One for each open workspace, in the buttons' order, with its number, in a row beside the taskbar (a column with it at a side), as near their
   buttons as fits; on a small screen all smaller together. With several monitors each taskbar shows them for itself. A click shows the workspace
   (they stay), a right-click or the menu key gives its menu, windows and icons are dropped on them as on the buttons; the arrows go from one to
   the next, Enter shows it, Escape closes them all. Their windows' menus, the pop-ups of the taskbar and the desktop's questions lie over them.
   Closed before the lock screen, the sign-in screen, the screen saver or shutting down is drawn. Over a full-screen window or game: nothing. */
let WSA=null;   /* {box, cards, hold: {code, t} while the keys are down, ret: what had the keyboard, kb: the real tab that had it, iv, tip} */
const WS_HOLD=400;
function wsAllFull(){const f=document.fullscreenElement;return !!(typeof SHELL_FS!='undefined'&&SHELL_FS||typeof GAME_FS!='undefined'&&GAME_FS.size||f&&f!==document.documentElement||document.pointerLockElement||document.body.classList.contains('emu-borderless'))}
const wsAllMay=()=>wsPrevMay()&&!wsAllFull()&&!document.querySelector('.rmodal,.natdlg,#present,#snipov');
function wsAllKey(){const e=window.event&&window.event.type=='keydown'?window.event:null;if(e&&e.repeat)return;if(WSA){wsAllEnd(1);return}if(wsAllOpen()&&e)WSA.hold={code:e.code,t:performance.now()}}
addEventListener('keyup',e=>{const h=WSA&&WSA.hold;if(!h||e.code!=h.code&&!['Control','Alt','Shift','Meta','OS','Super'].includes(e.key))return;WSA.hold=null;if(performance.now()-h.t>WS_HOLD)wsAllEnd(1)},true);
addEventListener('blur',()=>{if(WSA&&WSA.hold&&!(typeof RT_SELFBLUR=='number'&&performance.now()-RT_SELFBLUR<1000))wsAllEnd()});   /* (the keys let go elsewhere are not heard of here) */
function wsAllLabel(n){const w=wins.filter(o=>o.ws==n).length;return 'Workspace '+n+', '+(w?w+(w==1?' window':' windows'):'no windows')+(wsSusp[n]?', suspended':'')+(WSX.pri.includes(n)?', priority':'')}
function wsAllOpen(){if(WSA||!wsAllMay())return false;wsPrevHide(1);
 const box=document.createElement('div');box.className='wsall';box.setAttribute('role','toolbar');box.setAttribute('aria-label','Workspace previews');
 WSA={box,cards:[],hold:null,ret:document.activeElement,kb:typeof rtKBTake=='function'?rtKBTake():'',iv:0,tip:null};
 box.addEventListener('keydown',wsAllKeys);wsAllSync(1);document.body.appendChild(box);wsAllPlace();
 const k=MON_ON?Math.max(0,monOfWs(WS)):0,c=WSA.cards.find(c=>c.k==k&&c.n==WS)||WSA.cards[0];if(c)c.el.focus({preventScroll:true});
 WSA.iv=setInterval(()=>{if(!wsPrevMay()||wsAllFull()){wsAllEnd();return}wsAllSync();wsAllTip()},1500);return true}
/* BACK: by the keys, so the keyboard goes back to what had it */
function wsAllEnd(back){if(!WSA)return;const A0=WSA,a=document.activeElement,mine=!a||a===document.body||A0.box.contains(a);WSA=null;clearInterval(A0.iv);A0.box.remove();document.querySelectorAll('button.wsdrop').forEach(b=>b.classList.remove('wsdrop'));wsWatchOff();
 if(back&&mine){try{if(A0.ret&&A0.ret.isConnected&&A0.ret!==document.body)A0.ret.focus({preventScroll:true})}catch(e){}if(A0.kb&&typeof rtKBBack=='function')rtKBBack(A0.kb)}}
/* the previews there should be now, each drawn again only where its workspace changed */
function wsAllSync(first){if(!WSA)return;const ks=MON_ON?MONS.map((m,k)=>k):[0],want=[];for(const k of ks)for(const n of wsOpenList())want.push([k,n]);const had=WSA.cards,f=document.activeElement;
 WSA.cards=want.map(([k,n])=>had.find(c=>c.k==k&&c.n==n)||wsAllCard(n,k));
 if(WSA.cards.length!=had.length||WSA.cards.some((c,i)=>c!==had[i])){WSA.box.replaceChildren(...WSA.cards.map(c=>c.el));const at=had.find(c=>c.el===f);if(at)(WSA.cards.find(c=>c===at)||WSA.cards.find(c=>c.k==at.k)||WSA.cards[0]).el.focus({preventScroll:true})}
 if(!first)wsAllPlace()}
function wsAllCard(n,k){const c=wsCard(n,k),el=c.el,b=document.createElement('span');b.className='wspvb';b.textContent=n;b.setAttribute('aria-hidden','true');el.appendChild(b);el.tabIndex=0;el.title='Workspace '+n;
 el.onclick=e=>{e.stopPropagation();if(WSD.moved)return;wsShowOn(k,n)};
 el.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();if(performance.now()-(c.kt||0)<400)return;const r=el.getBoundingClientRect(),kb=!e.clientX&&!e.clientY;wsMenu(n,k,kb?r.left:e.clientX,kb?r.top:e.clientY,kb)};
 el.addEventListener('pointerenter',()=>wsAllTip(c));el.addEventListener('pointerleave',()=>{if(WSA&&WSA.tip===c)WSA.tip=null});return c}
/* the memory of the one under the pointer (counting it for all six, again and again, would be the dearest part) */
function wsAllTip(c){if(!WSA)return;if(c)WSA.tip=c;const t=WSA.tip;if(t)wsMemText(t.n).then(x=>{t.el.title=x;t.el.dataset.mem=x})}
/* taskbar K's previews placed, at the size that fits (200 px wide at most, as the single one), and drawn */
function wsAllPlace(){if(!WSA)return;const side=S.tb||'bottom',col=side=='left'||side=='right',g=6;
 for(const k of new Set(WSA.cards.map(c=>c.k))){const C=WSA.cards.filter(c=>c.k==k),bar=k?document.getElementById('mbar'+k):$('#bar');if(!bar||!C.length)continue;const R=wsRect(bar),[vx,vy,vw,vh]=wsView(k),m=C.length;
  const ratio=Math.max(...C.map(c=>{const d=wsDeskSize(c.n);return d.h/Math.max(1,d.w)}));
  const PW=Math.max(40,Math.min(200,Math.floor(col?((vh-8-(m-1)*g)/m-10)/ratio-1:(vw-8-(m-1)*g)/m-10)));
  C.forEach(c=>{wsCardFill(c,PW);const on=(MON_ON?MONS[k]&&MONS[k].ws==c.n:c.n==WS);c.el.classList.toggle('on',on);if(on)c.el.setAttribute('aria-current','true');else c.el.removeAttribute('aria-current');const l=wsAllLabel(c.n);if(c.el.getAttribute('aria-label')!=l)c.el.setAttribute('aria-label',l)});
  const at=C.map(c=>bar.querySelector('button[data-ws="'+c.n+'"]')).filter(Boolean).map(b=>{const r=wsRect(b);return col?r.top+r.height/2:r.left+r.width/2}),mid=at.length?at.reduce((a,b)=>a+b,0)/at.length:col?vy+vh/2:vx+vw/2;
  const sz=C.map(c=>col?wsCardH(c.n,PW)+10:PW+10),all=sz.reduce((a,b)=>a+b,0)+(m-1)*g,lo=(col?vy:vx)+4,hi=(col?vy+vh:vx+vw)-4-all;let p=Math.round(Math.max(lo,Math.min(hi,mid-all/2)));
  C.forEach((c,i)=>{const h=wsCardH(c.n,PW)+10,x=side=='left'?R.right+g:side=='right'?R.left-g-PW-10:p,y=col?p:side=='top'?R.bottom+g:R.top-g-h;c.el.style.left=Math.round(x)+'px';c.el.style.top=Math.round(y)+'px';c.el.dataset.side=side;p+=sz[i]+g})}
 if(typeof XF=='object'&&XF.map.size)xfSoon()}   /* (a Linux app's window under them waits behind the page, as for a menu: xframe62.js) */
function wsAllHi(n,k){if(WSA)WSA.cards.forEach(c=>c.el.classList.toggle('hi',c.n==n&&c.k==k))}
function wsAllAt(x,y){return WSA?WSA.cards.find(c=>{const r=c.el.getBoundingClientRect();return x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom})||null:null}
function wsAllKeys(e){if(!WSA)return;const i=WSA.cards.findIndex(c=>c.el===e.target);if(i<0||e.ctrlKey||e.altKey)return;const C=WSA.cards,c=C[i],go=j=>C[(j+C.length)%C.length].el.focus({preventScroll:true});let did=1;
 if(e.key=='ArrowRight'||e.key=='ArrowDown')go(i+1);else if(e.key=='ArrowLeft'||e.key=='ArrowUp')go(i-1);else if(e.key=='Home')go(0);else if(e.key=='End')go(C.length-1);
 else if(e.key=='Enter'||e.key==' ')wsShowOn(c.k,c.n);else if(wsKbd(e)&&!(WSA.hold&&e.key!='ContextMenu')){c.kt=performance.now();const r=c.el.getBoundingClientRect();wsMenu(c.n,c.k,r.left,r.top,true)}else did=0;
 if(did){e.preventDefault();e.stopPropagation()}}
/* Escape, wherever the keyboard is; what lies over them (a menu, the Start menu, a question) and a drag come first */
addEventListener('keydown',e=>{if(!WSA||e.key!='Escape'||LOCKED||WSD.on||document.querySelector('.ctx,.rmodal,.natdlg,.flyout,#altab')||$('#menu').style.display=='flex')return;e.preventDefault();e.stopImmediatePropagation();wsAllEnd(1)},true);
addEventListener('resize',()=>{if(WSA)wsAllPlace()});document.addEventListener('fullscreenchange',()=>{if(WSA&&wsAllFull())wsAllEnd()});
/* the taskbar drawn again (a workspace shown, opened, closed, suspended, given priority; a window opened, moved or closed): theirs too */
tbRefreshNow=__after(tbRefreshNow,function(){if(WSA)wsAllSync()},'ws163.js');
/* gone before these are drawn */
function wsGone(){tileGone();if(WSD.on&&WSD.kind=='tab'){WSD.arm=WSD.on=0;wsDropAt(null,-1,-1)}tabEnd();wsPrevHide(1);wsAllEnd()}
{const l=lockScreen,v=saverStart,g=showLogin,o=A.off;lockScreen=function(){wsGone();return l.apply(this,arguments)};saverStart=function(){wsGone();return v.apply(this,arguments)};showLogin=function(){wsGone();return g.apply(this,arguments)};A.off=function(){wsGone();return o.apply(this,arguments)}}
/* ---- dragging into another workspace (item 7) */
const WSD={arm:0,on:0,moved:0,id:0,kind:'',W:null,ic:null,sx:0,sy:0,x0:'',y0:'',esc:0};
function wsBtnAt(x,y){for(const b of document.querySelectorAll('#wsw > button[data-ws],.mbar [id^=mwsw] > button[data-ws]')){const r=b.getBoundingClientRect();if(r.width&&x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)return b}return null}
/* where it would go when let go here, shown: the preview, or (a closed workspace, which has none) its button */
function wsDropAt(b,x,y){const n=b?+b.dataset.ws:0,c=b?null:wsAllAt(x,y);document.querySelectorAll('button.wsdrop').forEach(q=>{if(q!==b)q.classList.remove('wsdrop')});if(b&&!wsIsOpen(n))b.classList.add('wsdrop');if(WSA)wsAllHi(n||(c?c.n:0),b?wsBarK(b):c?c.k:0)}
function wsInPrev(x,y){if(!WSP)return false;const r=WSP.el.getBoundingClientRect();return x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom}
const wsBarK=b=>{const m=b&&b.closest('.mbar');return m?+m.dataset.k:0};
/* (kind: win, icon or tab; a tab's own dragging, along the taskbar and off it: tabdrag165.js) */
const wsTabOn=()=>WSD.arm&&WSD.on&&WSD.kind=='tab';
function wsTabStop(){WSD.esc=1;tileHide();wsPrevHide(1);wsDropAt(null,-1,-1);tabEnd()}
document.addEventListener('pointerdown',e=>{if(wsTabOn()&&!WSD.esc){if(e.pointerId!=WSD.id)return;wsTabStop()}WSD.arm=0;WSD.on=0;WSD.moved=0;if(e.button!==0||!e.target.closest)return;const t=e.target;let kind='',W=null,ic=null;
 const wel=t.closest('.win');
 if(wel&&t.closest('.tb')&&t.tagName!='BUTTON'&&!t.closest('button')&&!(tileFixed()&&wel.classList.contains('max'))){W=wins.find(o=>o.el===wel);if(W)kind='win'}
 else if(t.closest('#desk > .ic')){ic=t.closest('#desk > .ic');if(ic.dataset.n&&!ic.classList.contains('tr'))kind='icon'}
 else{const tb=t.closest('#tasks > button,.mbar [id^=mtasks] > button');if(tb){W=tabTake(tb,e);kind='tab'}}
 if(!kind)return;Object.assign(WSD,{arm:1,on:0,id:e.pointerId,kind,W,ic,sx:e.clientX,sy:e.clientY,x0:W?W.el.style.left:'',y0:W?W.el.style.top:'',esc:0})},true);
document.addEventListener('pointermove',e=>{if(!WSD.arm)return;if(WSD.kind=='tab'&&!WSD.esc){if(e.pointerId!=WSD.id)return;if(e.pointerType=='mouse'&&!e.buttons){wsTabStop();WSD.arm=WSD.on=0;return}}   /* (let go where nothing said so) */
 if(!WSD.on){if(Math.hypot(e.clientX-WSD.sx,e.clientY-WSD.sy)<8)return;WSD.on=1;WSD.moved=1}
 if(WSD.esc)return;const b=wsBtnAt(e.clientX,e.clientY);if(WSD.kind=='tab'&&!tabMove(e,!!(b||wsAllAt(e.clientX,e.clientY)||wsInPrev(e.clientX,e.clientY)))){wsTabStop();return}
 if(WSD.kind=='tab'&&!WSD.W)return;wsDropAt(b,e.clientX,e.clientY);if(WSD.W)tileMove(e,WSD.W,!!(b||wsAllAt(e.clientX,e.clientY)||wsInPrev(e.clientX,e.clientY))||WSD.kind=='tab'&&!TBD.sq);   /* (an edge or a corner: tile165.js) */
 if(b){const n=+b.dataset.ws;clearTimeout(WSP_H);if(!WSA&&(!WSP||WSP.b!==b)){clearTimeout(WSP_T);wsPrevShow(b,n,wsBarK(b))}}
 else if(WSP&&wsInPrev(e.clientX,e.clientY))clearTimeout(WSP_H);   /* (a tab's square lies over it: it does not hear of the pointer itself) */
 else if(WSP){clearTimeout(WSP_H);WSP_H=setTimeout(()=>{if(WSD.on&&WSP&&!WSP.el.matches(':hover'))wsPrevHide(1)},400)}},true);
document.addEventListener('pointerup',e=>{if(!WSD.arm||WSD.kind=='tab'&&e.pointerId!=WSD.id)return;const d={...WSD};WSD.arm=0;WSD.on=0;if(d.on&&d.kind=='tab')TBD.sup=performance.now();setTimeout(()=>{WSD.moved=0},0);if(!d.on){if(d.kind=='tab')tabEnd();return}wsDropAt(null,-1,-1);
 if(d.esc){if(d.kind=='win'&&d.W){const W=d.W;setTimeout(()=>{W.el.style.left=d.x0;W.el.style.top=d.y0},0)}wsPrevHide(1);return}
 const b=wsBtnAt(e.clientX,e.clientY),ca=b?null:wsAllAt(e.clientX,e.clientY),n=b?+b.dataset.ws:ca?ca.n:WSP&&wsInPrev(e.clientX,e.clientY)?WSP.n:0;
 if(d.kind=='tab'){if(!tabMove(e,!!n)){wsPrevHide(1);return}if(n&&d.W)d.L=TBD.L;else{wsPrevHide(1);tabLet(e);return}tabEnd()}
 if(!n){if(d.kind=='win'&&d.W&&wins.includes(d.W)&&tileDrop(e,d.W,d.x0,d.y0))wsPrevHide(1);return}tileHide();
 wsPrevHide(1);setTimeout(()=>wsDrop(d,n),0)},true);
document.addEventListener('pointercancel',e=>{if(wsTabOn()&&e.pointerId==WSD.id){wsTabStop();WSD.arm=WSD.on=0}},true);
addEventListener('keydown',e=>{if(e.key=='Escape'&&WSD.arm&&WSD.on&&!WSD.esc){if(WSD.kind=='tab'){wsTabStop();e.preventDefault();e.stopImmediatePropagation();return}WSD.esc=1;wsPrevHide(1);wsDropAt(null,-1,-1);if(WSD.kind=='win'&&WSD.W){tileEsc(WSD);WSD.W.el.style.left=WSD.x0;WSD.W.el.style.top=WSD.y0}}},true);
function wsDrop(d,n){if(!(n>=1&&n<=NWS))return false;
 if(d.kind=='icon'){const ic=d.ic;if(!ic||!ic.isConnected)return false;const name=ic.dataset.n;WSX.ic[name]=n;
  /* the next free place among that workspace's icons */
  const all=IC,mine=all.filter(x=>x===ic||wsIcOf(x)==n||!wsIcOf(x));delete cells[name];try{IC=mine.filter(x=>x!==ic).concat(ic);layIcons()}finally{IC=all}
  wsSave();wsIcApply();try{layIcons()}catch(e){}return true}
 const W=d.W;if(!W||!wins.includes(W)||W.ws==n)return false;
 if(d.kind=='tab'){(d.L||[W]).forEach(o=>wsMove(o,n));return true}   /* (as it was: open or minimized, its size and its place) */
 /* a window: centred on that workspace's desktop, its normal size */
 if(W.el.classList.contains('max')&&typeof maxToggle=='function')maxToggle(W);const ds=wsDeskSize(n),w=W.el.offsetWidth,h=W.el.offsetHeight;
 W.el.style.left=Math.max(0,Math.round((ds.w-w)/2))+'px';W.el.style.top=Math.max(0,Math.round((ds.h-h)/2))+'px';
 wsMove(W,n);return true}
/* moved, however it was (dragged, its menu's row, the keys): its tab is the last there, and where it was the window used before it is the active one */
{const mv=wsMove;wsMove=function(W,n){const from=W.ws,r=mv(W,n);if(W.ws==from)return r;if(W.tb&&W.tb.parentNode)W.tb.parentNode.appendChild(W.tb);
 if(W.el.style.display=='none'&&W.el.classList.contains('act')){const top=MRU.find(o=>o.ws==from&&!o.min&&o!==W);W.el.classList.remove('act');if(W.tb)W.tb.classList.remove('on');if(top){top.el.classList.add('act');if(top.tb)top.tb.classList.add('on')}}tbRefresh();return r}}
/* the icons' workspaces: an icon moved into one shows only there (the main monitor's workspace); the others in every one */
const wsIcOf=d=>{const n=WSX.ic[d&&d.dataset&&d.dataset.n];return n>=1&&n<=NWS&&wsIsOpen(n)?n:0};
function wsIcApply(){const D=$('#desk');if(!D)return;const s=wsShownMain();let ch=0;D.querySelectorAll(':scope > .ic').forEach(d=>{const n=wsIcOf(d),off=!!n&&n!=s;if(d.classList.contains('wsoff')!=off){d.classList.toggle('wsoff',off);ch=1}})}
/* layIcons among the icons shown (an icon of another workspace keeps its place there) */
(function(){const o=layIcons;layIcons=function(){const all=IC;if(!all||!all.length)return o.apply(this,arguments);const s=wsShownMain();try{IC=all.filter(d=>{const n=wsIcOf(d);return !n||n==s});return o.apply(this,arguments)}finally{IC=all}}})();
/* ---- Display Properties › Taskbar: the priority workspaces' colour */
(function(){psTb=__after(psTb,function(c,W){const tg=c.querySelector('.tbgrp');if(!tg||c.querySelector('#dwspri'))return;
 const l=document.createElement('label');l.htmlFor='dwspri';l.textContent='Priority workspaces';const d=document.createElement('div');
 d.innerHTML=ttUi`<input type='color' id='dwspri' aria-label='Priority workspaces colour'>
  <div class='msg'>The colour of a workspace's button when it has priority (its menu: Set workspace priority…). Up to three workspaces have it.</div>`;
 tg.append(l,d);const cc=d.querySelector('#dwspri');cc.value=wsPriColour();
 const set=v=>{liveSet(c,'wspri',v);cc.value=wsPriColour();document.documentElement.style.setProperty('--wspri',wsPriColour());tbRefresh()};
 cc.oninput=()=>set(cc.value)},'ws163.js')})();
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
.wsprev.wspri{border:3px solid var(--wspri,${WS_PRI_DEF});padding:2px}
.wsprev .wspvi{transform-origin:0 0;position:relative;overflow:hidden}
#bar #wsw button.wsdrop{outline:2px solid var(--ac,#2563eb);outline-offset:1px;opacity:1}
.wsall{display:contents}.wsall .wsprev{z-index:99997;outline:0}
.wsall .wsprev:hover,.wsall .wsprev.hi{outline:2px solid #ffffffb3}.wsall .wsprev.hi,.wsall .wsprev:focus{outline:3px solid var(--ac,#2563eb);box-shadow:0 0 0 5px #fff,0 8px 24px #0008}
.wsprev .wspvb{position:absolute;left:8px;top:8px;min-width:20px;height:20px;box-sizing:border-box;padding:0 5px;border-radius:10px;background:#111827;color:#fff;border:1px solid #ffffffb3;font:700 12px/18px system-ui,sans-serif;text-align:center;pointer-events:none}
.wsprev.on .wspvb{background:var(--ac,#2563eb)}
.wsprev .wspvn{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 64px system-ui,sans-serif;color:#fffc;text-shadow:0 2px 8px #000}
.wsprev .wspvz{position:absolute;inset:0;background:#0000008c}
.wsprev .wspvz::before,.wsprev .wspvz::after{content:'';position:absolute;top:calc(50% - 16px);width:9px;height:32px;border-radius:2px;background:#fff}
.wsprev .wspvz::before{left:calc(50% - 14px)}.wsprev .wspvz::after{left:calc(50% + 5px)}
#desk > .ic.wsoff{display:none!important}`;document.head.appendChild(st)})();
setTimeout(()=>{try{tbRefresh()}catch(e){}},0);
