/* ===== Rudolf OS 1.6.5: the microphone for a Library game that was allowed it (voice in Rifthelm and Flashpoint; the Library's
   docs/plan-flashpoint-stage-d.md, Part D11, item 6) =====
   A game runs in a closed-off frame with no origin, which cannot open a microphone in Chromium whatever it is allowed, and in WebKit
   (Lite, Native) goes on recording after the permission is taken back. So the frame is given none on any engine: the DESKTOP opens the
   microphone, for the game that was allowed, and hands it the sound.
   Who may ask: only the project's own Library apps (signed by the Library or the release key) whose PKGINFO says
   "permissions = microphone" (pkgbox59.js marks their frame, data-mic). An outside developer's app is refused.
   Allowed how: the desktop's own question (permAsk, "NAME wants to use the microphone"), kept per account under the PACKAGE's name
   ("pkg:NAME|microphone"), so nothing that merely calls itself the same has it; Settings › Privacy › App permissions lists it.
   The game kit's messages (games58.js hands them here; rudolfos-library lib/gamekit 1.10.0, RG.mic):
     hello             -> mic: true        where this game may ask
     mic {on: true}    -> {ok, rate} and a MessagePort       only after a click or key, with the game's window seen
     mic {on: false}   -> {ok}
   and over the port, which only the page that asked holds (it ends with that page):
     game -> desktop   {talk: true|false}   the player holds the key to talk
     desktop -> game   a Float32Array       20 ms of sound, one channel, 48,000 a second: only while talking
                       {open, why}          the microphone opened or closed (why: idle, away, gone, or what went wrong)
                       {end: why}           over: refused (in Settings), off, away; the port is closed
   When it is open: from being turned on, until 60 s after the last word (then the next word opens it again). It is CLOSED, its track
   stopped, as soon as the computer is locked, the screen saver runs or the game's window is minimised or on another workspace, and it
   is over (the game must ask again) when the choice is taken back in Settings, the account changes, the game closes, or the frame loads
   another page. Each piece of sound is checked again before it is handed over. While it is open the window's title has 🎙️ and the
   taskbar shows it as for a call (call59.js). Nothing heard is kept or sent anywhere by the desktop. ===== */
window.__gamemic165=1;
const GMIC={S:new Map(),asking:false,away:false,iv:0,seen:new WeakMap(),IDLE:60000};   /* S: frame -> its session */
const gameMicKey=pkg=>'pkg:'+pkg;
/* the name Settings and the question show for a permission's holder */
function permHolder(app){if(!String(app).startsWith('pkg:'))return app;const n=app.slice(4),a=APPS[app],g=typeof LIB_GAMES!='undefined'&&LIB_GAMES.find(x=>x.pkg==n);return a&&a.name||g&&g.name||n}
const gameMicMay=f=>!!(f&&f.dataset.mic=='1'&&f.dataset.dev!='1'&&USER&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&typeof AudioWorkletNode!='undefined');
/* the game is on the screen, and somebody is at it */
const gameMicSeen=f=>!GMIC.away&&!document.hidden&&!gameLocked()&&!(typeof SAVER!='undefined'&&SAVER)&&gameShown(f);
/* still allowed: a choice that was kept must still say so; one given for this time only ends if Settings says no */
const gameMicStill=s=>{const c=ld(PERMK(),{})[s.key+'|microphone'];return uid()===s.uid&&(s.kept?c==='allow':c!=='deny')};
const gameMicSay=(s,o,t)=>{try{s.port.postMessage(o,t||[])}catch(e){}};
function gameMicMark(s,on){const el=s.f.closest('.win'),W=el&&wins.find(o=>o.el===el),t=W&&el.querySelector('.t');
 if(W&&t){const n=t.textContent.replace(/ 🎙️$/u,'');if(n+(on?' 🎙️':'')!=t.textContent)W.setTitle(n+(on?' 🎙️':''))}
 if(typeof call59Poll=='function'&&!(typeof SVC!='undefined'&&SVC.on))setTimeout(call59Poll,400)}
/* the microphone itself closed: at once, whatever else goes wrong */
function gameMicShut(s,why){s.n++;s.talk=false;if(s.pend){s.pend();s.pend=null}   /* (one still being opened: its track stops now, not once the rest is ready) */
 const st=s.st,ac=s.ac,was=!!st;s.st=s.ac=s.keep=null;
 if(st)st.getTracks().forEach(t=>{t.onended=null;try{t.stop()}catch(e){}});
 if(ac)try{ac.close().catch(()=>{})}catch(e){}
 if(was){gameMicSay(s,{open:false,why});gameMicMark(s,false)}}
function gameMicEnd(f,why){const s=GMIC.S.get(f);if(!s)return;GMIC.S.delete(f);s.over=true;gameMicShut(s,why);gameMicSay(s,{end:why});try{s.port.close()}catch(e){}
 if(!GMIC.S.size){clearInterval(GMIC.iv);GMIC.iv=0}}
