/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 11): one window for every archive, and one file out of a
   big one. Archive Manager was two windows by where the archive is: in the page (up to 1.5 MB: Extract all, Extract selected, Add, New)
   and on the disk (dlzip61.js dlZipWin: Extract here and Extract to… only), so a big archive could only be extracted whole and nothing
   in it could be looked at without extracting it all. Now the disk's window has the files' ticks, Extract selected (rudolfd's dl/unzip
   with the names chosen, one a line in its body: dlzip.sh unpacks only those) and Preview (dl/zip's entry=: the first bytes of one file,
   read on the disk as the desktop user), with Open…; the page's window has Preview too. Both show a file the same way, here.
   Names in an archive are untrusted text: a name is only ever shown as text (textContent), sent to rudolfd only as a line of a request's
   body, which rudolfd checks (no control character, never a folder) and dlzip.sh compares whole with the archive's own names. Nothing here
   writes a file: extraction stays dlZipExtract's (dlzip61.js) and the page's archiveApp's. */
window.__arcone165=1;
/* a name as a window shows it: a character that turns the reading direction ("photo", then one of these, "gpj.exe" reads as a picture)
   is drawn as a mark; the name itself, which requests carry, stays as it is */
const arcShown=n=>String(n).replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'\ufffd');
const ARC_PEEK_TEXT=1048576,ARC_PEEK_IMG=8*1048576;   /* (the first 1 MB of a text is shown; an image whole, up to 8 MB: rudolfd's limit) */
const ARC_PEEK_IMGT={PNG:'image/png',JPG:'image/jpeg',JPEG:'image/jpeg',GIF:'image/gif',WEBP:'image/webp',BMP:'image/bmp'};
/* a file of an archive shown: get(len) gives its first len bytes (a Uint8Array); size is what the archive says it holds */
async function arcPeek(arc,name,size,get){const short=arcShown(String(name).split('/').filter(Boolean).pop()||name),E=ext(short),it=ARC_PEEK_IMGT[E];
 const W=win('Preview - '+short,'📄',580,440);W.body.style.cssText='display:flex;flex-direction:column';
 W.body.innerHTML=ttUi`<div class='stat arcpvs'>Reading…</div><div class='arcpv' style='flex:1;overflow:auto;background:var(--wbg,#fff)'></div>`;
 const st=W.body.querySelector('.arcpvs'),box=W.body.querySelector('.arcpv'),about=`${short} · ${fmtB(size||0)} · in ${arc}`;
 if(it&&size>ARC_PEEK_IMG){st.textContent=`${short} (${fmtB(size)}) is too large to preview. Extract it to open it.`;return W}
 let b;try{b=await get(it?ARC_PEEK_IMG:ARC_PEEK_TEXT+1)}catch(e){st.textContent=(e&&e.message)||'This file could not be read from the archive.';return W}
 if(!(b instanceof Uint8Array))b=new Uint8Array(b||[]);
 if(it){const im=document.createElement('img');im.className='arcpvi';im.alt=short;im.style.cssText='max-width:100%;display:block;margin:8px auto';
  im.src=await blobToDataURL(new Blob([b],{type:it}));box.appendChild(im);st.textContent=about;return W}
 /* (a NUL in its first 8 KB: not text) */
 if(b.subarray(0,8192).includes(0)){st.textContent=`There is no preview of ${short} (${fmtB(size||0)}): extract it to open it.`;return W}
 const more=b.length>ARC_PEEK_TEXT||size>ARC_PEEK_TEXT,pre=document.createElement('pre');pre.className='arcpvt';
 pre.style.cssText='margin:0;padding:8px;white-space:pre-wrap;word-break:break-word;font:12px/1.4 ui-monospace,monospace';
 pre.textContent=new TextDecoder().decode(b.subarray(0,ARC_PEEK_TEXT));box.appendChild(pre);
 st.textContent=about+(more?' · its first 1 MB shown':'');return W}
/* a file of an archive kept on the disk (z: dlzip61.js dlzOf): its first len bytes, read by rudolfd (dl/zip entry=) */
async function dlzPeek(z,name,len){const r=await rd('dl/zip?'+dlzQ(z)+'&entry='+encodeURIComponent(name)+'&len='+len);
 if(r&&typeof r.arrayBuffer=='function')return new Uint8Array(await r.arrayBuffer());throw new Error('This file could not be read from the archive.')}
/* a name a request may carry: one line, never a folder (rudolfd refuses the others; said here first) */
const dlzNameOk=n=>typeof n=='string'&&n!==''&&!/[\x00-\x1f\x7f]/.test(n)&&!/\/$/.test(n);
/* the disk's window: the files' ticks, Extract selected, Preview and Open…, added to the list dlZipWin draws (items: dl/zip's own) */
function dlzOneWin(W,path,z,items,ok){const q=s=>W.body.querySelector(s),stat=q('.dlzs'),es=q('.dlzes'),pv=q('.dlzpv'),nm=path.at(-1);
 const rows=[...W.body.querySelectorAll('.dlzl tbody tr')],ticked=()=>[...W.body.querySelectorAll('.dlzl input.dlzck:checked')].map(c=>items[+c.dataset.i]);
 rows.forEach((r,i)=>{const x=items[i],c=r.insertCell(0);if(!x||x.dir||!dlzNameOk(x.name))return;
  const k=document.createElement('input');k.type='checkbox';k.className='dlzck';k.dataset.i=i;k.setAttribute('aria-label','Select '+arcShown(x.name));c.appendChild(k);
  r.ondblclick=e=>{if(e.target==k||!ok)return;peek(x)}});
 const hd=W.body.querySelector('.dlzl thead tr');if(hd)hd.insertBefore(document.createElement('th'),hd.firstChild);
 const sync=()=>{const t=ticked();es.disabled=!ok||!t.length;pv.disabled=!ok||t.length!=1};
 W.body.querySelector('.dlzl').addEventListener('change',e=>{if(e.target&&e.target.classList.contains('dlzck'))sync()});
 const peek=x=>arcPeek(nm,x.name,x.size,len=>dlzPeek(z,x.name,len));
 pv.onclick=()=>{const t=ticked();if(t.length!=1)return stat.textContent='Tick one file to preview it.';peek(t[0])};
 es.onclick=()=>{const t=ticked();if(!t.length)return stat.textContent='Tick the files to extract.';dlZipExtract(path,null,null,t.map(x=>x.name))};
 sync()}
/* Open…: another archive, in a window of its own (the page's or the disk's, by where it is) */
async function arcOpenAnother(W){const p=await pickVfsFile('Open an archive',n=>/\.(ZIP|TAR)$/i.test(n)||(typeof RD!='undefined'&&RD&&/\.(RAR|7Z)$/i.test(n))||typeof arcExt=='function'&&arcExt(ext(n)));
 if(!p)return null;try{W.close()}catch(e){}return archiveApp(p)}
