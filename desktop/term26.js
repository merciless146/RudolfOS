/* ===== Linux terminal: Debian 13 beside Rudolf OS =====
   rudolfd debian/* runs rudolf-debian, which keeps Debian in /persist/debian inside its own namespaces;
   term/* streams a shell there (term/read waits for output, term/write sends keys). The terminal is
   xterm.js (MIT), loaded from lib/ the first time it opens. Graphical apps installed with APT join the
   Linux apps of linux26.js: Start menu, search, Open with, taskbar buttons. */
const DEB={st:null,apps:[],appsAt:0,open:0};
const DEB_AK='bd95debapps';
async function debStatus(size){try{DEB.st=await lxApi('debian/status'+(size?'?size=1':''))}catch(e){DEB.st=null}return DEB.st}
/* (1.6.3: at sign-in the encrypted folder may not be open yet, and the status call fails then; a failure used to be read as
   "no Linux" for the whole window -- the Terminal opened on the Command Prompt only, and its ＋ gave another Command
   Prompt tab for good. A failed call is asked again once, here and wherever the Linux answer is needed.) */
async function debStatus2(size){const a=await debStatus(size);if(a)return a;await new Promise(r=>setTimeout(r,400));return debStatus(size)}
function debLib(){if(window.Terminal&&window.FitAddon)return Promise.resolve();
 if(!debLib.p)debLib.p=new Promise((res,rej)=>{const l=document.createElement('link');l.rel='stylesheet';l.href='/lib/xterm.css';document.head.appendChild(l);
  const s=document.createElement('script');s.src=ttUrl('/lib/xterm.js');s.onload=()=>res();s.onerror=()=>{debLib.p=null;rej(new Error('The terminal could not be loaded.'))};document.head.appendChild(s)});return debLib.p}