const gameMicErr=e=>{const n=e&&e.name;return n=='NotFoundError'||n=='OverconstrainedError'?'no microphone':n=='NotAllowedError'||n=='SecurityError'?'not allowed':n=='NotReadableError'||n=='AbortError'?'in use':'not opened'};
/* '' once it is open, else why not */
async function gameMicOpen(s){if(s.st)return '';if(s.opening)return s.opening;
 return s.opening=(async()=>{const n=++s.n,mine=()=>!s.over&&s.n===n&&gameMicSeen(s.f)&&gameMicStill(s);let st=null,ac=null;
  const drop=()=>{if(st)st.getTracks().forEach(t=>t.stop());if(ac)try{ac.close().catch(()=>{})}catch(e){}};
  try{
   st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,sampleRate:48000}});
   if(!mine()){drop();return 'away'}
   s.pend=drop;ac=new AudioContext({sampleRate:48000});await ac.audioWorklet.addModule((RD?'/':'')+'lib/gamemic-worklet.js');
   if(ac.state!='running')await Promise.race([ac.resume(),new Promise(r=>setTimeout(r,2000))]);
   if(!mine()){drop();return 'away'}
   if(ac.sampleRate!=48000)throw new Error('rate');
   const node=new AudioWorkletNode(ac,'game-mic',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
   node.port.onmessage=e=>{if(s.over||s.n!==n||!s.talk)return;if(!gameMicSeen(s.f))return gameMicShut(s,'away');gameMicSay(s,e.data,[e.data.buffer])};
   const src=ac.createMediaStreamSource(st);src.connect(node);node.connect(ac.destination);s.keep=[src,node];   /* (it gives silence: only so that every engine runs it; kept, or an engine may collect them) */
   const tr=st.getAudioTracks()[0];if(!tr||tr.readyState!='live')throw Object.assign(new Error(),{name:'NotFoundError'});
   tr.onended=()=>{if(s.n===n)gameMicShut(s,'gone')};
   if(!mine()){drop();return 'away'}
   s.pend=null;s.st=st;s.ac=ac;s.at=Date.now();gameMicMark(s,true);gameMicSay(s,{open:true});return ''
  }catch(e){drop();return s.n===n?gameMicErr(e):'away'}finally{if(s.pend===drop)s.pend=null}
 })().finally(()=>{s.opening=null})}
function gameMicHear(s,m){if(s.over||!m||typeof m.talk!='boolean')return;s.at=Date.now();
 if(!m.talk){s.talk=false;return}
 if(!gameMicStill(s))return gameMicEnd(s.f,'refused');
 if(!gameMicSeen(s.f))return gameMicSay(s,{open:false,why:'away'});
 s.talk=true;s.want=(s.want|0)+1;const w=s.want;
 if(!s.st)gameMicOpen(s).then(why=>{if(why&&!s.over&&s.want===w){s.talk=false;gameMicSay(s,{open:false,why})}})}
/* four times a second while a game has it (and at once on the lock, the saver, a hidden page or Settings' choice) */
function gameMicTick(){for(const[f,s]of[...GMIC.S]){
 if(!f.isConnected)gameMicEnd(f,'off');else if(!USER||!gameMicStill(s))gameMicEnd(f,'refused');
 else if((s.st||s.pend)&&!gameMicSeen(f))gameMicShut(s,'away');
 else if(s.st&&!s.talk&&Date.now()-s.at>GMIC.IDLE)gameMicShut(s,'idle')}}
/* (the native shell's word, rudolf-native.c mic_away: the computer locked, its screen saver on, or this window minimised or on another
   workspace, none of which its page sees there) */
window.gameMicAway=on=>{GMIC.away=!!on;if(on)for(const s of GMIC.S.values())gameMicShut(s,'away')};
/* a frame's page counted: a session, and an answer still being waited for, belong to the page that asked */
function gameMicWatch(f){if(!GMIC.seen.has(f)){GMIC.seen.set(f,0);f.addEventListener('load',()=>{GMIC.seen.set(f,GMIC.seen.get(f)+1);gameMicEnd(f,'off')})}return GMIC.seen.get(f)}
/* replyPort(o, ports): the answer to the page that asked, with the port */
async function gameMicOp(m,at,replyPort){const f=at.f,no=error=>replyPort({ok:false,error});
 if(m.on!==true){gameMicEnd(f,'off');return replyPort({ok:true})}
 if(!gameMicMay(f))return no('not here');
 const act=navigator.userActivation;if(act&&!act.isActive)return no('no click');
 if(!gameMicSeen(f))return no('not shown');
 if(GMIC.asking)return no('busy');
 gameMicEnd(f,'off');
 const page=gameMicWatch(f),key=gameMicKey(at.pkg),who=uid(),same=()=>f.isConnected&&GMIC.seen.get(f)===page&&USER&&uid()===who;
 GMIC.asking=true;let s=null;
 try{
  if(!ld(PERMK(),{})[key+'|microphone']){   /* (the question must be seen, and answered with the mouse free) */
   if(GAME_LOCK&&GAME_LOCK.f===f)gameUnlock();if(document.fullscreenElement)try{await document.exitFullscreen()}catch(e){}}
  if(!await permAsk('microphone',permHolder(key),key))return no('refused');
  if(!same()||!gameMicSeen(f))return no('not shown');
  const c=new MessageChannel();s={f,key,uid:who,kept:ld(PERMK(),{})[key+'|microphone']==='allow',port:c.port1,st:null,ac:null,talk:false,over:false,n:0,at:Date.now(),opening:null};
  GMIC.S.set(f,s);if(!GMIC.iv)GMIC.iv=setInterval(gameMicTick,250);
  const why=await gameMicOpen(s);if(!why&&!s.over&&same()){s.port.onmessage=e=>gameMicHear(s,e.data);return replyPort({ok:true,rate:48000},[c.port2])}
  gameMicEnd(f,'off');return no(why||'not shown')
 }finally{GMIC.asking=false}}
{const _l=lockScreen;lockScreen=function(){for(const s of GMIC.S.values())gameMicShut(s,'away');return _l.apply(this,arguments)}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)gameMicTick()});
addEventListener('storage',e=>{if(GMIC.S.size&&(e.key===null||String(e.key).startsWith('bd95perm:')))gameMicTick()});
