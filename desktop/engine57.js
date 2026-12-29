/* 1.5.7 (plan Part 4): System Settings › Desktop engine. Standard (Chromium, as before) or Lite (WebKit, a lighter web
   engine: WebKitGTK, in the system layer as rudolf-webkit): the desktop and its apps in WebKit, websites in Chromium's
   own window. On the Vivobook (2026-11-10, headless) WebKit held the desktop page in about a third of Chromium's
   memory. The choice applies when the computer next starts (rudolf-init takes it then). A test: if WebKit does not
   start, Chromium takes over for that start. */
/* 1.5.7: the page knows it runs in the Lite desktop (styles for WebKit's differences: styles25.css, html.webkit) */
/* 1.5.9 (plan 12.3b step 7): the Native engine's app windows are WebKit too: without the class their drop-downs were
   WebKitGTK's own, blank boxes in the theme's colours (Display Properties' Appearance, the Northern lights colour) */
if(typeof RD!='undefined'&&RD&&(RD.engine=='webkit'||RD.engine=='native'&&!!(window.webkit&&window.webkit.messageHandlers)))document.documentElement.classList.add('webkit');
/* the choice kept (1.6.5: Settings' and the setup's, oobe65.js): the administrator's prompt, then rudolfd; false: not allowed there */
async function engineSet57(v){if(!await elevate('Change the desktop engine'))return false;await rdPost('desktop/engine?engine='+v);return true}
async function enginePanel57(c){if(!RD)return;const d=document.createElement('div');d.className='eng57';c.appendChild(d);
 const draw=async()=>{let e;try{e=await rd('desktop/engine')}catch(x){d.replaceChildren();return}const adm=isAdmin(),nm=v=>v=='webkit'?'Lite (WebKit)':v=='native'?'Native':'Chromium';   /* (1.6.2: Standard is called Chromium; the saved value stays 'chromium') */
  d.innerHTML=ttUi`<h4 class='sh4'>Desktop engine</h4><div class='r2'><label for='eng57'>Desktop engine</label><div><select id='eng57'><option value='native'>Native</option><option value='chromium'>Chromium</option><option value='webkit'>Lite (WebKit, test)</option></select>
<div class='msg engnow'></div></div></div><div class='msg'>Native draws the desktop itself, without a web engine (the taskbar, the start menu, the windows' frames, the desktop and the sign-in screen), and opens each app in a window of its own: it looks and works as Chromium, uses less memory and starts faster. A new installation starts with it. If it does not start, Chromium is used.</div><div class='msg'>Chromium runs the desktop page in Rudolf's Chromium, as Rudolf OS always has (before 1.6.2 it was called Standard).</div><div class='msg'>Lite runs the desktop and its apps in WebKit, a lighter web engine: it takes much less memory, which leaves more for apps and games. Websites then open in Chromium's own window. It is a test in 1.5.7: some things may look or work differently (videos in H.264 or AAC play only with Chromium for now). The engine changes when the computer restarts. If the desktop shows nothing or keeps restarting, hold <kbd>Ctrl+Alt+Backspace</kbd> for a second: it starts again with Chromium.</div>`;
  const q=s=>d.querySelector(s),sel=q('#eng57');sel.value=e.choice;sel.disabled=!adm||!e.persistent;
  if(!e.available){const o=sel.querySelector('option[value=webkit]');o.disabled=true;o.textContent+=' — update Rudolf OS first'}
  /* 1.5.9 (plan Part 12): the native desktop engine, a prototype (rudolf-native) */
  if(!e.nativeAvailable){const o=sel.querySelector('option[value=native]');o.disabled=true;o.textContent+=' — update Rudolf OS first'}
  q('.engnow').textContent='In use now: '+nm(e.now)+(e.failed?' ('+(e.choice=='native'?'Native':'Lite')+' did not start this time, so Chromium was used)':'')+'.'
   +(e.choice!=e.now?' '+nm(e.choice)+' is used after the computer restarts.':'')+(!adm?' Only administrators can change it.':!e.persistent?' Kept only on an installed Rudolf OS.':'');
  /* 1.5.7: Lite given up for good by the session (its trial): when, and why */
  if(e.gaveUp){const m=String(e.gaveUp).match(/^(\S+)\s+(.*)$/),when=m&&!isNaN(Date.parse(m[1]))?new Date(m[1]).toLocaleString():'';const nat=/ \(Native\)$/.test(e.gaveUp),why=(m?m[2]:String(e.gaveUp)).replace(/ \(Native\)$/,'');q('.engnow').textContent+=` ${nat?'Native':'Lite'} was turned off${when?' on '+when:''} because ${why}. Choose it again to try once more.`}
  sel.onchange=async()=>{try{if(!await engineSet57(sel.value))return draw();notify('Desktop engine',nm(sel.value)+' is used after the computer restarts.',{quiet:true})}
   catch(x){notify('Desktop engine',x.message,{kind:'error'})}draw()}};
 draw()}
/* 1.6.0 (plan Part 12, "Becoming the default"): a computer updated on Standard is offered the native desktop once, after an
   administrator signs in (a new installation starts with it); the offer opens Settings at the desktop engine */
async function engineOffer60(){if(!RD||!USER||!isAdmin())return;let e;try{e=await rd('desktop/engine')}catch(x){return}if(!e||!e.offer)return;
 try{await rdPost('desktop/engine?offered=1')}catch(x){return}
 notify("Rudolf OS's new desktop","Rudolf OS's new desktop uses less memory and starts faster. Choose Native in Settings › System health › Desktop engine to try it; you can go back to Chromium there.",{action:()=>settings('sys')})}
(function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();setTimeout(()=>{engineOffer60().catch(()=>{})},5000)}})();
{sysPanelS=__after(sysPanelS,function(c,W){try{enginePanel57(c)}catch(e){console.warn(e)}},"engine57.js");}
/* 1.5.8: Settings on the Lite desktop (WebKit): the pages scrolled sideways and on past their end (empty space under
   Apply / Revert), from the sticky footer's negative offsets; WebKit gets a plain sticky footer */
if(document.documentElement.classList.contains('webkit')){const st=document.createElement('style');st.textContent='html.webkit .sc{overflow-x:hidden}html.webkit .sfoot{bottom:0;margin:14px -18px 0}';document.head.appendChild(st)}
