/* ===== V25 shell: app registry, shortcuts, Alt+Tab, overview, workspaces, Start search, notifications,
   quick settings, calendar flyout, taskbar pins/groups, session restore, window memory, desktop files, widgets ===== */
/* ---------- app registry ---------- */
const APPS={};
function regApp(k,o){APPS[k]=Object.assign({k},o);return APPS[k]}
[['explorer','File Explorer','📁',()=>explorer(),/^File Explorer|^Exploring/],['browser','Oracle Browser','\u{1F310}\uFE0F',()=>browser(),/^Oracle/],['notepad','Notepad','🗒️',()=>notepad(),/^Notepad|Notepad$/],
 ['prompt','Rudolf Prompt','⬛',()=>prompt(),/^Rudolf Prompt/],['blocklua','BlockLua Builder','🧱',()=>blocklua(),/^BlockLua/],['calc','Calculator','🧮',()=>calc(),/^Calculator/],
 ['wordlite','WordLite','📄',()=>A.wordlite?A.wordlite():wordpad(),/^WordLite/],['wordpro','WordPro','📝',()=>wordpro(),/^WordPro/],['paint','Paint','🎨',()=>paint(),/^Paint/],
 ['boards','Board Games','♟️',()=>boards(),/^Board Games|^Checkers|^Chess/],['poker','Card Games','🃏',()=>poker(),/^Card Games/],['galaxy','WOS Galaxy Map','🌌',()=>galaxy(),/^WOS Galaxy Map/],
 ['media','Media Player','🎵',()=>media(),/^Media Player/],['trash','Trash','🗑️',()=>trash(),/^Trash/],['settings','Settings','⚙️',()=>settings(),/^Settings|^Display Properties/],['personalize','Personalize','🖌️',()=>personalize(),/^Personalize/],
 ['gameboy','Emu','🦤',()=>typeof mmLaunch=='function'?mmLaunch('gb'):gbPlayer(),/^Emu|Emu$|Game Boy|GBA/],['flash','Flash Player','⚡',()=>typeof mmLaunch=='function'?mmLaunch('ruffle'):flashPlayer(),/Flash/],
 ['quake','Quake Engine','🔫',()=>quakeApp(),/^Quake Engine/],['gpulab','GPU Lab','🧊',()=>gpuLab(),/^GPU Lab/]].forEach(([k,n,i,f,re])=>regApp(k,{name:n,icon:i,open:f,re}));
APPS.personalize.kw='personalise personalization wallpaper background theme dark accent colour font icons taskbar title bar night light screen saver sounds pointer cursor mouse touchpad';
let LAUNCHING=null;
function launch(k){const a=APPS[k];if(!a)return;LAUNCHING=k;try{return a.open()}catch(e){console.warn(e);notify('Could not open '+a.name,String(e.message||e),{kind:'error'})}finally{LAUNCHING=null}}
const appOfTitle=t=>{for(const k in APPS){const a=APPS[k];if(a.re&&a.re.test(t))return k}return null};
/* ---------- window tagging, MRU order, workspaces, remembered geometry ---------- */
let MRU=[],WS=1,NWS=3;   /* (NWS: the workspaces' buttons, 3 to 6: ws163.js, 1.6.3 Part 29) */
const geoK=()=>'bd95geo:'+uid();
(function(){const _w=win;win=function(title,icon,w,h,...r){const W=_w(title,icon,w,h,...r);W.app=LAUNCHING||appOfTitle(String(title))||null;W.ws=WS;W.icon=icon;
 W.el.setAttribute('role','dialog');W.el.setAttribute('aria-label',String(title));
 const tb=W.el.querySelector('.tb');[['.mn','Minimize'],['.mx','Maximize'],['.cl','Close']].forEach(([s,l])=>{const b=tb.querySelector(s);b.setAttribute('aria-label',l);b.title=l});
 /* remembered size/position for this app */
 if(W.app&&!W.el.classList.contains('max')){const g=ld(geoK(),{})[W.app];if(g&&g.w>=200&&g.h>=120){const D=$('#desk'),B=$('#bar');const avail=B&&B.offsetTop>D.offsetTop+100?B.offsetTop-D.offsetTop:D.clientHeight;const ww=Math.min(g.w,D.clientWidth-8),hh=Math.min(g.h,avail-8);
  /* the whole window stays on screen and above the taskbar, even at a larger display scale */
  W.el.style.width=ww+'px';W.el.style.height=hh+'px';W.el.style.left=Math.max(0,Math.min(g.x,D.clientWidth-ww-4))+'px';W.el.style.top=Math.max(0,Math.min(g.y,avail-hh-4))+'px'}}
 const f=W.focus;W.focus=()=>{if(W.ws!=WS)wsGo(W.ws);f();MRU=[W,...MRU.filter(x=>x!==W)];tbRefresh()};
 const c=W.close;W.close=()=>{const el=W.el;if(W.app&&!el.classList.contains('max')&&el.offsetWidth>0){const g=ld(geoK(),{});g[W.app]={x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight};svj(geoK(),g)}
  const before=wins.length;c();if(wins.length<before){MRU=MRU.filter(x=>x!==W);tbRefresh()}};
 MRU=[W,...MRU.filter(x=>x!==W)];
 /* 1.6.0 (plan Part 17): its LitePoint transitions (litepoint60.js), in place of the fade of before */
 if(typeof lpHook=='function'){lpHook(W);lpOpen(W)}
 setTimeout(tbRefresh,0);return W}})();
function wsGo(n){n=Math.max(1,Math.min(NWS,n));if(n==WS){tbRefresh();return}WS=n;wins.forEach(o=>{o.el.style.display=o.ws==WS&&!o.min?'flex':'none'});tbRefresh();
 const top=MRU.find(o=>o.ws==WS&&!o.min);top&&top.focus();notify('Workspace '+WS,'',{quiet:true,toast:1200})}
function wsMove(W,n){W.ws=Math.max(1,Math.min(NWS,n));if(W.ws!=WS)W.el.style.display='none';tbRefresh()}
/* ---------- taskbar: pinned apps, grouping, reorder, workspace switcher ---------- */
const BAR=$('#bar'),TASKS=$('#tasks');
const pinsK=()=>'bd95pins:'+uid();const pinList=()=>ld(pinsK(),['explorer','browser','notepad','settings']).filter(k=>APPS[k]);
const PINS=document.createElement('div');PINS.id='pins';PINS.setAttribute('role','toolbar');PINS.setAttribute('aria-label','Pinned apps');TASKS.before(PINS);
const WSW=document.createElement('div');WSW.id='wsw';WSW.setAttribute('role','toolbar');WSW.setAttribute('aria-label','Workspaces');TASKS.after(WSW);
function pinDraw(){PINS.replaceChildren();if(!USER)return;pinList().forEach(k=>{const a=APPS[k];if(!a)return;const b=document.createElement('button');b.className='pin';b.textContent=a.icon;b.title=a.name;b.setAttribute('aria-label',a.name);b.dataset.k=k;
 if(a.img)try{a.img(b)}catch(e){}   /* 1.5.6: a Linux app pinned from the Start menu: its own picture */
 const run=wins.filter(o=>o.app==k);if(run.length)b.classList.add('run');if(run.some(o=>o.el.classList.contains('act')&&!o.min))b.classList.add('on');
 b.onclick=()=>{const r=wins.filter(o=>o.app==k&&o.ws==WS);if(!r.length)return launch(k);const top=MRU.find(o=>o.app==k&&o.ws==WS);if(top&&top.el.classList.contains('act')&&!top.min&&r.length==1)top.el.querySelector('.mn').click();else if(r.length>1)groupPop(b,k);else top.focus()};
 b.onauxclick=e=>{if(e.button==1){e.preventDefault();launch(k)}};
 b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[['Open a new window',()=>launch(k)],['Close all windows',()=>wins.filter(o=>o.app==k).forEach(o=>o.close()),run.length>0],'-',['Unpin from taskbar',()=>pinSet(k,false)]],{title:a.name})};PINS.appendChild(b)})}
function pinSet(k,on){let p=pinList().filter(x=>x!=k);if(on)p.push(k);svj(pinsK(),p);pinDraw()}
function wswDraw(){WSW.replaceChildren();for(let i=1;i<=NWS;i++){const b=document.createElement('button');b.textContent=i;b.title='Workspace '+i+(wins.some(o=>o.ws==i)?'':' (empty)');b.setAttribute('aria-label','Workspace '+i);if(i==WS)b.classList.add('on');if(wins.some(o=>o.ws==i))b.classList.add('has');b.onclick=()=>wsGo(i);WSW.appendChild(b)}
 const ov=document.createElement('button');ov.textContent='▦';ov.title='Show all windows (Super+Tab)';ov.setAttribute('aria-label','Show all windows');ov.onclick=()=>overview();WSW.appendChild(ov)}
let tbT=0;function tbRefresh(){clearTimeout(tbT);tbT=setTimeout(tbRefreshNow,0)}
function tbRefreshNow(){const group=S.tbgroup!==false;const seen={};
 wins.forEach(o=>{const b=o.tb;if(!b)return;b.setAttribute('aria-pressed',o.el.classList.contains('act')&&!o.min?'true':'false');
  let show=o.ws==WS;if(show&&group&&o.app){const peers=wins.filter(x=>x.app==o.app&&x.ws==WS);if(peers.length>1){if(seen[o.app]){show=false}else{seen[o.app]=1;b.dataset.count=peers.length;b.classList.add('grp')}}else{delete b.dataset.count;b.classList.remove('grp')}}else{delete b.dataset.count;b.classList.remove('grp')}
  b.style.display=show?'':'none'});
 pinDraw();wswDraw()}
