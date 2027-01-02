/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 5; plan-1.6.4.md Part 28, item 4d): rumble in Emu. A game that asks for it makes the
   controller of the player it asks for rumble, through the browser's own Gamepad API (pad.vibrationActuator, "dual-rumble": the strong motor and
   the weak one). The core's side is lr_api.c's lr_rumble(port): what the game wants of each motor now, kept until it wants
   something else. A core built before it has no lr_rumble, and plays as it did.
   Which engines: Chromium gives a controller an actuator when its driver can rumble. WebKitGTK (Lite, Native) gives none that works
   (2.52 never asks libmanette for it), so there nothing rumbles and the Controls window says so.
   A rumble never outlives its reason: it is asked for 0.4 s at a time and asked again while the game still wants it, so whatever goes wrong
   it ends by itself; and it is stopped at once when the game is paused or closed, its window is out of sight, the screen is locked
   or the screen saver runs, its controller goes or is given to another player, or the switch is turned off (rumSeen, rumTick).
   The switch: Emu's Controls window, for each account (bd95emurumble:ACCOUNT), on unless turned off; shown for the consoles whose games can
   ask (emu26.js, rum). "Try rumble" beside each controller that can. */
const RUM={LEN:400,AGAIN:200,GAP:50,ON:new Set(),iv:0};   /* ms: a piece, when it is asked again, the least time between two strengths; ON: what rumbles now */
const rumKey=()=>'bd95emurumble:'+uid(),rumOn=()=>ld(rumKey(),true)!==false,rumCore=x=>typeof x.lr_rumble=='function';
/* the controller's actuator, or null where it cannot rumble. e: one of padList()'s */
function rumAct(e){const a=e&&e.pad&&e.pad.vibrationActuator;if(!a||typeof a.playEffect!='function')return null;
 const f=a.effects;if(f&&f.length!=null)return[...f].includes('dual-rumble')?a:null;return!a.type||a.type=='dual-rumble'?a:null}
const rumPadK=e=>e.index+'|'+e.id;
const rumSeen=()=>!document.hidden&&!(typeof LOCKED!='undefined'&&LOCKED)&&!(typeof SAVER!='undefined'&&SAVER);
const rumQuiet=p=>{if(p&&p.catch)p.catch(()=>{})};   /* (an engine that refuses, or a controller just gone: nothing to do about it) */
function rumStart(r,strong,weak,ms){RUM.ON.add(r);r.end=performance.now()+ms;
 try{rumQuiet(r.a.playEffect('dual-rumble',{startDelay:0,duration:ms,strongMagnitude:strong,weakMagnitude:weak}))}catch(e){}
 if(!RUM.iv)RUM.iv=setInterval(rumTick,100)}
function rumStop(r){if(!r||!RUM.ON.delete(r))return;
 try{rumQuiet(typeof r.a.reset=='function'?r.a.reset():r.a.playEffect('dual-rumble',{startDelay:0,duration:1,strongMagnitude:0,weakMagnitude:0}))}catch(e){}}
/* (the game's own loop does not run while the page is hidden, and a locked screen does not stop it: looked at here) */
function rumTick(){const now=performance.now(),seen=rumSeen();for(const r of[...RUM.ON])if(!seen)rumStop(r);else if(now>r.end)RUM.ON.delete(r);
 if(!RUM.ON.size){clearInterval(RUM.iv);RUM.iv=0}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)rumTick()});
