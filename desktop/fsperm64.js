/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 3): Properties › Permissions =====
   File Explorer's Properties (files25.js: a file of C:\ and one on a drive) has two tabs: General, as before, and Permissions: whose the
   file or folder is, its group, what the owner, the group and everyone may do with it (read, write, run; a folder: read, write, open),
   and what the account signed in may. All of it is rudolfd's (GET fs/perm, rudolfd-fsperm.inc) and shown as it answers:
   - "perms":false: nothing is offered, only its reason (a FAT, exFAT or NTFS drive, a network share, a phone, a link).
   - "change":"no": everything greyed, with its reason (the system's folders, another account's, a Guest, a pipe, a hard link).
   - "change":"own": the account's own file: changed at once; another owner, or a group the account is not in, asks an administrator.
   - "change":"admin": the desktop's administrator prompt (elevate, {cred}) when Apply is pressed.
   Apply sends only what changed (POST fs/perm, JSON). rudolfd decides who must allow it: 403 with "prompt":"admin" opens the prompt, and
   the same change goes again with the name and password (or "fp:" and a finger's answer) typed there, which are kept nowhere; a password
   rudolfd refuses is said, as is any other answer, and what was chosen stays chosen. Its answer, the file as it is then, is what is shown.
   One file or folder at a time: a folder's change is that folder's alone (said under the table).
   C:\'s files are the account's home on the disk (home56.js, cfold64.js): the path rudolfd knows is made from the same names. What is
   not on the disk (a Guest's files, a computer whose accounts have no folder there) has no permissions, and the tab says so. The web
   edition has no rudolfd, so no tab. ===== */
{const st=document.createElement('style');st.textContent=`.pmpane .ptab select{width:240px;max-width:100%}.pmpane .ptab td{vertical-align:middle}.pmpane .ptab td:first-child{white-space:nowrap}.apw .appane .pt{background:none;border:0;padding:0}.pmgrid{border-collapse:collapse;margin:12px 0 4px}.pmgrid th{font-weight:600;padding:3px 14px;text-align:center}
.pmgrid td,.pmgrid tbody th{padding:4px 14px;text-align:center;border-top:1px solid var(--bd,#d1d5db)}.pmgrid tbody th{text-align:left;font-weight:400;padding-left:0}.pmgrid input{margin:0;vertical-align:middle}
.pmwhy{margin:0 0 10px;padding:8px 10px;border:1px solid var(--bd,#d1d5db);border-radius:6px}.pmmsg{min-height:17px;margin:8px 0}.pmmsg.bad{color:#b91c1c}html.dark .pmmsg.bad{color:#fca5a5}.pmbtns{display:flex;justify-content:flex-end;gap:6px}`;document.head.appendChild(st)}
/* where rudolfd has a file or folder of C:\: {path}, or {why}: it is not on the disk */
function permOfC(path){const up=x=>String(x).toUpperCase();
 if(typeof hdOn=='function'&&hdOn()){const h=homePath(),root=HD_ROOT+HD.acct,at=r=>({path:r.length?root+'/'+hdRel(r):root});
  if(path.length>=h.length&&h.every((x,i)=>up(path[i])==up(x)))return at(path.slice(h.length));
  if(typeof CF=='object'&&CF.on&&!CF.guest&&up(path[1]||'')!='USERS')return at(CF.home?path.slice(1):[CF_DIR,...path.slice(1)]);
  if(up(path[1]||'')=='USERS')return{why:'Another account’s folder: its permissions are seen and changed from that account.'}}
 return{why:USER&&USER.r=='guest'?'Guest’s files are gone at the sign-out, and have no permissions of their own.':'This is kept in the desktop’s own storage, not as a file on a drive, so it has no permissions of its own.'}}
/* fs/perm asked or changed: {status, j}; never throws */
async function permReq(path,grant,body){try{const r=await fetch('/api/'+'fs/perm?path='+encodeURIComponent(path)+(grant?'&grant='+encodeURIComponent(grant):''),{method:body?'POST':'GET',headers:{'X-Rudolf-Token':RD.token},body:body?JSON.stringify(body):undefined});
  return{status:r.status,j:await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}))}}catch(e){return{status:0,j:{ok:false,error:'Rudolf OS’s system service did not answer. Try again.'}}}}
