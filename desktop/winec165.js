/* ===== Rudolf OS 1.6.5: Wine's own C: drive in File Explorer (the owner's ThinkPad, 2026-12-26: "Wine's C: drive needs to be visible") =====
   A Windows program is installed into Wine's C: drive, the hidden folder .wine/drive_c of the account's home: File Explorer never showed
   it, so a program there (Starport GE, 213 MB) could not be found or deleted, and Properties of its shortcut on the desktop did not say
   where it leads. Now "Wine's C: drive" is under This computer, once Wine has made it, as any drive is: rudolfd's fs/places
   says where it is (kind "wine"), its fs/... requests do the work as the account's own user. What is deleted goes to the Trash. Wine's
   windows folder is read only, and the first folders are never deleted themselves (rudolfd-fsuser.inc).
   Properties of a Windows shortcut (.lnk) says where it leads, with a button to that folder. Tests: iso/qt/shell2/winec165_t.js, iso/qt/host/fsuser164_t.sh. ===== */
window.__winec165=1;
const WINEC={p:null,home:'',disk:'',boot:'',at:0,uid:null,q:null},WINEC_NAME='Wine’s C: drive';
/* where it is ('' when this account has none); asked again after half a minute, or for another account */
function winePlace(){const u=uid();if(WINEC.p!==null&&WINEC.uid===u&&Date.now()-WINEC.at<30000)return Promise.resolve(WINEC.p);if(WINEC.q&&WINEC.uid===u)return WINEC.q;
 if(WINEC.uid!==u){WINEC.p=null;WINEC.home=WINEC.disk=WINEC.boot=''}WINEC.uid=u;
 const q=WINEC.q=rd('fs/places').then(j=>{const g=k=>{const x=(j.places||[]).find(x=>x.kind==k);return x?String(x.path):''};if(WINEC.uid===u){WINEC.home=g('home');WINEC.disk=g('disk');WINEC.boot=g('boot')}return g('wine')},()=>'').then(p=>{if(WINEC.q===q){WINEC.q=null;WINEC.p=p;WINEC.at=Date.now()}return p});return q}
const wineRemote=(root,path)=>({dev:'wine',root,path:path||root,label:WINEC_NAME});
/* everything on the disk (the owner, 2026-12-26: "The file explorer needs to show everything that's on the disk. The portions hidden on
   purpose for security are not included in that"): the home with its hidden folders, and for an administrator the whole disk and the files the
   computer starts from. To look at and copy from, never to change: what a program or Rudolf OS itself keeps there breaks easily. rudolfd says
   what stays secret (keys, passwords, other accounts' files): it is listed with a lock, its name alone */
const DISK165={home:['🏠','Home, with hidden','Your home folder with what programs keep in it, in folders whose names begin with a dot. You can look at them and copy from them; to change your own files, open Home.'],
 disk:['🗄️','This disk','Everything Rudolf OS keeps on this computer’s disk: accounts, Linux (Debian), App Store apps, Blitzen’s model, spare copies of the system. You can look at it and copy from it, not change it. The small start-up (EFI) partition is apart.'],
 boot:['🚀','Start-up files','The files this computer starts Rudolf OS from. You can look at them and copy from them, not change them.']};
const disk165Remote=k=>({dev:'all-'+k,all:k,root:WINEC[k],path:WINEC[k],label:DISK165[k][1],ro:true});
/* a request for what is under one of them says that hidden files are wanted (all=1); every other request is as it was */
function disk165Q(u){const m=/^((?:\/api\/)?fs\/(?:list|read|tree|hash|copy)\?(?:path|from)=)([^&]*)(.*)$/.exec(u);if(!m||/[&]all=/.test(m[3]))return u;let p;try{p=decodeURIComponent(m[2])}catch(e){return u}
 const in_=r=>!!r&&(p==r||p.startsWith(r+'/'));if(WINEC.p&&in_(WINEC.p))return u;return in_(WINEC.home)||in_(WINEC.disk)||in_(WINEC.boot)||hidUnder(p)?u+'&all=1':u}
{const _rd=rd;rd=function(p,o){return _rd(typeof p=='string'?disk165Q(p):p,o)};if(typeof xfFetch==='function'){const _xf=xfFetch;xfFetch=function(u,...a){return _xf(typeof u=='string'?disk165Q(u):u,...a)}}}
/* above the files: what this place is; in the list: a lock for what is kept secret */
function disk165Bar(pn,after){const d=DISK165[pn.remote.all];if(!d)return;const b=document.createElement('div');b.className='xpart disk165';b.setAttribute('role','note');b.style.cssText='padding:6px 8px;font-size:12px;border-bottom:1px solid #0001';b.textContent=d[2]+' 🔒 marks what stays hidden for security.';after.after(b)}
const DISK165_SECRET='Hidden for security: passwords, keys, another account’s files, or something only the system may open.';
/* the rows in the sidebar, right under C: and Programs */
function wineSide(group,item,pn,open){if(!USER||USER.r=='guest')return;
 const put=p=>{if(!group.isConnected||group.querySelector('.wineside'))return;let after=[...group.children].find(c=>c.dataset&&c.dataset.lab=='Programs');
  const row=(ic,label,on,go,tip)=>{const d=item(ic,label,on,go);d.classList.add('wineside');d.title=tip;if(after)after.after(d);else group.appendChild(d);after=d};
  if(p)row('🍷',WINEC_NAME,!!(pn.remote&&pn.remote.dev=='wine'),()=>open(wineRemote(p)),'Where Windows programs are installed');
  for(const k of['home','disk','boot'])if(WINEC[k])row(DISK165[k][0],DISK165[k][1],!!(pn.remote&&pn.remote.all==k),()=>open(disk165Remote(k)),DISK165[k][2])};
 if(WINEC.p!==null&&WINEC.uid===uid())put(WINEC.p);winePlace().then(put)}