function groupPop(anchor,k){const list=wins.filter(o=>o.app==k&&o.ws==WS);const r=anchor.getBoundingClientRect();cmenu(r.left,r.top-8-list.length*30,list.map(o=>[o.el.querySelector('.t').textContent,()=>o.focus(),true,{icon:o.min?'–':'▢'}]),{title:APPS[k]?APPS[k].name:''})}
/* grouped buttons open a chooser; tooltips list the windows */
TASKS.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!b.classList.contains('grp'))return;const W=wins.find(o=>o.tb===b);if(!W||!W.app)return;e.stopImmediatePropagation();groupPop(b,W.app)},true);
/* drag taskbar buttons to reorder them */
(function(){let drag=null,sx=0,moved=false;TASKS.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(!b||e.button!==0)return;drag=b;sx=e.clientX;moved=false});
 addEventListener('pointermove',e=>{if(!drag)return;if(!moved&&Math.abs(e.clientX-sx)<8)return;moved=true;drag.classList.add('drag');const over=document.elementFromPoint(e.clientX,e.clientY);const ob=over&&over.closest&&over.closest('#tasks > button');if(ob&&ob!==drag){const r=ob.getBoundingClientRect();if(e.clientX<r.left+r.width/2)ob.before(drag);else ob.after(drag)}});
 addEventListener('pointerup',()=>{if(drag){drag.classList.remove('drag');if(moved){const b=drag;const sup=ev=>{ev.stopImmediatePropagation();ev.preventDefault()};b.addEventListener('click',sup,{capture:true,once:true});setTimeout(()=>b.removeEventListener('click',sup,true),50)}}drag=null})})();
new MutationObserver(tbRefresh).observe(TASKS,{childList:true});
/* window menu with workspaces and pinning (replaces the V24 menu) */
function winMenu(W,x,y){const mx=W.el.classList.contains('max'),top=W.el.classList.contains('ontop');const items=[['Restore',()=>{if(W.min)W.focus();else if(mx)maxToggle(W)},W.min||mx,{icon:'❐'}],['Minimize',()=>W.el.querySelector('.mn').click(),!W.min,{icon:'_'}],['Maximize',()=>{W.focus();maxToggle(W)},!mx,{icon:'□'}],'-',
 ['Always on top',()=>{W.el.classList.toggle('ontop');W.focus()},true,{check:top}],['Center on screen',()=>{if(mx)maxToggle(W);W.focus();const d=$('#desk');W.el.style.left=Math.max(0,(d.clientWidth-W.el.offsetWidth)/2)+'px';W.el.style.top=Math.max(0,(d.clientHeight-W.el.offsetHeight)/2)+'px'},true],'-'];
 for(let i=1;i<=NWS;i++)if(i!=W.ws)items.push(['Move to workspace '+i,()=>wsMove(W,i)]);
 if(W.app&&APPS[W.app])items.push('-',[pinList().includes(W.app)?'Unpin from taskbar':'Pin to taskbar',()=>pinSet(W.app,!pinList().includes(W.app))]);
 items.push('-',['Close',()=>W.close(),true,{icon:'✕',key:'Alt+F4'}]);if(typeof fqWinItem=='function'){const f=fqWinItem(W);if(f)items.push(f)}cmenu(x,y,items,{title:W.el.querySelector('.t').textContent})}   /* (1.5.7: Force quit, below Close) */
/* ---------- resize from every edge and corner ---------- */
function addResize(el){[['n','top:-3px;left:8px;right:8px;height:6px;cursor:ns-resize'],['s','bottom:-3px;left:8px;right:8px;height:6px;cursor:ns-resize'],['e','right:-3px;top:8px;bottom:8px;width:6px;cursor:ew-resize'],['w','left:-3px;top:8px;bottom:8px;width:6px;cursor:ew-resize'],
 ['ne','right:-4px;top:-4px;width:12px;height:12px;cursor:nesw-resize'],['nw','left:-4px;top:-4px;width:12px;height:12px;cursor:nwse-resize'],['se','right:-4px;bottom:-4px;width:14px;height:14px;cursor:nwse-resize'],['sw','left:-4px;bottom:-4px;width:12px;height:12px;cursor:nesw-resize']].forEach(([k,css])=>{
 const h=document.createElement('div');h.className='rsz rsz-'+k;h.style.cssText='position:absolute;z-index:5;touch-action:none;'+css;el.appendChild(h);let sx,sy,w,ht,l,t,on=0;
 h.onpointerdown=e=>{if(e.button!==0||el.classList.contains('max'))return;e.preventDefault();h.setPointerCapture(e.pointerId);sx=e.clientX;sy=e.clientY;w=el.offsetWidth;ht=el.offsetHeight;l=el.offsetLeft;t=el.offsetTop;on=1};
 h.onpointermove=e=>{if(!on)return;const dx=e.clientX-sx,dy=e.clientY-sy;
  if(k.includes('e'))el.style.width=Math.max(200,w+dx)+'px';if(k.includes('w')){const nw=Math.max(200,w-dx);el.style.width=nw+'px';el.style.left=l+(w-nw)+'px'}
  if(k.includes('s'))el.style.height=Math.max(120,ht+dy)+'px';if(k.includes('n')){const nh=Math.max(120,ht-dy),nt=Math.max(0,t+(ht-nh));el.style.height=(ht+t-nt)+'px';el.style.top=nt+'px'}};
 h.onpointerup=()=>on=0})}
/* ---------- keyboard shortcuts (registry + per-user rebinding) ---------- */
const SHORT=[];
function shortcut(id,label,def,fn,group){SHORT.push({id,label,def,fn,group:group||'System'})}
const kbK=()=>'bd95kb:'+uid();const kbMap=()=>ld(kbK(),{});
/* (1.6.5 Part 24) WebKit (the Lite engine) calls the Super key "Super" and never says it is held (metaKey stays false), so no shortcut with Super worked
   there: it is followed here, until it is let go or the window loses the keyboard. Not in an app's own window on the native desktop: its shell has these keys */
