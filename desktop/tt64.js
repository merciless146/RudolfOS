/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 1, item 1): Trusted Types, the page's one reviewed policy =====
   The desktop page's third wall (the sanitizer, safeHtml, is the first; the strict Content-Security-Policy the second). With Trusted
   Types Chromium refuses any plain string written into an HTML sink (innerHTML, outerHTML, insertAdjacentHTML, document.write,
   srcdoc, DOMParser's parseFromString, a script's src, a worker's URL): only what one of the page's named policies made goes in.
   ENFORCED since item 3 (require-trusted-types-for 'script'; trusted-types rudolf-doc rudolf-ui rudolf-url, in the page's one policy:
   rudolfd.c's CSP_TT, sent by rudolfd and said by the page's own <meta http-equiv>, so on the web edition too): a place that hands
   a sink a plain string throws, writes nothing and is reported (csp/report, rudolfd-csp.inc). iso/systools/htmlsinks.py fails a pull
   request that adds one (--tt lists the places).
   Three policies, made here first and only here (the page's policy names them, without 'allow-duplicates', so no other script can
   make one of the same name or any other; none is called "default", so nothing is let through without being asked, but for one place
   an administrator approved: below):
   - rudolf-doc: HTML from data (a file, a message, a page, anything a person or a site wrote). Its only path is safeHtml
     (sanitize59.js): ttDoc(html, opt) is safeHtml(html, opt) made a TrustedHTML, document mode ({doc: BOX}) where it is a document.
   - rudolf-ui: the page's own templates. ttUi`<b>${name}</b>` (a tagged template: the literal parts are the page's own code) gives
     the template with every ${…} escaped (& < > " ' as entities), so data always comes out as text, in an element or in a quoted
     attribute. A ${…} that is already a TrustedHTML from these policies (another ttUi`…`, a ttDoc(…)) goes in as it is; an array
     goes in piece by piece (each escaped or kept by the same rule), so ttUi`<ul>${xs.map(x => ttUi`<li>${x}</li>`)}</ul>` is the
     way to build a list. (A list .join('')-ed first is a plain string again: it comes out escaped, as text: loud, never a hole.)
     Called only as a tag: a call with a string, ttUi('<b>' + x + '</b>'), is refused (the literal parts must be the page's own),
     and htmlsinks.py fails a pull request that calls it any other way.
   - rudolf-url: script and worker addresses: ttUrl(u) only for the page's own files (a/… and lib/… beside the page, /a/ and /lib/ on
     this address, and the web edition's rudolf-sw.js beside the page) and a blob: this page's origin made (a worker's code the page built itself); anything else is refused (thrown).
   ttParse(html, type) is DOMParser's parseFromString for the reviewed places that read HTML or XML as data (safeHtml first of them):
   a parsed document is inert (nothing in it runs or loads), so the string may be anything; what such a place then takes from the
   document into the page is its own review (safeHtml cleans every node before any of it is written back).
   ttFrame(fr, html) (1.6.4 Part 1, item 4) shows a page of its own in a frame: Oracle's own pages, a web page kept on C:, reader mode,
   the notes in a tab. Such a page may hold anything, scripts too (only those the page lists by hash run), so what keeps it apart is
   the frame, not the sanitizer: the frame must have the sandbox attribute, without allow-same-origin (its page has an origin of its
   own: it cannot reach the desktop's page, its token or its storage) and without what lets a page leave its frame (top navigation,
   windows outside the sandbox); any other frame is refused (thrown). The function writes srcdoc itself and gives nothing back, so
   the HTML it lets by can go nowhere else. A frame no longer in the page (its tab closed meanwhile) is left alone (false).
   ttInert(el, html) writes into an element of a parsed, inert document only (never this page's: thrown): Readability's two places
   (build19.py), which work on the copy of a page ttParse made.
   The frames ttFrame fills have this page's policy too (a srcdoc frame inherits it), so their own scripts (desktop/frames63/) hand a
   sink no plain string either: they build nodes, or use frames63/frame-tt.js, the frames' one policy.
   ttModule(u): the one place text becomes a script, for the native desktop's apps' page (oapage61.py), whose left-out modules must
   run at once, inside the call that needed them (a script's src is read later). It takes an address, never text: only a .js file of
   the page's own a/ (read here, the address it came from checked again), and gives a function that runs it once, or null when it
   cannot be read; the page's policy still runs it only if its hash is listed. No other string ever becomes a script (and the policy
   already refuses eval).
   Lite and Native: WebKitGTK has Trusted Types from 2.52 and refuses as Chromium does. Where a WebKit has none, the same functions
   give strings, after the same escaping and the same checks (ttUrl still refuses), so a converted place behaves the same on every
   engine, and htmlsinks.py is the check there.
   One place approved (item 5; the owner, 2026-12-07: "approve one place"): when a release has a place neither the check nor a test
   found, an administrator may let that one place through (Settings › Security, desktop/ttplace64.js; kept and checked by rudolfd,
   rudolfd-ttplace.inc). rudolfd then serves the page with the approved places as data (#rudolfd-tt: [file, line, column, sink]; "-"
   the page itself), and names a fourth policy, "default", in the page's policy; only then is it made here. The browser asks it about
   every plain string at a sink; it looks at who called (the call stack: the first of the page's code after itself) and lets the
   string in, as it is, only at an approved file, line and column and the sink it was refused at; everything else stays refused and
   reported. It makes HTML only, never a script or an address. With nothing approved there is no data, no such policy, and the
   page's policy refuses one. Nothing the page keeps is read, so a script cannot add a place.
   The policies themselves are kept in this closure: no other code can reach createHTML with a string of its own. ===== */
const TT=(()=>{
 const tt=(typeof window!='undefined'&&window.trustedTypes&&typeof window.trustedTypes.createPolicy=='function')?window.trustedTypes:null;
 /* (fallback: a string marked as made here, for nesting on WebKit; a plain String object so innerHTML, + and `${}` read it as text) */
 const MADE=new WeakSet();const mk=s=>{const o=new String(s);MADE.add(o);return Object.freeze(o)};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const isMade=v=>v!=null&&typeof v=='object'&&(tt?tt.isHTML(v):MADE.has(v));
 const base=()=>{try{return new URL('.',location.href)}catch(e){return null}};
 /* the address checked: the page's own a/ and lib/ (beside the page, or at the root on this address), or a blob: this origin made */
 function urlOk(u){
  let x;try{x=new URL(String(u),location.href)}catch(e){return false}
  if(x.protocol=='blob:'){try{return new URL(x.pathname).origin===location.origin&&location.origin!=='null'}catch(e){return false}}
  if(x.protocol!==location.protocol||x.host!==location.host||x.username||x.password)return false;
  const p=x.pathname,b=base(),bp=b?b.pathname:'/';
  if(/(^|\/)\.\.?(\/|$)|%2e|%2f|\\/i.test(String(u).split(/[?#]/)[0].replace(/^[a-z]+:\/\/[^/]*/i,'')))return false;   /* (no dot segments or encoded slashes) */
  if(p===bp+'rudolf-sw.js')return true;   /* (the web edition's own service worker, mobile58.js) */
  return ['/a/','/lib/',bp+'a/',bp+'lib/'].some(k=>p.startsWith(k)&&p.length>k.length);
 }
 let pDoc=null,pUi=null,pUrl=null,why='';
 if(tt){try{
  pDoc=tt.createPolicy('rudolf-doc',{createHTML:(s,opt,parse)=>parse===TT_PARSE?String(s):safeHtml(s,opt)});
  pUi=tt.createPolicy('rudolf-ui',{createHTML:(s,key)=>{if(key!==TT_UI)throw new TypeError('rudolf-ui: only ttUi`…` makes HTML');return s}});
  pUrl=tt.createPolicy('rudolf-url',{createScript:(s,key)=>{if(key!==TT_MOD)throw new TypeError('rudolf-url: only ttModule runs a module');return s},createScriptURL:u=>{if(!urlOk(u))throw new TypeError('rudolf-url: not one of the page\'s own scripts: '+String(u).slice(0,80));return String(u)}});
 }catch(e){why=String(e&&e.message||e);pDoc=pUi=pUrl=null;try{console.error('Trusted Types: the page\'s policies could not be made: '+why)}catch(x){}}}
 /* (item 5) the approved places rudolfd gave with the page, taken out of it before any other code runs; nearly always none */
 const LET=(()=>{try{const e=document.getElementById('rudolfd-tt');if(!e)return null;const a=JSON.parse(e.textContent);e.remove();
  const m=new Map();for(const x of a)if(Array.isArray(x)&&x.length==4&&x[1]>0&&x[2]>0)m.set(x[0]+':'+x[1]+':'+x[2],String(x[3]));return m.size?m:null}catch(e){return null}})();
 /* who handed the sink its string: 'FILE:LINE:COLUMN' of the first of the page's code below the policy's own function (the browser's own
    functions between them, insertAdjacentHTML or forEach, passed over), as the refusal's report names it; null for anything else */
 const Err=Error,FR=/^(?:\s*at (?:[^()]*\()?|[^@]*@)(https?:\/\/[^\s()]+):(\d+):(\d+)\)?$/,NAT=/(?:\(<anonymous>\)|@\[native code\])$/;
 function caller(){if(Err.prepareStackTrace!==undefined)return null;const st=new Err().stack;if(typeof st!='string')return null;let own=0;
  for(const l of st.split('\n')){const m=FR.exec(l);if(!m){if(!own||NAT.test(l))continue;return null}
   if(own<2){own++;continue}   /* (this function and the policy's) */
   let u;try{u=new URL(m[1])}catch(e){return null}if(u.origin!==location.origin)return null;
   return(u.pathname=='/'||u.pathname=='/index.html'?'-':u.pathname)+':'+m[2]+':'+m[3]}
  return null}
 /* (1.6.4, the review of item 5: in Chromium a script could set Error.prepareStackTrace and so write the stack the browser gives, naming an
    approved place from anywhere; it is fixed as the browser's own here, before any other code runs, so a stack is always the browser's.
    Where that cannot be done, nothing approved counts) */
 const STK=(()=>{if(!LET)return 0;try{Object.defineProperty(Err,'prepareStackTrace',{value:undefined,writable:false,configurable:false});return Err.prepareStackTrace===undefined}catch(e){return 0}})();
 if(tt&&pUi&&LET&&STK)try{tt.createPolicy('default',{createHTML:(s,type,sink)=>{const k=LET.get(caller());return k!==undefined&&(k=='-'||k===sink)?String(s):null}})}
  catch(e){try{console.error('Trusted Types: the approved places could not be used: '+(e&&e.message||e))}catch(x){}}
 /* (the keys only this closure holds: createHTML with any other second argument is refused) */
 function TT_UI(){} function TT_PARSE(){} function TT_MOD(){}
 const piece=v=>Array.isArray(v)?v.map(piece).join(''):isMade(v)?String(v):esc(v);
 function ui(strs,...vals){
  if(!strs||!Array.isArray(strs.raw)||!Object.isFrozen(strs)||strs.length!==vals.length+1)throw new TypeError('ttUi: called only as a tag, ttUi`…`');
  let s=strs[0];for(let i=0;i<vals.length;i++)s+=piece(vals[i])+strs[i+1];
  return pUi?pUi.createHTML(s,TT_UI):mk(s);
 }
 function doc(html,opt){return pDoc?pDoc.createHTML(String(html??''),opt):mk(safeHtml(html,opt))}
 function parse(html,type){const s=String(html??'');return new DOMParser().parseFromString(pDoc?pDoc.createHTML(s,null,TT_PARSE):s,type||'text/html')}
 const OUT=/^allow-(same-origin|top-navigation.*|popups-to-escape-sandbox)$/i;
 function frame(fr,html){
  if(!(fr instanceof HTMLIFrameElement)||fr.ownerDocument!==document)throw new TypeError('ttFrame: not a frame of this page');
  const sb=fr.getAttribute('sandbox');
  if(sb==null||sb.split(/\s+/).some(k=>OUT.test(k)))throw new TypeError('ttFrame: only a sandboxed frame with an origin of its own');
  if(!fr.isConnected)return false;
  const s=String(html??'');fr.srcdoc=pDoc?pDoc.createHTML(s,null,TT_PARSE):s;return true;
 }
 function inert(el,html){const d=el instanceof Element?el.ownerDocument:null;
  if(!d||d===document||d.defaultView)throw new TypeError('ttInert: only an element of a parsed, inert document');
  const s=String(html??'');el.innerHTML=pDoc?pDoc.createHTML(s,null,TT_PARSE):s}
 const modOk=u=>{if(!urlOk(u))return false;const x=new URL(String(u),location.href),b=base(),p=x.pathname;
  return x.protocol!='blob:'&&/^[\w.-]+\.js$/.test(p.slice(p.lastIndexOf('/')+1))&&['/a/',(b?b.pathname:'/')+'a/'].includes(p.slice(0,p.lastIndexOf('/')+1))};
 function module(u){
  if(!modOk(u))throw new TypeError('ttModule: not one of the page\'s own modules: '+String(u).slice(0,80));
  const x=new XMLHttpRequest();x.open('GET',String(u),false);x.send();if(x.status!=200||!modOk(x.responseURL))return null;
  let t=x.responseText;return()=>{if(t==null)return;const s=document.createElement('script');s.textContent=pUrl?pUrl.createScript(t,TT_MOD):t;t=null;document.head.appendChild(s);s.remove()}
 }
 function url(u){if(pUrl)return pUrl.createScriptURL(String(u));if(!urlOk(u))throw new TypeError('rudolf-url: not one of the page\'s own scripts: '+String(u).slice(0,80));return String(u)}
 return Object.freeze({ui,doc,parse,frame,inert,module,url,esc,on:!!pUi,why,urlOk,let:LET?LET.size:0});
})();
/* the seven the page's code calls (see above) */
function ttUi(strs,...vals){return TT.ui(strs,...vals)}
function ttDoc(html,opt){return TT.doc(html,opt)}
function ttParse(html,type){return TT.parse(html,type)}
function ttFrame(fr,html){return TT.frame(fr,html)}
function ttInert(el,html){return TT.inert(el,html)}
function ttModule(u){return TT.module(u)}
function ttUrl(u){return TT.url(u)}
