/* ===== Rudolf OS: games from the Rudolf OS Library (docs/plan-games.md), the desktop's side.
   - Each game is a web-app package in the Library (rudolfos-library, apps/rudolf-<game>). Here it is a few lines in
     LIB_GAMES: the Start menu, the App Store's Games tab, search. Opened without its package, it offers to download
     it (libNeed, as Quake does); the system download does not grow with games.
   - The games use the game kit (rudolfos-library lib/gamekit), which runs in the package's sandboxed frame and talks
     to the desktop with messages {rudolfGame: 1, op, id, game}. Any web-app package frame may use them:
       hello  -> {dark, reduceFlash, maxSave}    the desktop's theme and Reduce motion, and (1.6.2) a save's limit
       load   {formerly?} -> {data}              the game's save, for this account (1.6.2: found nothing, the save
                                                 of the package it replaces, or of its old game ids, is moved: pkgren62.js)
       save   {data} -> {}                       kept in the desktop's database (mirrored by rudolfd, backed up),
                                                 one record per package, game and account; up to 6 MB
                                                 (1.6.2: was 256 KB; a game may keep several records)
       lanHost {v} / lanFind / lanStop           1.6.2: the LAN game relay for two-player games (duel62.js)
       lock / unlock                             1.6.4: the mouse captured for the game (below): only on the Chromium
                                                 desktop, whose shell holds the capture (the hello says lock: true there)
       keys {on}                                 1.6.4: the game wants its keys wherever the keyboard is (a battle, a
                                                 flight): sent on as {op:'key'} while its window is the active one (below)
       mic {on}                                  1.6.5: the microphone, for a game that was allowed it (gamemic165.js; the hello says
                                                 mic: true where a game may ask)
     and the desktop sends pause / resume (the window minimised or on another workspace, the computer locked, the
     screen saver on) and settings (the theme or Reduce motion changed).
   ===== */
window.__games58=1;
const LIB_GAMES=[
 {k:'frostbarricade',pkg:'rudolf-frostbarricade',name:'Holiday Holdout',icon:'🛡️',size:31e3,desc:'For older players (gritty cartoon horror and combat): hold a barricade against corrupted elves for twenty-five days and nights. Move Rudolf behind it and shoot with winter weapons that never run out of ammunition; train your survivors, wait for the sleigh. (Formerly Frost Barricade.)'},
 {k:'nightflight',pkg:'rudolf-nightflight',name:'Night Flight',icon:'🌙',size:31e3,desc:'Rudolf’s bullet-hell flight through a winter night: lasers from his glowing nose, a charged beam, friends to save. Stages 1 and 2 so far.'},
 {k:'logicpack',pkg:'rudolf-logicpack',name:'Logic Pack',icon:'🧩',size:25e3,desc:'Sudoku, Picture Grid (nonograms) and Cages puzzles, made fresh every time with one answer each. Easy to Hard and a Daily puzzle of each; notes, undo and hints that explain the next step.'},
 {k:'blockdrop',pkg:'rudolf-blockdrop',name:'Block Drop',icon:'🧱',size:21e3,desc:'A falling-blocks puzzle: fill rows to clear them. Prisms burst every block of their colour and set off chains. Classic, Relaxed and a 3-minute Daily game; best scores kept with your account.'},
 {k:'faultlines',pkg:'rudolf-faultlines',name:'Fault Lines',icon:'⛏️',size:17e3,desc:'A logic puzzle: clear the ground without opening a fault. Three fields and a Daily one; best times kept with your account.'}];
LIB_GAMES.forEach(g=>{
 if(typeof LIB_APPS!='undefined')LIB_APPS[g.pkg]={app:g.k,title:g.name,size:g.size,why:g.name};
 regApp(g.k,{name:g.name,icon:g.icon,kw:'game games '+g.name+' library',open:()=>gameLibOpen(g),re:new RegExp('^'+g.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'( |$)')});
 if(typeof GAMES_BUILTIN!='undefined'&&!GAMES_BUILTIN.some(x=>x[0]==g.k))GAMES_BUILTIN.push([g.k,g.desc])});