/* ---------- Debian's graphical apps, listed with the Flatpak ones ---------- */
async function debApps(){if(!RD)return[];if(!DEB.st)await debStatus();if(!DEB.st||!DEB.st.installed){if(DEB.st&&DEB.apps.length){DEB.apps=[];svj(DEB_AK,[]);lxRegister()}return DEB.st?[]:(DEB.apps.length?DEB.apps:ld(DEB_AK,[]))}   /* 1.5.6: status not to be had (locked): keep what is known */
 try{const j=await lxApi('debian/apps');const a=j.apps||[];const ch=JSON.stringify(a)!=JSON.stringify(DEB.apps);DEB.apps=a;DEB.appsAt=Date.now();if(ch){svj(DEB_AK,a);lxRegister()}}catch(e){}return DEB.apps}
{const _l=lxLaunchers;lxLaunchers=function(){const own=_l();const d=(DEB.apps.length?DEB.apps:ld(DEB_AK,[])).map(a=>({desktop:'deb-'+a.id,name:a.name,icon:a.icon,mime:a.mime,wmclass:a.wmclass,cats:a.categories,comment:'Debian',app:'deb:'+a.id,deb:a.id,wine:!!a.wine,wdir:a.wdir||'',sys:!!a.sys,menu:a.menu!==false}));return own.concat(d)}}
{const _r=lxRun;lxRun=async function(x,file){if(!x.deb)return _r(x,file);if(!RD)return;
 try{await lxApi('debian/launch?id='+encodeURIComponent(x.deb)+(file?'&file='+encodeURIComponent(file):''));if(!lxRun.toldDeb&&lxAbove()){lxRun.toldDeb=1;notify('Starting '+x.name+'…','It opens above the desktop in a moment; its taskbar button switches back to it.')}}catch(e){notify(x.name,e.message,{kind:'error'})}}}
{const _i=lxImg;lxImg=function(el,id,icon){if(!String(id).startsWith('deb:'))return _i(el,id,icon);if(!icon)return;const k='deb|'+icon;
 /* 1.5.6: a picture that could not be had is not kept (asked for again at the next drawing: lxRedraw after sign-in) */
 if(!LX.icons.has(k))LX.icons.set(k,lxApi('debian/icon?path='+encodeURIComponent(icon)).then(r=>r.blob()).then(b=>{if(!b.size||!/^image\//.test(b.type))throw new Error('not an image');return URL.createObjectURL(b)}).catch(()=>{LX.icons.delete(k);return null}));
 LX.icons.get(k).then(u=>{if(u&&el.isConnected){el.textContent='';const i=new Image();i.className='lxapp';i.src=u;i.alt='';el.appendChild(i)}})}}
/* ---------- one terminal session ---------- */
function debB64(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
let debBusyN=0;   /* (each Linux tab reports under its own name: the window's fill runs while any tab's command does) */
class DebSession{
 constructor(host,opts){this.host=host;this.dir=opts.dir||undefined;this.alive=true;this.off=0;this.q=[];this.sending=false;this.ctrl=false;this.onexit=opts.onexit;this.ontitle=opts.ontitle;this.onbusy=opts.onbusy;this.pct=null;this.sent=null;this.dec=new TextDecoder();this.tail='';
  this.t=new Terminal({fontSize:ld('bd95termfs',15),fontFamily:"'DejaVu Sans Mono','Liberation Mono',monospace",cursorBlink:true,scrollback:5000,allowProposedApi:true,
   theme:{background:'#0b1020',foreground:'#e2e8f0',cursor:'#93c5fd',selectionBackground:'#334155'}});
  this.fit=new FitAddon();this.t.loadAddon(this.fit);this.t.open(host);
  this.t.attachCustomKeyEventHandler(e=>{if(e.type!='keydown')return true;
   if(e.ctrlKey&&e.shiftKey&&(e.key=='C'||e.key=='c')){const s=this.t.getSelection();if(s)navigator.clipboard.writeText(s).catch(()=>{});return false}
   if(e.ctrlKey&&e.shiftKey&&(e.key=='V'||e.key=='v')){navigator.clipboard.readText().then(t=>this.paste(t)).catch(()=>{});return false}return true});
  this.t.onData(d=>{if(this.ctrl&&d.length==1){const c=d.toUpperCase().charCodeAt(0);if(c>=64&&c<96)d=String.fromCharCode(c-64);else if(d=='?')d='\x7f';this.ctrl=false;opts.onctrl&&opts.onctrl(false)}this.send(d)});
  this.t.onTitleChange(t=>this.ontitle&&this.ontitle(t));
  /* (1.6.4) a program's own percentage: the terminal progress sequence OSC 9;4;STATE;PERCENT (1 normal, 2 error, 4 paused: that
     percentage; 0 done, 3 no percentage: the creeping fill again) */
  try{this.t.parser.registerOscHandler(9,d=>{const m=/^4;([0-4])(?:;(\d{1,3}))?$/.exec(d);if(!m)return false;const st=+m[1];this.setPct((st==1||st==2||st==4)&&m[2]!=null?+m[2]:null);return true})}catch(e){}
  this.start()}
 async start(){try{const j=await lxApi('term/open',this.dir);   /* (1.6.5: the folder it starts in, the request's body: termat165.js) */
  this.id=j.id}catch(e){this.t.write('\r\n\x1b[31m'+e.message+'\x1b[0m\r\n');this.alive=false;return}
  this.resize();this.loop()}
 async loop(){while(this.alive){let j;try{j=await lxApi(`term/read?id=${this.id}&off=${this.off}`)}catch(e){await new Promise(r=>setTimeout(r,1500));if(!this.host.isConnected)break;continue}
   if(!this.alive)break;   /* (closed while the read waited: its answer is not this tab's any more) */
   if(j.gone||j.exit!=null){this.setBusy(false);this.alive=false;this.t.write('\r\n\x1b[2m[The shell has ended. Close this tab or open a new one.]\x1b[0m\r\n');this.onexit&&this.onexit();break}
   if(j.data){const u=debB64(j.data);this.t.write(u);this.scan(u)}this.off=j.off;if(typeof j.busy=='boolean')this.setBusy(j.busy)}}
 /* (1.6.4, the owner on the Dell: npm installing in a minimized Terminal showed nothing on its taskbar button) a command running in
    the shell, as rudolf-debian sees it (the terminal's foreground process group is not the shell's): the window's creeping fill */
 setBusy(b){this.busy=!!b;if(!this.busy)this.pct=null;this.report()}
 /* (1.6.4, the owner's second photo: apt installing at 40 %) apt's and dpkg's own line, "Progress: [ 40%]": its percentage, so the
    fill shows how far it is rather than creeping (a percentage wins over 'busy': tbprog61.js). Only a number leaves here. */
 scan(u){const x=this.tail+this.dec.decode(u,{stream:true});this.tail=x.slice(-40);let m,n=null;const re=/Progress: \[\s*(\d{1,3})%\]/g;while((m=re.exec(x)))n=+m[1];if(n!=null)this.setPct(n)}
 setPct(n){this.pct=n==null?null:Math.max(0,Math.min(100,n));this.report()}
 report(){const v=this.busy?(this.pct!=null?this.pct:'busy'):null;if(v===this.sent)return;this.sent=v;try{this.onbusy&&this.onbusy(v)}catch(e){}}
 send(d){if(!this.id||!this.alive)return;this.q.push(d);this.flush()}
 /* (1.6.3) through xterm.js's own paste: when the program asked for bracketed paste (bash does, \e[?2004h), the text comes marked as
    pasted, so a pasted block waits at the prompt to be read and run with Enter, and is not run line by line as typed keys (nor a
    line of it taken by a password prompt); newlines as Enter, as typing them, when it did not ask */
 paste(t){if(t&&this.alive)this.t.paste(String(t))}
 async flush(){if(this.sending)return;this.sending=true;try{while(this.q.length){const d=this.q.join('');this.q=[];await lxApi('term/write?id='+this.id,new TextEncoder().encode(d))}}catch(e){}this.sending=false}
 resize(){try{this.fit.fit()}catch(e){return}if(this.id&&this.alive)lxApi(`term/resize?id=${this.id}&rows=${this.t.rows}&cols=${this.t.cols}`).catch(()=>{})}
 font(n){this.t.options.fontSize=n;this.resize()}
 close(){this.setBusy(false);if(this.id&&this.alive)lxApi('term/close?id='+this.id).catch(()=>{});this.alive=false;try{this.t.dispose()}catch(e){}}
}
/* ---------- the Terminal app ----------
   1.5.6: one Terminal (with the Command Prompt's icon) for the Command Prompt (drive C:, everywhere, also in a web
   browser) and the Linux shell (Debian, on an installed Rudolf OS): each is a tab; ＋ opens either. It opens on
   Linux when Linux is set up, otherwise on the Command Prompt. prompt() (Lua, .BAT files, rpk) opens a C: tab. */
/* (1.6.3: the Linux answer is asked again -- a failed status call is tried once more, and every way to a tab asks it
   afresh -- so a window cannot keep a "no Linux" it was born with for its whole life) */
async function termLinuxOk(){if(!RD||!USER||USER.r=='guest')return false;
 const st=await debStatus2();if(!st||!st.installed)return false;try{await debLib();return true}catch(e){return false}}
const TERMS=[];let LXC={at:0,ok:false};
function termOpen(){for(let i=TERMS.length-1;i>=0;i--){const u=TERMS[i];if(u.W&&u.W.el&&u.W.el.isConnected)return u;TERMS.splice(i,1)}return null}
async function termLinuxReady(){if(LXC.ok&&Date.now()-(LXC.at||0)<8000)return true;const ok=await termLinuxOk();LXC.ok=ok;LXC.at=Date.now();return ok}
/* (1.6.3, the owner, 2026-12-03: signed in as Guest by mistake, the Terminal's ＋ offered "Set up Linux (Debian)…" and its page said
   "An administrator sets Debian up once" although Debian was set up: a guest can never have the Linux terminal, so it is said so) */
const termGuest=()=>!USER||USER.r=='guest';
const TERM_GUEST='The Linux terminal is not available to guests. Sign out and sign in with your own account.';
async function termSetup(){if(termGuest()){notify('Terminal',TERM_GUEST,{kind:'error'});return null}
 const W=win('Terminal','⬛',720,520);await debStatus();debSetupPage(W);return W}
async function terminalApp(kind){
 if(kind=='linux'){
  if(!RD)return notify('Terminal','The Linux terminal needs the installed Rudolf OS (bootable disc or USB).',{kind:'error'});
  if(!USER||USER.r=='guest')return notify('Terminal','The Linux terminal is not available to guests. Sign in with your own account.',{kind:'error'})}
 /* (1.6.3: the Terminal is one app -- Ctrl+Alt+T, the Start menu, a .BAT or rpk come to the window that is open rather
    than opening a second one whose tabs are somewhere else) */
 const open=termOpen();
 if(open){
  if(kind=='linux'){
   const st=RD&&USER&&USER.r!='guest'?await debStatus():null;
   if(!st){open.info('This Rudolf OS cannot run Debian (the system is too old: update it in Settings › Update and recovery).');open.W.focus();return open.W}
   if(!st.installed){open.W.focus();return termSetup()}
   open.linux=await debLib().then(()=>true,()=>false);
   if(!open.linux){open.info('The terminal could not be loaded.');open.W.focus();return open.W}
   open.add('linux');open.W.focus();lxSync();return open.W}
  if(kind=='cmd')open.add('cmd');
  open.W.focus();return open.W}
 const W=win('Terminal','⬛',820,520);const ui=termUI(W);
 if(kind=='cmd'){ui.add('cmd');termCheckLinux(ui);return W}
 W.body.querySelector('.dtarea').innerHTML=ttUi`<div class='msg dtwait' style='padding:16px'>Starting…</div>`;
 const st=RD&&USER&&USER.r!='guest'?await debStatus2():null;
 W.body.querySelector('.dtwait')?.remove();
 if(kind=='linux'&&!st){ui.add('cmd');ui.info('This Rudolf OS cannot run Debian (the system is too old: update it in Settings › Update and recovery).');return W}
 if(kind=='linux'&&!st.installed){debSetupPage(W);return W}
 ui.linux=!!(st&&st.installed)&&await debLib().then(()=>true,()=>false);
 ui.add(ui.linux?'linux':'cmd');if(ui.linux)lxSync();return W}
function termCheckLinux(ui){termLinuxOk().then(ok=>{ui.linux=ok})}
/* a Command Prompt tab in a new Terminal window, for prompt(): its P (print, exec, input) at once */
function termCmd(startCmd){const open=termOpen();
 if(open){const t=open.add('cmd',startCmd);open.W.focus();return t.P}
 const W=win('Terminal','⬛',720,440);const ui=termUI(W);const t=ui.add('cmd',startCmd);termCheckLinux(ui);return t.P}
/* the Command Prompt in a tab: the same shape as DebSession for the tab bar (resize, font, focus, close) */
class CmdSession{constructor(box,startCmd,onexit){box.classList.add('dtcmd');box.__close=onexit;this.box=box;this.P=promptMount(startCmd,box);const i=this.P.input;this.t={focus:()=>i.focus()};this.font(ld('bd95termfs',15))}
 resize(){}font(n){this.box.style.fontSize=n+'px'}close(){}send(k){const i=this.P.input;if(k=='\t')return;i.value+=k;i.focus()}paste(t){this.send(String(t||'').replace(/\r?\n/g,' '))}}
const TERM_C='⬛ Rudolf (C:)',TERM_LX='🐧 Linux (Debian)',
 TERM_C_TIP='Command Prompt: Rudolf OS\'s own drive C: (the files File Explorer shows) and its programs: Lua, BlockLua, .BAT files, RPK. Works for every account, Guest too.',
 TERM_LX_TIP='Linux terminal: Debian, a Linux system of its own beside Rudolf OS (sudo apt install…). It sees your Documents, Pictures, Music, Videos and Downloads, not drive C:.';
function termUI(W){
 W.body.classList.add('dterm');
 W.body.innerHTML=ttUi`<div class='dtbar'><div class='dttabs' role='tablist'></div><button class='dtnew' title='New tab (Ctrl+Shift+T)'>＋</button><span style='flex:1'></span><button class='dtfm' title='Smaller text'>A−</button><button class='dtfp' title='Larger text'>A+</button></div>
 <div class='dtarea'></div><div class='dtkeys' aria-label='Extra keys'>${['Esc','Tab','Ctrl','↑','↓','←','→','|','~','/','-','Paste'].map(k=>ttUi`<button data-k='${k}'>${k}</button>`)}</div>`;
 const tabsEl=W.body.querySelector('.dttabs'),area=W.body.querySelector('.dtarea'),keys=W.body.querySelector('.dtkeys');const tabs=[];let cur=null,linuxTabs=0;
 const ui={linux:false,add:null,tabs:()=>tabs,cur:()=>cur,info:m=>{const d=document.createElement('div');d.className='msg';d.style.padding='6px 10px';d.textContent=m;area.before(d)}};
 const ctrlBtn=W.body.querySelector("[data-k='Ctrl']");
 const show=t=>{cur=t;tabs.forEach(x=>{x.box.style.display=x==t?'':'none';x.btn.classList.toggle('on',x==t);x.btn.setAttribute('aria-selected',x==t)});keys.style.display=t.kind=='linux'?'':'none';setTimeout(()=>{t.s.resize();t.s.t.focus()},30);W.setTitle(t.title||'Terminal')};
 const add=(kind,startCmd,dir)=>{const box=document.createElement('div');box.className='dtbox';area.appendChild(box);const btn=document.createElement('button');btn.className='dttab';btn.setAttribute('role','tab');
  /* (1.6.3, the owner: which shell a tab is, at a glance: Rudolf OS's own (drive C:) or Linux (Debian)) */
  btn.innerHTML=ttUi`<span>${kind=='linux'?TERM_LX:cW(TERM_C,'⬛ Rudolf')}</span><b title='Close tab'>✕</b>`;btn.title=kind=='linux'?cW(TERM_LX_TIP,TERM_LX_TIP.replace(', not drive C:','')):cW(TERM_C_TIP,TERM_C_TIP.replace('Rudolf OS\'s own drive C: (the files File Explorer shows) and its programs','your home (the files File Explorer shows) and Rudolf OS\'s own programs'));tabsEl.appendChild(btn);
  const t={box,btn,title:'',kind};
  if(kind=='linux'){linuxTabs++;if(linuxTabs==1)DEB.open++;t.s=new DebSession(box,{dir,onexit:()=>{btn.classList.add('ended')},ontitle:x=>{t.title=x;btn.firstChild.textContent=(x=x.replace(/^rudolf@rudolf: ?/,''))?'🐧 Linux: '+x:TERM_LX;if(cur==t)W.setTitle(x)},onctrl:v=>ctrlBtn.classList.toggle('on',v),onbusy:v=>{if(typeof winProgress=='function')winProgress(W,v,t.bsrc||(t.bsrc='term'+(++debBusyN)))}})}
  else{t.s=new CmdSession(box,startCmd,()=>closeTab(t));t.P=t.s.P;t.title='Command Prompt'}
  btn.onclick=e=>{if(e.target.tagName=='B'){closeTab(t);return}show(t)};tabs.push(t);show(t);return t};
 ui.add=add;
 const closeTab=t=>{t.s.close();t.box.remove();t.btn.remove();tabs.splice(tabs.indexOf(t),1);if(t.kind=='linux'&&--linuxTabs==0){DEB.open--;setTimeout(debApps,1500);lxSync()}if(!tabs.length){W.close();return}show(tabs.at(-1))};
 /* (1.6.3: the menu is always the way to the other shell. It used to be skipped when the window's one check had said
    "no Linux" -- another Command Prompt tab, nothing said, and no way to Linux for the window's life -- and there was
    nothing at all to choose when Debian had never been set up. Now the answer is asked when the menu opens, and a
    Rudolf OS without Debian offers to set it up.) */
 const newTab=async e=>{const b0=(e&&e.target&&e.target.getBoundingClientRect)?e.target:W.body.querySelector('.dtnew');
  const r=b0.getBoundingClientRect();const ok=await termLinuxReady();ui.linux=ok;
  const items=[[cW('Command Prompt (C:) — Rudolf OS\'s own files and programs','Command Prompt — your files and Rudolf OS\'s own programs'),()=>add('cmd'),true,{icon:'⬛'}],
   ok?['Linux (Debian) — apt and Linux programs',()=>add('linux'),true,{icon:'🐧'}]
   :RD&&termGuest()?['Linux (Debian) — not for Guest: sign in with your own account',null,false,{icon:'🐧'}]
   :(RD?['Set up Linux (Debian)…',()=>termSetup(),true,{icon:'🐧'}]
       :['Linux (Debian) — needs the installed Rudolf OS',null,false,{icon:'🐧'}])];
  cmenu(r.left,r.bottom,items)};
 W.body.querySelector('.dtnew').onclick=newTab;
 ui.W=W;{const old=W.term;if(old){const k=TERMS.indexOf(old);if(k>=0)TERMS.splice(k,1)}}W.term=ui;TERMS.push(ui);
 const fsz=d=>{const n=Math.max(10,Math.min(28,ld('bd95termfs',15)+d));svj('bd95termfs',n);tabs.forEach(t=>t.s.font(n))};
 W.body.querySelector('.dtfm').onclick=()=>fsz(-1);W.body.querySelector('.dtfp').onclick=()=>fsz(1);
 const K={Esc:'\x1b',Tab:'\t','↑':'\x1b[A','↓':'\x1b[B','→':'\x1b[C','←':'\x1b[D'};
 keys.onclick=e=>{const k=e.target.dataset&&e.target.dataset.k;if(!k||!cur)return;
  if(k=='Ctrl'){cur.s.ctrl=!cur.s.ctrl;ctrlBtn.classList.toggle('on',cur.s.ctrl)}else if(k=='Paste')navigator.clipboard.readText().then(t=>cur.s.paste(t)).catch(()=>notify('Terminal','Use Ctrl+Shift+V to paste.'));else cur.s.send(K[k]||k);cur.s.t.focus()};
 /* the desktop's own shortcuts stay out of the terminal; Ctrl+Shift+T opens a tab */
 W.body.addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&(e.key=='T'||e.key=='t')){e.preventDefault();newTab()}if(cur&&cur.kind=='linux')e.stopPropagation()});
 W.body.addEventListener('keyup',e=>{if(cur&&cur.kind=='linux')e.stopPropagation()});
 let rt;new ResizeObserver(()=>{clearTimeout(rt);rt=setTimeout(()=>cur&&cur.s.resize(),80)}).observe(area);
 const poll=setInterval(()=>{if(!W.el.isConnected||W.term!==ui){clearInterval(poll);return}if(linuxTabs){debApps();lxSync()}},15000);
 W.onclose=()=>{const k=TERMS.indexOf(ui);if(k>=0)TERMS.splice(k,1);tabs.forEach(t=>t.s.close());if(linuxTabs){DEB.open--;setTimeout(debApps,1500);lxSync()}};
 W.term=ui;return ui}
/* (kept for older callers) the Linux terminal in an existing window */
function debTermUI(W){const ui=termUI(W);ui.linux=true;ui.add('linux');return W}
function debSetupPage(W){const st=DEB.st;W.setTitle('Set up Linux (Debian 13)');W.body.classList.remove('dterm');
 W.body.innerHTML=ttUi`<div class='dsetup'><h3>🐧 Linux terminal with Debian 13</h3>
 <p>Debian is a complete Linux system that runs beside Rudolf OS. You get a terminal, and <code>sudo apt install</code> gives you Debian's 60,000 programs: command-line tools, programming languages and graphical apps, which appear in the Start menu.</p>
 <ul><li>Download: about 30 MB. Space used: about 130 MB to start, more for each program you install.</li><li>Debian cannot change Rudolf OS: it runs in a sandbox, and Settings › Apps can remove it at any time.</li><li>Your Documents, Pictures and Downloads are shared with it.</li></ul>
 <div class='dsform'></div><div class='dsprog' hidden><div class='dsstep'></div><div class='dsbar'><i></i></div></div><div class='msg dserr'></div></div>`;
 const f=W.body.querySelector('.dsform'),err=W.body.querySelector('.dserr');
 if(!st.persist){f.innerHTML=ttUi`<p class='msg'>Debian is kept on the data partition, so it needs Rudolf OS installed (Settings › Update and recovery › Install here…). It cannot run from the live disc.</p>`;return}
 if(!isAdmin()){f.innerHTML=ttUi`<p class='msg'>An administrator sets Debian up once; after that every account (except Guest) can open the terminal.</p>`;return}
 f.innerHTML=ttUi`<p><b>Choose a Linux password.</b> Debian asks for it when you use <code>sudo</code> (to install programs). It can be the same as your Rudolf OS password.</p>
 <div class='r2'><label>Linux password</label><input class='dp1' type='password' autocomplete='new-password'><label>Type it again</label><input class='dp2' type='password' autocomplete='new-password'></div>
 <div class='rmrow' style='justify-content:flex-start'><button class='dsgo pri'>Set up Debian</button></div>`;
 f.querySelector('.dsgo').onclick=async()=>{const a=f.querySelector('.dp1').value,b=f.querySelector('.dp2').value;err.textContent='';
  if(!pwLong(a))return err.textContent=PW_SHORT;if(a!=b)return err.textContent='The two passwords are different.';if(/[:\n]/.test(a))return err.textContent='The password cannot contain : or a line break.';
  try{await lxApi('debian/setup',a)}catch(e){return err.textContent=e.message}
  f.hidden=true;const pg=W.body.querySelector('.dsprog');pg.hidden=false;const step=pg.querySelector('.dsstep'),bar=pg.querySelector('.dsbar i');
  const j=await lxJobWait(l=>{let m;if((m=/^step (.*)/.exec(l)))step.textContent=m[1]+'…';else if((m=/^progress (\d+)/.exec(l)))bar.style.width=m[1]+'%';else if(/^done /.test(l)){step.textContent=l.slice(5);bar.style.width='100%'}});
  if(j.status!=0){pg.hidden=true;f.hidden=false;err.textContent=((j.log||'').trim().split('\n').pop()||'Setup failed.').replace(/^rudolf-debian: /,'');return}
  notify('Debian is ready','Open the Terminal from the Start menu any time.');await debStatus();try{await debLib()}catch(e){err.textContent=e.message;return}W.setTitle('Terminal');debTermUI(W);lxSync()}}
regApp('terminal',{name:'Terminal',icon:'⬛',kw:'terminal command prompt cmd dos linux debian apt shell bash command line console sudo lua bat',open:()=>terminalApp(),re:/^(Terminal|Set up Linux|Command Prompt)/});
/* (1.5.6: the Start menu's own Terminal entry opens both; the separate "Terminal (Linux)" entry is gone) */
/* (1.6.0, the owner's report 6: in an app's own window on the native desktop, the Terminal's own window, as the shell opens it) */
addEventListener('keydown',e=>{if(e.ctrlKey&&e.altKey&&(e.key=='t'||e.key=='T')&&USER){e.preventDefault();if(typeof ONEAPP!='undefined'&&ONEAPP&&ONEAPP.k!='terminal')launch('terminal');else terminalApp()}});
/* ---------- Linux check (1.2.7): what Linux apps and the terminal need, from rudolf-fscheck (rudolfd debian/check) ---------- */
const LXCHK=[['persist','Data partition'],['persist_fs','File system'],['persist_kind','Kind'],['persist_features','Features'],['persist_inode_size','Inode size'],['persist_opts','Mounted with'],
 ['tmpfile_persist','Temporary files on the data partition'],['tmpfile_flatpak','…in Flatpak\'s folder'],['tmpfile_flatpak_repo','…in Flatpak\'s repository'],['tmpfile_var_tmp','…in /var/tmp'],['tmpfile_tmp','…in /tmp'],['tmpfile_debian','…in Debian'],
 ['flatpak_repo','Flatpak repository'],['debian_owner','Debian folder owner'],['userns','User namespaces'],['proc_mount','A new /proc for sandboxes'],['max_user_namespaces','User namespaces allowed'],['debian','Debian sandbox']];
const lxBad=v=>/^(failed|missing|not mounted|tmp folder missing|refused)|did not start|did not finish|not available|expected 200000/.test(String(v||''));
async function lxCheck(){try{return await lxApi('debian/check')}catch(e){return{error:e.message}}}
/* text lines for the system report */
function lxCheckLines(r){if(!r||r.error)return['Linux check: '+(r&&r.error||'not available')];return LXCHK.filter(([k])=>r[k]!=null&&r[k]!=='').map(([k,l])=>`Linux check: ${l.replace(/^…/,'temporary files ')}: ${r[k]}`)}
async function lxCheckShow(box){box.innerHTML=ttUi`<div class='msg'>Checking…</div>`;const r=await lxCheck();
 if(r.error){box.replaceChildren();const m=document.createElement('div');m.className='msg';m.textContent='The check could not run: '+r.error;box.appendChild(m);return r}
 const bad=LXCHK.filter(([k])=>lxBad(r[k]));box.innerHTML=ttUi`<p class='msg'></p><table class='tmt'><tbody></tbody></table>`;box.firstChild.textContent=bad.length?`${bad.length} problem(s): ${bad.map(([,l])=>l.replace(/^…/,'temporary files ')).join(', ')}. Copy the system report (Task Manager › System) to report it.`:'Everything Linux apps and the terminal need is working.';
 const tb=box.querySelector('tbody');LXCHK.forEach(([k,l])=>{if(r[k]==null||r[k]==='')return;const row=tb.insertRow();row.insertCell().textContent=l;const c=row.insertCell();c.textContent=(lxBad(r[k])?'⚠️ ':'')+r[k]});return r}
/* ---------- Settings › Apps › Linux (Debian) ---------- */
{appsPanel=__after(appsPanel,function(c,W){if(!RD)return;
 const d=sp(c,`<h4 class='sh4'>Linux (Debian 13)</h4><div class='dset'><div class='msg'>Checking…</div></div>`);const b=d.querySelector('.dset');
 const draw=async()=>{const st=await debStatus(true);if(!st){b.innerHTML=ttUi`<div class='msg'>This Rudolf OS cannot run Debian.</div>`;return}
  if(!st.installed){b.innerHTML=ttUi`<div class='msg'>Debian is not set up. It adds a Linux terminal with APT.</div><div class='rmrow' style='justify-content:flex-start'><button class='dsu'>Set up Debian…</button><button class='dck'>Check</button></div><div class='dckr'></div>`;b.querySelector('.dsu').onclick=()=>terminalApp();b.querySelector('.dck').onclick=()=>lxCheckShow(b.querySelector('.dckr'));return}
  const auto=ld('bd95debauto',true);
  b.innerHTML=ttUi`<table class='tmt'><tbody><tr><td>Version</td><td>Debian ${st.version}</td></tr><tr><td>Space used</td><td>${fmtB(st.size||0)}</td></tr><tr><td>Free on the data partition</td><td>${fmtB(st.free||0)}</td></tr><tr><td>Apps with a window</td><td>${DEB.apps.filter(a=>a.menu!==false).length}</td></tr><tr><td>Windows programs</td><td class='dwine'></td></tr></tbody></table>
  <label class='chk'><input type='checkbox' class='dau'${auto?' checked':''}> Install Debian's updates automatically once a day</label>
  <div class='rmrow' style='justify-content:flex-start'><button class='dop'>Open Terminal</button><button class='dup'>Update now</button><button class='dpw'>Change the Linux password…</button><button class='drm'>Remove Debian…</button><button class='dck'>Check</button></div><div class='msg dmsg'></div><div class='dckr'></div>`;b.querySelector('.dck').onclick=()=>lxCheckShow(b.querySelector('.dckr'));
  const msg=b.querySelector('.dmsg');b.querySelector('.dau').onchange=e=>svj('bd95debauto',e.target.checked);b.querySelector('.dop').onclick=()=>termGuest()?notify('Terminal',TERM_GUEST,{kind:'error'}):terminalApp();
  b.querySelector('.dup').onclick=async()=>{if(!isAdmin()&&!await elevate('Update Debian'))return;try{await lxApi('debian/update')}catch(e){return msg.textContent=e.message}msg.textContent='Updating Debian…';const j=await lxJobWait();msg.textContent=j.status==0?'Debian is up to date.':j.crashed?jobCrashText(j):'The update did not finish: '+((j.log||'').trim().split('\n').pop()||'');debApps()};
  /* 1.3.0: a new Linux password (the one sudo asks for); before, only setting Debian up again could change it */
  b.querySelector('.dpw').onclick=()=>debPasswd(msg);
  debWineCell(b.querySelector('.dwine'),st,msg,draw);
  b.querySelector('.drm').onclick=async()=>{if(!await elevate('Remove Debian and every program installed in it (your Documents, Pictures and Downloads stay)'))return;try{await lxApi('debian/remove')}catch(e){return msg.textContent=e.message}msg.textContent='Removing…';const j=await lxJobWait();await debStatus();DEB.apps=[];svj(DEB_AK,[]);lxRegister();msg.textContent=j.status==0?'Debian was removed.':'Removing failed.';setTimeout(draw,800)}};
 draw()},"term26.js");}
/* 1.3.0: Change the Linux password: twice, the same rules as at setup; rudolf-debian passwd sets it for root and rudolf */
async function debPasswd(msg){if(!await elevate('Change the Linux password (the one sudo asks for)'))return;
 const o=document.createElement('div');o.className='rmodal debpw';o.innerHTML=ttUi`<div class='rmbox' role='dialog' aria-label='Change the Linux password'><h3>Change the Linux password</h3><p class='msg'>Debian asks for it when you use <code>sudo</code>. Your Rudolf OS password does not change.</p><div class='r2'><label>New Linux password</label><input class='dp1' type='password' autocomplete='new-password'><label>Type it again</label><input class='dp2' type='password' autocomplete='new-password'></div><p class='msg dperr' style='color:#b91c1c'></p><div class='rmrow'><button class='c'>Cancel</button><button class='pri y'>Change</button></div></div>`;
 document.body.appendChild(o);const q=s=>o.querySelector(s),err=q('.dperr');q('.c').onclick=()=>o.remove();q('.dp1').focus();
 q('.y').onclick=async()=>{const a=q('.dp1').value,b2=q('.dp2').value;err.textContent='';
  if(!pwLong(a))return err.textContent=PW_SHORT;if(a!=b2)return err.textContent='The two passwords are different.';if(/[:\n]/.test(a))return err.textContent='The password cannot contain : or a line break.';
  q('.y').disabled=true;try{await lxApi('debian/passwd',a)}catch(e){q('.y').disabled=false;return err.textContent=e.message}
  const j=await lxJobWait();o.remove();const t=j.status==0?'The Linux password is changed.':'The password was not changed: '+((j.log||'').trim().split('\n').pop()||'error');if(msg)msg.textContent=t;notify('Linux password',t,{kind:j.status==0?'info':'error'})}}
/* ---------- daily updates (quiet; skipped while a terminal is open or another task runs) ---------- */
async function debAutoUpdate(){if(!RD||!USER||window.LOCKED||(typeof gameMode=='function'&&gameMode())||(typeof netMetered=='function'&&netMetered())||DEB.open>0||!ld('bd95debauto',true))return;if(Date.now()-ld('bd95debupd',0)<22*3600e3)return;
 const st=await debStatus();if(!st||!st.installed||!navigator.onLine)return;try{const j=await rd('job');if(j.running)return}catch(e){return}
 try{await lxApi('debian/update')}catch(e){return}svj('bd95debupd',Date.now());await lxJobWait();debApps()}
if(RD){(function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();setTimeout(debApps,2500)}})();setTimeout(debAutoUpdate,20*60e3);setInterval(debAutoUpdate,3*3600e3)}

