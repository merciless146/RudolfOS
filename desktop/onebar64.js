/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 10, items 2 to 4): one title bar, Rudolf's, with a ⋮ for apps that draw a bar of
   their own. The owner, 2026-12-05: "Add a button with the same three-vertical-dot format on applications that need it which allow you
   to either see the applications properties or toggle the application's own proprietary taskbar. Whenever this option is toggled on or
   off its session state persists ... Rudolf's own taskbar still always appears, though."
   - Which windows: a window from outside the page that draws a bar of its own (it asks for no decorations: _MOTIF_WM_HINTS, as
     Chromium's and Electron's own frames, GTK's header bars, a Windows program's own title bar through Wine, do; rudolf-display says
     so in apps/windows' "ownbar", rudolf-native reads the same hint). Rudolf's own apps and windows draw none: no ⋮.
   - Its ⋮, on Rudolf's title bar left of ─ □ ✕ (the bar's own buttons' look: .tb button), opens: Properties… (the app's, as the Start
     menu's Properties shows it: appprops56.js; a window of no app Rudolf OS knows gets the window's own), and "Use the app's own bar".
   - The switch: off (the default, as the owner asked for Oracle), the app's own bar hidden where Rudolf OS can hide it; on, the app
     draws it under Rudolf's. Kept per account and per app (the window's class, WM_CLASS, lower case, as the native desktop names it)
     in bd95titlebar:ACCOUNT, the account's settings beside bd95set:ACCOUNT (rudolfd's copy, lsync: not the browser's storage alone),
     {"CLASS":"own"|"rudolf"}; read again each time a window opens, so it holds after the window is closed and after a restart.
     Where Rudolf OS can hide an app's bar today: the native desktop's cut (/usr/share/rudolf/titlebars' "cut" lines: an app whose
     bar holds only its title and the three buttons, measured on the app first; none listed yet). Everywhere else the bar holds
     the app's own buttons and menus (GTK 3 keeps its header bar even with GTK_CSD=0: measured with gtk3-widget-factory 3.24.41;
     Electron's frame: false is the app's own code), so the switch is shown on and greyed, saying why.
   - Rudolf's bar is never hidden: no choice here or anywhere removes the window's title, ─ □ ✕ or the ⋮ (item 4).
   - Settings › Apps › Title bars lists each app's choice and can change it. ===== */
const OB_RE=/^[a-z0-9._-]{1,59}$/;
const obK=()=>'bd95titlebar:'+(typeof uid=='function'?uid():'');
/* the app's name for the choices: its class, lower case (rudolf-native's tb_key); '' when it has none fit for one */
function obKey(w){const k=String(w&&(w.class||w.instance)||'').toLowerCase();return OB_RE.test(k)?k:''}
function obAll(){if(typeof USER=='undefined'||!USER)return{};const o=ld(obK(),{});return o&&typeof o=='object'&&!Array.isArray(o)?o:{}}
/* the switch: true when the app's own bar is chosen (stored "own"); the default and "rudolf" are off */
function obOwn(k){return !!k&&obAll()[k]==='own'}
/* whether Rudolf OS can hide this app's own bar here (and why not): the page's frames have no cut of their own yet (the list's cut
   is the native desktop's; it has no entry today), so every app with a bar of its own keeps it here */
function obCan(w){return{can:false,why:'Its buttons and menus are in it: it cannot be hidden'}}
function obSet(k,own){if(!k||typeof USER=='undefined'||!USER)return;const o=obAll();o[k]=own?'own':'rudolf';svj(obK(),o)}
function obForget(k){const o=obAll();if(!(k in o))return;delete o[k];svj(obK(),o)}
/* the app of a window, as the taskbar knows it (linux26.js lxAppFor): its Start menu key, or '' */
function obAppKey(w){try{const a=typeof lxAppFor=='function'?lxAppFor(w):null;if(a&&APPS['lx:'+a.desktop])return 'lx:'+a.desktop}catch(e){}return ''}
function obKind(w){const c=String(w&&w.class||'').toLowerCase();if(/\.exe$/.test(c)||/^wine/.test(c))return 'Windows program (Wine)';if(c=='rudolforacle'||c=='rudolftor')return 'Oracle';return 'Linux app'}
/* an element made with its class and words (no HTML from text: Trusted Types' rule, Part 1) */
function obEl(t,cls,txt,to){const e=document.createElement(t);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;if(to)to.appendChild(e);return e}
/* Properties…: the app's, else the window's own (its title, its kind, its class) */
function obProps(w){const k=obAppKey(w);if(k&&typeof appProps=='function')return appProps(k);
 const t=w&&(w.title||w.class)||'Window',W=win(t+' Properties','ℹ️',420,300);W.app=null;W.body.classList.add('apw');
 const pane=obEl('div','appane',null,W.body),tb=obEl('table','ptab aptab',null,pane),pm=obEl('p','msg obpm',null,pane),ok=obEl('button','ok','Close',obEl('div','apfoot',null,W.body)),row=(l,v)=>{if(!v)return;const r=tb.insertRow();r.insertCell().textContent=l;r.insertCell().textContent=v};
 row('Name',w&&w.title||'');row('Kind',obKind(w));row('Window class',w&&w.class||'');if(w&&w.instance&&w.instance!=w.class)row('Instance',w.instance);row('Title bar',obOwn(obKey(w))?'The app\'s own, under Rudolf\'s':'Rudolf\'s');
 pm.textContent='Rudolf OS did not install this app, so it knows only its window. Apps installed from the App Store, Flathub or Debian show their full properties here.';
 ok.onclick=()=>W.close();return W}