/* a reason or an error of rudolfd's as a sentence */
const permSay=t=>{t=String(t||'It could not be done.').trim();t=t[0].toUpperCase()+t.slice(1);return/[.!?]$/.test(t)?t:t+'.'};
const permAcct=id=>{const a=id&&ACCTS.find(x=>x.id==id);return a?a.n:''};
/* who: the owner's or the group's {user|group, account, uid|gid} */
function permWho(w,group){const n=w[group?'group':'user'],a=permAcct(w.account);
 if(a)return group?a+'’s group':a+(USER&&w.account==USER.id?' (you)':'');
 if(n=='rudolf')return group?'Every account':'Rudolf OS (no one account)';if(n=='root')return'The system (root)';
 return n||(group?'Group ':'User ')+(group?w.gid:w.uid)}
/* W's contents become the tab General, beside Permissions. o: {path, why, dir, name, grant} */
function permTabs(W,o){const gen=document.createElement('div'),pane=document.createElement('div'),tabs=document.createElement('div');
 gen.append(...W.body.childNodes);gen.className='appane';pane.className='appane pmpane';tabs.className='aptabs';tabs.setAttribute('role','tablist');
 /* 1.6.4 Part 23 item 8: a folder inside the account's own home also gets Sharing (desktop/share164.js) */
 const sh=(typeof share164Eligible=='function'&&share164Eligible(o.fpath))?document.createElement('div'):null;if(sh)sh.className='appane pmpane';
 const PS=sh?[gen,pane,sh]:[gen,pane],TS=sh?['General','Permissions','Sharing']:['General','Permissions'];
 W.body.style.cssText='';W.body.classList.add('apw');W.body.append(tabs,...PS);let read=false,readSh=false;
 const show=n=>{PS.forEach((p,i)=>{const on=i==n,b=tabs.children[i];p.style.display=on?'':'none';b.classList.toggle('on',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1});
  if(n==1&&!read){read=true;permPane(W,pane,o)}if(n==2&&!readSh&&sh){readSh=true;share164Pane(W,sh,o)}};
 TS.forEach((t,i)=>{const b=document.createElement('button'),p=PS[i];b.textContent=t;b.setAttribute('role','tab');p.setAttribute('role','tabpanel');p.setAttribute('aria-label',t);b.onclick=()=>show(i);
  b.onkeydown=e=>{if(e.key=='ArrowLeft'||e.key=='ArrowRight'){e.preventDefault();const j=(i+(e.key=='ArrowRight'?1:TS.length-1))%TS.length;show(j);tabs.children[j].focus()}};tabs.appendChild(b)});
 show(0)}
async function permPane(W,pane,o){const live=()=>W.el.isConnected;let j=null,busy=false;
 const foot=(...b)=>{const f=document.createElement('div');f.className='pmbtns';b.forEach(([t,c,fn])=>{const x=document.createElement('button');x.textContent=t;x.className=c;x.onclick=fn;f.appendChild(x)});return f};
 const close=['Close','pmc',()=>W.close()];
 const only=(t,again)=>{pane.replaceChildren();const p=document.createElement('p');p.className='pmwhy';p.setAttribute('role','status');p.textContent=t;pane.append(p,again?foot(['Try again','pmr',load],close):foot(close))};
 async function load(){if(!o.path)return only(o.why);
  pane.replaceChildren();const w=document.createElement('p');w.setAttribute('role','status');w.textContent='Reading the permissions…';pane.appendChild(w);
  /* (a file of C:\ just made or changed is written to the disk first) */
  try{fsFlush();if(typeof HD=='object')await HD.chain}catch(e){}
  const r=await permReq(o.path,o.grant);if(!live())return;if(!r.j.ok)return only(permSay(r.j.error),true);j=r.j;draw()}
 function draw(msg){if(!j.perms)return only(permSay(j.why));
  const no=j.change=='no',dir=!!j.dir,m=j.mode.slice(-3).split('').map(Number),sp=+j.mode.slice(0,-3)||0;pane.replaceChildren();
  if(j.why){const p=document.createElement('p');p.className='pmwhy';p.textContent=permSay(j.why);pane.appendChild(p)}
  const t=document.createElement('table');t.className='ptab';t.style.marginTop='0';const row=(a,b)=>{const r=t.insertRow();r.insertCell().textContent=a;const c=r.insertCell();typeof b=='string'?c.textContent=b:c.appendChild(b);return c};
  /* the owner and the group: whom rudolfd says it may be given to, and who has it now */
  const pick=(now,list,group)=>{const k=group?'group':'user',s=document.createElement('select');s.className=group?'pmg':'pmo';s.setAttribute('aria-label',group?'Group':'Owner');s.disabled=no;
   if(!(list||[]).some(x=>x[k]==now[k])){const p=document.createElement('option');p.value='';p.textContent=permWho(now,group);s.appendChild(p)}
   (list||[]).forEach(x=>{const p=document.createElement('option');p.value=x[k];p.textContent=permWho(x,group);s.appendChild(p)});
   s.value=(list||[]).some(x=>x[k]==now[k])?now[k]:'';s.dataset.was=s.value;s.onchange=upd;return s};
  const so=pick(j.owner,j.owners,false),sg=pick(j.group,j.groups,true);row('Owner',so);row('Group',sg);
  const y=j.you||{},can=[y.read&&(dir?'see what is in it':'read it'),y.write&&(dir?'change what is in it':'change it'),y.run&&(dir?'open it':'run it')].filter(Boolean);
  row('You may',can.length?can.length>1?can.slice(0,-1).join(', ')+' and '+can.at(-1):can[0]:'do nothing with it');
  const g=document.createElement('table');g.className='pmgrid';g.setAttribute('aria-label','Permissions');const hr=g.createTHead().insertRow();['','Read','Write',dir?'Open':'Run'].forEach(x=>{const h=document.createElement('th');h.scope='col';h.textContent=x;hr.appendChild(h)});
  const tb=g.createTBody(),cks=['Owner','Group','Everyone'].map((n,i)=>{const r=tb.insertRow(),h=document.createElement('th');h.scope='row';h.textContent=n;r.appendChild(h);
   return[4,2,1].map((v,k)=>{const c=document.createElement('input');c.type='checkbox';c.checked=!!(m[i]&v);c.disabled=no;c.setAttribute('aria-label',n+': '+['read','write',dir?'open':'run'][k]);c.onchange=upd;r.insertCell().appendChild(c);return c})});
  const note=document.createElement('div');note.className='apnote';
  note.textContent=dir?'Read: see what is in it. Write: add, rename and delete in it. Open: go into it. Only this folder changes: what is in it keeps its own permissions.':'Read: see what it holds. Write: change it. Run: start it as a program.';
  const s2=document.createElement('div');s2.className='apnote';s2.textContent=!dir&&sp?'This file also carries a mark to run as its owner or group, or a sticky mark. A change made here takes it away.':'';
  const say=document.createElement('div');say.className='pmmsg';say.setAttribute('role','status');const tell=(x,bad)=>{say.textContent=x;say.classList.toggle('bad',!!bad)};
  const f=foot(['Apply','pma pri',apply],close),ap=f.firstChild;
  const digits=()=>cks.map(r=>r.reduce((a,c,k)=>a+(c.checked?[4,2,1][k]:0),0)).join('');
  const want=()=>{const b={};if(digits()!=m.join(''))b.mode='0'+digits();if(so.value!=so.dataset.was)b.owner=so.value;if(sg.value!=sg.dataset.was)b.group=sg.value;return b};
  /* (what rudolfd will ask an administrator for, said before Apply; it decides, not this) */
  const asks=b=>j.change=='admin'||'owner'in b||('group'in b&&!(j.groups||[]).some(x=>x.group==b.group&&x.own));
  function upd(){const b=want(),n=Object.keys(b).length;ap.disabled=no||busy||!n;tell(!no&&n&&asks(b)?'🛡️ An administrator is asked when you press Apply.':'')}
  function lock(v){busy=v;[so,sg,...cks.flat()].forEach(x=>x.disabled=v||no);ap.disabled=v||no||!Object.keys(want()).length}
  async function apply(){const b=want();if(busy||no||!Object.keys(b).length)return;lock(true);tell('');const sv=setTimeout(()=>tell('Saving…'),400);
   let r=await permReq(o.path,'',b),who='';clearTimeout(sv);
   if(r.status==403&&r.j.prompt=='admin'){tell('');const cr=await elevate('Change the '+(b.owner||b.group?'owner, group or permissions':'permissions')+' of “'+o.name+'”',{cred:1});if(!live())return;
    if(!cr){lock(false);return tell('Nothing was changed: an administrator did not allow it.')}
    tell('Saving…');who=cr.n;r=await permReq(o.path,'',Object.assign({},b,{n:cr.n,p:cr.p}))}
   if(!live())return;
   if(!r.j.ok){lock(false);try{sfx('error')}catch(e){}return tell('Not changed: '+permSay(r.j.error),true)}
   busy=false;j=r.j;draw(who&&!(USER&&who==USER.n)?'Saved, with '+who+'’s permission.':'Saved.')}
  pane.append(t,g,note);if(s2.textContent)pane.appendChild(s2);pane.append(say,f);ap.disabled=true;if(msg){tell(msg);if(!pane.contains(document.activeElement))f.lastChild.focus()}}
 load()}
