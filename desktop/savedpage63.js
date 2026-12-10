/* ===== 1.6.3 (docs/plan-1.6.3.md Part 20, item 7; the owner, 2026-12-02: "Run them, sandboxed"): web pages saved to C: =====
   Oracle shows a page saved to C: (file:///C:/…/PAGE.HTML) at once as before (a srcdoc frame under the desktop's policy, where its
   scripts cannot run), then hands the page and the files beside it to rudolfd (oracle/saved/new, put) and shows it again from the
   address rudolfd gives (/sp/ID/page.html): a frame of its own, served with "sandbox allow-scripts" and no allow-same-origin (an
   origin of its own: no desktop storage, no cookies, no token), whose policy loads only that folder and the internet over https:
   (never rudolfd, the desktop's page or another saved page; rudolfd-saved.inc). There its scripts run.
   Which files go: the page, the files it names (src, href, poster, data, url(…): relative addresses only), and everything in the
   folders named after it (PAGE_files, as browsers save them); at most 400 files, 8 MB each, 24 MB in all; names in lower case (C:
   ignores case, a web page's addresses do not), the names rudolfd would refuse left out. Files kept on the disk are read through
   their own links. Nothing goes without the installed system (RD), and a page that could not be handed over stays as it was shown.
   The copy handed over carries Oracle's tel: and hover scripts at its end (as Oracle's own pages do); the page on C: and View source
   are unchanged, and the desktop takes only those two scripts' messages from the page (base_v24.html, spFrameWin). */
window.__savedpage63=1;
const SP_FILE=8<<20,SP_ALL=24<<20,SP_N=400;
const spOk=n=>/^[a-z0-9_.~+,()@!$&'= -]+$/.test(n)&&n[0]!='.'&&n[0]!=' '&&!n.includes('..');
/* the relative addresses a page names, as paths in its folder (lower case) */
function spRefs(html){const out=new Set(),re=/(?:\b(?:src|href|poster|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))|url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/gi;let m;
 while((m=re.exec(String(html)))){let a=(m[1]||m[2]||m[3]||m[4]||m[5]||m[6]||'').trim();if(!a||/^[a-z][a-z0-9+.-]*:|^\/|^#/i.test(a))continue;a=a.replace(/[?#].*$/,'');try{a=decodeURIComponent(a)}catch(e){}
  const parts=[];for(const s of a.split('/')){if(!s||s=='.')continue;if(s=='..'){parts.pop();continue}parts.push(s.toLowerCase())}if(parts.length)out.add(parts.join('/'))}
 return out}
/* every file under a folder of C:, [path in lower case, value] */
function spWalk(dir,pre,depth,out){for(const k of Object.keys(dir||{})){const n=String(k).toLowerCase();if(!spOk(n))continue;const v=dir[k];if(isDir(v)){if(depth<5)spWalk(v,pre+n+'/',depth+1,out)}else if(typeof v=='string')out.push([pre+n,v])}return out}
async function spBlob(v){if(typeof isDlRef=='function'&&isDlRef(v)){const i=dlRefInfo(v);if(i&&i.s>SP_FILE)return null;const r=await fetch(await dlLink(v));return r.ok?await r.blob():null}
 if(/^data:/i.test(v)){const r=await fetch(v);return await r.blob()}return new Blob([v])}
/* the tab's frame shown from rudolfd's address once its files are there; still(): the tab still shows this page */
async function savedPageOpen(t,p,fr,still,say){
 if(typeof RD=='undefined'||!RD||!Array.isArray(p)||p.length<2)return false;
 const folder=node(p.slice(0,-1)),me=String(p.at(-1)).toLowerCase();if(!isDir(folder)||!spOk(me))return false;
 const all=spWalk(folder,'',0,[]),page=all.find(x=>x[0]==me);if(!page)return false;
 const refs=spRefs(isDlRef(page[1])?'':page[1]),base=me.replace(/\.[^.]*$/,''),own=x=>x[0]!=me&&(refs.has(x[0])||x[0].startsWith(base+'_files/')||x[0].startsWith(base+'-files/')||x[0].startsWith(base+'_archivos/'));
 const files=[page,...all.filter(own)];
 let j;try{j=await rdPost('oracle/saved/new')}catch(e){say('Its scripts could not be started: '+e.message);return false}
 if(!j||!/^[0-9a-f]{32}$/.test(j.id||'')||j.url!=='/sp/'+j.id+'/'){window.__spNone=true;return false}   /* (an older rudolfd: shown as before, and from now on at once) */
 if(t.spId)rdPost('oracle/saved/drop?id='+t.spId).catch(()=>{});t.spId=j.id;
 let total=0,n=0;
 for(const [rel,v] of files){if(!still())return false;if(n>=SP_N)break;let b=null;try{b=await spBlob(v)}catch(e){}
  /* (the page itself carries Oracle's tel: and hover scripts, as Oracle's own srcdoc pages do: a tel: link asks how to call it) */
  if(b&&rel==me&&typeof frameJs=='function'){try{b=new Blob([b,frameJs('oracle-tel')+frameJs('oracle-hover')+frameJs('oracle-drawn')],{type:b.type||'text/html'})}catch(e){}}
  if(!b||b.size>SP_FILE||total+b.size>SP_ALL){if(rel==me){say('Its scripts could not be started: the page is too large.');return false}continue}
  try{await rd('oracle/saved/put?id='+j.id+'&path='+encodeURIComponent(rel),{method:'POST',body:b});total+=b.size;n++}catch(e){if(rel==me){say('Its scripts could not be started: '+e.message);return false}}}
 if(!still())return false;
 fr.setAttribute('sandbox','allow-scripts');fr.setAttribute('allow','');fr.src=j.url+me.split('/').map(encodeURIComponent).join('/');fr.removeAttribute('srcdoc');spWatch(fr);return true}

/* 1.6.4: a saved page's new process sometimes never draws (Rudolf's Chromium: the frame is shown, sized and on top, but its page
   stays white; refreshing the frame's properties does not wake it, loading it again does: the Oracle file check). The page carries
   a script (frames63/oracle-drawn.js) that says when it has drawn two frames; one that has not said so 2.5 s after it loaded, while
   it is shown, is loaded again, at most twice. A page can only say it has drawn (which leaves it as it is): nothing else is taken. */
function spWatch(fr){fr._spDrawn=0;fr._spTries=0;if(fr._spWatch)return;fr._spWatch=1;
 fr.addEventListener('load',()=>{if(!/^\/sp\/[0-9a-f]{32}\//.test(fr.getAttribute('src')||''))return;const src=fr.getAttribute('src');fr._spDrawn=0;
  setTimeout(()=>{if(fr._spDrawn||!fr.isConnected||fr.getAttribute('src')!==src||!fr.offsetParent||fr._spTries>=2)return;fr._spTries++;fr.src=src},2500)})}
addEventListener('message',e=>{const d=e.data;if(!d||d.drawn!==1||!e.source)return;for(const f of document.querySelectorAll('iframe[src^="/sp/"]'))if(f.contentWindow===e.source){f._spDrawn=1;break}},true);
