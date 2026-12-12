/* 1.6.4 (docs/plan-1.6.4.md Part 18, item 4, step 2): the Media Player's Disc view. A DVD-Video's titles (the main one first
   offered), each from a chosen chapter with a chosen sound track and subtitles (step 3: the reader draws them into the
   picture; "Off" still shows what the disc forces); an audio CD's tracks with their CD-Text names. Each is a
   "live" item in the playlist (base_v24.html's media()): its address is asked of rudolfd (POST discs/link) each time it plays,
   and the confined reader (rudolf-discread) writes the stream into it, a DVD's title as WebM (VP8, Opus), a CD's track as WAV,
   which Chromium's and WebKit's own <video> and <audio> play: the same page on the three engines (Native shows it as the
   Media Player's own page). Nothing here opens the drive or reads the disc: rudolfd's discs, discs/info and discs/link only.
   A protected DVD (CSS) is told in words, never played as noise; "Get it" installs item 6's package (an administrator's).
   Step 4: a DVD with menus of its own also offers "Disc menu": the whole disc played from its start, as a player plays it
   (libdvdnav in the reader), its buttons chosen with the bar's arrows and OK, the keyboard's arrows and Enter, or by clicking
   or pointing at them in the picture; each is a key the page sends rudolfd (POST discs/key) for the stream that is playing. */
const DISC_LANG={en:'English',fr:'French',de:'German',es:'Spanish',it:'Italian',pt:'Portuguese',nl:'Dutch',sv:'Swedish',da:'Danish',no:'Norwegian',fi:'Finnish',pl:'Polish',cs:'Czech',hu:'Hungarian',ru:'Russian',el:'Greek',tr:'Turkish',ja:'Japanese',zh:'Chinese',ko:'Korean',ar:'Arabic',he:'Hebrew',hi:'Hindi'};
const discLang=c=>c&&/^[a-z]{2}$/.test(c)?DISC_LANG[c]||c.toUpperCase():'';
const discTime=s=>{s=Math.max(0,Math.round(+s||0));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),c=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(c).padStart(2,'0')};
/* a sound track's name: "English, AC-3 5.1" */
const discAudio=a=>{const ch=a.channels==1?'mono':a.channels==2?'stereo':a.channels==6?'5.1':a.channels>0?a.channels+' channels':'';return[discLang(a.lang)||'Sound track '+a.n,[({ac3:'AC-3',mpeg1:'MPEG',mpeg2:'MPEG',lpcm:'PCM',dts:'DTS',sdds:'SDDS'})[a.format]||'',ch].filter(Boolean).join(' ')].filter(Boolean).join(', ')};
const discOkDev=d=>typeof d=='string'&&/^sr\d{1,2}$/.test(d);
/* the stream's address: /dsc/ and 32 hex digits, nothing else */
async function discLink(dev,o){if(!discOkDev(dev))throw new Error('That is not a disc drive.');
 const q=o.menu?'dev='+dev+'&menu=1':o.track?'dev='+dev+'&track='+(o.track|0):'dev='+dev+'&title='+(o.title|0)+'&chapter='+(o.chapter|0||1)+'&audio='+(o.audio|0)+'&subs='+(o.subs|0);
 const j=await rdPost('discs/link?'+q);if(!j||!/^\/dsc\/[0-9a-f]{32}$/.test(j.url))throw new Error('rudolfd gave no link to the disc.');return j.url}
/* a DVD's title as a playlist item: from a chapter, with a sound track; ⏭ and ⏮ move by chapters */
function discTitleItem(dev,label,t,chapter,audio){const it={kind:'video',local:true,live:true,seconds:+t.seconds||0,chapters:Math.max(1,t.chapters|0),
  disc:{dev,title:t.n|0,chapter:Math.max(1,chapter|0||1),audio:audio|0,subs:0},audios:(t.audio||[]).slice(0,8),subs:(t.subs||[]).slice(0,32)};
 it.name=(label||'DVD')+' — Title '+it.disc.title;it.resolve=()=>discLink(dev,it.disc);
 it.step=d=>{const c=it.disc.chapter+d;if(c<1||c>it.chapters)return false;it.disc.chapter=c;it.got=0;return true};return it}
