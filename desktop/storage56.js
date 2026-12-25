/* ===== 1.5.6 (1.5.5's plan, items 4 and 5): what fills the disk, and the Trash's size and age =====
   Settings › Storage and backup gets "On this computer's disk": rudolfd's storage-measure counts each place once
   (GET storage, POST storage/measure; a Steam library takes a few seconds), largest first, each with what can be done
   about it. The page measures again when the last count is over 10 minutes old, and on "Measure again". The "disk
   almost full" notification opens it.
   The Trash shows its total size (its window and the desktop's tooltip; large files at their size on the disk), and
   each account can have items deleted for good once they are older than 1, 14, 30 or 60 days (bd95trauto:<id>,
   Never by default): checked at sign-in and every hour, with one notification a day at most. */
window.__storage56=1;
/* sizes in the Trash: a file kept on the disk counts at its own size, not at the size of its reference */
trSize=function(v){if(isDir(v))return Object.values(v).reduce((a,x)=>a+trSize(x),0);const s=sizeOf(v);return s>0?s:String(v).length};
const trTotal=()=>TR.reduce((a,x)=>a+trSize(x.v),0);
{const _b=trBadge;trBadge=function(){_b();const d=document.querySelector('.ic.tr'),n=trAllN();if(!d||!n)return;   /* (1.6.4 Part 20, item 5: with the drives' Trash, trash64.js) */
 const t=n+(n==1?' item':' items')+' in the Trash ('+fmtB(trTotal()+trdBytes())+')';if(d.dataset.noted)d.dataset.t0=t;else d.title=t}}
/* the Trash window's status line says the total too (TRW: the open Trash windows, redrawn on each change) */
{const _t=trash;trash=A.trash=function(){const r=_t.apply(this,arguments);const W=wins.at(-1);const st=W&&W.body.querySelector('.st');
 if(st){const f=()=>{if(!trAllN()||!/^\d+ item\(s\)/.test(st.textContent))return;   /* (the count's line only: a message said after an action is left as it is) */const base=st.textContent.split('  ·  ')[0].split(' · ').filter(x=>!/B$/.test(x)).join(' · ');
  st.textContent=base+' · '+fmtB(trTotal()+trdBytes())+'  ·  '+(trAutoDays()?'Items older than '+trAutoDays()+(trAutoDays()==1?' day':' days')+' are deleted for good.':'Items stay here until you delete them forever.')};
  f();TRW.add(f);const sel=W.body.querySelector('.tl');if(sel)sel.addEventListener('click',()=>setTimeout(f,0));const oc=W.onclose;W.onclose=()=>{TRW.delete(f);oc&&oc()}}return r}}
/* emptying old items */
const trAutoK=()=>'bd95trauto:'+uid();
const trAutoDays=()=>USER&&USER.r!='guest'?(+ld(trAutoK(),0)||0):0;
function trAutoEmpty(now){if(!USER)return 0;const days=trAutoDays();if(!days)return 0;now=now||Date.now();const cut=now-days*864e5;
 const before=TR.length;for(let i=TR.length-1;i>=0;i--)if((TR[i].t||now)<cut)TR.splice(i,1);const n=before-TR.length;if(!n)return 0;trSave();
 const lk='bd95trautoN:'+uid();if(now-(+ld(lk,0)||0)>864e5-6e4){svj(lk,now);notify('Old items deleted from the Trash',`${n} item${n==1?' was':'s were'} in the Trash for over ${days} day${days==1?'':'s'}. Settings › Storage and backup decides how long items stay.`,{action:()=>settings('stor')})}
 return n}
(function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();setTimeout(()=>{try{trAutoEmpty()}catch(e){}},4000)}})();
setInterval(()=>{try{trAutoEmpty()}catch(e){}},36e5);
/* "the disk is almost full" opens the page that says what fills it */
{const _n=notify;notify=function(t,b,o){if(t=='The disk is almost full'&&o&&RD)o=Object.assign({},o,{action:()=>settings('stor')});return _n.call(this,t,b,o)}}
/* the section on the page */
/* 1.6.4 (the owner, 2026-12-23): one bar for the whole disk, a colour for each kind of thing on it, and a legend. An account's
   folder was one line, "Your files", whatever was in it (on the ThinkPad 74 GB of a program's folder, Steam and Windows apps read
   as "Desktop, Documents, Pictures, Music and Videos"); storage-measure now tells them apart. STOR_GROUPS: the bar's parts and the
   legend, in this order always (a colour belongs to its kind, wherever it is and however large); each line of the table has its
   group's colour. Eight colours at most can be told apart, so lines of a kind share one; what is nobody's in particular is grey,
   and free space is the empty bar. The colours are styles25.css's --sg-*, with their own steps for the dark theme. */