/* 1.4.8: the Start menu checks Debian's apps each time it opens (at most every 10 s). Before, apps added outside the
   Linux Terminal (by another program, or over the development link) only appeared after a sign-in or once the
   Terminal had been opened. */
if(RD){(function(){const m=document.getElementById('menu');if(!m)return;let was=false;
 new MutationObserver(()=>{const vis=m.style.display!='none'&&m.offsetParent!==null;if(vis&&!was&&USER&&Date.now()-(DEB.appsAt||0)>10000)debApps();was=vis}).observe(m,{attributes:true,attributeFilter:['style','class']})})()}

/* 1.4.9: Wine, to run Windows programs: installed from Settings › Apps › Linux (or from the message a Windows program
   shows without it) instead of typing apt commands in the Terminal. rudolf-debian wine installs it, with the 32-bit
   parts Windows programs need; the programs Wine installs then appear in the Start menu by themselves. */
function debWineCell(cell,st,msg,redraw){if(!cell)return;
 /* 1.6.3 Part 23 (Starport GE's white window): Wine Gecko draws the web pages a Windows program shows inside itself; a Wine
    installed before 1.6.3 has none, and Install Wine adds it (rudolf-debian wine fetches only what is missing) */
 if(st.wine&&st.gecko===0){cell.innerHTML=ttUi`Wine is installed, but without Wine Gecko: web pages inside Windows programs (a game's news, store or help) show as a white rectangle. <button class='dwi'>Add Wine Gecko…</button>`;cell.querySelector('.dwi').onclick=async()=>{if(await debInstallWine(msg,1))redraw&&redraw()};return}
 if(st.wine){cell.textContent='Wine is installed: .exe and .msi files open with it, and the programs you install appear in the Start menu.';return}
 cell.innerHTML=ttUi`${st.winehalf?'Wine\'s installation was cut off before it was finished.':'Wine is not installed.'} <button class='dwi'>Install Wine…</button>`;cell.querySelector('.dwi').onclick=async()=>{if(await debInstallWine(msg))redraw&&redraw()}}
