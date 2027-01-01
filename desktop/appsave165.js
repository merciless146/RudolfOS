/* ===== 1.6.5 (the owner, 2027-01-01): what an app saves goes where a person expects it, not into Downloads =====
   "Apps created on the desktop should be sent where a person expects them to be instead of to downloads." Every app of the desktop hands a
   finished file over as a web page does, with a link that downloads (<a download>, of a blob: or data: address), and so every song,
   picture and table went into Downloads. Here that link is answered by the desktop itself, in all three engines alike, before a download
   ever starts: a page's own link by this file, an App Store web app's (a sandboxed frame) by /lib/pkgsave.js, which rudolfd puts into the
   page of a package and which only hands the file over (rudolfSave: 1). What a website downloads in Oracle stays in Downloads: it is not
   one of these.
   Where (Settings › Storage and backup › Files saved by apps; bd95savewhere:ID, an account's own):
     1  File Explorer's Save window, opened at the folder that fits, then at the one this app last saved that kind into (the default);
     2  the folder that fits, at once: songs in Music, pictures in Pictures, videos in Videos, documents in Documents, and a notice says so;
     3  asked the first time for each app and kind, then saved there.
   Always asked about, whatever is chosen: a file that fits no folder (a game's save, a backup, an archive), and a key or a password (also
   never remembered). A file is never written over unless the Save window asked. Checked as everything that comes in is (secIngress). */
const SVW_KIND=[['MUSIC','Music',/^(MP3|OGG|OGA|WAV|FLAC|M4A|AAC|OPUS|MIDI?|AIFF?)$/],['PICTURES','Pictures',/^(PNG|JPE?G|GIF|WEBP|BMP|SVG|HEIC|TIFF?|ICO|AVIF)$/],
 ['VIDEOS','Videos',/^(MP4|WEBM|MKV|MOV|AVI|M4V|OGV)$/],['DOCUMENTS','Documents',/^(TXT|MD|LOG|RTF|PDF|EPUB|DOCX?|XLS[XM]?|PPTX?|OD[TSP]|CSV|TSV|RDOC|RSHEET|RDECK|HTML?)$/]];
const svwK=()=>'bd95savewhere:'+uid(),svwMode=()=>{const n=+ld(svwK(),1);return n==2||n==3?n:1};
const svwKind=n=>SVW_KIND.find(k=>k[2].test(ext(n)))||null;
/* (a key or a password: where it lies is the person's to choose, each time) */
const svwSecret=n=>/(recovery|private|secret|encryption|security|backup)[ _-]?(key|code|phrase)|pass(word|phrase|key)|credential|2fa|authenticator/i.test(n)||/^(KEY|PEM|P12|PFX|ASC|GPG|KDBX|PPK|OVPN)$/.test(ext(n));
const SVW_BLOB=new Map();let SVW_Q=Promise.resolve();
const svwT=W=>{const t=W&&W.el&&W.el.querySelector('.tb .t');return String(t&&t.textContent||'').split(/ [–—-] /)[0].trim().slice(0,40)};
const svwOn=()=>{try{return !!(RD&&USER&&HOME&&FSLOADED&&!HOMELOCKED&&typeof explorerPick=='function'&&typeof xfToVal=='function'&&!(typeof torDlSkip=='function'&&torDlSkip()))}catch(e){return false}};
function svwWho(){try{const W=typeof ONEAPP!='undefined'&&ONEAPP&&typeof OA=='object'&&OA.main?OA.main:wins.find(o=>o.el&&o.el.classList.contains('act')&&!o.min);if(!W)return'Rudolf OS';
 const a=W.app&&APPS[W.app];return String(a&&a.name||svwT(W)||'Rudolf OS').slice(0,40)}catch(e){return'Rudolf OS'}}
