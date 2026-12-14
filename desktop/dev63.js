/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 15; the owner, 2026-11-30 18:32 to 18:58 CST): Settings › Developer =====
   The page itself is settings25.js's developerPanel; each module adds its own section to it. Here:
   - Trusted package keys (from Packages' "Trust another signing key", pkg25.js pkgTrustKey);
   - the sections in the plan's order: your publisher key, Developer mode, trusted package keys, the development link, the
     developer tools (the Developer Console, Blitzen's), the desktop page;
   - "All users can *see* the developer tab and the options within it, but only administrators can actually use or change
     them" (the owner, 18:50 CST): for a standard account every button, switch and field is shown disabled, with one line
     saying so (the page is not the only guard: rudolfd checks the administrator itself for Developer mode, package keys and
     the development link, item 7);
   - Security keeps one line (this build, Developer mode) with a link here; User Settings, Apps and About say where their
     developer sections went (for 1.6.3). */
window.__dev63=1;
const DEV63_ORDER=['.dk59','.devm','.pk63','.dl40','.devtools56','.bdset','.devabout'];
function dev63Go(){try{settings('dev')}catch(e){}}
/* the trusted package keys */
if(typeof developerPanel=='function'){developerPanel=__after(developerPanel,function(c){if(!RD)return;const d=document.createElement('div');d.className='pk63';c.appendChild(d);
 d.innerHTML=ttUi`<h4 class='sh4'>Trusted package keys</h4><div class='msg pk63n'></div><div class='r2'><label>Trust another key</label><div><input class='pk63k' placeholder='44 characters of base64' aria-label='Public key' spellcheck='false' autocomplete='off' style='width:100%'><div class='msg'>Only add a key from someone you trust: packages it signs can run on this computer.</div><button class='pk63a'>Trust this key…</button></div></div>`;
 const n=d.querySelector('.pk63n');const say=async()=>{try{const s=typeof pkgStatus=='function'?await pkgStatus(true):null;if(!d.isConnected)return;n.textContent=s&&('keys' in s)?`Packages are installed only when a trusted key signs them: ${s.keys} ${s.keys==1?'key is':'keys are'} trusted on this computer.`:'This Rudolf OS has no package manager.'}catch(e){n.textContent=e.message}};say();
 d.querySelector('.pk63a').onclick=async()=>{const i=d.querySelector('.pk63k');if(typeof pkgTrustKey=='function'&&await pkgTrustKey(i.value.trim())){i.value='';say()}}},"dev63.js")}
/* the order, the administrator's line, and every control disabled for a standard account (also what a section draws later) */
function dev63Fix(c){const adm=typeof isAdmin=='function'&&isAdmin();
 c.style.display='flex';c.style.flexDirection='column';
 for(const ch of c.children){let o=0;DEV63_ORDER.forEach((s,i)=>{if(ch.matches(s)||ch.querySelector(':scope '+s))o=i+1});if(ch.classList.contains('sfoot'))o=99;if(ch.classList.contains('dev63adm'))o=0;ch.style.order=o}
 if(adm)return;
 if(!c.querySelector('.dev63adm')){const m=document.createElement('div');m.className='msg dev63adm';m.style.cssText='order:0;font-weight:600';m.textContent='Only an administrator can change these.';const h=c.querySelector('h3');if(h)h.after(m);else c.prepend(m)}
 c.querySelectorAll('input,button,select,textarea').forEach(e=>{if(!e.disabled){e.disabled=true;e.dataset.dev63='1'}})}
if(typeof developerPanel=='function'){const _d=developerPanel;developerPanel=function(c,W){const r=_d.apply(this,arguments);try{dev63Fix(c);
  const mo=new MutationObserver(()=>{if(!c.isConnected){mo.disconnect();return}mo.disconnect();try{dev63Fix(c)}catch(e){}mo.observe(c,{childList:true,subtree:true})});
  mo.observe(c,{childList:true,subtree:true})}catch(e){console.warn('dev63',e)}return r}}
/* Security: one line, this build and Developer mode, and the way to the Developer page */
if(typeof secPanelS=='function'){secPanelS=__after(secPanelS,function(c){const d=document.createElement('div');d.className='dev63sec';
 d.innerHTML=ttUi`<h4 class='sh4'>Developer mode</h4><div class='msg'><span class='dev63st'></span> <a href='#' class='dev63go'>Settings › Developer</a></div>`;c.appendChild(d);
 d.querySelector('.dev63go').onclick=e=>{e.preventDefault();dev63Go()};const st=d.querySelector('.dev63st');
 if(!RD){st.textContent='Developer mode and the development link are in';return}
 rd('sys/status').then(s=>{if(!d.isConnected)return;const b=typeof devmBuild=='function'?devmBuild(s):'';
  st.textContent=(s&&('developer' in s)?(s.developer?'Developer mode is ON: updates signed by a developer’s key are installed too.':'Developer mode is off.'):'')+(b?' This system: '+b+'.':'')+' Developer mode and the development link are in'}).catch(()=>{st.textContent='Developer mode and the development link are in'})},"dev63.js")}
/* where the developer sections went (1.6.3: a person looking where they were is sent here) */
for(const [fn,what] of [['usrPanelS','Your publisher key'],['appsPanel','The Developer Console in the Start menu and Blitzen’s developer settings'],['aboutPanel','The desktop page from a file and the shutdown timings']]){
 if(typeof window[fn]!='function')continue;
 window[fn]=__after(window[fn],function(c){if(fn=='usrPanelS'&&typeof USER!='undefined'&&USER&&USER.r=='guest')return;const d=document.createElement('div');d.className='msg dev63moved';d.style.marginTop='10px';
  d.innerHTML=ttUi`<span></span> <a href='#'>Settings › Developer</a>.`;d.querySelector('span').textContent=what+(what.includes(' and ')?' are':' is')+' now in';d.querySelector('a').onclick=e=>{e.preventDefault();dev63Go()};
  const f=c.querySelector(':scope > .sfoot');if(f)f.before(d);else c.appendChild(d)},"dev63.js")}