(function(){const ul=typeof $=='function'&&$('#menu ul');if(!ul)return;const ref=ul.querySelector('li[data-a=settings]');
 LIB_GAMES.forEach(g=>{if(ul.querySelector(`li[data-a=${g.k}]`))return;const li=document.createElement('li');li.dataset.a=g.k;li.textContent=g.icon+' '+g.name;ul.insertBefore(li,ref||null)})})();
/* opens the game: downloads its package first when it is not there */
async function gameLibOpen(g){
 if(!RD)return notify(g.name,'Games from the Rudolf OS Library need Rudolf OS itself (the bootable disc, a USB drive or the hard disk).',{kind:'error'});
 if(!(await libNeed(g.pkg)))return;
 return pkgOpen(g.pkg)}
/* the Packages list does not show a Library game a second time (it has its own entry) */
{const _pr=pkgRegister;pkgRegister=function(){_pr();let gone=false;LIB_GAMES.forEach(g=>{if(APPS['pkg:'+g.pkg]){delete APPS['pkg:'+g.pkg];gone=true}});
 if(gone){const ul=$('#menu ul');ul&&ul.querySelectorAll('li.rapp').forEach(li=>{if(LIB_GAMES.some(g=>li.dataset.v25=='pkg:'+g.pkg))li.remove()})}}}