/* one file: {name, blob, who, ask (always the Save window)}; true when it is saved, false when it was cancelled, blocked or could not be */
function appSave(o){const r=SVW_Q.then(()=>svwSave(o));SVW_Q=r.catch(()=>{});return r.catch(e=>{console.warn('appsave',e);notify('Not saved',o.name+': '+(e&&e.message||'it could not be saved.'),{kind:'error'});return false})}
async function svwSave({name,blob,who,ask}){
 name=fitName(String(name||'').replace(/[\\\/:*?"<>|\x00-\x1f]/g,'_').replace(/^[\s.]+/,'')||'file');who=who||'Rudolf OS';
 const k=svwKind(name),sec=svwSecret(name),mode=svwMode(),memo=who+' \u00b7 '+(k?k[1]:'other'),kdir=k&&homePath(k[0]),last=!sec&&xpickDir((xpickMemo()[memo.toLowerCase()]||{}).save);
 const fits=k?(isDir(node(kdir))?kdir:homePath('DOCUMENTS')):homePath('DOCUMENTS');
 let dir=null,p=null;if(k&&!sec&&!ask){if(mode==2)dir=fits;else if(mode==3)dir=last}
 if(dir){const nm=xpickOnDisk({path:dir})?name:name.toUpperCase();if(typeof hdReach=='function'&&hdNeeds(dir))await hdReach(dir);p=[...dir,nm]}
 else{/* (asked from a dialog that covers the page, the recovery key's: out of the way while File Explorer asks) */
  const M=[...document.querySelectorAll('.rmodal')].filter(m=>m.style.visibility!='hidden');M.forEach(m=>m.style.visibility='hidden');
  const e=ext(name),r=await explorerPick({mode:'save',name,types:e?[[e+' files',[e]]]:[],who,memo:sec?'':memo,start:fits,outside:false,
   note:sec?'This file opens what is locked. Keep it where only you can reach it, best on a USB drive that is not left in the computer.':undefined}).finally(()=>M.forEach(m=>m.style.visibility=''));
  if(!r||!r[0])return false;p=r[0]}
 const v=await xfToVal({file:blob,size:blob.size},p.at(-1),{held:0},()=>{},0);
 const d=node(p.slice(0,-1));if(!isDir(d))throw new Error('the folder is not there any more.');
 const nm=dir?dlUniq(d,p.at(-1)):p.at(-1),old=Object.prototype.hasOwnProperty.call(d,nm)?d[nm]:undefined;if(isDir(old))throw new Error('a folder has that name.');
 d[nm]=v;if(!fsSave()){if(old===undefined)delete d[nm];else d[nm]=old;throw new Error('the disk is full.')}
 const at=p.slice(0,-1);try{EXPL.forEach(f=>f())}catch(e){}try{xfChanged()}catch(e){}
 notify('Saved',nm+' is in '+((XPK_HOME.find(([h])=>pkey(homePath(h))==pkey(at))||[])[1]||pName(at))+'.',{action:()=>explorer(at)});return true}
/* ---------- a page's own link that downloads ---------- */
if(RD){const cu=URL.createObjectURL.bind(URL),ru=URL.revokeObjectURL.bind(URL),ck=HTMLAnchorElement.prototype.click;
 URL.createObjectURL=b=>{const u=cu(b);if(b instanceof Blob)SVW_BLOB.set(u,b);return u};URL.revokeObjectURL=u=>{SVW_BLOB.delete(u);ru(u)};
 const take=a=>{if(!a.hasAttribute('download')||!svwOn())return false;let b=null;
  try{b=/^blob:/.test(a.href)?SVW_BLOB.get(a.href):/^data:/.test(a.href)?dataToBlob(a.href):null}catch(e){}
  if(!b||b.size>XF_C_MAX)return false;   /* (a larger one: as before, into Downloads in pieces) */
  const W=svwWho();appSave({name:a.download,blob:b,who:W,ask:a.dataset.ask=='1'});return true};
 HTMLAnchorElement.prototype.click=function(){if(!take(this))ck.call(this)};
 document.addEventListener('click',e=>{const a=e.isTrusted&&e.target.closest&&e.target.closest('a[download]');if(a&&take(a))e.preventDefault()},true);
 /* ---------- an App Store web app's: asked only by a package's own frame, which may download anyway ---------- */
 addEventListener('message',async e=>{const m=e.data;if(!m||m.rudolfSave!==1||!(m.blob instanceof Blob)||typeof m.name!='string')return;
  const f=[...document.querySelectorAll('iframe[src]')].find(x=>x.contentWindow===e.source&&x.src.startsWith(location.origin+'/pkg/')&&/allow-downloads/.test(x.getAttribute('sandbox')||''));if(!f)return;
  const say=r=>{try{e.source.postMessage({rudolfSaved:m.id,r},'*')}catch(x){}};
  if(f._svw>=3)return say('busy');   /* (an app that asks over and over: three wait, no more) */
  if(!svwOn()||m.blob.size>XF_C_MAX)return say('no');
  f._svw=(f._svw||0)+1;const W=wins.find(w=>w.el&&w.el.contains(f));
  try{say(await appSave({name:m.name,blob:m.blob,who:svwT(W)||svwWho()})?'saved':'cancelled')}finally{f._svw--}});
 /* ---------- Native: a download of an app's window that none of these saw (too large, or a frame of its own): its own window files it
    into Downloads (Oracle's page does so for its own only, and may not be open) ---------- */
 window.__nativeSaved=async n=>{try{for(let i=0;i<40&&!dlReady();i++)await new Promise(r=>setTimeout(r,500));
  const l=await rd('dl/incoming'),it=(l.items||[]).find(x=>x.name==n);if(!it)return;
  const rec={n:dlCName(n.replace(/^app~/,'')),u:'',t:Date.now(),sz:it.size,st:'check',why:'',exe:false,by:''};DLS.push(rec);saveDl();await dlIngest(it,rec)}catch(e){console.warn('native saved',e)}}}
/* ---------- Settings › Storage and backup ---------- */
const SVW_OPT=[['1','Ask where, starting in the folder that fits'],['2','Save it in the folder that fits'],['3','Ask the first time for each app, then save there']];
storPanel=__after(storPanel,function(c){if(!RD)return;const d=document.createElement('div');d.className='svw65';
 d.innerHTML=ttUi`<h4 class='sh4'>Files saved by apps</h4><p class='msg svwm'>Songs fit in Music, pictures in Pictures, videos in Videos and documents in Documents. A file that fits none of them, such as a game's save or a backup, is always asked about, and so is a key or a password. What a website downloads in Oracle goes to Downloads.</p><label>When an app saves a file <select class='svws'></select></label>`;
 const s=d.querySelector('.svws');SVW_OPT.forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;s.appendChild(o)});s.value=String(svwMode());s.disabled=!USER||USER.r=='guest';s.onchange=()=>svj(svwK(),+s.value);
 const tr=c.querySelector('.tra56');tr?tr.after(d):c.appendChild(d)},'appsave165.js');