const kbSuper=e=>e.key=='Meta'||e.key=='OS'||e.key=='Super'&&!(typeof ONEAPP!='undefined'&&ONEAPP);let SUPER_ON=false;
addEventListener('keydown',e=>{if(e.key=='Super'&&kbSuper(e))SUPER_ON=true},true);addEventListener('keyup',e=>{if(e.key=='Super')SUPER_ON=false},true);addEventListener('blur',()=>{SUPER_ON=false});
const comboOf=e=>{const k=e.key==' '?'Space':e.key.length==1?e.key.toUpperCase():e.key;if(['Control','Alt','Shift','Meta','OS','Super'].includes(e.key))return'';return(e.ctrlKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+(e.metaKey||SUPER_ON?'Meta+':'')+k};
const kbOf=s=>kbMap()[s.id]||s.def;
/* (1.6.5 Part 24) the same keys however they are written (comboOf puts Shift before Meta, so "Meta+Shift+S" was never found and Super+Shift+S did nothing
   here), and keys the account gave to a shortcut are that one's before they are another's own */
const kbN=c=>{const p=String(c||'').split(/\+(?=.)/),k=p.pop();return ['Ctrl','Alt','Shift','Meta'].filter(m=>p.includes(m)).concat(k).join('+')};
const kbFind=c=>{const m=kbMap(),n=kbN(c);return SHORT.find(x=>m[x.id]&&kbN(m[x.id])==n)||SHORT.find(x=>!m[x.id]&&kbN(x.def)==n)};
const showDesktop=()=>wins.forEach(o=>{if(!o.min&&o.ws==WS)o.el.querySelector('.mn').click()});
const actWin=()=>MRU.find(o=>!o.min&&o.ws==WS&&wins.includes(o));
shortcut('files','Open File Explorer','Meta+E',()=>launch('explorer'));
shortcut('desktop','Show the desktop','Meta+D',showDesktop);
shortcut('minall','Minimize all windows','Meta+M',showDesktop);   /* (1.6.5 Part 25: Windows' other key for it) */
shortcut('run','Run a command','Meta+R',()=>A.run());
shortcut('lock','Lock the screen','Meta+L',()=>lockScreen());
shortcut('settings','Open Settings','Meta+I',()=>settings());
shortcut('start','Open the Start menu','Ctrl+Escape',()=>startToggle());
shortcut('overview','Show all windows','Meta+Tab',()=>overview());
shortcut('close','Close the window','Alt+F4',()=>{const w=actWin();w&&w.close()},'Windows');
shortcut('max','Maximize the window','Meta+ArrowUp',()=>{const w=actWin();w&&!w.el.classList.contains('max')&&maxToggle(w)},'Windows');
shortcut('min','Restore or minimize the window','Meta+ArrowDown',()=>{const w=actWin();if(!w)return;w.el.classList.contains('max')?maxToggle(w):w.el.querySelector('.mn').click()},'Windows');
shortcut('wsl','Previous workspace','Ctrl+Alt+ArrowLeft',()=>wsGo(WS-1),'Workspaces');
shortcut('wsr','Next workspace','Ctrl+Alt+ArrowRight',()=>wsGo(WS+1),'Workspaces');
shortcut('wsml','Move window to the previous workspace','Ctrl+Alt+Shift+ArrowLeft',()=>{const w=actWin();if(w){wsMove(w,w.ws-1);wsGo(w.ws)}},'Workspaces');
shortcut('wsmr','Move window to the next workspace','Ctrl+Alt+Shift+ArrowRight',()=>{const w=actWin();if(w){wsMove(w,w.ws+1);wsGo(w.ws)}},'Workspaces');
shortcut('wspv','Show the workspace previews','Meta+Shift+W',()=>wsAllKey(),'Workspaces');   /* (1.6.5, docs/plan-1.6.5.md Part 24: ws163.js) */
shortcut('notif','Open notifications','Meta+N',()=>ncToggle());
shortcut('quick','Open quick settings','Meta+A',()=>qsToggle());
shortcut('help','Open Help','F1',()=>launch('help'));
shortcut('fullscreen','Full screen on or off','F11',()=>fullToggle());
function fullToggle(){if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else document.documentElement.requestFullscreen().then(()=>{try{navigator.keyboard&&navigator.keyboard.lock&&navigator.keyboard.lock()}catch(e){}}).catch(()=>notify('Full screen is not available here',''))}
let metaAlone=false;
addEventListener('keydown',e=>{if(LOCKED||document.querySelector('#lockov,.rmodal'))return;
 if(window.__oaKbcap)return;   /* (1.6.0: a Native window that has every key for a moment, oaKeyCap: its own windows' shortcuts too) */

 if(kbSuper(e)){metaAlone=!e.repeat;return}metaAlone=false;
 if(e.target&&e.target.closest&&e.target.closest('.kbcap'))return;
 const c=comboOf(e);if(!c)return;const s=kbFind(c);if(!s)return;
 if(s.group!='Accessibility'&&document.querySelector('.oo65'))return;   /* (1.6.5, oobe65.js: the setup's last steps cover the desktop: nothing opens under them; the screen reader and the magnifier as ever) */
 if(document.pointerLockElement&&!c.startsWith('Ctrl+Alt'))return;
 e.preventDefault();e.stopPropagation();try{s.fn()}catch(x){console.warn(x)}},true);
addEventListener('keyup',e=>{if(kbSuper(e)&&metaAlone&&!LOCKED&&!window.__oaKbcap&&!document.querySelector('.oo65')){metaAlone=false;startToggle()}},true);
function startToggle(){const m=$('#menu');if(m.style.display=='flex'){m.style.display='none'}else{m.style.display='flex';setTimeout(()=>{const s=$('#ssearch');s&&s.focus()},20)}}
/* ---------- Alt+Tab switcher ---------- */
let SWT=null;
addEventListener('keydown',e=>{if(LOCKED)return;if(e.altKey&&(e.key=='Tab'||e.key=='`')&&!e.ctrlKey){e.preventDefault();e.stopPropagation();const list=MRU.filter(o=>wins.includes(o));if(!list.length)return;
  if(!SWT){SWT={i:0,list,el:document.createElement('div')};SWT.el.id='altab';SWT.el.setAttribute('role','listbox');SWT.el.setAttribute('aria-label','Switch windows');document.body.appendChild(SWT.el)}
  SWT.i=(SWT.i+(e.shiftKey?-1:1)+SWT.list.length)%SWT.list.length;altDraw()}
 else if(SWT&&e.key=='Escape'){SWT.el.remove();SWT=null;e.preventDefault()}},true);
addEventListener('keyup',e=>{if(SWT&&(e.key=='Alt'||!e.altKey)){const W=SWT.list[SWT.i];SWT.el.remove();SWT=null;W&&W.focus()}},true);
function altDraw(){SWT.el.replaceChildren();SWT.list.forEach((o,i)=>{const d=document.createElement('div');d.className='atc'+(i==SWT.i?' on':'');d.setAttribute('role','option');d.setAttribute('aria-selected',i==SWT.i);
 d.innerHTML=ttUi`<div class='ati'></div><div class='att'></div><div class='atw'></div>`;d.querySelector('.ati').textContent=o.icon||'▢';d.querySelector('.att').textContent=o.el.querySelector('.t').textContent;d.querySelector('.atw').textContent=(o.min?'minimized · ':'')+'workspace '+o.ws;
 d.onclick=()=>{SWT.el.remove();SWT=null;o.focus()};SWT.el.appendChild(d)});try{speak&&S.sr&&speak(SWT.list[SWT.i].el.querySelector('.t').textContent)}catch(x){}}
/* ---------- overview of all windows ---------- */
let OVR=null;
function overview(){if(OVR)return ovEnd();const vis=wins.filter(o=>o.ws==WS);if(!vis.length){notify('No windows are open on this workspace','');return}
 const D=$('#desk'),dw=D.clientWidth,dh=D.clientHeight,n=vis.length,cols=Math.ceil(Math.sqrt(n)),rows=Math.ceil(n/cols),cw=dw/cols,ch=dh/rows;
 const sh=document.createElement('div');sh.id='ovsh';D.appendChild(sh);OVR={vis,sh,saved:vis.map(o=>({o,d:o.el.style.display,t:o.el.style.transform}))};
 vis.forEach((o,i)=>{o.el.style.display='flex';const r={l:o.el.offsetLeft,t:o.el.offsetTop,w:o.el.offsetWidth,h:o.el.offsetHeight};const s=Math.min((cw-40)/r.w,(ch-60)/r.h,1);const cx=(i%cols)*cw+cw/2,cy=Math.floor(i/cols)*ch+ch/2;
  o.el.classList.add('ovw');o.el.style.transform=`translate(${cx-(r.l+r.w/2)}px,${cy-(r.t+r.h/2)}px) scale(${s})`;o.el.style.zIndex=99990+i;
  o._ov=e=>{e.stopPropagation();e.preventDefault();ovEnd(o)};o.el.addEventListener('pointerdown',o._ov,true)});
 sh.onclick=()=>ovEnd()}
function ovEnd(pick){if(!OVR)return;const R=OVR;OVR=null;R.vis.forEach(o=>{o.el.removeEventListener('pointerdown',o._ov,true);o.el.style.transform='';setTimeout(()=>o.el.classList.remove('ovw'),200)});R.saved.forEach(x=>{if(x.o!==pick&&x.o.min)x.o.el.style.display='none'});R.sh.remove();if(pick){pick.min=false;pick.focus()}}
addEventListener('keydown',e=>{if(OVR&&e.key=='Escape'){e.preventDefault();ovEnd()}},true);
/* ---------- Start menu search ---------- */
const SETPAGES=[['disp','Display: scaling, resolution, brightness, graphics, displays, when the screen saver starts','display scale scaling resolution frame rate refresh rotation brightness graphics driver card monitor displays tablet mode screen saver screensaver'],['vol','Sound: system volume, apps\' volume, output device, microphones','sound volume audio mute speaker system volume app volume output microphone mic calls'],['mm','Multimedia: emulators, Flash, Quake','game boy gba flash ruffle quake emulator'],['net','Network: Wi-Fi, Ethernet, proxy','network wifi ethernet internet proxy vpn'],['web','Oracle: real tabs, sign-in, web search, downloads','oracle browser sign-in signin search web search downloads relay'],['sys','System: date, time and language','date time clock zone region language set the clock internet'],['health','System health: power and battery, start-ups, crashes, the health log','health log crash start-up startup report problem power battery charge charging care limit saver sleep lid screen off power button'],['acc','Accessibility: vision, hearing, voice control, keyboard and pointer assistance','accessibility screen reader magnifier contrast colour blind text-to-speech sticky keys captions voice control mouse keys dwell'],['sec','Security: firewall, antivirus','security firewall antivirus virus'],['usr','Users: accounts, passwords, guest, family','user account password guest parental family'],['kbd','Keyboard: shortcuts, layouts, input methods','keyboard shortcut layout input method ime compose'],['priv','Privacy: app permissions, activity','privacy permission camera microphone location'],['stor','Storage and backup','storage disk space backup restore usb stick'],['apps','Apps: default apps, installed apps','default apps open with install uninstall'],['notif','Notifications','notifications do not disturb'],['upd','Update and recovery','update version recovery reset install disk'],['about','About this computer; for developers','about version hardware cpu memory licence developers desktop page update from a file']];
/* 1.6.4 (docs/plan-1.6.4.md Part 22): Personalize's pages, found here as Settings' are, and opened in Personalize (personalize64.js PS_SEC's keys) */
const PSPAGES=[['bg','Background: picture, colours, dynamic backgrounds','background wallpaper picture desktop background dynamic northern lights colour'],['lock','Lock screen: its background, blur, clock and account','lock screen sign-in screen login screen blur darken clock'],['text','Text and icons: fonts, text size and colour, icon size and style','font text size text colour icons icon size icon style'],['tb','Taskbar: position, windows, style, buttons, progress colour','taskbar position group windows buttons progress priority workspaces'],['title','Title bars: style and colour','title bar titlebar window frame'],['colors','Colours and theme: accent colour, dark theme, transitions','theme dark mode dark theme accent colour color transitions animation transition speed litepoint'],['night','Night light: warmer colours at night','night light warm blue light'],['ssv','Screen saver: its style and the time','screen saver screensaver'],['snd','Sounds: the desktop\'s sounds','desktop sounds sound effects startup chime event sounds'],['ptr','Pointer and touch: the pointer, the mouse and the touchpad','mouse touchpad pointer cursor speed acceleration primary button left-handed double-click scroll speed natural scrolling single click tap cursor size cursor colour']];
function startSearch(q){q=q.trim().toLowerCase();const out=[];if(!q)return out;
 for(const k in APPS){const a=APPS[k];if(a.menu===false)continue;   /* (1.6.3: a launcher kept out of the menus: Wine's loader, Open with only) */if(a.name.toLowerCase().includes(q)||(a.kw||'').includes(q))out.push({g:'Apps',t:a.name,i:a.icon,f:()=>launch(k)})}
 SETPAGES.forEach(([k,t,kw])=>{if(t.toLowerCase().includes(q)||kw.includes(q))out.push({g:'Settings',t,i:'⚙️',f:()=>settings(k)})});
 PSPAGES.forEach(([k,t,kw])=>{if(t.toLowerCase().includes(q)||kw.includes(q))out.push({g:'Personalize',t,i:'🖌️',f:()=>personalize(k)})});
 const files=[];const walk=(n,p,d)=>{if(files.length>=12||d>8)return;for(const k in n){const v=n[k],pp=[...p,k];if(k.toLowerCase().includes(q))files.push(pp);else if(typeof v=='string'&&v.length<200000&&!v.startsWith('data:')&&v.toLowerCase().includes(q))files.push(pp);if(isDir(v))walk(v,pp,d+1);if(files.length>=12)return}};walk(node(['C:']),['C:'],0);
 files.forEach(p=>out.push({g:'Files',t:p.at(-1),sub:pShow(p.slice(0,-1)),i:fIcon(p.at(-1),node(p)),f:()=>openPath(p)}));
 if(/^[0-9+\-*/(). ]+$/.test(q)&&/[0-9]/.test(q)){try{const v=calcEval(q,{});if(isFinite(v))out.unshift({g:'Calculator',t:q+' = '+v,i:'🧮',f:()=>{navigator.clipboard&&navigator.clipboard.writeText(String(v)).catch(()=>{})}})}catch(e){}}
 return out.slice(0,24)}
(function(){const M=$('#menu');const box=document.createElement('div');box.className='ssbox';box.innerHTML=ttUi`<input id='ssearch' type='search' placeholder='Search apps, settings and files' aria-label='Search apps, settings and files' autocomplete='off'><div id='ssres' role='listbox'></div>`;
 const ul=M.querySelector('ul');ul.before(box);const inp=box.querySelector('input'),res=box.querySelector('#ssres');let items=[],cur=0;
 const draw=()=>{res.replaceChildren();ul.style.display=inp.value.trim()?'none':'';let g='';items.forEach((it,i)=>{if(it.g!=g){g=it.g;const h=document.createElement('div');h.className='ssg';h.textContent=g;res.appendChild(h)}const d=document.createElement('div');d.className='ssi'+(i==cur?' on':'');d.setAttribute('role','option');d.innerHTML=ttUi`<i></i><span></span><small></small>`;d.querySelector('i').textContent=it.i;d.querySelector('span').textContent=it.t;d.querySelector('small').textContent=it.sub||'';d.onclick=()=>{M.style.display='none';inp.value='';draw();it.f()};res.appendChild(d)});
  if(inp.value.trim()&&!items.length){const d=document.createElement('div');d.className='ssg';d.textContent='No results';res.appendChild(d)}};
 inp.oninput=()=>{items=startSearch(inp.value);cur=0;draw()};
 inp.onkeydown=e=>{if(e.key=='ArrowDown'){e.preventDefault();cur=Math.min(items.length-1,cur+1);draw()}else if(e.key=='ArrowUp'){e.preventDefault();cur=Math.max(0,cur-1);draw()}else if(e.key=='Enter'&&items[cur]){M.style.display='none';const it=items[cur];inp.value='';draw();it.f()}else if(e.key=='Escape'){M.style.display='none'}};
 inp.onclick=e=>e.stopPropagation();
 /* typing while the Start menu is open goes to the search box */
 M.addEventListener('keydown',e=>{if(e.target!==inp&&e.key.length==1&&!e.ctrlKey&&!e.altKey){inp.focus()}});
 new MutationObserver(()=>{if(M.style.display=='flex')setTimeout(()=>inp.focus(),10);else{inp.value='';items=[];draw()}}).observe(M,{attributes:true,attributeFilter:['style']});
 /* right-click on a Start item can pin it */
 M.addEventListener('contextmenu',e=>{const li=e.target.closest('li[data-a]');if(!li)return;const MA={gbplayer:'gameboy'},k=li.dataset.a=='docs'?null:(APPS[li.dataset.a]?li.dataset.a:APPS[MA[li.dataset.a]]?MA[li.dataset.a]:null);if(!k)return;   /* 1.5.6: Emu is gbplayer in the menu, gameboy among the apps */e.preventDefault();e.stopImmediatePropagation();
  cmenu(e.clientX,e.clientY,[['Open',()=>{M.style.display='none';launch(k)},true,{icon:'↗'}],[pinList().includes(k)?'Unpin from taskbar':'Pin to taskbar',()=>pinSet(k,!pinList().includes(k))],typeof deskMenuItem=='function'?deskMenuItem(k):null],{title:APPS[k].name})},true)})();
/* ---------- notification centre ---------- */
const NCK=()=>'bd95notif:'+uid();let NC=[],ncUnread=0;
/* 1.6.3 (the owner, 2026-12-06: "the notifications do not show which application is sending them"): a notification says
   which app sent it (n.app: a Rudolf app's key, 'lx:'+a Linux app's id, 'oracle' for a website, 'sys' or '' for the
   system) and the centre and each pop-up draw that app's 20 px picture left of the title and text, 8 px from it. The id
   and the icon's name come from another program: they are only ever a key, never markup, and a Linux app's picture only
   through rudolfd's apps/icon request (lxImg), as the Start menu draws it. */
function ncSender(){try{if(typeof ONEAPP!='undefined'&&ONEAPP)return String(ONEAPP)}catch(e){}
 try{const f=(typeof wins!='undefined'?wins:[]).find(w=>w.el&&w.el.classList&&w.el.classList.contains('act'));if(f&&f.app)return f.app}catch(e){}return 'sys'}
function ncAppKey(a){if(!a||typeof APPS=='undefined')return '';if(APPS[a])return a;const l=String(a).toLowerCase();if(APPS[l])return l;for(const k in APPS)if(String(APPS[k].name||'').toLowerCase()==l)return k;return ''}
function ncSysIcon(i){const s=document.querySelector('#start img');if(s&&s.src){const m=document.createElement('img');m.src=s.src;m.alt='';i.appendChild(m);return i}i.textContent='🔔';return i}
function ncImg(n){const i=document.createElement('i');i.className='nic';i.setAttribute('aria-hidden','true');const a=String((n&&n.app)||'');
 if(a.indexOf('lx:')==0){const id=a.slice(3);if(typeof lxImg=='function'&&id)lxImg(i,id,String((n&&n.ic)||''));if(!i.childNodes.length)i.textContent='🐧';return i}   /* (its picture from rudolfd; a penguin until it comes, as the Start menu shows an app it has no picture for) */
 if(a=='oracle'){i.textContent=((typeof APPS!='undefined'&&APPS.browser&&APPS.browser.icon)||'🌐');return i}
 const ak=ncAppKey(a);if(ak){const ic=APPS[ak].icon||'';if(typeof icImg=='function'&&typeof S!='undefined'&&S.icons!=='emoji'){const m=icImg(ic);if(m){i.appendChild(m);return i}}i.textContent=ic||'🔔';return i}
 if(!a) { i.textContent='🔔'; return i }   /* (1.6.3: saved before 1.6.3, with no app: a plain bell) */
 return ncSysIcon(i)}
const NCB=document.createElement('button');NCB.id='ncb';NCB.title='Notifications (Super+N)';NCB.setAttribute('aria-label','Notifications');NCB.textContent='🔔';
const QSB=document.createElement('button');QSB.id='qsb';QSB.title='Quick settings (Super+A)';QSB.setAttribute('aria-label','Quick settings');QSB.textContent='☰';
$('#tray').before(QSB);$('#tray').before(NCB);
function ncBadge(){const q=!!(S.dnd||S.nmute);NCB.dataset.n=ncUnread||'';NCB.classList.toggle('dnd',q);NCB.textContent=q?'🔕':'🔔';NCB.title=S.nmute?'Notifications: muted (Super+N)':'Notifications (Super+N)'}
/* (1.6.4 Part 19, item 6) the notifications' own buttons: NCBTN, actions by name (a kept notification's button finds its action here);
   ncBtn draws one in a pop-up's or a centre item's text, its click runs the action alone (gone, its pop-up first); the centre shows only a
   button with an id (kept: as the native shell's centre, which reads the kept list), and keeps its words only with one */
const NCBTN={};
function ncBtnAct(n,kept){return n&&(!kept&&typeof n.bact=='function'?n.bact:n.bid&&typeof NCBTN[n.bid]=='function'?NCBTN[n.bid]:null)}
function ncBtn(host,n,gone,kept){const f=ncBtnAct(n,kept);if(!host||!n.bl||!f)return null;const r=document.createElement('div');r.className='nbr';const b=document.createElement('button');b.className='nbtn';b.textContent=n.bl;
 b.onclick=e=>{e.stopPropagation();if(gone)gone();try{f()}catch(x){console.warn(x)}};r.appendChild(b);host.appendChild(r);return b}
window.__notifCentre={add(title,body,opt){opt=opt||{};const n={id:Date.now()+Math.random(),t:String(title),b:String(body||''),k:opt.kind||'info',app:opt.app||(typeof ncSender=='function'?ncSender():''),at:Date.now(),act:opt.action||null};if(opt.blitz){n.bz=opt.blitz;n.wl='Ask Blitzen'}   /* (1.6.1: its own Blitzen button, blitzdiag57.js bzWhyBtn; kept with it) */
 /* (1.6.4 Part 19, item 6) a notification's own button, opt.button={label, action, id}: in its pop-up and in the centre, below the text; a
    click runs the action (not the pop-up's own click). id names an action in NCBTN, so the button still works from the centre after the
    page's storage brought the notification back (an action itself is never kept); a notification with a button has no ⚡ Why? */
 {const b=opt.button;if(b&&b.label&&(typeof b.action=='function'||b.id&&NCBTN[b.id])){n.bl=String(b.label).slice(0,40);if(b.id)n.bid=String(b.id);if(typeof b.action=='function')n.bact=b.action}}
 if(!opt.quiet){NC.unshift(n);NC=NC.slice(0,60);ncUnread++;ncBadge();try{USER&&svj(NCK(),NC.map(x=>({...x,act:null,bl:x.bid?x.bl:undefined})))}catch(e){}}
 /* (1.6.3, the owner: Mute holds back every pop-up and sound, an error's too; the centre still keeps them) */
 if(!S.nmute&&(!S.dnd||n.k=='error')){ const d=document.createElement('div');d.className='ntoast '+n.k;d.setAttribute('role',n.k=='error'?'alert':'status');d.innerHTML=ttUi`<i class='nic' aria-hidden='true'></i><div class='ntx'><b></b><div></div></div>`;d.querySelector('i.nic').replaceWith(ncImg(n));d.querySelector('.ntx > b').textContent=n.t;d.querySelector('.ntx > div').textContent=n.b;
  d.onclick=()=>{d.remove();n.act?n.act():ncToggle(true)};if(n.bl)ncBtn(d.querySelector('.ntx'),n,()=>d.remove());else typeof bzWhyBtn=='function'&&bzWhyBtn(d,n);let host=$('#ntoasts');if(!host){host=document.createElement('div');host.id='ntoasts';document.body.appendChild(host)}host.appendChild(d);setTimeout(()=>d.classList.add('out'),opt.toast||5000);setTimeout(()=>d.remove(),(opt.toast||5000)+400);
  try{if(S.sr||S.tts)speak(n.t+'. '+n.b)}catch(e){}}
 /* (1.6.0: a notification may name its own sound, opt.snd: Update ready, Battery low, a device; a quiet one sounds only then) */
 const snd=opt.snd||(opt.quiet?null:'notify');if(snd&&!S.dnd&&!S.nmute&&opt.sound!==false)try{sfx(snd)}catch(e){}return n}};
function ncToggle(force){let p=$('#ncp');if(p&&!force){p.remove();return}if(p)p.remove();qsClose();p=document.createElement('div');p.id='ncp';p.className='flyout';p.setAttribute('role','dialog');p.setAttribute('aria-label','Notifications');
 p.innerHTML=ttUi`<div class='fh'><b>Notifications</b><span style='flex:1'></span><label class='ck' title='No pop-ups or sounds at all, errors included'><input type='checkbox' class='nmute'> Mute</label><label class='ck'><input type='checkbox' class='dnd'> Do not disturb</label><button class='clr'>Clear all</button></div><div class='nl'></div>`;
 const nl=p.querySelector('.nl');const draw=()=>{nl.replaceChildren();if(!NC.length){nl.innerHTML=ttUi`<div class='nempty'>No new notifications</div>`;return}NC.forEach(n=>{const d=document.createElement('div');d.className='nitem '+n.k;d.innerHTML=ttUi`<div class='ncrow'><i class='nic' aria-hidden='true'></i><div class='nct'><div class='nt'><b></b><small></small><button class='nx' aria-label='Dismiss'>✕</button></div><div class='nb'></div></div></div>`;d.querySelector('i.nic').replaceWith(ncImg(n));d.querySelector('.nct > .nt > b').textContent=n.t;d.querySelector('small').textContent=clockParts(new Date(n.at)).time;d.querySelector('.nb').textContent=n.b;if(n.bl&&n.bid)ncBtn(d.querySelector('.nct'),n,null,1);else typeof bzWhyBtn=='function'&&bzWhyBtn(d.querySelector('.nb'),n);
  d.querySelector('.nx').onclick=e=>{e.stopPropagation();NC=NC.filter(x=>x!==n);svj(NCK(),NC);draw()};d.onclick=()=>{n.act&&n.act()};nl.appendChild(d)})};draw();
 p.querySelector('.dnd').checked=!!S.dnd;p.querySelector('.dnd').onchange=e=>{S.dnd=e.target.checked;if(SC)SC.dnd=S.dnd;persistS();ncBadge()};
 p.querySelector('.nmute').checked=!!S.nmute;p.querySelector('.nmute').onchange=e=>{S.nmute=e.target.checked;if(SC)SC.nmute=S.nmute;persistS();ncBadge()};
 p.querySelector('.clr').onclick=()=>{NC=[];svj(NCK(),[]);draw()};document.body.appendChild(p);ncUnread=0;ncBadge();flyClose(p,NCB)}
NCB.onclick=e=>{e.stopPropagation();ncToggle()};
function flyClose(p,btn){setTimeout(()=>{const k=e=>{if(!p.contains(e.target)&&e.target!==btn&&!(e.target.closest&&e.target.closest('.cmenu'))){p.remove();document.removeEventListener('pointerdown',k,true)}};document.addEventListener('pointerdown',k,true)},0)}
/* route older pop-up helpers into the centre */
(function(){if(typeof toast2=='function'){toast2=function(t){notify(t,'')}}})();
/* ---------- quick settings ---------- */
function qsClose(){const p=$('#qsp');p&&p.remove()}
function qsToggle(){if($('#qsp'))return qsClose();const n=$('#ncp');n&&n.remove();const p=document.createElement('div');p.id='qsp';p.className='flyout';p.setAttribute('role','dialog');p.setAttribute('aria-label','Quick settings');
 const T=[['dm','🌙','Dark mode',()=>S.dm=='dark',v=>{S.dm=v?'dark':'light';if(SC)SC.dm=S.dm;window.__dyn&&dynFix();themeApply()}],['nl','🌅','Night light',()=>!!S.nl,v=>{S.nl=v;themeApply()}],['dnd','🔕','Do not disturb',()=>!!S.dnd,v=>{S.dnd=v;ncBadge()}],
  ['sr','🗣️','Screen reader',()=>!!S.sr,v=>{S.sr=v;window.__srApply&&__srApply()}],['mag','🔍','Magnifier',()=>!!S.mag,v=>{S.mag=v;window.__magApply&&__magApply()}],['hc','◐','High contrast',()=>S.cb=='contrast',v=>{S.cb=v?'contrast':'none';a11yApply()}],['vk','⌨️','On-screen keyboard',()=>!!S.vk,v=>{S.vk=v;a11yApply()}],['tm','🖐️','Touch mode',()=>!!S.touch,v=>{S.touch=v;themeApply()}]];
 p.innerHTML=ttUi`<div class='qsg'></div><div class='qsinfo'></div><div class='qsf'><button class='qlock'>🔒 Lock</button><button class='qset'>⚙️ Settings</button><button class='qoff'>⏻ Power</button></div>`;
 const g=p.querySelector('.qsg');T.forEach(([k,i,l,get,set])=>{const b=document.createElement('button');b.className='qst'+(get()?' on':'');b.setAttribute('aria-pressed',get());b.innerHTML=ttUi`<i></i><span></span>`;b.querySelector('i').textContent=i;b.querySelector('span').textContent=l;
  b.onclick=()=>{set(!get());if(SC)SC[k]=S[k];persistS();b.classList.toggle('on',get());b.setAttribute('aria-pressed',get())};g.appendChild(b)});
 const info=p.querySelector('.qsinfo');
 /* 1.4.4: volume and brightness have their own taskbar icons, the battery too: here only the network */
 (async()=>{let t='';try{if(RD){if(typeof net31Poll=='function')await net31Poll();t=N31.cur?'🌐 '+net31Desc(N31.cur):'🌐 Not connected'}else t=navigator.onLine?'🌐 Online':'🌐 Offline'}catch(e){}info.textContent=t})();
 p.querySelector('.qlock').onclick=()=>{qsClose();lockScreen()};p.querySelector('.qset').onclick=()=>{qsClose();settings()};p.querySelector('.qoff').onclick=()=>{qsClose();A.off()};
 document.body.appendChild(p);flyClose(p,QSB)}
QSB.onclick=e=>{e.stopPropagation();qsToggle()};
/* ---------- calendar flyout from the clock ---------- */
$('#tray').addEventListener('click',e=>{e.stopPropagation();let p=$('#calp');if(p){p.remove();return}p=document.createElement('div');p.id='calp';p.className='flyout';p.setAttribute('role','dialog');p.setAttribute('aria-label','Calendar');
 let cp0=clockParts(),y=cp0.y,mo=cp0.mo;
 const draw=()=>{const f=new Date(y,mo,1),days=new Date(y,mo+1,0).getDate(),st=f.getDay(),today=clockParts();   /* (weeks start on Sunday) */
  const h=[ttUi`<div class='cbig'>${today.time}</div><div class='cdate'>${today.long}</div><div class='fh'><button class='cp' aria-label='Previous month'>◀</button><b style='flex:1;text-align:center'>${f.toLocaleDateString([], {month:'long',year:'numeric'})}</b><button class='cn' aria-label='Next month'>▶</button></div><table class='calt'><tr>${['Su','Mo','Tu','We','Th','Fr','Sa'].map(x=>ttUi`<th>${x}</th>`)}</tr><tr>`];
  const ev=window.calEvents?calEvents():[];for(let i=0;i<st;i++)h.push(ttUi`<td></td>`);for(let dd=1;dd<=days;dd++){const key=`${y}-${String(mo+1).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;const isT=dd==today.d&&mo==today.mo&&y==today.y;const has=ev.some(e=>e.d==key);h.push(ttUi`<td class='${isT?'tod':''}${has?' hasev':''}' data-d='${key}'>${dd}</td>`);if((st+dd)%7==0)h.push(ttUi`</tr><tr>`)}h.push(ttUi`</tr></table>`);
  const up=ev.filter(e=>e.d>=today.iso).sort((a,b)=>(a.d+a.t).localeCompare(b.d+b.t)).slice(0,4);h.push(ttUi`<div class='cev'>${up.length?up.map(e=>ttUi`<div>📅 ${e.d} ${e.t||''} — <span></span></div>`):ttUi`<div style="opacity:.7">No upcoming events</div>`}</div><button class='copen'>Open Calendar</button>`);
  p.innerHTML=ttUi`${h}`;p.querySelectorAll('.cev span').forEach((s,i)=>s.textContent=up[i].title);p.querySelector('.cp').onclick=ev2=>{ev2.stopPropagation();mo--;if(mo<0){mo=11;y--}draw()};p.querySelector('.cn').onclick=ev2=>{ev2.stopPropagation();mo++;if(mo>11){mo=0;y++}draw()};
  p.querySelector('.copen').onclick=()=>{p.remove();launch('calendar')};p.querySelectorAll('td[data-d]').forEach(td=>td.ondblclick=()=>{p.remove();launch('calendar');setTimeout(()=>window.__calGo&&__calGo(td.dataset.d),300)})};draw();document.body.appendChild(p);flyClose(p,$('#tray'))});
/* ---------- tray API for background apps ---------- */
const TRAYX={};function trayAdd(id,o){trayRemove(id);const b=document.createElement('button');b.className='tapp';b.textContent=o.icon;b.title=o.title||'';b.setAttribute('aria-label',o.title||id);b.onclick=e=>{e.stopPropagation();o.onclick&&o.onclick(e)};if(o.menu)b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,o.menu(),{title:o.title})};QSB.before(b);TRAYX[id]=b;return b}
function trayRemove(id){if(TRAYX[id]){TRAYX[id].remove();delete TRAYX[id]}}
/* ---------- session restore ---------- */
const sessK=()=>'bd95sess:'+uid();
window.__sessionSave=()=>{if(!USER)return;const list=[...new Set(wins.filter(o=>o.app&&!['settings','personalize','trash'].includes(o.app)).map(o=>o.app))].slice(0,8);svj(sessK(),list)};
window.__sessionRestore=()=>{pinDraw();try{NC=ld(NCK(),[]);ncUnread=0;ncBadge()}catch(e){}if(S.restore===false)return;const list=ld(sessK(),[]);if(!list.length)return;list.forEach((k,i)=>setTimeout(()=>{if(APPS[k]&&!wins.some(o=>o.app==k))launch(k)},150*i));notify('Welcome back','Your apps from last time were reopened.',{quiet:true,toast:3000})};
setInterval(()=>{try{window.__sessionSave()}catch(e){}},20000);
/* ---------- desktop files and folders (C:\USERS\<you>\DESKTOP) ---------- */
function deskFiles(){const d=node(homePath('DESKTOP'));if(isDir(d))return d;
 /* 1.6.4 (the owner's Vivobook, 2026-12-19: New folder and New text document greyed on the desktop's menu, Chromium, while the
    account's Desktop folder was on the disk with its files) the signed-in account's own home is HOME; when C:\USERS\<name> does
    not lead to it, its Desktop is still HOME's. Used from there, and said once in System health with what C:\USERS\<name> held,
    so the cause can be found; nothing in C:\USERS is changed (that name may be another account's, open in Settings). */
 if(!USER||!isDir(HOME)||!isDir(HOME.DESKTOP))return null;
 if(!deskFiles.said){deskFiles.said=1;let w='nothing';try{const C=fs['C:'],U=C&&C.USERS,x=isDir(U)?U[uname()]:undefined;
   w=!isDir(C)?'no C:':!isDir(U)?'no C:\\USERS':x===undefined?'no folder of that name':!isDir(x)?'not a folder':!Object.keys(x).length?'an empty folder':'another folder ('+Object.keys(x).slice(0,6).join(', ')+')'}catch(e){w='unreadable'}
  try{hlNote('account','the desktop used the account\'s own Desktop folder: C:\\USERS\\'+uname()+' held '+w+(typeof CF=='object'&&CF.on?' (its own C:)':''))}catch(e){}}
 return HOME.DESKTOP}
/* ===== Rudolf OS 1.6.3: Wine's shortcuts on the desktop =====
   Wine's installer puts a Linux launcher (X.desktop, Type=Application) and a Windows shortcut (X.lnk) into the account's
   Desktop folder, which is Debian's ~/Desktop (linux26.js LX_SHARED). They are files there, so the desktop drew them as
   documents, by their file names, and opening one did nothing (the owner's ThinkPad, 2026-12-05: "Starport GE.desktop"
   and "Starport GE.lnk"). Each now shows as its program -- the launcher's Name= (the language's own first) and its Icon=,
   resolved as the Start menu resolves Linux apps' icons -- and opens the way the Start menu opens that app: rudolf-debian's
   launch, by the launcher's id or its file (never its Exec= line run from the page). A Windows shortcut beside a launcher
   for the same program (the same name, as Wine writes them) is not shown; one on its own shows with the program's name and
   opens with Wine's own launcher on it, as wine.desktop's Open with does. Both stay files: Rename, Delete, Copy and Move act
   on the file itself, File Explorer lists them as they are, and nothing is written into them. A .desktop that is not
   Type=Application, or cannot be read, stays a plain file. */
function deskEntryText(fn){const v=(deskFiles()||{})[fn];return typeof v=='string'&&v.slice(0,5)!='data:'?v:null}
/* one launcher's keys, of its [Desktop Entry] group alone (the desktop entry rules' own) */
function deskEntry(fn){const t=deskEntryText(fn);if(t==null)return null;const o={},lang=(typeof S=='object'&&S&&S.lang)||'en';let inG=0;
 for(const l of t.split(/\r?\n/)){if(/^\s*\[/.test(l)){inG=/^\s*\[Desktop Entry\]\s*$/.test(l);continue}if(!inG||/^\s*#/.test(l))continue;const i=l.indexOf('=');if(i<1)continue;const k=l.slice(0,i).trim();if(!(k in o))o[k]=l.slice(i+1).trimRight()}
 return {type:o.Type||'',name:o['Name['+lang+']']||o.Name||'',icon:o.Icon||'',exec:o.Exec||'',hidden:/^true$/i.test(o.Hidden||''),term:/^true$/i.test(o.Terminal||'')}}
/* the Start menu's own entry for a Desktop launcher: the same launcher's id, or the same name */
function deskLxOf(fn,e){if(typeof lxLaunchers!='function')return null;const b=String(fn).replace(/\.desktop$/i,'');
 try{return lxLaunchers().find(x=>x.desktop==b||x.desktop=='deb-'+b||(e&&e.name&&x.name==e.name))||null}catch(x){return null}}
/* Wine's own launcher, its icon the Windows programs' (the Start menu has it: kept out of menus, for Open with) */
function deskWine(){if(typeof lxLaunchers!='function')return null;try{return lxLaunchers().find(x=>x.deb&&/wine/i.test(x.name)&&x.icon)||null}catch(e){return null}}
/* a launcher's picture, as the Start menu shows it (else Wine's, else the program's own sign: the caller's) */
function deskLxIcon(b,x,e){if(x){if(x.deb&&x.icon)return lxImg(b,'deb:'+x.icon,x.icon);if(!x.deb&&x.app)return lxImg(b,x.app,x.icon)}
 const ic=(e&&e.icon)||'';if(/^\//.test(ic)&&!/\.\./.test(ic))return lxImg(b,'deb:'+ic,'/persist/debian'+ic);
 const w=deskWine();if(w)return lxImg(b,'deb:'+w.icon,w.icon);return 0}
/* a Desktop file's name as rudolf-debian's "d-" id (its hex, as its u- ids are) */
function deskHex(s){return [...new TextEncoder().encode(String(s))].map(b=>b.toString(16).padStart(2,'0')).join('')}
/* what a Desktop folder file is: its program (a Linux launcher, or a Windows shortcut), or null for a plain file */
function deskProg(fn){if(/^.+\.lnk$/i.test(fn))return {lnk:1,name:String(fn).replace(/\.lnk$/i,''),x:null,e:null};
 if(!/\.desktop$/i.test(fn))return null;const e=deskEntry(fn);
 if(!e||e.hidden||e.term||e.type!='Application'||!e.name||!e.exec)return null;
 return {lnk:0,name:e.name,e,x:deskLxOf(fn,e)}}
/* a Windows shortcut beside its launcher (Wine writes both, the same name) is not shown (its file stays) */
function deskPaired(fn){if(!/\.lnk$/i.test(fn))return 0;const b=String(fn).replace(/\.lnk$/i,'').toLowerCase(),d=deskFiles()||{};
 const k=Object.keys(d).find(n=>/\.desktop$/i.test(n)&&n.slice(0,-8).toLowerCase()==b);return !!(k&&deskProg(k))}
/* opening one: the Start menu's own way (lxRun: apps/run or debian/launch), else rudolf-debian's launch of its own file */
function deskOpenProg(p,fn){if(p.lnk){const ls=typeof lxLaunchers=='function'?lxLaunchers():[];
  const x=ls.find(y=>typeof lxHandles=='function'&&lxHandles(y,'lnk')),r=typeof lxRealPath=='function'?lxRealPath(homePath('DESKTOP').concat(fn)):null;
  if(!x||!r)return notify(p.name,'It is a Windows shortcut, and there is no Wine here to open it.',{kind:'error'});return lxRun(x,r)}
 if(p.x)return lxRun(p.x);
 lxApi('debian/launch?id=d-'+deskHex(fn)).catch(e=>notify(p.name,e.message,{kind:'error'}))}
/* 1.6.4 (the owner's ThinkPad, 2026-12-19): a launcher whose program is gone. Six "Rudolf OS" launchers on the Desktop started a
   test copy of Chromium that was long gone, and showed as working programs. A launcher that is not one of the Start menu's
   (those are known to be there) is checked once (rudolfd's debian/check: rudolf-debian reads Debian's tree, starting nothing):
   one whose program is missing shows greyed out (.gone, half its opacity, as the native desktop draws it too), "Program not
   found" in its title; opening it says so in a notification whose action moves the launcher to the Trash. Asked again when the
   file changes; an "unknown" answer (Debian not set up, or a program on a drive) leaves it as it was and is asked again after a
   minute. */
const DKCHK={};
function deskGone(fn){const c=DKCHK[fn];return !!(c&&c.r=='missing'&&c.t===deskEntryText(fn))}
function deskCheck(fn,el){const t=deskEntryText(fn),c=DKCHK[fn];if(typeof RD=='undefined'||!RD||t==null)return Promise.resolve();
 if(c&&c.t===t&&(c.busy||(c.r&&c.r!='unknown')||Date.now()-c.at<60000))return c.p;
 const o=DKCHK[fn]={t,r:c&&c.t===t?c.r:'',at:Date.now(),busy:1};
 o.p=lxApi('debian/check?id=d-'+deskHex(fn)).then(j=>{o.r=(j&&j.message)||'unknown'},()=>{o.r='unknown'}).finally(()=>{o.busy=0;o.at=Date.now();
  if(DKCHK[fn]===o&&el&&el.isConnected){const g=deskGone(fn);if(g!==el.classList.contains('gone'))deskSync()}});return o.p}
function deskGoneSay(p,fn){const path=homePath('DESKTOP').concat(fn);
 notify(p.name,'The program this shortcut starts is not on this computer anymore. Click here to move the shortcut to the Trash.',{kind:'error',action:()=>{if(trashPut([path]))EXPL.forEach(f=>f())}})}
/* (a launcher outside the Start menu not checked yet -- the native desktop's hidden page, just opened -- is checked first) */
async function openDeskIcon(el){const fn=el&&el.dataset.fn;if(!fn)return;const p=deskProg(fn);
 if(p&&!p.lnk&&!p.x){const c=DKCHK[fn];if(!c||c.t!==deskEntryText(fn)||c.busy||!c.r)try{await deskCheck(fn,el)}catch(e){}if(deskGone(fn))return deskGoneSay(p,fn)}
 if(p)return deskOpenProg(p,fn);openPath(homePath('DESKTOP').concat(fn))}
function deskSync(){if(!USER)return;const d=deskFiles(),want=new Set(d?Object.keys(d):[]);
 [...want].forEach(n=>{if(deskPaired(n))want.delete(n)});
 [...DESK.querySelectorAll(':scope > .ic.fic')].forEach(el=>{if(!want.has(el.dataset.fn)){el.remove();IC=IC.filter(x=>x!==el);delete cells[el.dataset.n]}});
 want.forEach(n=>{let el=DESK.querySelector(`:scope > .ic.fic[data-fn="${CSS.escape(n)}"]`);const v=d[n];
  if(!el){el=document.createElement('div');el.className='ic fic';el.dataset.fn=n;el.dataset.n='file:'+n;el.innerHTML=ttUi`<b></b><span></span>`;el.style.cssText+=';position:absolute;margin:0;touch-action:none;transition:left .1s,top .1s';DESK.appendChild(el);IC.push(el);
   let t=0;el.onclick=e=>{if(e.ctrlKey)return;DESK.querySelectorAll('.ic').forEach(x=>x.classList.remove('sel'));el.classList.add('sel');if(Date.now()-t<dblMs()||S.msingle)openDeskIcon(el);t=Date.now()};
   el.onkeydown=e=>{if(e.key=='Enter')openDeskIcon(el);if(e.key=='Delete')trashPut([homePath('DESKTOP').concat(el.dataset.fn)])&&EXPL.forEach(f=>f())};
   deskIconDrag(el)}
  /* 1.6.3: a launcher or a shortcut shows as its program; every other file as before (its own name and picture) */
  const p=deskProg(n),b=el.querySelector('b');
  if(p){delete el.dataset.lx;if(p.x)el.dataset.lx=p.x.deb?'lx:deb-'+p.x.deb:'lx:'+p.x.desktop;if(!deskLxIcon(b,p.x,p.e))b.textContent='🖥️';
   el.querySelector('span').textContent=p.name;el.title=p.name+' — '+(p.lnk?'Windows shortcut':'Program')
   /* (1.6.4: a launcher outside the Start menu whose program is gone: greyed out) */
   if(!p.lnk&&!p.x){deskCheck(n,el);const g=deskGone(n);el.classList.toggle('gone',g);if(g)el.title=p.name+' — Program not found'}else el.classList.remove('gone')}
  else{el.classList.remove('gone');b.textContent=fIcon(n,v);el.querySelector('span').textContent=n;el.title=n+' — '+fType(n,v)}});
 try{layIcons()}catch(e){}}
function deskIconDrag(d){let sx,sy,ox,oy,mv=0,dn=0;d.addEventListener('pointerdown',e=>{if(e.button!==0)return;dn=1;mv=0;sx=e.clientX;sy=e.clientY;ox=d.offsetLeft;oy=d.offsetTop;d.setPointerCapture(e.pointerId)});
 d.addEventListener('pointermove',e=>{if(!dn)return;const dx=e.clientX-sx,dy=e.clientY-sy;if(!mv&&Math.hypot(dx,dy)<5)return;mv=1;d.style.transition='none';d.style.zIndex=5;d.style.left=ox+dx+'px';d.style.top=oy+dy+'px'});
 d.addEventListener('pointerup',e=>{if(!dn)return;dn=0;if(!mv)return;d.style.transition='left .1s,top .1s';d.style.zIndex='';
  const tr=[...DESK.querySelectorAll(':scope > .ic.tr')].find(t=>{const r=t.getBoundingClientRect();return e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom});
  if(tr){trashPut([homePath('DESKTOP').concat(d.dataset.fn)]);EXPL.forEach(f=>f());return}
  const w=wins.find(o=>{if(o.el.style.display=='none')return false;const r=o.el.getBoundingClientRect();return e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom});
  if(w&&window.__dropFileOnWindow&&__dropFileOnWindow(w,homePath('DESKTOP').concat(d.dataset.fn))){layIcons();return}
  const g=gridInfo(),used=deskUsed(d);const c=Math.max(0,Math.min(g.nc-1,Math.round((d.offsetLeft-8)/g.w))),r=Math.max(0,Math.min(g.nr-1,Math.round((d.offsetTop-8)/g.h)));cells[d.dataset.n]=freeCell(c,r,used,g.nc,g.nr);layIcons()});
 d.addEventListener('click',e=>{if(mv){e.stopImmediatePropagation();mv=0}},true)}
EXPL.add(deskSync);
DESK.addEventListener('contextmenu',e=>{const el=e.target.closest&&e.target.closest('#desk > .ic.fic');if(!el||e.shiftKey)return;e.preventDefault();e.stopImmediatePropagation();const p=homePath('DESKTOP').concat(el.dataset.fn);
 /* (1.6.1 Part 28: Cut and Copy take the chosen files, File Explorer's clipboard; Paste into folder on a folder) */
 if(!el.classList.contains('sel')){DESK.querySelectorAll('.ic').forEach(x=>x.classList.remove('sel'));el.classList.add('sel')}const fs2=typeof dkSelFiles=='function'?dkSelFiles(el):[p],dir=isDir((deskFiles()||{})[el.dataset.fn]);
 cmenu(e.clientX,e.clientY,[['Open',()=>openDeskIcon(el),true,{icon:'↗'}],['Open with…',()=>window.openWith&&openWith(p)],'-',['Cut',()=>dkClipPut('cut',fs2),true,{key:'Ctrl+X'}],['Copy',()=>dkClipPut('copy',fs2),true,{key:'Ctrl+C'}],dir?['Paste into folder',()=>dkPaste(p,null),dkClip()]:null,'-',['Rename',()=>renameDlg(p),true,{key:'F2'}],['Move to Trash',()=>{trashPut([p]);EXPL.forEach(f=>f())},true,{key:'Del'}],'-',['Properties',()=>window.fileProps&&fileProps(p)]],{title:el.querySelector('span').textContent||el.dataset.fn})},true);
/* (1.6.3, FreeBuff's second round: naming a new file said "Rename", and a name typed without .TXT left a file no app would open. Now, for a new item
   (o.create): "Name your new file" / "folder" and Create, and a name typed without its .TXT gets it, so the file still
   opens in Notepad when double-clicked. It is not opened by itself, as on Windows. newName() is the rule the native desktop's dialog uses too, through oneapp59.js) */
function newName(old,nv){const m=/\.TXT$/i.exec(old);return m&&nv&&!/\.[A-Z0-9]{1,4}$/i.test(nv)?nv+m[0]:nv}   /* (track A2 item 15: the default's own .txt or .TXT) */
function renameDlg(p,o0){const cr=!!(o0&&o0.create),dir=cr&&isDir(node(p));const o=document.createElement('div');o.className='rmodal';o.innerHTML=ttUi`<div class='rmbox'><h3>${cr?(dir?'Name your new folder':'Name your new file'):'Rename'}</h3><input class='rn' style='width:100%' maxlength='60'><div class='rmmsg'></div><div class='rmrow'><button class='c'>Cancel</button><button class='ok pri'>${cr?'Create':'Rename'}</button></div></div>`;document.body.appendChild(o);const i=o.querySelector('.rn');i.value=p.at(-1);i.focus();i.select();
 const ok=()=>{const tv=caseName(p.slice(0,-1),i.value.trim()),nv=cr?newName(p.at(-1),tv):tv,d=dirOf(p);if(!validName(nv))return o.querySelector('.rmmsg').textContent='That name is not allowed.';if(nv!=p.at(-1)&&nv in d)return o.querySelector('.rmmsg').textContent='That name is already used.';const v=d[p.at(-1)];delete d[p.at(-1)];d[nv]=v;fsSave();o.remove();EXPL.forEach(f=>f());};
 o.querySelector('.ok').onclick=ok;o.querySelector('.c').onclick=()=>o.remove();i.onkeydown=e=>{e.stopPropagation();if(e.key=='Enter')ok();if(e.key=='Escape')o.remove()}}
/* desktop menu with new items and widgets (replaces the V24 menu) */
function deskNew(dirFlag){const d=deskFiles();if(!d)return;const kc=node(homePath('DESKTOP'))===d&&caseKept(homePath('DESKTOP')),n=uniq(d,dirFlag?(kc?'New folder':'NEW FOLDER'):(kc?'New text document.txt':'NEW TEXT DOCUMENT.TXT'));d[n]=dirFlag?{}:'';fsSave();EXPL.forEach(f=>f());if(node(homePath('DESKTOP'))===d)setTimeout(()=>renameDlg(homePath('DESKTOP').concat(n),{create:1}),50)}   /* (the rename by its C:\\USERS path: only when that path leads to it, deskFiles) */
/* 1.5.7: Ctrl+Alt+Del (rudolf-display, also with a game in front: the desktop comes forward) opens Task Manager */
if(RD)evOn(t=>{if(/^taskmgr$/m.test(t))(window.__tmEvent||(()=>launch('taskmgr')))()});
function deskMenu(x,y){
 cmenu(x,y,[['New folder',()=>deskNew(1),!!deskFiles(),{icon:'📁'}],['New text document',()=>deskNew(0),!!deskFiles(),{icon:'📄'}],['Add a widget…',()=>widgetPicker(),!!USER,{icon:'🧩'}],'-',
  ['Paste',(at=>()=>dkPaste(homePath('DESKTOP'),at))(DKX.q?(DKX.q.cell?DKX.q:null):dkCellAt(x,y)),!!deskFiles()&&dkClip(),{key:'Ctrl+V'}],['Arrange icons by name',arrangeIcons],USER&&typeof deskIconsDlg=='function'?['Desktop icons…',deskIconsDlg,true,{icon:'🖥️'}]:null,['Refresh',()=>{layIcons();EXPL.forEach(f=>f())},true,{key:'F5'}],'-',
  ['Open File Explorer',()=>launch('explorer')],['Open Rudolf Prompt',()=>launch('prompt')],['Show all windows',()=>overview(),true,{key:'Super+Tab'}],['Task Manager',()=>launch('taskmgr'),true,{icon:'📊',key:'Ctrl+Shift+Esc'}],'-',['Personalize',()=>personalize('bg')],['Open settings…',()=>settings()]],{title:'Desktop'})}   /* (1.6.4 Part 22: Personalize, at Background) */   /* (1.5.7: Task Manager) */
DESK.addEventListener('dragover',e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy'}});
DESK.addEventListener('drop',async e=>{const fl=e.dataTransfer&&[...e.dataTransfer.files];if(!fl||!fl.length)return;if(e.target.closest&&e.target.closest('.win'))return;e.preventDefault();const d=deskFiles();if(!d)return;
 for(const f of fl){if(f.size>64*1048576){notify('Too large',f.name+' is over 64 MB.',{kind:'error'});continue}const nm=(node(homePath('DESKTOP'))===d&&caseKept(homePath('DESKTOP'))?f.name:f.name.toUpperCase()).replace(/[\\\/:*?"<>|]/g,'_').slice(0,60);const bin=!/^text\/|json|xml|javascript/.test(f.type)&&!/\.(txt|lua|md|csv|json|html?|css|js|bat|cfg)$/i.test(f.name);
  const val=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);bin?fr.readAsDataURL(f):fr.readAsText(f)});const g=window.__sys&&secIngress(nm,val,'upload');if(g&&!g.ok){notify('Blocked',g.msg,{kind:'error'});continue}d[uniq(d,nm)]=val}fsSave();EXPL.forEach(f=>f())});
/* ---------- desktop widgets ---------- */
const WGK=()=>'bd95widgets:'+uid();let WG=[];
const WTYPES={clock:['🕒','Clock'],cal:['📅','Calendar'],note:['🗒️','Sticky note'],mon:['📈','System monitor'],weather:['⛅','Weather']};
function widgetPicker(){cmenu(innerWidth/2-90,innerHeight/3,Object.keys(WTYPES).map(k=>[WTYPES[k][1],()=>wgAdd(k),true,{icon:WTYPES[k][0]}]),{title:'Add a widget'})}
const wgSave=()=>{if(USER)svj(WGK(),wgOut())};   /* (widgrid64.js: the cells and sizes, and the place in pixels for a Rudolf OS before 1.6.4) */
let wgTimers=[];
function wgDraw(){wgTimers.forEach(clearInterval);wgTimers=[];DESK.querySelectorAll('.wgt').forEach(x=>x.remove());if(!USER)return;
 WG.forEach((w,i)=>{const el=document.createElement('div');el.className='wgt wgt-'+w.t;el.setAttribute('role','region');el.setAttribute('aria-label',WTYPES[w.t][1]+' widget');el.innerHTML=ttUi`<div class='wgh'><span></span><button aria-label='Remove widget'>✕</button></div><div class='wgb'><div class='wgi'></div></div><div class='wgr' title='Resize'></div>`;el.querySelector('.wgh span').textContent=WTYPES[w.t][0]+' '+WTYPES[w.t][1];
  el.querySelector('.wgh button').onclick=()=>{WG.splice(i,1);wgSave();wgDraw()};const b=el.querySelector('.wgi');
  wgHold(el,w);
  if(w.t=='clock'){const f=()=>{const c=clockParts();b.innerHTML=ttUi`<div class='wgbig'>${c.time}</div><div>${c.longNoYear}</div>`;wgFit(el)};f();wgTimers.push(setInterval(f,10000))}
  else if(w.t=='cal'){const c=clockParts(),f=new Date(c.y,c.mo,1),st=f.getDay(),n=new Date(c.y,c.mo+1,0).getDate();const H2=[ttUi`<b>${f.toLocaleDateString([], {month:'long',year:'numeric'})}</b><table class='calt'><tr>${'SMTWTFS'.split('').map(x=>ttUi`<th>${x}</th>`)}</tr><tr>`];for(let k=0;k<st;k++)H2.push(ttUi`<td></td>`);for(let k=1;k<=n;k++){H2.push(ttUi`<td class='${k==c.d?'tod':''}'>${k}</td>`);if((st+k)%7==0)H2.push(ttUi`</tr><tr>`)}H2.push(ttUi`</tr></table>`);b.innerHTML=ttUi`${H2}`}
  else if(w.t=='note'){const ta=document.createElement('textarea');ta.value=w.txt||'';ta.placeholder='Type a note…';ta.setAttribute('aria-label','Sticky note');ta.oninput=()=>{w.txt=ta.value;clearTimeout(ta._t);ta._t=setTimeout(wgSave,500)};b.appendChild(ta)}
  else if(w.t=='mon'){const f=async()=>{let cpu='—',mem='—';try{if(RD){const s=await rd('stats');cpu=s.cpu.toFixed(0)+'%';mem=Math.round((s.memTotal-s.memAvailable)/1048576)+' / '+Math.round(s.memTotal/1048576)+' MB'}else{const lag=window.__lagAvg||0;cpu=Math.min(100,Math.round(lag*2))+'% (estimate)';if(performance.memory)mem=Math.round(performance.memory.usedJSHeapSize/1048576)+' MB used'}}catch(e){}b.innerHTML=ttUi`<div>CPU: <b>${cpu}</b></div><div>Memory: <b>${mem}</b></div><div>Windows: <b>${wins.length}</b></div>`;wgFit(el)};f();wgTimers.push(setInterval(f,3000))}
  else if(w.t=='weather'){/* 1.5.6: a failed look-up is tried again soon (20 s, 1, 2, then 5 min), not only in 15 minutes: at start-up the
     desktop is often ready before the Wi-Fi (the Vivobook: 15 s apart), and the widget then said "needs an internet
     connection" for a quarter of an hour */
   const f=()=>{clearTimeout(b._wxR);return weatherNow().then(t=>{b.innerHTML=ttUi`${t}`;b._wxN=0;delete b.dataset.wxerr;wgFit(el)}).catch(()=>{const m='Weather needs an internet connection. Trying again…';b.textContent=typeof np64Wx=='function'?np64Wx(m):m;b.dataset.wxerr=1;wgFit(el);const n=b._wxN=(b._wxN||0)+1;b._wxR=setTimeout(()=>b.isConnected&&f(),[20,60,120][n-1]*1000||300000)})};b.textContent='Loading…';b.dataset.wx=1;b._wx=f;const wb=b.parentNode;wb.style.cursor='pointer';wb.title='Open Weather';wb.onclick=()=>launch('weather');f();wgTimers.push(setInterval(f,15*60000))}
  el._wg=w;DESK.appendChild(el)});wgLay(1);try{layIcons()}catch(e){}}
async function weatherNow(){const loc=await weatherLoc();if(!loc)return ttUi`<div style='font-size:15px'>⛅ Where are you?</div><div style='opacity:.8'>Click to choose your city.</div>`;const f=wxF(loc);
 const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto&wind_speed_unit=${f?'mph':'kmh'}`);const j=await r.json();const c=j.current;
 const code={0:'☀️ Clear',1:'🌤️ Mostly clear',2:'⛅ Partly cloudy',3:'☁️ Cloudy',45:'🌫️ Fog',48:'🌫️ Fog',51:'🌦️ Drizzle',53:'🌦️ Drizzle',55:'🌦️ Drizzle',61:'🌧️ Rain',63:'🌧️ Rain',65:'🌧️ Heavy rain',71:'🌨️ Snow',73:'🌨️ Snow',75:'🌨️ Heavy snow',80:'🌦️ Showers',81:'🌦️ Showers',82:'🌧️ Heavy showers',95:'⛈️ Thunderstorm'}[c.weather_code]||'🌡️';
 return ttUi`<div class='wgbig'>${wxT(c.temperature_2m,f)}</div><div>${code}</div><div style='opacity:.75'>${loc.name.split(',')[0]} · wind ${Math.round(c.wind_speed_10m)} ${f?'mph':'km/h'}</div>`}
addEventListener('rudolf-wloc',()=>document.querySelectorAll('[data-wx]').forEach(e=>{try{e._wx&&e._wx()}catch(x){}}));
/* 1.5.6: and as soon as the computer is online again */
addEventListener('online',()=>document.querySelectorAll('[data-wx]').forEach(e=>{try{e._wx&&e._wx()}catch(x){}}));
const esc2=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
/* main-thread responsiveness estimate (used by widgets and Task Manager in the browser build) */
(function(){let last=performance.now(),acc=[];setInterval(()=>{const n=performance.now(),lag=Math.max(0,n-last-500);last=n;acc.push(lag);if(acc.length>10)acc.shift();window.__lagAvg=acc.reduce((a,b)=>a+b,0)/acc.length},500)})();
/* after sign-in */
(function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();WG=ld(WGK(),[]);wgDraw();deskSync();pinDraw();tbRefresh()}})();
(function(){const o=A.logoff;A.logoff=()=>{o();WG=[];wgDraw();DESK.querySelectorAll('.ic.fic').forEach(el=>{el.remove();IC=IC.filter(x=>x!==el)});PINS.replaceChildren();WS=1}})();
