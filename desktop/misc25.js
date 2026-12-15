/* resize a window, keeping it inside the free desktop area above the taskbar (small screens, display scaling) */
function winFit(W,w,h){const D=$('#desk'),B=$('#bar');if(!D){W.el.style.width=w+'px';W.el.style.height=h+'px';return}
 const av=B&&B.offsetTop>D.offsetTop+100?B.offsetTop-D.offsetTop:D.clientHeight,ww=Math.min(w,D.clientWidth-8),hh=Math.min(h,av-8);
 W.el.style.width=ww+'px';W.el.style.height=hh+'px';W.el.style.left=Math.max(0,Math.min(W.el.offsetLeft,D.clientWidth-ww-4))+'px';W.el.style.top=Math.max(0,Math.min(W.el.offsetTop,av-hh-4))+'px'}
/* ===== V25 misc: calculator Standard/Scientific modes, OS name beside Start, Command Prompt rename ===== */
const CALC_STD=['C','⌫','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','±','0','.','='];
function calcModes(W,cg){if(!W||!cg)return;cg.querySelectorAll('button').forEach(b=>{b.dataset.k=b.textContent});
 const bar=document.createElement('div');bar.className='cmode';bar.setAttribute('role','tablist');bar.innerHTML=ttUi`<button data-m='std' role='tab'>Standard</button><button data-m='sci' role='tab'>Scientific</button>`;
 W.body.insertBefore(bar,W.body.firstChild);
 const set=(m,resize)=>{const std=m=='std';W.body.classList.toggle('calc-std',std);bar.querySelectorAll('button').forEach(b=>{const on=b.dataset.m==m;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
  cg.querySelectorAll('button').forEach(b=>{const i=CALC_STD.indexOf(b.dataset.k);b.style.order=std&&i>=0?i:'';b.hidden=std&&i<0});
  try{svj('bd95calcmode',m)}catch(e){}
  if(resize&&!W.max)winFit(W,std?290:340,std?440:480)};
 bar.querySelectorAll('button').forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=()=>{set(b.dataset.m,1);W.el.focus({preventScroll:true})}});
 set(ld('bd95calcmode','sci')=='std'?'std':'sci',1)}
/* OS name and version in the Start button (1.5.6, moved from the 1.5.7 plan: before, a second button beside it opened
   Settings › About, two buttons side by side leading to the same place). One button, the logo and "Rudolf OS" with the
   whole version as the system has it (RVER: 1.5.6, 1.10.0, 2.0, …, never a fixed "1.5"), doing only what Start does:
   a click opens the Start menu, a right-click its menu. Settings › About is in Settings and the Start menu. */
function osverDraw(){const st=document.getElementById('start');if(!st)return;const o=document.getElementById('osver');if(o)o.remove();
 let v=st.querySelector('.stv');if(!v){v=document.createElement('span');v.className='stv';st.appendChild(v)}v.textContent=`Rudolf OS ${RVER}`;st.title='Start'}
osverDraw();
/* 1.5.6: the Command Prompt's desktop icon is the Terminal's now (the same icon): keep its place */
(function(){try{Object.keys(localStorage).filter(k=>/^bd95cells/.test(k)).forEach(k=>{const c=JSON.parse(localStorage.getItem(k)||'null');const o='Rudolf '+'Prompt',o2='Command '+'Prompt';[o,o2].forEach(x=>{if(c&&c[x]&&!c['Terminal']){c['Terminal']=c[x];delete c[x];localStorage.setItem(k,JSON.stringify(c))}})})}catch(e){}})();
/* the prompt used to be called “Rudolf Prompt”: keep its desktop position and pins */
(function(){try{Object.keys(localStorage).filter(k=>/^bd95cells/.test(k)).forEach(k=>{const c=JSON.parse(localStorage.getItem(k)||'null');const old='Rudolf '+'Prompt';if(c&&c[old]&&!c['Command Prompt']){c['Command Prompt']=c[old];delete c[old];localStorage.setItem(k,JSON.stringify(c))}})}catch(e){}})();