const STOR_GROUPS=[['files','Your files'],['downloads','Downloads'],['linux','Linux apps'],['steam','Steam\'s games'],['wine','Windows apps'],['emu','Emu\'s games'],['system','The system'],['trash','The Trash'],['others','Other accounts'],['rest','Everything else']];
const STOR_LINES=[['files','📄','Your files','Desktop, Documents, Pictures, Music and Videos','files'],['home','📁','Other folders in your home','folders that you or a program put beside them','files'],
 ['others','👥','Other accounts\' files','','others'],['downloads','⬇️','Downloads','yours, and what Linux apps download','downloads'],
 ['trash','🗑️','The Trash','files waiting until the Trash is emptied','trash'],['flatpak','🐧','Linux apps','App Store apps and their data','linux'],['steam','🎮','Steam\'s games','inside the Steam app','steam'],
 ['wine','🪟','Windows apps','programs for Windows and what they keep','wine'],
 ['debian','🐧','Linux (Debian)','.deb packages and Windows programs (Wine)','linux'],['games','🕹️','Emu\'s games','','emu'],['ai','🦌','Blitzen\'s model','the offline assistant','system'],
 ['updates','🔄','The system','Rudolf OS, and its spare copy for updates and going back','system'],['appdata','🧩','Apps\' settings and caches','what apps keep in your home folder','rest'],
 ['rest','⚙️','Everything else','the browser\'s cache, settings and logs','rest']];
/* what is the signed-in account's own, line by line; the other accounts' whole folders are one line (each thing counted once) */
const STOR_MINE=[['files','files'],['home','home'],['appdata','appdata'],['wine','wine'],['trash','trash'],['downloads','downloads'],['steam','steam'],['games','games'],['flatpak','linux']];
function storLines(res){const it=res.items||{},me=(res.accounts||[]).find(a=>typeof HD!='undefined'&&a.id==HD.acct),others=(res.accounts||[]).filter(a=>a!==me);
 const v={...it};v.others=0;if(me)STOR_MINE.forEach(([k,ak])=>{const o=others.reduce((a,x)=>a+(+x[ak]||0),0);v[k]=Math.max(0,(+it[k]||0)-o);v.others+=o});
 return STOR_LINES.map(([k,i,l,s,g])=>({k,i,l,s,g,b:+v[k]||0})).filter(x=>x.b>0).sort((a,b)=>b.b-a.b)}
/* the bar's parts: each group's lines added up, in the groups' own order; nothing for a group with nothing in it */
function storParts(L){return STOR_GROUPS.map(([g,l])=>({g,l,b:L.filter(x=>x.g==g).reduce((a,x)=>a+x.b,0)})).filter(x=>x.b>0)}
const storPct=(b,t)=>{const p=t?b/t*100:0;return p>=10?Math.round(p)+' %':p>=.1?p.toFixed(1)+' %':'under 0.1 %'};
function storAction(k){
 if(k=='files'||k=='home')return['Open',()=>explorer(homePath())];
 if(k=='downloads')return['Open',()=>explorer(downloadsPath())];
 if(k=='trash')return['Open the Trash',()=>trash()];
 if(k=='flatpak')return['Manage',()=>{const W=appStore();const b=W&&W.body.querySelector(".tmtabs button[data-t='linux']");b&&b.click()}];
 if(k=='steam'){const s=Object.keys(APPS).find(x=>/^lx:.*valvesoftware\.Steam/i.test(x));return s?['Open Steam',()=>launch(s)]:null}
 if(k=='debian'||k=='wine')return['Manage',()=>settings('apps')];
 if(k=='games'){const e=Object.keys(APPS).find(x=>APPS[x].name=='Emu');return e?['Open Emu',()=>launch(e)]:null}
 return null}