/* the lock screen and the screen saver stop it in the same moment, not at the next look a tenth of a second later (longer on a busy computer) */
{const l=lockScreen,s=saverStart;lockScreen=function(){const r=l.apply(this,arguments);rumTick();return r};saverStart=function(){const r=s.apply(this,arguments);rumTick();return r}}
addEventListener('pagehide',()=>{for(const r of[...RUM.ON])rumStop(r)});
/* one running game: frame() after each of its frames, play() once the page has drawn, with who plays as whom (emuAssign's answer) */
function rumGame(){const P=[];let S=[],W=[];   /* P: what rumbles for each player; S, W: the strongest asked in the frames since play() (several can run between two pictures: a short knock is not lost) */
 const drop=i=>{rumStop(P[i]);P[i]=null};
 return{frame(x,n){if(!rumCore(x))return;for(let i=0;i<n;i++){const v=x.lr_rumble(i)>>>0;S[i]=Math.max(S[i]||0,v>>>16);W[i]=Math.max(W[i]||0,v&65535)}},
  play(as,cv){const now=performance.now(),go=S.length&&rumOn()&&rumSeen()&&!!cv.offsetParent&&cv.clientWidth>1;
   for(let i=0;i<Math.max(P.length,S.length);i++){const e=as[i],s=S[i]||0,w=W[i]||0,on=s||w,a=go&&on?rumAct(e):null;
    if(!a){if(!(go&&e&&!on&&P[i]&&P[i].k==rumPadK(e)&&now-P[i].n<RUM.GAP))drop(i);continue}   /* (a game that turns a motor on and off every frame, for half its strength: one rumble, not thirty a second) */
    const k=rumPadK(e),v=s+'/'+w;if(P[i]&&P[i].k!=k)drop(i);const r=P[i]||(P[i]={k,t:-1e9,v:''});r.a=a;r.n=now;
    if(now-r.t>=(r.v==v&&RUM.ON.has(r)?RUM.AGAIN:RUM.GAP)){r.t=now;r.v=v;rumStart(r,s/65535,w/65535,RUM.LEN)}}
   S=[];W=[]},
  stop(){S=[];W=[];for(let i=0;i<P.length;i++)drop(i)}}}
/* ---------- the Controls window ---------- */
const RUM_ROWS=`Rumble|Vibración|Vibração|Vibration|Vibration|Вибрация|振动|振動|진동
The controller rumbles when a game asks for it.|El mando vibra cuando un juego lo pide.|O controle vibra quando um jogo pede.|La manette vibre quand un jeu le demande.|Der Controller vibriert, wenn ein Spiel es verlangt.|Контроллер вибрирует, когда этого требует игра.|游戏要求时，手柄会振动。|ゲームが求めたときにコントローラーが振動します。|게임이 요청하면 컨트롤러가 진동합니다.
Try rumble|Probar la vibración|Testar a vibração|Tester la vibration|Vibration testen|Проверить вибрацию|测试振动|振動を試す|진동 테스트
No connected controller can rumble here.|Aquí ningún mando conectado puede vibrar.|Nenhum controle conectado pode vibrar aqui.|Aucune manette connectée ne peut vibrer ici.|Hier kann kein verbundener Controller vibrieren.|Ни один подключённый контроллер не может здесь вибрировать.|此处没有可振动的已连接手柄。|ここで振動できるコントローラーは接続されていません。|여기서 진동할 수 있는 연결된 컨트롤러가 없습니다.
Games rumble once “Emu” is updated in the App Store.|Los juegos vibrarán cuando actualices «Emu» en App Store.|Os jogos vibrarão quando o “Emu” for atualizado na App Store.|Les jeux feront vibrer la manette une fois « Emu » mis à jour dans l’App Store.|Spiele vibrieren, sobald „Emu“ im App Store aktualisiert ist.|Игры будут использовать вибрацию после обновления «Emu» в App Store.|在 App Store 中更新“Emu”后，游戏即可振动。|App Store で「Emu」を更新すると、ゲームで振動するようになります。|App Store에서 “Emu”를 업데이트하면 게임에서 진동이 작동합니다.`;
RUM_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
/* old: the running game's core was built before rumble */
function rumHtml(old){const can=padList().filter(rumAct);
 return ttUi`<div class='ecrum'><label class='chk'><input type='checkbox' class='ecrumon'${rumOn()?' checked':''}> <span>Rumble</span></label>
  <p class='msg'>The controller rumbles when a game asks for it.</p>${old?ttUi`<p class='msg'>Games rumble once “Emu” is updated in the App Store.</p>`:''}
  ${can.length?can.map(e=>ttUi`<div class='r2'><label>${e.name}</label><button data-rum='${rumPadK(e)}'>Try rumble</button></div>`):ttUi`<p class='msg'>No connected controller can rumble here.</p>`}</div>`}
function rumWire(B){const o=B.querySelector('.ecrumon');if(!o)return;o.onchange=()=>svj(rumKey(),o.checked);
 B.querySelectorAll('[data-rum]').forEach(b=>b.onclick=()=>{const e=padList().find(e=>rumPadK(e)==b.dataset.rum),a=rumAct(e);if(a&&rumSeen())rumStart({a},1,1,600)})}
