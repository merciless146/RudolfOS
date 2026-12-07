/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 1, item 1): Trusted Types, the page's one reviewed policy =====
   The desktop page's third wall (the sanitizer, safeHtml, is the first; the strict Content-Security-Policy the second). With Trusted
   Types Chromium refuses any plain string written into an HTML sink (innerHTML, outerHTML, insertAdjacentHTML, document.write,
   srcdoc, DOMParser's parseFromString, a script's src, a worker's URL): only what one of the page's named policies made goes in.
   rudolfd sends it REPORTED ONLY for now (Content-Security-Policy-Report-Only: require-trusted-types-for 'script'; trusted-types
   rudolf-doc rudolf-ui rudolf-url): every place still handing a sink a plain string is reported (csp/report, rudolfd-csp.inc), and
   nothing is refused, while the places are converted file by file (item 2, iso/systools/htmlsinks.py --tt lists them). Enforcing it
   is item 3, once nothing is reported.
   Three policies, made here first and only here (the page's policy names them, without 'allow-duplicates', so no other script can
   make one of the same name or any other; none is called "default", so nothing is let through without being asked):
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
   No createScript: a string never becomes a script (the policy already refuses eval).
   Lite and Native (WebKit) have no Trusted Types: there the same functions give strings, after the same escaping and the same
   checks (ttUrl still refuses), so a converted place behaves the same on the three engines and htmlsinks.py stays their check.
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
  pUrl=tt.createPolicy('rudolf-url',{createScriptURL:u=>{if(!urlOk(u))throw new TypeError('rudolf-url: not one of the page\'s own scripts: '+String(u).slice(0,80));return String(u)}});
 }catch(e){why=String(e&&e.message||e);pDoc=pUi=pUrl=null;try{console.error('Trusted Types: the page\'s policies could not be made: '+why)}catch(x){}}}
 /* (the keys only this closure holds: createHTML with any other second argument is refused) */
 function TT_UI(){} function TT_PARSE(){}
 const piece=v=>Array.isArray(v)?v.map(piece).join(''):isMade(v)?String(v):esc(v);
 function ui(strs,...vals){
  if(!strs||!Array.isArray(strs.raw)||!Object.isFrozen(strs)||strs.length!==vals.length+1)throw new TypeError('ttUi: called only as a tag, ttUi`…`');
  let s=strs[0];for(let i=0;i<vals.length;i++)s+=piece(vals[i])+strs[i+1];
  return pUi?pUi.createHTML(s,TT_UI):mk(s);
 }
 function doc(html,opt){return pDoc?pDoc.createHTML(String(html??''),opt):mk(safeHtml(html,opt))}
 function parse(html,type){const s=String(html??'');return new DOMParser().parseFromString(pDoc?pDoc.createHTML(s,null,TT_PARSE):s,type||'text/html')}
 function url(u){if(pUrl)return pUrl.createScriptURL(String(u));if(!urlOk(u))throw new TypeError('rudolf-url: not one of the page\'s own scripts: '+String(u).slice(0,80));return String(u)}
 return Object.freeze({ui,doc,parse,url,esc,on:!!pUi,why,urlOk});
})();
/* the four the page's code calls (see above) */
function ttUi(strs,...vals){return TT.ui(strs,...vals)}
function ttDoc(html,opt){return TT.doc(html,opt)}
function ttParse(html,type){return TT.parse(html,type)}
function ttUrl(u){return TT.url(u)}
