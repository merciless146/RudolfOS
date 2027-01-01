/* ===== 1.6.5 (pplinks165; docs/plan-1.6.5.md Part 25, item 7): PresentPro's links (Ctrl+K): words or an object, to a web address, an e-mail
   address or a slide; followed in the show, by a click or by Tab and Enter; kept in .PPTX both ways. A link is {u,l,t}: u an address as the
   file keeps it, or l a place, a key of PPL_JUMP or slide/ and the slide's id (so a slide may be moved), and t the ScreenTip. An object's
   is o.ln. Words' is <a data-u data-l data-t> in their html, with no href: nothing but the code here can open it, and a PresentPro from
   before this, which knows no <a>, shows the words alone. What an address is and which are opened: offlink165.js, as in SpreadsheetPro. ===== */
const PPL_JUMP={next:['The next slide','nextslide'],prev:['The previous slide','previousslide'],first:['The first slide','firstslide'],last:['The last slide','lastslide'],back:['The slide shown before','lastslideviewed'],end:['End the show','endshow']},PPL_IS=l=>Object.hasOwn(PPL_JUMP,l);
/* a link from a file made safe to keep; null: no link */
function ppLinkOk(n){const o=offLinkOk(n);if(!o)return null;if(!o.l)return o;return PPL_IS(o.l)||/^slide\/./.test(o.l)?{l:o.l,...(o.t?{t:o.t}:{})}:null}
const ppLinkOf=a=>ppLinkOk({u:a.getAttribute('data-u'),l:a.getAttribute('data-l'),t:a.getAttribute('data-t')}),ppLinkTag=n=>'<a'+['u','l','t'].map(k=>n[k]?` data-${k}="${offEsc(n[k])}"`:'').join('')+'>';
/* what a link leads to: offLinkKind's kinds, or {k:'jump',j} or {k:'slide',i} */
function ppLinkKind(D,n){if(n.l){if(PPL_IS(n.l))return{k:'jump',j:n.l};const i=D.slides.findIndex(s=>'slide/'+s.id==n.l);return i<0?{k:'no',why:'The slide this link leads to is not in this presentation any more.'}:{k:'slide',i}}
 const k=offLinkKind(n.u,'PresentPro');return k.k=='place'?{k:'no',why:'This link leads to a place that is not in this presentation.'}:k}