/* ---------- the game kit's messages ---------- */
const GAME_MAX=6*1024*1024;   /* 1.6.2 (the owner, 2026-11-22): 6 MB a record, up from 256 KB */
/* the package frame a message came from, and its package's name */
function gameFrame(src){for(const f of document.querySelectorAll('iframe')){let w=null;try{w=f.contentWindow}catch(e){}if(w&&w===src){const m=/^\/pkg\/([a-z0-9][a-z0-9+._-]*)\/www\//.exec(new URL(f.src,location.href).pathname);return m?{f,pkg:decodeURIComponent(m[1])}:null}}return null}
const gameKey=(pkg,game)=>'game:'+pkg+':'+game+':'+uid();
const gameDark=()=>document.documentElement.classList.contains('dark');
const gameRM=()=>!!(typeof S!='undefined'&&S&&S.rmotion);
/* 1.5.9: Rudolf OS's language, given to apps only while Settings › Date, time and language › "Share my language with
   apps" is on (it is by default). Off, an app is told nothing and falls back to its own choice. */
Object.assign(DEFS.sys,{shareLang:true});if(!SKEYS.includes('shareLang'))SKEYS.push('shareLang');
if(S.shareLang===undefined)S.shareLang=true;if(typeof SC=='object'&&SC&&SC.shareLang===undefined)SC.shareLang=true;
const gameLang=()=>{if(typeof S=='undefined'||!S||S.shareLang===false)return {};const l=LANGS.find(x=>x[0]==S.lang);return l?{lang:l[0],locale:l[2]}:{}};
const gameSet=()=>Object.assign({dark:gameDark(),reduceFlash:gameRM()},gameLang());
const GAME_FRAMES=new Map();   /* frame -> {pkg, paused} */
addEventListener('message',async e=>{const m=e.data;if(!m||m.rudolfGame!==1||typeof m.op!='string')return;
 const at=gameFrame(e.source);if(!at)return;
 const reply=(o,ports)=>{try{e.source.postMessage(Object.assign({rudolfGame:1,op:'reply',id:m.id},o),'*',ports||[])}catch(x){}};
 if(typeof m.game!='string'||!/^[a-z0-9-]{2,40}$/.test(m.game))return reply({ok:false,error:'bad game id'});
 if(!GAME_FRAMES.has(at.f))GAME_FRAMES.set(at.f,{pkg:at.pkg,paused:false});
 if(m.op=='hello')return reply(Object.assign({ok:true,maxSave:GAME_MAX,lock:gameCanLock(),mic:typeof gameMicMay=='function'&&gameMicMay(at.f)},gameSet()));   /* (1.6.2: maxSave, so the kit knows; older desktops say nothing, and the kit takes 256 KB) */
 /* 1.5.9 (plan 8.2): an outside developer's app keeps saves only when the person allowed it (pkgbox59.js) */
 if((m.op=='load'||m.op=='save')&&at.f.dataset.dev=='1'&&!(at.f.dataset.grants||'').split(' ').includes('saves'))return reply({ok:false,error:'saves were not allowed for this app'});
 if(m.op=='load'){let v;try{v=await kvGet(gameKey(at.pkg,m.game))}catch(x){}
  if(v===undefined&&typeof pkgRenamedFrom=='function')try{v=await pkgRenamedFrom(at,m)}catch(x){}   /* 1.6.2: a renamed package's or game id's save, moved (pkgren62.js) */
  return reply({ok:true,data:v===undefined?null:v})}
 if(m.op=='save'){let s;try{s=JSON.stringify(m.data===undefined?null:m.data)}catch(x){return reply({ok:false,error:'not JSON'})}
  if(s.length>GAME_MAX)return reply({ok:false,error:'too large'});
  if(typeof USER!='undefined'&&USER&&USER.r=='guest')return reply({ok:true,kept:'session'});   /* (a guest's things go when they sign out) */
  try{await kvSet(gameKey(at.pkg,m.game),JSON.parse(s));reply({ok:true})}catch(x){reply({ok:false,error:'not kept'})}
  return}
 /* 1.6.2 (docs/plan-1.6.2.md Part 30): a two-player game on the home network (duel62.js) */
 if(/^lan(Host|Find|Stop)$/.test(m.op)&&typeof gameLanOp=='function')return gameLanOp(m,at,reply);
 if(m.op=='mic'&&typeof gameMicOp=='function')return gameMicOp(m,at,reply);   /* (1.6.5) */
 if(m.op=='lock')return reply(await gameLock(at));
 if(m.op=='unlock'){if(GAME_LOCK&&GAME_LOCK.f===at.f)gameUnlock();return reply({ok:true})}
 if(m.op=='keys'){if(m.on)GAME_KEYS=at.f;else if(GAME_KEYS===at.f)GAME_KEYS=null;return}
 reply({ok:false,error:'unknown op'})});
/* ---------- the mouse captured for a game (1.6.4; the owner, 2026-12-15: Rifthelm's mouse flight did not hide the pointer, and
   Flashpoint's battles never held the mouse, on the Chromium desktop). The desktop runs in a frame of the shell, which alone may
   capture the pointer (shell26.js shellLock, as for Quake): a game's own requestPointerLock is refused there. So the game kit
   asks with "lock", and the desktop has the shell capture it for the asking game, then sends that frame the movement, the
   buttons and the wheel ({op:'mouse', k:'move'|'button'|'wheel'}) and the end of the capture ({op:'lockchange', locked}); the
   kit stands in for requestPointerLock and makes the events (gamekit.js). Only on the Chromium desktop (the hello says so); only
   while a person's click or key is fresh, for a game whose window is shown (and is made the active one); Esc (Chromium's), the
   window hidden, minimised or closed, the computer locked, or another capture (Quake's) ends it, and the game is told. ===== */
/* (LOCKED is the page's own variable, core25.js, not a property of window: window.LOCKED was never true, so a locked computer
   never ended a game's capture or pause by it) */
const gameLocked=()=>!!(typeof LOCKED!='undefined'&&LOCKED);
let GAME_LOCK=null;   /* {f, h}: the frame the shell captures the pointer for, and the handlers given to shellLock */
const gameCanLock=()=>!!(typeof SHELL!='undefined'&&SHELL&&typeof shellLock=='function');
const gamePost=(f,o)=>{try{f.contentWindow.postMessage(Object.assign({rudolfGame:1},o),'*')}catch(e){}};
/* laid out on the page. (1.6.5) A frame that is full screen itself has no offsetParent, being fixed: a game in full screen was taken for
   one out of sight, so it was told to pause, and could not have the mouse, its keys or the microphone */
const gameLaid=f=>!!(f.isConnected&&(f.offsetParent||document.fullscreenElement===f)&&f.clientWidth>=2);
function gameShown(f,act){if(!gameLaid(f))return false;const w=f.closest('.win');return !act||!w||w.classList.contains('act')}
async function gameLock(at){
 if(!gameCanLock())return {ok:false,error:'not here'};
 const act=navigator.userActivation;if(act&&!act.isActive)return {ok:false,error:'no click'};
 if(document.hidden||gameLocked()||(typeof SAVER!='undefined'&&SAVER)||!gameShown(at.f))return {ok:false,error:'not shown'};
 /* (a click inside a frame doesn't reach the window's own pointerdown: the game's window is made the active one here) */
 const wel=at.f.closest('.win'),W=wel&&typeof wins!='undefined'&&wins.find(o=>o.el===wel);if(W&&!wel.classList.contains('act'))W.focus();
 if(GAME_LOCK&&GAME_LOCK.f===at.f&&SHELL_PTR===GAME_LOCK.h)return {ok:true};
 if(GAME_LOCK)gameLockEnd();
 /* (the owner's readout of 2026-12-19: in Flashpoint, a right-click while captured took the keyboard from the game's frame,
    "window blur", and the movement keys reached nothing until Esc) each button relayed gives the keyboard back to the game's
    frame, now and again once the click's own default has run */
 const refocus=()=>{try{if(GAME_LOCK&&GAME_LOCK.f===f&&document.activeElement!==f)f.focus()}catch(e){}};
 const f=at.f,h={move:(dx,dy)=>gamePost(f,{op:'mouse',k:'move',dx,dy}),button:(b,d)=>{gamePost(f,{op:'mouse',k:'button',b,down:!!d});refocus();setTimeout(refocus,0);setTimeout(refocus,60)},
  wheel:dy=>gamePost(f,{op:'mouse',k:'wheel',dy}),
  /* (a key that reached the shell's own document while it holds the pointer for this game: sent on as the desktop's own are) */
  key:d=>{if(GAME_LOCK&&GAME_LOCK.f===f&&!document.hidden&&!gameLocked()&&!(typeof SAVER!='undefined'&&SAVER)&&gameShown(f,true))gameKeySend(f,Object.assign({shell:true},d))},change:l=>{if(!l&&GAME_LOCK&&GAME_LOCK.h===h){GAME_LOCK=null;gamePost(f,{op:'lockchange',locked:false})}}};
 GAME_LOCK={f,h};
 const ok=await shellLock(h);
 if(!ok&&GAME_LOCK&&GAME_LOCK.h===h)GAME_LOCK=null;
 return ok?{ok:true}:{ok:false,error:'refused'}}
/* ---------- a game's keys sent on (1.6.4; the owner's third report, 2026-12-21: aiming in Flashpoint stopped the movement keys
   again, after the right-click menu was cancelled and each relayed button gave the keyboard back). Whatever takes the keyboard
   from a game's frame, the game no longer depends on having it: while a game holds the captured mouse, or has asked for its keys
   ("keys", the kit's RG.wantKeys: a battle, a flight), a key that reaches the desktop's own document instead is sent on to that
   game's frame ({op:'key', down, code, key, repeat, c, s, a, m}; the kit makes the key event there), and the keyboard is given
   back to the frame. Only what the game would have had anyway:
   - its window is shown and the active one, the computer not locked, no screen saver;
   - the keyboard is on the page itself or inside the game's own window: never while it is in a text box, another window, a
     menu, a prompt (an administrator's password) or another frame;
   - only keys a person pressed (trusted).
   A key goes to one document only, so the game never has it twice. The first time in a session it is noted in System health
   with where the keyboard was, so the cause can be read later. ===== */
let GAME_KEYS=null,GAME_KEYS_NOTED=false;   /* the frame that asked for its keys */
function gameKeyTo(){const f=GAME_LOCK?GAME_LOCK.f:GAME_KEYS;if(!f||!f.isConnected)return null;
 if(document.hidden||gameLocked()||(typeof SAVER!='undefined'&&SAVER)||!gameShown(f,true))return null;
 const a=document.activeElement;if(a===f)return null;
 if(a&&a!==document.body&&a!==document.documentElement){const w=f.closest('.win');
  if(!w||!w.contains(a)||a.isContentEditable||/^(INPUT|TEXTAREA|SELECT|IFRAME)$/.test(a.tagName))return null}
 return f}
function gameKeySend(f,d){const code=String(d.code||'').slice(0,32);if(!code)return;
 gamePost(f,{op:'key',down:!!d.down,code,key:String(d.key||'').slice(0,32),repeat:!!d.repeat,c:!!d.c,s:!!d.s,a:!!d.a,m:!!d.m});
 if(!GAME_KEYS_NOTED){GAME_KEYS_NOTED=true;const a=document.activeElement;
  try{hlNote('gamekeys','a game\'s keys were sent on to it: the keyboard was '+(d.shell?'on the shell':'on '+(a&&a!==document.body?(a.tagName+(a.id?'#'+a.id:'')+(a.className&&typeof a.className=='string'?'.'+a.className.split(' ')[0]:'')):'the desktop page'))+', not in the game\'s frame')}catch(e){}}
 try{if(document.activeElement!==f)f.focus()}catch(e){}}
function gameKeyRelay(e){if(!e.isTrusted)return;const f=gameKeyTo();if(!f)return;
 gameKeySend(f,{down:e.type=='keydown',code:e.code,key:e.key,repeat:e.repeat,c:e.ctrlKey,s:e.shiftKey,a:e.altKey,m:e.metaKey})}
addEventListener('keydown',gameKeyRelay,true);addEventListener('keyup',gameKeyRelay,true);
setInterval(()=>{if(GAME_KEYS&&!GAME_KEYS.isConnected)GAME_KEYS=null},2000);
/* the game no longer has it: told so (the shell's capture is left to whoever holds it now) */
function gameLockEnd(){const g=GAME_LOCK;GAME_LOCK=null;if(g)gamePost(g.f,{op:'lockchange',locked:false})}
function gameUnlock(){const g=GAME_LOCK;if(!g)return;if(SHELL_PTR===g.h)shellUnlock();gameLockEnd()}
/* once a tenth of a second: the window hidden or no longer active, or another capture took over (Quake's) */
setInterval(()=>{const g=GAME_LOCK;if(!g)return;
 if(typeof SHELL_PTR!='undefined'&&SHELL_PTR!==g.h)return gameLockEnd();
 if(document.hidden||gameLocked()||(typeof SAVER!='undefined'&&SAVER)||!gameShown(g.f,true))gameUnlock()},100);

/* pausing: once a second, each game frame's window seen or not */
function gameTick(){if(!GAME_FRAMES.size)return;const all=!!(document.hidden||gameLocked()||(typeof SAVER!='undefined'&&SAVER));
 for(const[f,st]of GAME_FRAMES){if(!f.isConnected){GAME_FRAMES.delete(f);continue}
  const hide=all||!gameLaid(f);
  if(hide!=st.paused){st.paused=hide;try{f.contentWindow.postMessage({rudolfGame:1,op:hide?'pause':'resume'},'*')}catch(e){}}}}
setInterval(gameTick,1000);document.addEventListener('visibilitychange',gameTick);
/* the theme, Reduce motion or the shared language changed (a "settings" without lang: no longer shared) */
let GAME_SET='';
setInterval(()=>{const o=gameSet(),k=JSON.stringify(o);if(k==GAME_SET)return;const first=!GAME_SET;GAME_SET=k;if(first)return;
 for(const f of GAME_FRAMES.keys())try{f.contentWindow.postMessage(Object.assign({rudolfGame:1,op:'settings'},o),'*')}catch(e){}},2000);