async function storDisk(box){if(!RD)return;box.innerHTML=ttUi`<h4 class='sh4'>On this computer's disk</h4><div class='msg sdm'>Measuring…</div><div class='stbar sdb' role='img' aria-label='What fills the disk'></div><div class='stleg'></div><table class='tmt sdt'><tbody></tbody></table><div class='rmrow' style='justify-content:flex-start'><button class='sda'>Measure again</button></div>`;
 const q=s=>box.querySelector(s),msg=q('.sdm');let alive=true;
 const show=j=>{const r=j&&j.result;if(!r){msg.textContent=j&&j.measuring?'Measuring… (a large Steam library takes a little while)':'Not measured yet.';return}
  const d=r.disk||{};
  msg.textContent=`${fmtB(d.used||0)} used of ${fmtB(d.total||0)} · ${fmtB(d.free||0)} free · measured ${new Date(r.time*1000).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`+(j.measuring?' · measuring again…':'');
  const tb=q('.sdt tbody');tb.replaceChildren();const L=storLines(r),max=L.length?L[0].b:1;
  /* the bar: a part for each group, as wide as its share of the whole disk (3 px at least, so a small one can be seen and pointed at); the legend in the same order, then the free space */
  const bar=q('.sdb'),leg=q('.stleg'),P=storParts(L);bar.replaceChildren();leg.replaceChildren();
  const lg=(g,l,b)=>{const e=document.createElement('span');e.className='stlg';e.dataset.g=g;e.innerHTML=ttUi`<i></i><span></span><b></b>`;e.children[0].className='sg-'+g;e.children[1].textContent=l;e.children[2].textContent=fmtB(b);leg.appendChild(e)};
  P.forEach(x=>{const e=document.createElement('div');e.className='stseg sg-'+x.g;e.dataset.g=x.g;e.style.width=(d.total?x.b/d.total*100:0)+'%';e.title=`${x.l}: ${fmtB(x.b)} (${storPct(x.b,d.total)} of the disk)`;bar.appendChild(e);lg(x.g,x.l,x.b)});
  lg('free','Free',d.free||0);bar.setAttribute('aria-label','What fills the disk: '+P.map(x=>`${x.l} ${fmtB(x.b)}`).join(', ')+`, free ${fmtB(d.free||0)}`);
  L.forEach(x=>{const tr=tb.insertRow();tr.dataset.k=x.k;const c1=tr.insertCell(),c2=tr.insertCell(),c3=tr.insertCell(),c4=tr.insertCell();
   c1.innerHTML=ttUi`<span></span> <b></b><br><small style='opacity:.7'></small>`;c1.querySelector('span').textContent=x.i;c1.querySelector('b').textContent=x.l;c1.querySelector('small').textContent=x.s;
   c2.innerHTML=ttUi`<div class='stbar' style='min-width:80px;height:8px'><div class='stfill'></div></div>`;c2.querySelector('.stfill').classList.add('sg-'+x.g);c2.querySelector('.stfill').style.width=Math.max(1,x.b/max*100)+'%';
   c3.textContent=fmtB(x.b);c3.style.textAlign='right';const a=storAction(x.k);if(a){const b=document.createElement('button');b.textContent=a[0];b.onclick=a[1];c4.appendChild(b)}})};
 const poll=async(start)=>{let j=null;try{j=start?await rdPost('storage/measure'):await rd('storage')}catch(e){msg.textContent='Could not measure: '+e.message;return}
  if(!alive||!box.isConnected)return;show(j);if(j.measuring)setTimeout(()=>poll(false),1500)};
 q('.sda').onclick=()=>poll(true);
 let j=null;try{j=await rd('storage')}catch(e){}const old=!j||!j.result||Date.now()/1000-j.result.time>600;show(j);poll(old)}
{storPanel=__after(storPanel,function(c){if(!RD)return;
 const ta=document.createElement('div');ta.className='tra56';
 ta.innerHTML=ttUi`<h4 class='sh4'>The Trash</h4><p class='msg tras'></p><label>Delete items in the Trash for good once they are older than <select class='trad'><option value='0'>Never</option><option value='1'>1 day</option><option value='14'>14 days</option><option value='30'>30 days</option><option value='60'>60 days</option></select></label>`;
 ta.querySelector('.tras').textContent=TR.length?`${TR.length} item${TR.length==1?'':'s'} in your Trash, ${fmtB(trTotal())}.`:'Your Trash is empty.';
 const sel=ta.querySelector('.trad');sel.value=String(trAutoDays());sel.disabled=!USER||USER.r=='guest';sel.onchange=()=>{svj(trAutoK(),+sel.value);const n=trAutoEmpty();ta.querySelector('.tras').textContent=(n?n+' old item'+(n==1?' was':'s were')+' deleted. ':'')+(TR.length?`${TR.length} item${TR.length==1?'':'s'} in your Trash, ${fmtB(trTotal())}.`:'Your Trash is empty.')};
 const dk=document.createElement('div');dk.className='sd56';
 const bk=[...c.querySelectorAll('h4.sh4')].find(h=>/Backup/.test(h.textContent));if(bk){c.insertBefore(dk,bk);c.insertBefore(ta,bk)}else{c.appendChild(dk);c.appendChild(ta)}
 storDisk(dk)},"storage56.js");}