/* the ⋮'s menu (x, y: where it opens) */
function obMenu(w,x,y){const k=obKey(w),c=obCan(w),own=c.can?obOwn(k):true;
 cmenu(x,y,[['Properties…',()=>obProps(w),true],'-',['Use the app\'s own bar',()=>{obSet(k,!own);obApply()},c.can&&!!k,{check:own}],c.can?null:[c.why,null,false]],{title:w&&(w.title||w.class)||''})}
/* a frame's ⋮ (xframe62.js's frames: Chromium's and Lite's), made or taken away as its window says */
function obFrame(F,w){const tb=F.W.el.querySelector('.tb'),b=tb&&tb.querySelector('.tbdots'),want=!!(w&&w.ownbar)&&obKind(w)!='Oracle';   /* (1.6.4: not Oracle's own windows, encrypted or Tor: no bar of theirs is there to choose; as rudolf-native's has_dots) */
 if(!tb||want==!!b)return;if(!want){b.remove();return}
 const m=document.createElement('button');m.className='tbdots';m.appendChild(document.createElement('i')).className='tbdd';m.title='Properties and this app\'s own bar';m.setAttribute('aria-label','App menu');m.setAttribute('aria-haspopup','menu');
 m.onclick=e=>{e.stopPropagation();const cur=(typeof LX=='object'&&LX.wins||[]).find(x=>x.win==F.id)||w,r=m.getBoundingClientRect();F.W.focus();obMenu(cur,r.left,r.bottom)};
 tb.insertBefore(m,tb.querySelector('.mn'))}
/* (the switch changed: every frame's window is read again; the native desktop reads it itself) */
function obApply(){try{if(typeof lxWinPoll=='function')lxWinPoll()}catch(e){}}
(function(){if(typeof xfSync!='function')return;
 xfSync=__after(xfSync,function(){if(typeof XF!='object')return;for(const F of XF.map.values()){const w=(LX.wins||[]).find(x=>x.win==F.id);try{obFrame(F,w)}catch(e){console.warn('onebar',e)}}},'onebar64.js')})();
/* (the native desktop's ⋮ › Properties…: #app=do-appprops&cls=CLASS&inst=INSTANCE&t=TITLE, a page that becomes that window) */
if(typeof ONEAPP!='undefined'&&ONEAPP&&typeof A=='object')A.appprops=()=>{const q=ONEAPP.q,w={class:q.get('cls')||'',instance:q.get('inst')||'',title:q.get('t')||''};
 const go=()=>obProps(w);if(typeof oaAppsReady=='function')oaAppsReady().then(go,go);else go()};
/* ---- Settings › Apps › Title bars: each app's choice, changed here as from its ⋮ */
function obSection(c){const o=obAll(),ks=Object.keys(o).filter(k=>OB_RE.test(k)).sort();if(!ks.length)return;
 const box=obEl('div','obset');obEl('h4','sh4','Title bars',box);
 obEl('p','msg','Every window keeps Rudolf’s title bar. An app that draws a bar of its own has ⋮ on Rudolf’s: there you choose whether its own bar shows under Rudolf’s. Your choices:',box);
 const l=obEl('div','obl',null,box);
 ks.forEach(k=>{const r=obEl('div','r2',null,l);obEl('label',null,k,r);const d=obEl('div',null,null,r),lb=obEl('label','ck',null,d),i=obEl('input',null,null,lb);i.type='checkbox';lb.appendChild(document.createTextNode(' Use the app’s own bar'));
  d.appendChild(document.createTextNode(' '));const f=obEl('button','obf','Forget',d);
  i.checked=o[k]==='own';i.onchange=()=>{obSet(k,i.checked);obApply()};
  f.onclick=()=>{obForget(k);obApply();box.remove();obSection(c)}});
 c.appendChild(box)}
{appsPanel=__after(appsPanel,function(c){try{obSection(c)}catch(e){console.warn('onebar',e)}},'onebar64.js');}
/* (the ⋮ drawn as three dots, as rudolf-native draws them (frame_surface): the same pixels on every engine, whatever fonts it has,
   and the bar's own height kept) */
{const st=document.createElement('style');st.textContent=`.win>.tb>.tbdots>.tbdd{display:inline-block;width:3px;height:12px;vertical-align:top;font-style:normal;background:radial-gradient(circle at 1.5px 2px,currentColor 1.1px,transparent 1.6px),radial-gradient(circle at 1.5px 6.5px,currentColor 1.1px,transparent 1.6px),radial-gradient(circle at 1.5px 11px,currentColor 1.1px,transparent 1.6px)}`;document.head.appendChild(st)}
