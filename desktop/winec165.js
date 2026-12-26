/* ===== Rudolf OS 1.6.5: Wine's own C: drive in File Explorer (the owner's ThinkPad, 2026-12-26: "Wine's C: drive needs to be visible") =====
   A Windows program is installed into Wine's C: drive, the hidden folder .wine/drive_c of the account's home: File Explorer never showed
   it, so a program there (Starport GE, 213 MB) could not be found or deleted, and Properties of its shortcut on the desktop did not say
   where it leads. Now "Windows programs (Wine's C:)" is under This computer, once Wine has made it, as any drive is: rudolfd's fs/places
   says where it is (kind "wine"), its fs/... requests do the work as the account's own user. What is deleted goes to the Trash. Wine's
   windows folder is read only, and the first folders are never deleted themselves (rudolfd-fsuser.inc).
   Properties of a Windows shortcut (.lnk) says where it leads, with a button to that folder. Tests: iso/qt/shell2/winec165_t.js, iso/qt/host/fsuser164_t.sh. ===== */
window.__winec165=1;
const WINEC={p:null,at:0,uid:null,q:null},WINEC_NAME='Windows programs (Wine’s C:)';
/* where it is ('' when this account has none); asked again after half a minute, or for another account */
function winePlace(){const u=uid();if(WINEC.p!==null&&WINEC.uid===u&&Date.now()-WINEC.at<30000)return Promise.resolve(WINEC.p);if(WINEC.q&&WINEC.uid===u)return WINEC.q;
 if(WINEC.uid!==u)WINEC.p=null;WINEC.uid=u;
 const q=WINEC.q=rd('fs/places').then(j=>{const x=(j.places||[]).find(x=>x.kind=='wine');return x?String(x.path):''},()=>'').then(p=>{if(WINEC.q===q){WINEC.q=null;WINEC.p=p;WINEC.at=Date.now()}return p});return q}
const wineRemote=(root,path)=>({dev:'wine',root,path:path||root,label:WINEC_NAME});
/* its row in the sidebar, right under C: and Programs */
function wineSide(group,item,pn,open){if(!USER||USER.r=='guest')return;
 const put=p=>{if(!p||!group.isConnected||group.querySelector('.wineside'))return;const d=item(WINEC_NAME,!!(pn.remote&&pn.remote.dev=='wine'),()=>open(wineRemote(p)));d.classList.add('wineside');d.title='Where Windows programs are installed';
  const after=[...group.children].find(c=>c.dataset&&c.dataset.lab=='Programs');if(after&&after!==d.previousSibling)after.after(d);else if(d.parentNode!==group)group.appendChild(d)};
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