function discTrackItem(dev,info,t){const nm=t.title||'Track '+t.n,by=t.performer||info.performer||'';
 const it={kind:'audio',local:true,live:true,seconds:+t.seconds||0,disc:{dev,track:t.n|0},name:(by&&by!='\t'?by+' — ':'')+nm};it.resolve=()=>discLink(dev,it.disc);return it}
/* the bar under the picture while a DVD's title plays: its chapter, its sound track and its subtitles, each a new stream
   from that point */
function discBar(W,it){const main=W.body.querySelector('.mp-main');if(!main)return;let b=main.querySelector('.mp-discbar');
 if(!it||!it.disc||it.disc.track){if(b)b.remove();return}
 if(!b){b=document.createElement('div');b.className='mp-discbar';main.insertBefore(b,main.querySelector('.mp-bar'))}
 b.replaceChildren();if(it.disc.menu)return discMenuBar(W,it,b);const lab=(t,sel)=>{const l=document.createElement('label');l.append(t+' ',sel);b.appendChild(l);return sel};
 const ch=document.createElement('select');ch.className='mp-dch';ch.title='Chapter';for(let c=1;c<=it.chapters&&c<=999;c++){const o=document.createElement('option');o.value=c;o.textContent=String(c);ch.appendChild(o)}ch.value=it.disc.chapter;
 lab('Chapter',ch).onchange=()=>{const L=W.mediaList(),i=L.indexOf(it);if(i<0)return;it.disc.chapter=+ch.value;it.got=0;W.mediaPlay(i)};
 if(it.audios.length>1){const au=document.createElement('select');au.className='mp-dau';au.title='Sound track';it.audios.forEach(a=>{const o=document.createElement('option');o.value=a.n;o.textContent=discAudio(a);au.appendChild(o)});au.value=it.disc.audio||it.audios[0].n;
  lab('Sound',au).onchange=()=>{const L=W.mediaList(),i=L.indexOf(it);if(i<0)return;it.disc.audio=+au.value;it.got=0;W.mediaPlay(i)}}
 if(it.subs.length){const sb=document.createElement('select');sb.className='mp-dsub';sb.title='Subtitles (Off still shows what the disc itself always shows)';
  const o0=document.createElement('option');o0.value=0;o0.textContent='Off';sb.appendChild(o0);
  it.subs.forEach(s=>{const o=document.createElement('option');o.value=s.n;o.textContent=discLang(s.lang)||'Subtitles '+s.n;sb.appendChild(o)});sb.value=it.disc.subs|0;
  lab('Subtitles',sb).onchange=()=>{const L=W.mediaList(),i=L.indexOf(it);if(i<0)return;it.disc.subs=+sb.value;it.got=0;W.mediaPlay(i)}}}
/* a protected DVD (CSS): "Get it" (1.6.4 Part 18, item 6) offers the Library's "DVD playback (libdvdcss)": what it fetches and from
   where (libdvdcss's source, from VideoLAN's download.videolan.org, refused unless it is the SHA-256 the package pins), that it
   is built here, confined, and loaded only by the disc reader, that it decrypts DVDs and that the law differs from country to
   country; nothing is fetched until an administrator's name and password are given for it (rudolfd's POST discs/playback checks
   them itself), then the job is followed line by line, and the Disc view looks at the disc again (after). Installed, it says so
   and offers Remove (also an administrator's). Nothing here fetches, builds or loads anything: rudolfd's job does. */
async function discPlaybackRun(op,box,log){const cr=await elevate(op=='install'?'Install DVD playback (libdvdcss): its source is downloaded from VideoLAN and built on this computer':'Remove DVD playback (libdvdcss)',{cred:true});if(!cr)return null;
 log.hidden=false;log.textContent='';const say=l=>{log.textContent+=l+'\n';log.scrollTop=log.scrollHeight};
 try{await rd('discs/playback?op='+op,{method:'POST',body:JSON.stringify({n:cr.n,p:cr.p})})}catch(e){say(e.message);return false}
 let seen=0;for(;;){await new Promise(r=>setTimeout(r,700));if(!document.body.contains(box))return null;let j;try{j=await rd('job')}catch(e){say(e.message);return false}
  const L=String(j.log||'').split('\n');for(;seen<L.length-1;seen++)say(L[seen]);
  if(!j.running||j.name!='dvdcss'){if(L[seen])say(L[seen]);return j.name=='dvdcss'&&j.status===0}}}