/* (1.6.3 Part 3, PR 7b) the native Settings' Storage and backup: what the page itself knows (the browser storage's estimate, the account's
   files in C:, the Trash, the Downloads kept on the disk), worked out by the native desktop's hidden page and kept in the page's storage
   (bd95stor:<id>, rudolfd's copy), which the native page reads; storDo: Empty the Trash, the old items' rule, a download's Delete */
async function storSnap(){const si=await storageInfo();let pers=false;try{pers=await navigator.storage.persisted()}catch(e){}
 const h=USER?node(homePath()):null,home=[];let un=0;
 /* (F2: the words of each line as the page has them, hdRow; un: folders not read or counted yet; cnt: the counts, for the next page that asks) */
 try{hdCntIn((ld('bd95stor:'+uid(),null)||{}).cnt)}catch(e){}
 if(h)Object.keys(h).forEach(k=>{const st=isDir(h[k])?folderStats(h[k]):{bytes:sizeOf(h[k]),files:1,unread:0};un+=st.unread;home.push([k,st.files,st.bytes,...hdRow(h[k])])});
 let dl=null;try{if(typeof dlOn=='function'&&dlOn())dl=dlWalk(dlCDir(),downloadsPath(),[]).map(x=>{const i=dlRefInfo(x.v)||{};return[x.path.slice(downloadsPath().length).join('\\'),i.s||0]})}catch(e){}
 return{t:Date.now(),used:si.used,quota:si.quota,pers,idb:!!(IDB&&IDB.db),home,un,cnt:hdCntOut(),trN:TR.length,trB:TR.reduce((a,x)=>a+trSize(x.v),0),dl,trAuto:trAutoDays(),guest:!USER||USER.r=='guest',
  steam:Object.keys(APPS).find(x=>/^lx:.*valvesoftware\.Steam/i.test(x))||'',emu:Object.keys(APPS).find(x=>APPS[x].name=='Emu')||'',dups:typeof dupWindow=='function'}}
async function storDo(op,p){if(!USER)return;let n=null;
 if(op=='emptytrash'){TR.length=0;trSave();notify('Trash emptied','',{snd:'trash'})}
 else if(op=='trauto')n=trAutoEmpty();
 else if(op=='count'){try{hdCntIn((ld('bd95stor:'+uid(),null)||{}).cnt);await hdCount(homePath())}catch(e){}}   /* (F2: Count the folders not opened yet) */
 else if(op=='clipclear'){if(typeof CLIPH!='undefined')CLIPH=[];return}   /* (Settings › Privacy › Clear clipboard history: the hidden page's) */
 /* (Settings › Security: Scan now (its result in bd95avscan:<id>), Quarantine all, a quarantined file's Restore, as secPanelS does them) */
 else if(op=='avscan'){const found=[];let cnt=0;const walk=(n,pp)=>{for(const k in n){const v=n[k];if(isDir(v))walk(v,[...pp,k]);else if(typeof v=='string'){cnt++;const th=avScan(k,v);if(th.length)found.push({p:[...pp,k],th})}}};walk(fs,[]);
  SLOG.scan={t:Date.now(),files:cnt,threats:found.length};logEvt('av',`Scan finished: ${cnt} files, ${found.length} threat${found.length==1?'':'s'}`);
  svj('bd95avscan:'+uid(),{t:Date.now(),files:cnt,found:found.map(f=>({p:f.p.join('\\'),th:f.th.join(', '),path:f.p,ths:f.th}))});return}
 else if(op=='avquar'){const r=ld('bd95avscan:'+uid(),null);if(r&&Array.isArray(r.found)){r.found.forEach(f=>{if(Array.isArray(f.path))quarantineFile(f.path,f.ths||[])});r.found=[];svj('bd95avscan:'+uid(),r)}return}
 else if(op=='qrestore'){const it=QUAR[+p];if(!it)return;const d=node(it.from)||fs['C:'];let n2=it.n;if(n2 in d){for(let i=2;;i++){n2=it.n.replace(/(\.[^.]*)?$/,' ('+i+')$1');if(!(n2 in d))break}}
  d[n2]=it.data;fsSave();QUAR.splice(+p,1);saveQ();logEvt('av','Restored '+n2+' from quarantine');return}
 else if(op=='dldel'&&p){const path=downloadsPath().concat(String(p).split('\\'));if(path.slice(downloadsPath().length).some(x=>!x||x=='..'))return;trashPut([path])}
 const s=await storSnap();s.op=op;if(n!=null)s.trDel=n;svj('bd95stor:'+uid(),s)}
