// 1.6.4 (docs/plan-1.6.4.md Part 1, item 3): the steps tt164sweep_t.js takes in Chromium and tt164_ci.py in Lite's WebKit, under the page's own
// policy with Trusted Types enforced: a plain string refused at the sinks; then every Settings page and every app opened, and the
// things the page makes through its policies asked (a document, a frame of its own, a PDF's worker, Luau's, a lazy app). What the policy
// refuses meanwhile is listed by the page itself (securitypolicyviolation), so the same on the two engines. (the page's side: text)
module.exports = String.raw`
window.__ttv=[];document.addEventListener('securitypolicyviolation',e=>{if(/trusted-types/.test(e.effectiveDirective||e.violatedDirective||''))__ttv.push([window.__ttAt||'start',e.effectiveDirective||e.violatedDirective,String(e.sample||'').slice(0,90),String(e.sourceFile||'').split('/').pop()+':'+e.lineNumber])});
async function __tt164(PDF){const wait=t=>new Promise(r=>setTimeout(r,t)),o={};
 o.start=__ttv.splice(0);o.has=typeof trustedTypes;o.on=TT.on;o.why=TT.why;
 {const S={},T='<b id=ttx>plain</b>',t=(n,f)=>{try{f();S[n]='went in'}catch(e){S[n]=e.name}},d=document.createElement('div');document.body.appendChild(d);
  t('innerHTML',()=>{d.innerHTML=T});t('empty',()=>{d.innerHTML=''});t('outerHTML',()=>{const x=document.createElement('i');d.appendChild(x);x.outerHTML=T});t('insertAdjacentHTML',()=>d.insertAdjacentHTML('beforeend',T));
  t('parseFromString',()=>new DOMParser().parseFromString(T,'text/html'));t('srcdoc',()=>{document.createElement('iframe').srcdoc=T});t('fragment',()=>document.createRange().createContextualFragment(T));
  t('script src',()=>{document.createElement('script').src='/a/x.js'});t('worker',()=>new Worker('/a/x.js'));t('a fourth policy',()=>trustedTypes.createPolicy('evil',{createHTML:s=>s}));
  o.sinks=S;o.left=document.querySelectorAll('#ttx').length;d.innerHTML=ttUi${'`'}<i>made by ttUi</i>${'`'};o.ui=d.textContent;d.remove()}
 await wait(300);o.reported=__ttv.splice(0).length;
 USER=USER||ACCTS[0];USER.r='admin';const closeAll=()=>{wins.slice().forEach(w=>{try{w.dirty=0;w.close()}catch(e){}});document.querySelectorAll('.rmodal,.ctx').forEach(x=>x.remove())};closeAll();
 o.pages=[];for(const s of SETPAGES){window.__ttAt='Settings '+s[0];try{settings(s[0])}catch(e){o.pages.push(s[0]+': '+e.message);continue}await wait(350);o.pages.push(s[0])}
 /* (1.6.4 Part 22: Personalize's pages, the Start menu's PSPAGES, and Settings' Mouse page, which only links now and left SETPAGES) */
 closeAll();for(const s of [...PSPAGES.map(x=>['ps',x[0]]),['set','mouse']]){window.__ttAt=(s[0]=='ps'?'Personalize ':'Settings ')+s[1];try{(s[0]=='ps'?personalize:settings)(s[1])}catch(e){o.pages.push(s.join(' ')+': '+e.message);continue}await wait(350);o.pages.push(s.join(' '))}
 closeAll();
 o.apps=[];for(const k of Object.keys(APPS)){if(/^(shutdown|restart|logout|lock|sleep)$/.test(k))continue;window.__ttAt='app '+k;try{launch(k)}catch(e){}await wait(450);o.apps.push(k);closeAll()}
 window.__ttAt='a document';{const d=document.createElement('div');document.body.appendChild(d);docShow(d,'<p onclick="x()">doc</p><script>1<\/script>');o.doc=d.innerHTML;d.remove()}
 window.__ttAt='WordPro';node(['C:'])['TT.DOC']='<h1>Title</h1><p>text</p>';wordpro(['C:','TT.DOC']);await wait(900);o.wp=(document.querySelector('.win .wp-ed')||{}).textContent;closeAll();
 window.__ttAt='a frame';{const f=document.createElement('iframe');f.setAttribute('sandbox','allow-scripts');document.body.appendChild(f);const p=new Promise(r=>{f.onload=()=>r('loaded');setTimeout(()=>r('no'),5000)});ttFrame(f,'<p>own</p>');o.frame=await p;f.remove()}
 window.__ttAt='a PDF';node(['C:'])['TT.PDF']='data:application/pdf;base64,'+PDF;pdfViewer(['C:','TT.PDF']);for(let i=0;i<40&&!o.pdf;i++){await wait(250);const c=document.querySelector('.win .pds canvas');o.pdf=c&&c.getAttribute('aria-label')||''}closeAll();
 window.__ttAt='Luau';o.luau=await new Promise(r=>{try{const w=luauWorker();w.onerror=()=>r('error');setTimeout(()=>{w.terminate();r('ok')},600)}catch(e){r(String(e))}});
 window.__ttAt='a lazy app';o.lazy=await lazyApp('sheet').then(()=>'ok',e=>String(e));
 window.__ttAt='Lua';{let s='';await runLua('print("hi "..(6*7))',{write:x=>s+=x,print:x=>s+=x+'\n'},'T').catch(e=>{s=String(e)});o.lua=s.trim()}
 await wait(400);o.refused=__ttv.slice();return o}
const __TTPDF=(()=>{const o=['<</Type/Catalog/Pages 2 0 R>>','<</Type/Pages/Kids[3 0 R]/Count 1>>','<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>','<</Length 42>>\nstream\nBT /F1 18 Tf 20 100 Td (Reindeer) Tj ET    \nendstream','<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
 let s='%PDF-1.4\n';const at=o.map((x,i)=>{const n=s.length;s+=(i+1)+' 0 obj\n'+x+'\nendobj\n';return n}),x=s.length;
 return btoa(s+'xref\n0 6\n0000000000 65535 f \n'+at.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n'+x+'\n%%EOF')})();
`;
