/* ===== 1.6.4 (docs/plan-1.6.4.md Part 22; the owner, 2026-12-17): Personalize, an app of its own for the desktop's look and the account's comfort =====
   What was in Settings and is here now, with the same rows, the same keys and the same storage (only the window that shows them is another):
   the background, the lock screen's look, text and icons, the taskbar, title bars, colours and theme, night light, the screen saver's look
   (Display Properties); the desktop's sounds (Volume Controls); the pointer (Accessibility) and the mouse and touchpad (its page).
   Each page is one function here (psBg...), and the modules add their rows to the page they belong to, as they do to Settings' pages:
   psX=__after(psX,...). The window is settings25.js's setWin, as Settings'. Where a section was, Settings has a link: psLinks.
   (psBg, psText, psTb, psSnd, psCursor and the pages' keys, PSKEYS, are in base_v24.html, where those rows were.) */
let PSW=null;
const PS_SEC=()=>({bg:['🖼️','Background',psBg],lock:['🔒','Lock screen',psLock],face:['👤','Account picture',psFace],text:['🔤','Text and icons',psText],tb:['🧰','Taskbar',psTb],title:['🪟','Title bars',psTitle],colors:['🎨','Colours and theme',psCol],
 night:['🌙','Night light',psNight],ssv:['🌠','Screen saver',psSaver],snd:['🔊','Sounds',psSnd],ptr:['🖱️','Pointer and touch',psPtr]});
function personalize(sec){if(PSW&&wins.includes(PSW)){PSW.focus();PSW.show(sec||PSW.sec);return}
 setWin({app:'personalize',name:'Personalize',icon:'🖌️',SEC:PS_SEC(),first:'bg',sec,set:W=>{PSW=W}})}
/* the pages whose rows come all from the modules */
const psPage=(c,t)=>{c.innerHTML=ttUi`<h3>${t}</h3>`;c.oninput=()=>applySet()};
function psLock(c,W){psPage(c,'Lock and sign-in screen')}   /* (for everyone on the computer, kept at once: lock58.js) */
function psSaver(c,W){psPage(c,'Screen saver')}   /* (the same: saver31.js) */
function psTitle(c,W){psPage(c,'Title bars');secFooter(c,W,'title',()=>W.show('title',1))}
function psCol(c,W){psPage(c,'Colours and theme');secFooter(c,W,'colors',()=>W.show('colors',1))}
function psNight(c,W){psPage(c,'Night light');secFooter(c,W,'night',()=>W.show('night',1))}
/* the mouse and touchpad's rows are kept at once, the pointer's with Apply, each as before; Reset to defaults does both */
function psPtr(c,W){c.innerHTML=ttUi`<h3>Pointer and touch</h3><div class='psmouse'></div>`;const m=c.querySelector('.psmouse');mousePanel(m,W);psCursor(c);
 secFooter(c,W,'ptr',()=>W.show('ptr',1),{reset:note=>{m.querySelector('.ptdef').click();secReset('ptr');mouseApply();W.show('ptr',1);note('Defaults restored.')}})}
/* ---------- Settings' links to what moved: one row each, "<section> is in Personalize ›" ---------- */
const PS_ARE=['text','title','colors'];
function psLinks(c,keys,names){const SEC=PS_SEC(),d=document.createElement('div');d.className='pslinks';
 keys.forEach(k=>{const b=document.createElement('button');b.type='button';b.className='pslink';b.dataset.ps=k;
  const t=names&&names[k]||SEC[k][1]+(PS_ARE.includes(k)?' are in Personalize':' is in Personalize');
  b.innerHTML=ttUi`<span class='psli' aria-hidden='true'>${SEC[k][0]}</span><span class='pslt'>${t}</span><span class='pslg' aria-hidden='true'>›</span>`;
  b.onclick=()=>personalize(k);d.appendChild(b)});
 const f=c.querySelector(':scope > .sfoot');if(f)f.before(d);else c.appendChild(d);return d}
const PS_OF={disp:['bg','lock','text','tb','title','colors','night','ssv'],vol:['snd'],mouse:['ptr'],acc:['ptr'],usr:['face']};
/* (setWin calls this once a page of Settings is made: the links are the last thing on it, above Apply) */
function psLinksIn(k,c){if(!PS_OF[k]||c.querySelector('.pslinks'))return;
 psLinks(c,PS_OF[k],k=='disp'?{lock:'The lock and sign-in screen’s look is in Personalize',ssv:'The screen saver’s look is in Personalize'}:k=='usr'?{face:'Your account picture is in Personalize'}:k=='vol'?{snd:'The desktop’s sounds are in Personalize'}:k=='acc'?{ptr:'The pointer’s size, colour, style and helpers are in Personalize'}:{ptr:'The mouse, the touchpad and the pointer are in Personalize'})}
/* Settings › Mouse and touchpad: all of it moved */
function mouseMoved(c,W){c.innerHTML=ttUi`<h3>Mouse and touchpad</h3>`}
{const st=document.createElement('style');st.textContent=`.pslinks{margin:18px 0 6px;max-width:560px;border:1px solid var(--bd,#cbd5e1);border-radius:8px;overflow:hidden}
.sc .pslinks button.pslink{display:flex;align-items:center;gap:10px;width:100%;margin:0;padding:9px 12px;border:0;border-radius:0;background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer}
.sc .pslinks button.pslink+button.pslink{border-top:1px solid var(--bd,#cbd5e1)}
.sc .pslinks button.pslink:hover{background:var(--selhov)}.sc .pslinks button.pslink:focus-visible{outline-offset:-2px}
.pslinks .psli{flex:0 0 22px;text-align:center}.pslinks .pslt{flex:1;min-width:0}.pslinks .pslg{opacity:.6;font-size:16px}`;document.head.appendChild(st)}