function discProtectedDlg(label,after,unlockFailed){const o=document.createElement('div');o.className='rmodal dprot164';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-labelledby','dpt');
 o.innerHTML=ttUi`<div class='rmbox' style='max-width:520px'><h3 id='dpt'>💿 DVD playback (libdvdcss)</h3><p class='msg dpt-a'></p><p class='msg dpt-s'></p><ul class='msg dpt-w' style='padding-left:18px;margin:6px 0'></ul><p class='msg dpt-b'></p><pre class='dpt-log' hidden style='max-height:140px;overflow:auto;white-space:pre-wrap;font-size:11px;margin:6px 0'></pre><div class='rmrow'><button class='n dpt-r' hidden>Remove</button><button class='pri dpt-i' hidden>Install</button><button class='n dpt-c' aria-label='Close'>Close</button></div></div>`;
 const $=c=>o.querySelector(c),st=$('.dpt-s'),w=$('.dpt-w'),ib=$('.dpt-i'),rb=$('.dpt-r'),log=$('.dpt-log');
 $('.dpt-a').textContent=unlockFailed?'“'+(label||'This DVD')+'” is protected (CSS), and DVD playback could not unlock it (no key for it was found).':'“'+(label||'This DVD')+'” is protected (CSS). The Library’s package “DVD playback (libdvdcss)” adds what Rudolf OS needs to play protected DVDs.';
 let busy=false,changed=false;const close=()=>{o.remove();if(changed&&after)after()};$('.dpt-c').onclick=close;o.onkeydown=e=>{if(e.key=='Escape'&&!busy){e.stopPropagation();close()}};
 const li=t=>{const l=document.createElement('li');l.textContent=t;w.appendChild(l)};
 const draw=async()=>{st.textContent='Asking what the Library offers…';w.replaceChildren();ib.hidden=rb.hidden=true;$('.dpt-b').textContent='';
  let j;try{j=await rd('discs/playback')}catch(e){st.textContent='DVD playback cannot be installed here: '+e.message;return}
  const pk=j.package||{},bt=j.built||{},from=j.from||'download.videolan.org',when=bt.built?new Date(bt.built*1000).toLocaleDateString():'';
  if(bt.installed){st.textContent='DVD playback is installed: libdvdcss '+(bt.version||'?')+(when?', built on this computer on '+when:'')+'.';rb.hidden=false;
   if(pk.update){ib.hidden=false;ib.textContent='Update to '+pk.update}}
  else{st.textContent=pk.installed?'The package is installed, but libdvdcss is not built yet'+(bt.last?' ('+bt.last+')':'')+'.':pk.offered?'The Library offers it (version '+pk.version+').':'The Library has not been asked yet: Install asks it first.';
   ib.hidden=false;ib.textContent=pk.installed?'Build again':'Install';if(pk.installed)rb.hidden=false}
  li('It downloads libdvdcss’s source code from VideoLAN ('+from+') and refuses it unless it is exactly the file the Library’s package names (its SHA-256).');
  li('It builds libdvdcss on this computer, confined: a user of its own, no network, with a small compiler nothing else can use. Only the disc reader loads it.');
  li('libdvdcss decrypts the CSS protection of DVDs. Whether that is allowed differs from country to country: check the law where you live.');
  $('.dpt-b').textContent=bt.installed?'Removing it removes the library; protected DVDs then show this message again.':'Nothing is downloaded until an administrator allows it (it adds code every account’s DVDs are played through).';
  if(j.job)follow(null)};
 const follow=async op=>{busy=true;ib.disabled=rb.disabled=true;st.textContent=op=='remove'?'Removing DVD playback…':'Installing DVD playback: downloading libdvdcss from VideoLAN and building it…';
  const r=op?await discPlaybackRun(op,o,log):await discPlaybackRun.follow(o,log);busy=false;ib.disabled=rb.disabled=false;if(r===null){if(document.body.contains(o))draw();return}
  changed=true;await draw();if(!r)st.textContent=(op=='remove'?'DVD playback could not be removed':'DVD playback could not be installed')+': see the messages below.';
  else if(op!='remove')st.textContent=st.textContent.replace(/^DVD playback is installed/,'DVD playback is ready')+' Close this, and the disc is looked at again.'};
 ib.onclick=()=>follow('install');rb.onclick=()=>follow('remove');
 document.body.appendChild(o);try{$('.dpt-c').focus()}catch(e){}draw();return o}