/* a Windows shortcut's target ([MS-SHLLINK]: the header, then LinkInfo's local path), or '' when it does not say one */
function lnkTarget(v){try{if(typeof v!='string'||v.length>200000)return'';let b;
  if(v.startsWith('data:')){const s=atob(v.slice(v.indexOf(',')+1));b=Uint8Array.from(s,c=>c.charCodeAt(0))}else b=Uint8Array.from(v,c=>c.charCodeAt(0)&255);
  const d=new DataView(b.buffer);if(b.length<76||d.getUint32(0,true)!=76||d.getUint32(4,true)!=0x21401)return'';
  const fl=d.getUint32(20,true);let o=76;if(fl&1)o+=2+d.getUint16(o,true);if(!(fl&2))return'';
  const n=d.getUint32(o,true),hs=d.getUint32(o+4,true),lf=d.getUint32(o+8,true);if(!(lf&1)||n<28||o+n>b.length)return'';const end=o+n;
  const ansi=k=>{let s='';for(let i=o+k;k>=28&&i<end&&b[i];i++)s+=String.fromCharCode(b[i]);return s},wide=k=>{let s='';for(let i=o+k;k>=28&&i+1<end;i+=2){const c=d.getUint16(i,true);if(!c)break;s+=String.fromCharCode(c)}return s};
  const uni=hs>=36,base=uni&&d.getUint32(o+28,true)?wide(d.getUint32(o+28,true)):ansi(d.getUint32(o+16,true)),suf=uni&&d.getUint32(o+32,true)?wide(d.getUint32(o+32,true)):ansi(d.getUint32(o+24,true));
  const p=(base+(suf&&!base.endsWith('\\')?'\\':'')+suf).trim();return/^[a-z]:\\[^\x00-\x1f]*$/i.test(p)?p:''}catch(e){return''}}
/* C:\users\rudolf\Game\Play.exe in Wine's C: -> {dir, name, there}: the names as they are on the disk (Windows does not mind their case);
   dir: the nearest folder of it that is there */
async function wineFind(root,win){const q=win.split('\\').slice(1).filter(Boolean);let at=root;
 for(let i=0;i<q.length;i++){let L;try{L=(await rd('fs/list?path='+encodeURIComponent(at))).items||[]}catch(e){return{dir:at,there:false}}
  const x=L.find(x=>x.name==q[i])||L.find(x=>x.name.toUpperCase()==q[i].toUpperCase());if(!x)return{dir:at,there:false};
  if(i==q.length-1)return x.dir?{dir:at+'/'+x.name,there:true}:{dir:at,name:x.name,there:true};if(!x.dir||x.bad)return{dir:at,there:false};at+='/'+x.name}
 return{dir:at,there:true}}
function wineLnkProps(W,path,v,t,btn){const r=t.insertRow(1),c1=r.insertCell(),c2=r.insertCell(),go=lnkTarget(v);c1.textContent='Leads to';c2.style.overflowWrap='anywhere';c2.className='lnkto';c2.textContent=go||'The shortcut does not say';
 if(!go||!/^c:/i.test(go))return;
 winePlace().then(async root=>{if(!root||!W.body.isConnected)return;const f=await wineFind(root,go);if(!W.body.isConnected)return;if(!f.there)c2.textContent=go+' (not there any more)';
  c2.appendChild(document.createElement('br'));const s=document.createElement('small');s.textContent='in '+WINEC_NAME;c2.appendChild(s);
  btn('Open its folder',()=>{const X=explorer();X.openRemote(wineRemote(root,f.dir))})})}