async function debInstallWine(msg,gecko){if(!isAdmin()&&!await elevate(gecko?'Add Wine Gecko, for web pages inside Windows programs (a download of about 110 MB)':'Install Wine to run Windows programs (a download of about 1 GB)'))return false;
 try{await lxApi('debian/wine')}catch(e){msg.textContent=e.message;return false}
 msg.textContent=gecko?'Adding Wine Gecko: about 110 MB to download…':'Installing Wine: about 1 GB to download, a few minutes…';let n=0;
 const j=await lxJobWait(l=>{if(/^(Get|Unpacking|Setting up):?/.test(l)){n++;msg.textContent='Installing Wine… ('+n+' steps)'}else if(/^Wine Gecko .*downloading/.test(l))msg.textContent=l});
 if(j.status==0){const lg=j.log||'',gl=/Wine Gecko .*(could not be downloaded|did not match its checksum)/.test(lg),gn=/does not know: it comes with an update/.test(lg);msg.textContent=gn?'Wine is installed, but this Wine needs a newer Wine Gecko than this Rudolf OS knows: web pages inside Windows programs stay white until Rudolf OS is updated.':gl?'Wine is installed, but Wine Gecko could not be downloaded: web pages inside Windows programs stay white until Add Wine Gecko works.':gecko?'Wine Gecko is added: web pages inside Windows programs are drawn.':'Wine is installed. Windows programs (.exe, .msi) now open with it.';await debStatus(true);DEB.appsAt=0;await debApps();(gecko&&!gl&&!gn?notify('Wine Gecko is added','Web pages inside Windows programs (a game\'s news, store or help) are drawn now.'):notify('Wine is installed','Windows programs (.exe, .msi) now open with it. Installed programs appear in the Start menu.'));return true}
 msg.textContent=j.crashed?jobCrashText(j):'Wine could not be installed: '+((j.log||'').trim().split('\n').pop()||'');return false}