/* (a job already running when the dialog opened: followed without asking again) */
discPlaybackRun.follow=async(box,log)=>{log.hidden=false;let seen=0;for(;;){await new Promise(r=>setTimeout(r,700));if(!document.body.contains(box))return null;let j;try{j=await rd('job')}catch(e){return false}
 const L=String(j.log||'').split('\n');for(;seen<L.length-1;seen++)log.textContent+=L[seen]+'\n';if(!j.running||j.name!='dvdcss')return j.name=='dvdcss'&&j.status===0}};
/* the Disc view: every drive, what is in it, and what can be played */
async function discView(W,want){const old=W.body.querySelector('.mp-discs');if(old)old.remove();
 const d=document.createElement('div');d.className='dlg mp-discs';d.innerHTML=ttUi`<div><b>💿 Discs</b><div class="mp-pick mp-dlist"><p class="mp-dwait">Looking at the drives…</p></div><div style="text-align:right;margin-top:12px"><button class="mp-dre">Look again</button> <button class="c">Close</button></div></div>`;
 const pk=d.querySelector('.mp-dlist');d.querySelector('.c').onclick=()=>d.remove();d.querySelector('.mp-dre').onclick=()=>discView(W,want);W.body.appendChild(d);
 const para=(t,cls)=>{const p=document.createElement('p');if(cls)p.className=cls;p.textContent=t;return p};
 const row=(ic,t,sub,go)=>{const r=document.createElement('div');r.className='mp-it mp-drow';const s=document.createElement('span');s.textContent=ic;const b=document.createElement('b');b.textContent=t;r.append(s,b);
  if(sub){const e=document.createElement('em');e.textContent=sub;r.appendChild(e)}if(go)r.onclick=go;return r};
 let j;try{j=await rd('discs')}catch(e){pk.replaceChildren(para('The drives could not be read: '+e.message,'mp-dbad'));return d}
 let drives=(j.drives||[]).filter(x=>discOkDev(x.dev));if(want&&discOkDev(want)&&drives.some(x=>x.dev==want))drives=drives.filter(x=>x.dev==want);
 pk.replaceChildren();
 if(!drives.length){pk.append(para('No DVD or CD drive was found.','mp-dbad'));if(j.why)pk.append(para(j.why,'mp-dwhy'));return d}
 for(const dr of drives){const box=document.createElement('div');box.className='mp-drive';box.dataset.dev=dr.dev;pk.appendChild(box);
  box.appendChild(para((dr.model||'Disc drive')+' ('+dr.dev+(dr.usb?', USB':'')+')','mp-dhead'));
  const k=dr.kind||'none';
  if(k=='none'){box.append(para('No disc in the drive.'));continue}
  if(k=='blank'){box.append(para('The disc in it is blank.'));continue}
  if(k=='data'){box.append(para('A data disc'+(dr.label?' (“'+dr.label+'”)':'')+': its files open in File Explorer.'));continue}
  if(k!='audio'&&k!='dvd-video'){box.append(para('This disc cannot be played here.'));continue}
  const wait=para('Reading the disc…','mp-dwait');box.appendChild(wait);
  let info;try{info=await rd('discs/info?dev='+dr.dev)}catch(e){wait.remove();box.append(para('The disc could not be read: '+e.message,'mp-dbad'));continue}
  wait.remove();
  if(info.kind=='dvd-video'){const label=dr.label||'DVD';
   /* (1.6.4 Part 18, item 5: a protected DVD told in plain words, with the Library's package named; never a crash, a blank
      window or a silent failure) */
   if(info.protected){const m=para('','mp-dprot');const nk=!!info.dvdcss;
    m.textContent=nk?'This DVD is protected (CSS), and DVD playback could not unlock it (no key for it was found).':'This DVD is protected (CSS). Rudolf OS can get what it needs to play it: the Library’s “DVD playback (libdvdcss)” package.';box.appendChild(m);
    const gb=document.createElement('button');gb.className='mp-dget';gb.textContent=nk?'DVD playback…':'Get it';gb.title='What plays a protected DVD';gb.onclick=()=>discProtectedDlg(label,()=>{if(document.body.contains(d))discView(W,want)},nk);box.appendChild(gb);continue}
   const ts=(info.titles||[]).filter(t=>t&&t.n>=1&&t.n<=99&&+t.seconds>0);if(!ts.length){box.append(para('This DVD has no title to play.'));continue}
   const main=ts.find(t=>t.n==info.main)||ts[0];
   const mb=document.createElement('button');mb.className='mp-dmain';mb.textContent='▶ Play “'+label+'”';mb.title='The main title: Title '+main.n+' ('+discTime(main.seconds)+')';
   mb.onclick=()=>{d.remove();W.mediaAdd([discTitleItem(dr.dev,label,main,1,0)])};box.appendChild(mb);
   if(info.menus)discMenuOffer(W,d,box,dr.dev,label);
   ts.forEach(t=>{const au=(t.audio||[]).map(discAudio).join(' · ');
    box.appendChild(row(t.n==main.n?'★':'🎞️','Title '+t.n+' — '+discTime(t.seconds),(t.chapters>1?t.chapters+' chapters':'1 chapter')+(au?' · '+au:'')+(t.subs&&t.subs.length?' · subtitles: '+t.subs.map(s=>discLang(s.lang)||s.n).join(', '):''),()=>{d.remove();W.mediaAdd([discTitleItem(dr.dev,label,t,1,0)])}))})}
  else if(info.kind=='audio'){const ts=(info.tracks||[]).filter(t=>t&&t.n>=1&&t.n<=99);if(!ts.length){box.append(para('This CD has no track to play.'));continue}
   const name=info.title?info.title+(info.performer?' — '+info.performer:''):'Audio CD';
   const mb=document.createElement('button');mb.className='mp-dmain';mb.textContent='▶ Play “'+name+'”';mb.title=ts.length+' tracks, '+discTime(ts.reduce((a,t)=>a+(+t.seconds||0),0));
   const all=go=>{d.remove();const L=W.mediaList(),items=ts.map(t=>discTrackItem(dr.dev,info,t));const at=L.length;W.mediaAdd(items,false);W.mediaPlay(at+go)};
   mb.onclick=()=>all(0);box.appendChild(mb);
   ts.forEach((t,i)=>box.appendChild(row('🎵',t.n+'. '+(t.title||'Track '+t.n),discTime(t.seconds)+(t.performer&&t.performer!='\t'?' · '+t.performer:''),()=>all(i))))}
  else box.append(para(info.why||'This disc cannot be played here.'))}
 return d}
