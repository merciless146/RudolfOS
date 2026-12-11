/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 9, item 6): Settings › Apps › Windows programs' folders =====
   Built by Claude in Freebuff's place (the owner, 2026-12-07), on rudolfd's requests of Part 9, item 6 (rudolfd.c's debian/winefolders
   and debian/winefolder, run by rudolf-debian inside Debian as the account's user; rudolf-winecage.h has the walls):
   - a section after Linux (Debian 13), shown while Wine is installed: what the walls do; "Keep each Windows program to its own
     folders" (debian/winefolder?do=on|off, the account's own list); each Windows program -- a launcher Wine made, whose id is "u-"
     and its path under ~/.local/share/applications in hex, starting "wine/" -- with the folders given to it beside its Wine folder,
     each with Remove (do=remove&id=&path=), and "Add a folder…";
   - Add a folder…: File Explorer chooses the folder (explorerPick's o.folder; only the account's own folders, as they are on the
     disk), then the program may read it, or read and change it (do=add&id=&mode=r|w&path=, Linux's name for it: /home/rudolf/...).
     rudolf-debian checks the folder again, with every link followed, and its refusal is said as it gives it;
   - a folder given for a program that is no longer installed is listed under it, to be removed.
   Native Settings draws the same section (settings_apps.c wf_sec) and opens Add a folder… here, in a page of one action
   ("storgo wfadd ID"). Tests: iso/qt/shell2/winefold164_t.js; native: iso/qt/native/settings_t.js. ===== */
window.__winefold64=1;
const WF_HOME=[['DOCUMENTS','Documents'],['PICTURES','Pictures'],['DOWNLOADS','Downloads'],['DESKTOP','Desktop'],['MUSIC','Music'],['VIDEOS','Videos']];
const WF_ON="Each Windows program may use its own Wine folder and the folders given to it here. The rest of your files are refused to it.";
const WF_OFF="Off: Windows programs can read and change all of your files.";
const WF_NOLL="This system has no Landlock, so Windows programs cannot be kept to their folders: they do not start while this is on.";
function wfEl(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
/* a Windows program's launcher: one Wine made, ~/.local/share/applications/wine/... (rudolf-winecage.h wc_windows) */
function wfIsWin(id){const m=/^u-((?:[0-9a-f]{2})+)$/.exec(String(id||''));if(!m||m[1].length<10)return false;let s='';for(let i=0;i<10;i+=2)s+=String.fromCharCode(parseInt(m[1].substr(i,2),16));return s=='wine/'}
/* a folder of the page (the account's own, as it is on the disk) as Linux names it, or null */
function wfLinuxOf(p){if(!Array.isArray(p)||typeof homePath!='function')return null;
 for(const[k,r]of WF_HOME){const h=homePath(k);if(Array.isArray(h)&&p.length>=h.length&&h.every((x,i)=>String(p[i]).toUpperCase()==String(x).toUpperCase()))return '/home/rudolf/'+[r,...p.slice(h.length)].join('/')}return null}
/* a folder of the list as it is shown: the account's own from its name down (Documents\Games), a drive's as Linux names it */
function wfShow(path){const m=/^\/home\/rudolf\/(.+)$/.exec(String(path||''));return m?m[1].split('/').join('\\'):String(path||'')}
const wfWhat=f=>wfShow(f.path)+(f.mode=='w'?', to read and change':', to read');
/* the programs and their folders: each Windows program of Debian's apps, then a program of the list that is no longer installed */
function wfProgs(l,apps){const P=[],by=new Map();
 (apps||[]).filter(a=>wfIsWin(a.id)&&a.menu!==false).forEach(a=>{if(!by.has(a.id)){const x={id:a.id,name:a.name||a.id,f:[]};by.set(a.id,x);P.push(x)}});
 ((l&&l.folders)||[]).forEach(f=>{let x=by.get(f.id);if(!x){x={id:f.id,name:'A program no longer installed',gone:1,f:[]};by.set(f.id,x);P.push(x)}x.f.push(f)});return P}
async function wfList(){const l=await lxApi('debian/winefolders');let apps=[];try{apps=typeof debApps=='function'?await debApps():[]}catch(e){}return {l,apps}}
/* the section, after Linux (Debian 13)'s; d its .sp25 */
async function wfDraw(d){const h=wfEl('h4','sh4',"Windows programs' folders");d.replaceChildren(h,wfEl('div','msg','Checking…'));
 let L;try{L=await wfList()}catch(e){if(d.isConnected)d.replaceChildren(h,wfEl('div','msg','The list could not be read: '+e.message));return}
 if(!d.isConnected)return;const {l,apps}=L,on=l.on!==false,P=wfProgs(l,apps),kids=[h];
 kids.push(wfEl('div','msg',on?WF_ON:WF_OFF));if(on&&!l.landlock)kids.push(wfEl('div','msg',WF_NOLL));
 const lab=wfEl('label','chk'),cb=wfEl('input','wfon');cb.type='checkbox';cb.checked=on;lab.append(cb,' Keep each Windows program to its own folders');kids.push(lab);
 cb.onchange=async()=>{const want=cb.checked;cb.disabled=true;try{await lxApi('debian/winefolder?do='+(want?'on':'off'));d.__msg=want?'Windows programs are kept to their folders.':'Windows programs can now use all of your files.'}catch(e){cb.checked=!want;d.__msg=e.message}wfDraw(d)};
 if(!P.length)kids.push(wfEl('div','msg','No Windows programs are installed yet.'));
 else{const t=wfEl('table','tmt wftab'),tb=wfEl('tbody');t.append(tb);
  P.forEach((p,i)=>{const r=tb.insertRow();r.insertCell().textContent=p.name;const c=r.insertCell();
   if(p.gone)c.textContent='No longer installed: its folders can be removed.';
   else{const n=p.f.length,b=wfEl('button','wfa'+i,'Add a folder…');b.onclick=()=>wfAddDlg(p.id,p.name,()=>wfDraw(d));c.append((n?`Its Wine folder and ${n} more folder${n==1?'':'s'}:`:'Its Wine folder only.')+' ',b)}
   p.f.forEach((f,k)=>{const r2=tb.insertRow();r2.insertCell();const c2=r2.insertCell(),b=wfEl('button','wfr'+i+'_'+k,'Remove');
    b.onclick=async()=>{b.disabled=true;try{await lxApi('debian/winefolder?do=remove&id='+encodeURIComponent(p.id)+'&path='+encodeURIComponent(f.path));d.__msg=wfShow(f.path)+' is no longer given to '+p.name+'.'}catch(e){d.__msg=e.message}wfDraw(d)};
    c2.append(wfWhat(f)+' ',b)})});
  kids.push(t)}
 kids.push(wfEl('div','msg wfmsg',d.__msg||''));d.replaceChildren(...kids)}
/* Add a folder…: File Explorer chooses it, then how the program may use it; done(): the list changed */
async function wfAddDlg(id,name,done){if(!RD||!wfIsWin(id))return null;
 if(!name){try{const a=(typeof debApps=='function'?await debApps():[]).find(x=>x.id==id);name=a&&a.name}catch(e){}name=name||'this Windows program'}
 const pick=await explorerPick({mode:'open',folder:true,title:'Choose a folder',who:name,outside:true});if(!pick||!pick[0])return null;
 const lp=wfLinuxOf(pick[0]);if(!lp){notify("Windows programs' folders",'Choose one of your own folders: Documents, Pictures, Music, Videos, Downloads or the Desktop, or a folder inside one.',{kind:'error'});return null}
 const W=win('Give a folder to '+name,'📁',480,260),b=W.body;b.style.padding='14px';b.classList.add('wf64d');
 const s=wfEl('p',null,name+' may use this folder:'),f=wfEl('p','wff',wfShow(lp));f.style.fontWeight='600';
 const rr=wfEl('label','chk'),r1=wfEl('input','wfmr');r1.type='radio';r1.name='wfm';r1.checked=true;rr.append(r1,' To read its files');
 const rw=wfEl('label','chk'),r2=wfEl('input','wfmw');r2.type='radio';r2.name='wfm';rw.append(r2,' To read and change its files');rr.style.display=rw.style.display='block';
 const m=wfEl('div','msg wfdm'),bar=wfEl('div');bar.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px';
 const cl=wfEl('button',null,'Cancel'),go=wfEl('button','pri wfgo','Give it');bar.append(cl,go);cl.onclick=()=>W.close();
 b.append(s,f,rr,rw,m,bar);setTimeout(()=>{try{go.focus()}catch(e){}},50);
 return new Promise(res=>{W.onclose=()=>res(null);
  go.onclick=async()=>{m.textContent='';m.style.color='#dc2626';go.disabled=true;const mode=r2.checked?'w':'r';
   try{await lxApi('debian/winefolder?do=add&id='+encodeURIComponent(id)+'&mode='+mode+'&path='+encodeURIComponent(lp))}catch(e){go.disabled=false;m.textContent=e.message;return}
   notify("Windows programs' folders",name+' may now use '+wfShow(lp)+(mode=='w'?' (to read and change).':' (to read).'));W.onclose=null;W.close();res(lp);done&&done()}})}
/* Settings › Apps: after Linux (Debian 13), while Wine is installed */
if(typeof debWineCell=='function')debWineCell=__after(debWineCell,function(cell,st){if(!cell||!RD)return;const sec=cell.closest('.sp25');if(!sec)return;
 let d=sec.nextElementSibling;if(d&&!d.classList.contains('wf64'))d=null;
 if(!st||!st.wine){if(d)d.remove();return}
 if(!d){d=wfEl('div','sp25 wf64');sec.after(d)}wfDraw(d)},'winefold64.js');