const ppSlideName=(D,i)=>{const s=D.slides[i],t=s.objs.find(o=>o.ph=='title'),x=t&&ppText(t.html).replace(/\s+/g,' ').slice(0,60);return`Slide ${i+1}`+(x?': '+x:'')};
/* where it leads, in words: always said, whatever the ScreenTip says */
function ppLinkSay(D,n){const k=ppLinkKind(D,n),cut=t=>t.length>160?t.slice(0,160)+'…':t;return k.k=='no'?k.why:k.k=='jump'?PPL_JUMP[k.j][0]:k.k=='slide'?ppSlideName(D,k.i):k.k=='web'?cut(k.u):k.k=='mail'?'Email to '+cut(k.to):'The file '+cut(k.p.at(-1))}
/* ---- .pptx ---- an <a:hlinkClick>: to a relation of this slide (rel(kind, target, outside) gives its id), or an action. tx: words keep their own colour in PowerPoint */
function ppLinkXml(D,n,rel,tx){if(!n)return'';let id='',act='';if(n.l){const k=ppLinkKind(D,n);if(k.k=='no')return'';if(k.k=='slide'){id=rel('slide',`slide${k.i+1}.xml`);act='hlinksldjump'}else act='hlinkshowjump?jump='+PPL_JUMP[k.j][1]}
 else{id=rel('hyperlink',n.u.trim().replace(/[\s"<>\\^`{|}]/g,encodeURIComponent),1);if(ppLinkKind(D,n).k=='file')act='hlinkfile'}
 return`<a:hlinkClick r:id="${id}"${act?` action="ppaction://${act}"`:''}${n.t?` tooltip="${offX(n.t).replace(/\r?\n/g,'&#10;')}"`:''}${tx?'><a:extLst><a:ext uri="{A12FA001-AC4F-418D-AE19-62706E023703}"><ahyp:hlinkClr xmlns:ahyp="http://schemas.microsoft.com/office/drawing/2018/hyperlinkcolor" val="tx"/></a:ext></a:extLst></a:hlinkClick>':'/>'}`}
/* ...and one read: to(id) gives {u} or {slide: its id} for a relation. Programs, macros, sounds and other files' slides by number are not links here */
function ppLinkIn(h,to){if(!h)return null;const a=h.getAttribute('action')||'',t=h.getAttribute('tooltip')||'',r=to(h)||{},j=/^ppaction:\/\/hlinkshowjump\?jump=(\w+)/i.exec(a);
 if(j){const k=Object.keys(PPL_JUMP).find(k=>PPL_JUMP[k][1]==j[1].toLowerCase());return k?ppLinkOk({l:k,t}):null}
 if(/^ppaction:\/\/hlinksldjump/i.test(a))return r.slide?ppLinkOk({l:'slide/'+r.slide,t}):null;
 return!a||/^ppaction:\/\/(hlinkfile|hlinkpres)/i.test(a)?ppLinkOk({u:r.u,t}):null}
/* a table cell's text in pieces, [[text, link or null], …]: together they are ppText's */
function ppLinkRuns(html){const d=ttParse('<!doctype html><body>'+ppClean(html),'text/html').body,L=[];d.querySelectorAll('a').forEach(a=>{a.prepend('\ufdd0');a.append('\ufdd1');L.push(ppLinkOf(a))});
 let i=0;return ppText(d.innerHTML).split('\ufdd0').flatMap((x,n)=>{const p=n?x.split('\ufdd1'):['',x];return[n?[p[0],L[i++]]:null,[p.slice(1).join(''),null]]}).filter(x=>x&&x[0])}
/* for WordPro, whose links have an href: an address stays a link, a slide does not */
function ppLinksHref(html){if(!/<a /.test(html))return html;const d=ttParse('<!doctype html><body>'+html,'text/html').body;d.querySelectorAll('a').forEach(a=>{const n=ppLinkOf(a),k=n&&n.u?offLinkKind(n.u,''):{};if(k.k!='web'&&k.k!='mail')return a.replaceWith(...a.childNodes);a.setAttribute('href',k.k=='web'?k.u:n.u.trim());if(n.t)a.title=n.t;for(const x of'ult')a.removeAttribute('data-'+x)});return d.innerHTML}
/* ---- words ---- the words chosen in the text being typed (ti, a range in it) made a link that is still to be filled in, in a copy:
   {html, id, text, old: the link they have, lines: in several, isNew: none were chosen}. In a link, or with its words chosen, all of that link */
const pplUp=(n,top)=>{for(;n&&n!==top;n=n.parentNode)if(n.nodeType==1&&n.tagName=='A')return n;return null};
function pplTidy(root){for(const e of[...root.querySelectorAll('a,b,strong,i,em,u,s,strike,span,sub,sup')].reverse())if(!e.textContent)e.replaceWith(...e.childNodes)}
function ppLinkMark(ti,r){const path=n=>{const p=[];for(;n!==ti;n=n.parentNode)p.unshift([...n.parentNode.childNodes].indexOf(n));return p},c=ti.cloneNode(true),at=n=>path(n).reduce((x,i)=>x.childNodes[i],c),R=document.createRange(),id='new/'+ppId();
 R.setStart(at(r.startContainer),r.startOffset);R.setEnd(at(r.endContainer),r.endOffset);let As=[],lines=false,isNew=false;
 const G=ppfBlocks(c).map(b=>b.n.map(([x])=>{if(!R.intersectsNode(x))return null;const a=x===R.startContainer?R.startOffset:0,z=x===R.endContainer?R.endOffset:x.nodeValue.length;return z>a?[x,a,z]:null}).filter(Boolean)).filter(g=>g.some(([x,a,z])=>x.nodeValue.slice(a,z).trim()));
 const P=G.flat(),in_=P.map(([x])=>pplUp(x,c)),k0=in_[0]&&JSON.stringify(ppLinkOf(in_[0])),here=P.length?null:pplUp(R.startContainer,c);let old=null;
 if(here||k0&&in_.every(a=>a&&JSON.stringify(ppLinkOf(a))==k0)){As=here?[here]:[...new Set(in_)];old=ppLinkOf(As[0]);lines=G.length>1}
 else if(P.length){lines=G.length>1;const any=in_.find(Boolean);old=any?ppLinkOf(any):null;
  for(const g of G){const S=document.createRange(),[x,a]=g[0],[y,,z]=g.at(-1),xa=pplUp(x,c),ya=pplUp(y,c);xa?S.setStartBefore(xa):S.setStart(x,a);ya?S.setEndAfter(ya):S.setEnd(y,z);const e=document.createElement('a'),f=S.extractContents();f.querySelectorAll('a').forEach(n=>n.replaceWith(...n.childNodes));e.append(f);S.insertNode(e);As.push(e)}}
 else{isNew=true;let n=R.startContainer,o=R.startOffset;while(n.nodeType==1&&[...n.childNodes].some(x=>x.nodeType==1&&PPF_BLK.test(x.tagName))){const k=n.childNodes[Math.max(0,o-1)];o=o>0?(k.nodeType==3?k.nodeValue.length:k.childNodes.length):0;n=k}
  if(n.nodeType==1&&!n.textContent){n.replaceChildren();o=0}const S=document.createRange(),e=document.createElement('a');S.setStart(n,o);e.textContent='?';S.insertNode(e);As=[e]}
 for(const a of As){a.setAttribute('data-u',id);a.removeAttribute('data-l');a.removeAttribute('data-t')}pplTidy(c);
 return{html:ppClean(c.innerHTML),id,text:isNew?'':As.map(a=>a.textContent).join(''),old,lines,isNew}}
/* the link put in (ln null: taken away, its words stay), with other words for it where text is given: [the html, which <a> is its last, or -1] */
function ppLinkPut(m,ln,text){const d=ttParse('<!doctype html><body>'+m.html,'text/html').body,As=[...d.querySelectorAll('a')].filter(a=>a.getAttribute('data-u')==m.id);
 if(text!=null&&As.length){const w=document.createTreeWalker(As[0],NodeFilter.SHOW_TEXT),T=[];while(w.nextNode())T.push(w.currentNode);T.forEach((x,i)=>{x.nodeValue=i?'':text.replace(/^ | $/g,'\u00a0')});As.slice(1).forEach(a=>a.remove());As.length=1}
 for(const a of As){if(!ln){a.replaceWith(...a.childNodes);continue}a.removeAttribute('data-u');for(const k of'ult')if(ln[k])a.setAttribute('data-'+k,ln[k])}pplTidy(d);return[ppClean(d.innerHTML),ln&&As.length?[...d.querySelectorAll('a')].indexOf(As.at(-1)):-1]}
/* ---- the window's ---- K: {D, cur, sel, editing, file (read), stage, objOf, change, endEdit, startEdit, say, go} */
function ppLinks(X,K){
 const sites=new Set(),ti=()=>K.editing?K.stage.querySelector('.pp-o.editing .pp-ti'):null,cut=t=>t.length>44?t.slice(0,43)+'…':t;let kept=null;   /* kept: what was chosen in the text while the window asks */
 const range=()=>{const t=ti(),s=getSelection();if(!t||!s.rangeCount)return null;const r=s.getRangeAt(0);return t.contains(r.startContainer)&&t.contains(r.endContainer)?r:null};
 const objs=()=>K.sel.map(K.objOf).filter(o=>o&&o.t!='table');
 /* the link of what is chosen: in the text being typed, or the object's */
 function now(){if(K.editing){const r=range(),a=r&&(pplUp(r.startContainer,ti())||pplUp(r.endContainer,ti()));return a?ppLinkOf(a):null}return K.sel.length==1&&objs()[0]?.ln||null}
 function put(words,ln,text){if(!words){const os=objs(),j=JSON.stringify(ln||undefined);if(os.every(o=>JSON.stringify(o.ln)==j))return;return K.change(ln?'Link':'Remove link',()=>os.forEach(o=>{if(ln)o.ln={...ln};else delete o.ln}))}
  const{m,id}=words;kept=null;K.endEdit();const o=K.objOf(id);if(!o)return;const[h,n]=ppLinkPut(m,ln,text);if(h!=o.html)K.change(ln?'Link':'Remove link',()=>{o.html=h});
  K.startEdit(id);const a=n>=0&&ti()?.querySelectorAll('a')[n];if(a){const r=document.createRange(),s=getSelection();r.setStartAfter(a);r.collapse(true);s.removeAllRanges();s.addRange(r)}}
 const words=()=>{const r=range();if(!r)return null;kept=r.cloneRange();return{m:ppLinkMark(ti(),r),id:K.editing}};
 function start(){let w=null;if(K.editing){w=words();if(!w)return}else{if(!K.sel.length)return K.say('Select words or an object first');if(!objs().length)return K.say('A table cannot be a link')}
  const old=w?w.m.old:objs()[0].ln||null,D=K.D,k0=!old?'web':old.l?'slide':offLinkKind(old.u,'').k,kinds=['web','slide','mail'];if(k0=='file'||k0=='no'||k0=='place')kinds.push('as');
  const slides=D.slides.map((s,i)=>`<option value='${offEsc('slide/'+s.id)}'>${offEsc(ppSlideName(D,i))}${s.hidden?' (hidden)':''}</option>`).join(''),NAME={web:['Address','https://example.com'],mail:['Email address','name@example.com'],as:['Address',''],slide:['Slide','']};
  X.dialog(w?'Link':K.sel.length>1?'Link on the objects':'Link on the object',`<div style='display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;min-width:360px'>${w?`<label for='pplt'>Text to show</label><input id='pplt' class='t' ${w.m.lines?"disabled placeholder='Words in several lines'":''}>`:''}<label for='pplk'>Link to</label><select id='pplk' class='k'>${kinds.map(k=>`<option value='${k}'>${{web:'A web address',slide:'A slide in this presentation',mail:'An email address',as:'As in the file'}[k]}</option>`).join('')}</select><label for='ppla' class='al'></label><input id='ppla' class='a' spellcheck='false' maxlength='2000'><label for='ppls' class='sl'>Slide</label><select id='ppls' class='s' style='max-width:340px'><optgroup label='In the show'>${Object.entries(PPL_JUMP).map(([k,[n]])=>`<option value='${k}'>${n}</option>`).join('')}</optgroup><optgroup label='Slides'>${slides}</optgroup></select><label for='pplp'>ScreenTip</label><input id='pplp' class='p' maxlength='255' placeholder='Shown with the address (optional)'></div><p class='er' role='alert' style='color:var(--pp-er,#b91c1c);min-height:1.2em;margin:8px 0 0'></p>`,
   [['Cancel'],old?['Remove link',()=>put(w,null)]:null,['OK',d=>{const v=x=>d.querySelector(x).value,k=v('.k'),a=v('.a').trim(),bad=(t,f)=>{d.querySelector('.er').textContent=t;d.querySelector(f||'.a').focus();return false},ln={};
     if(k=='slide'){if(!v('.s'))return bad('Choose a slide.','.s');ln.l=v('.s')}else if(!a)return bad('Fill in where the link leads.');
     else if(k=='as'){if(a!==old.u){const q=offLinkKind(a,'PresentPro');if(q.k=='no'||q.k=='place')return bad(q.why||'This is not an address.')}ln.u=a!==old.u?a:old.u}
     else if(k=='web'){const u=/^[a-z][a-z0-9+.-]*:/i.test(a)&&!/^[^/:]+:\d/.test(a)?a:'https://'+a,q=offLinkKind(u,'PresentPro');if(q.k!='web')return bad(q.k=='no'?q.why:'This is not a web address.');ln.u=u}
     else{const u=a.replace(/^mailto:/i,'');if(!/^[^\s@<>?]+@[^\s@<>?]+(\?.*)?$/.test(u))return bad('This is not an email address.');ln.u='mailto:'+u}
     if(v('.p').trim())ln.t=v('.p').trim();let x=null;if(w&&!w.m.lines){x=v('.t');if(!x.trim())x=k=='slide'?d.querySelector('.s').selectedOptions[0].textContent:a;if(x===w.m.text)x=null}put(w,ln,x)},1]].filter(Boolean),d=>{
    const e=x=>d.querySelector(x),lab=()=>{const k=e('.k').value,s=k=='slide';e('.al').textContent=NAME[k][0];e('.a').placeholder=NAME[k][1];for(const x of['.al','.a'])e(x).style.display=s?'none':'';for(const x of['.sl','.s'])e(x).style.display=s?'':'none'};
    if(w)e('.t').value=w.m.lines?'':w.m.text;e('.p').value=old&&old.t||'';e('.k').value=kinds.includes(k0)?k0:'as';if(old&&old.l){e('.s').value=old.l;if(e('.s').selectedIndex<0)e('.er').textContent=ppLinkKind(D,old).why}else{e('.s').value='next';if(old)e('.a').value=k0=='mail'?old.u.trim().replace(/^mailto:/i,''):old.u}
    e('.k').onchange=()=>{lab();e('.er').textContent='';e(e('.k').value=='slide'?'.s':'.a').focus()};lab();setTimeout(()=>e(e('.k').value=='slide'?'.s':'.a').focus(),0)})}
 const remove=()=>{if(K.editing){const w=words();if(w&&w.m.old)put(w,null);kept=null}else put(null,null)};
 const opt=o=>({noun:'presentation',file:K.file,sites,...o});
 /* opened from the window, not in the show: a slide is gone to */
 function open(n){const k=ppLinkKind(K.D,n),N=K.D.slides.length;if(k.k=='slide')return K.go(k.i);if(k.k=='jump'){const i={next:K.cur+1,prev:K.cur-1,first:0,last:N-1}[k.j];return i==null?K.say('This link works in the show'):K.go(Math.max(0,Math.min(N-1,i)))}return offLinkOpen(X,k,opt())}
 const items=menu=>{const n=now();return[[n?'Edit link…':menu?'Link…':'Insert link…','Ctrl+K',start],...(n?[['Open link ('+cut(ppLinkSay(K.D,n))+')','',()=>open(n)],n.u?['Copy link address','',()=>offLinkCopy(n.u,K.say)]:null,['Remove link','',remove]]:[])]};
 /* ---- typing: what is typed right behind a link is not part of it, and a new line begins without it */
 K.stage.addEventListener('beforeinput',e=>{if(e.inputType!='insertText'||!e.data||e.isComposing||!ti())return;const r=range();if(!r||!r.collapsed)return;let n=r.startContainer,o=r.startOffset,a=pplUp(n,ti());
  /* the space typed just before, which had to be one that does not break to be seen: now there is a word behind it */if(!a&&n.nodeType==3&&o==1&&n.nodeValue=='\u00a0'&&n.previousSibling?.tagName=='A'&&e.data!=' '){e.preventDefault();n.nodeValue=' '+e.data;getSelection().collapse(n,1+e.data.length);ti().dispatchEvent(new Event('input',{bubbles:true}));return}
  if(a){const z=document.createRange();z.setStart(n,o);z.setEnd(a,a.childNodes.length);if(z.toString())return}else{a=n.nodeType==1?n.childNodes[o-1]:o?null:n.previousSibling;if(!a||a.nodeType!=1||a.tagName!='A')return}
  e.preventDefault();let t=a.nextSibling;if(!t||t.nodeType!=3){t=document.createTextNode('');a.after(t)}t.insertData(0,e.data==' '&&!/^\S/.test(t.nodeValue)?'\u00a0':e.data);getSelection().collapse(t,e.data.length);ti().dispatchEvent(new Event('input',{bubbles:true}))});
 K.stage.addEventListener('input',e=>{if(!/^insert(Paragraph|LineBreak)$/.test(e.inputType||'')||!ti())return;for(const a of ti().querySelectorAll('a'))if(!a.textContent){const s=getSelection(),in_=a.contains(s.anchorNode),p=a.parentNode,i=[...p.childNodes].indexOf(a);a.replaceWith(...a.childNodes);if(in_)s.collapse(p,i)}});
 X.root.addEventListener('keydown',e=>{if(!e.ctrlKey||e.shiftKey||e.altKey||e.metaKey||e.key.toLowerCase()!='k'||!e.target.closest('.pp-wrap'))return;e.preventDefault();e.stopPropagation();if(!e.repeat)start()},true);
 /* ---- the show ---- its links can be reached and say where they lead; s: the slide el was drawn from */
 function dress(el,s){const on=(e,n,label)=>{e.classList.add('pp-lk');e.tabIndex=0;e.setAttribute('role','link');const to=ppLinkSay(K.D,n);e.title=(n.t?n.t+'\n':'')+to;if(label!=null)e.setAttribute('aria-label',(label?label+'. ':'')+(n.t?n.t+'. ':'')+to)};
  for(const e of el.querySelectorAll('.pp-o')){const o=s.objs.find(o=>o.id==e.dataset.id);if(o&&o.ln)on(e,o.ln,(o.html?ppText(o.html):o.t=='img'?'Picture':o.t=='chart'?o.chart&&o.chart.title||'Chart':'').slice(0,200))}
  for(const a of el.querySelectorAll('a')){const n=ppLinkOf(a);if(n)on(a,n)}}
 const at=(e,s)=>{const x=e&&e.closest&&e.closest('.pp-lk');return!x?null:x.tagName=='A'?ppLinkOf(x):(s.objs.find(o=>o.id==x.dataset.id)||{}).ln||null};
 /* followed: S is the show's own {jump, slide, wait, back, tell}. What opens a window makes the show wait; one that cannot be opened is said in the show */
 async function follow(n,S){const k=ppLinkKind(K.D,n);if(k.k=='no')return S.tell(k.why);if(k.k=='jump')return S.jump(k.j);if(k.k=='slide')return S.slide(k.i);await S.wait();if(await offLinkOpen(X,k,opt())=='no')S.back()}
 /* the bar that says so, over the slide: back to the show, or its end */
 function bar(text,back,end){const b=document.createElement('div');b.className='wp-fb pp-wb';b.style.display='flex';b.setAttribute('role','status');const s=document.createElement('span');s.textContent=text;b.append(s);for(const[t,f]of[['▶ Back to the show',back],['End the show',end]]){const x=document.createElement('button');x.textContent=t;x.onclick=f;b.append(x)}X.q('.wp-tb').after(b);b.querySelector('button').focus({preventScroll:true});return b}
 return{start,remove,open,items,now,dress,at,follow,bar,back(){const t=ti();if(!t)return;t.focus({preventScroll:true});if(kept&&t.contains(kept.startContainer)&&t.contains(kept.endContainer)){const s=getSelection();s.removeAllRanges();s.addRange(kept)}kept=null}}}