/* the Media Player with its Disc button (the installed system only), and mediaDisc(dev): the player opened on a drive's disc
   (for item 3's AutoPlay) */
(function(){if(typeof media!='function')return;const o=media;media=function(initial){const dv=initial&&typeof initial=='object'&&!Array.isArray(initial)&&discOkDev(initial.disc)?initial.disc:null;
 const W=o(dv?undefined:initial);try{const add=W&&W.body&&W.body.querySelector('.mp-add');
  if(add&&typeof RD!='undefined'&&RD&&!add.querySelector('.odisc')){const b=document.createElement('button');b.className='odisc';b.textContent='💿 Disc';b.title='Play a DVD or an audio CD';b.onclick=()=>discView(W);add.insertBefore(b,add.querySelector('.mclr'))}
  W.onNow=it=>discBar(W,it);if(dv)discView(W,dv)}catch(e){console.warn(e)}return W}})();
function mediaDisc(dev){return media({disc:dev})}
/* ---- step 4: the disc's menus ---- */
/* the "Disc menu" button beside Play */
function discMenuOffer(W,d,box,dev,label){const b=document.createElement('button');b.className='mp-dmenu';b.textContent='☰ Disc menu';b.title='Play “'+label+'” from its start, with its own menus';
 b.onclick=()=>{d.remove();W.mediaAdd([discMenuItem(dev,label)])};box.appendChild(b)}
function discMenuItem(dev,label){const it={kind:'video',local:true,live:true,seconds:0,disc:{dev,menu:1},name:(label||'DVD')+' — Disc menu'};it.resolve=()=>discLink(dev,it.disc);return it}
/* a key for the menu stream that is playing (its link: the item's /dsc/ID); x and y in thousandths of the picture */
function discKey(it,k,x,y){if(!it||!it.disc||!it.disc.menu||!/^\/dsc\/[0-9a-f]{32}$/.test(it.src||''))return Promise.resolve(null);
 return rdPost('discs/key?link='+it.src.slice(5)+'&key='+k+(x!=null?'&x='+x+'&y='+y:'')).catch(e=>{console.warn(e);return null})}
/* where in the picture (thousandths) a point on the <video> is, its letterbox left out; null outside the picture */
function discPoint(v,e){const r=v.getBoundingClientRect(),vw=v.videoWidth,vh=v.videoHeight;if(!vw||!vh||!r.width||!r.height)return null;
 const sc=Math.min(r.width/vw,r.height/vh),cw=vw*sc,ch=vh*sc,fx=(e.clientX-r.left-(r.width-cw)/2)/cw,fy=(e.clientY-r.top-(r.height-ch)/2)/ch;
 return fx<0||fx>1||fy<0||fy>1?null:[Math.round(fx*1000),Math.round(fy*1000)]}
/* the bar while the disc plays from its menu: the arrows and OK, Menu, Title menu, the chapters; the keyboard and the picture */
function discMenuBar(W,it,b){const btn=(t,k,tip)=>{const x=document.createElement('button');x.className='mp-dkey';x.dataset.key=k;x.textContent=t;x.title=tip;x.onclick=()=>discKey(it,k);b.appendChild(x);return x};
 btn('▲','up','Up');btn('▼','down','Down');btn('◀','left','Left');btn('▶','right','Right');btn('OK','enter','Choose the highlighted button (Enter)');
 btn('Menu','menu','The disc\'s menu (from a menu: back to where the disc was)');btn('Title menu','title','The disc\'s title menu');btn('⏮ Chapter','prev','The chapter before');btn('Chapter ⏭','next','The next chapter');
 if(W.__discKeys)return;W.__discKeys=1;
 const cur=()=>{const v=W.body.querySelector('video.mp-video'),L=W.mediaList();return{v,it:L.find(x=>x.disc&&x.disc.menu&&v&&x.src&&v.getAttribute('src')==x.src)}};
 const K={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Enter:'enter'};
 if(!W.el.hasAttribute('tabindex'))W.el.tabIndex=-1;
 W.el.addEventListener('keydown',e=>{const k=K[e.key];if(!k||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)||e.target.tagName=='BUTTON'&&k=='enter')return;const c=cur();if(!c.it)return;e.preventDefault();e.stopPropagation();discKey(c.it,k)},true);
 let lastH=0,lastP='';
 W.body.addEventListener('click',e=>{const c=cur();if(!c.it||e.target!==c.v)return;W.el.focus({preventScroll:true});const p=discPoint(c.v,e);if(p){e.preventDefault();discKey(c.it,'click',p[0],p[1])}},true);
 W.body.addEventListener('mousemove',e=>{const c=cur();if(!c.it||e.target!==c.v)return;const t=Date.now();if(t-lastH<150)return;const p=discPoint(c.v,e);if(!p)return;const s=p.join();if(s==lastP)return;lastH=t;lastP=s;discKey(c.it,'hover',p[0],p[1])})}
