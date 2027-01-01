/* ===== 1.6.5 (ppfind165; docs/plan-1.6.5.md Part 25, item 6): PresentPro's Find and Replace (Ctrl+F, Ctrl+H, F3, Shift+F3). A bar under the
   toolbar, WordPro's (.wp-fb): it covers nothing, so the slide a match is on is seen while the bar is used. Looked in: the text of every
   slide's text boxes and shapes, the cells of its tables and its speaker notes, hidden slides too. A match may run over words formatted
   differently (what takes its place has the look of its first letter), never from one paragraph or cell into the next.
   What is found is marked on layers over the slide and over the notes: nothing is put into the slide's own elements, so a mark cannot be saved.
   Text from a deck is only read as text and written back into text nodes; every changed piece went through ppClean first. ===== */
const PPF_BLK=/^(P|DIV|LI|UL|OL)$/;
/* the paragraphs of an element: [{t: the text, n: [[text node, where it starts], …]}, …], the same for a deck's html and for what ppObjEl drew of it */
function ppfBlocks(root){const out=[];let b=null;const cut=()=>{b=null};
 const walk=e=>{for(const n of e.childNodes){if(n.nodeType==3){if(!n.nodeValue)continue;if(!b)out.push(b={t:'',n:[]});b.n.push([n,b.t.length]);b.t+=n.nodeValue}else if(n.nodeType==1){if(n.tagName=='BR'){cut();continue}const k=PPF_BLK.test(n.tagName);if(k)cut();walk(n);if(k)cut()}}};walk(root);return out}
const ppfDoc=html=>ttParse('<!doctype html><body>'+ppClean(html),'text/html').body;
/* where o.t is in a text: [[start, end], …]. A space also finds the space that does not break (typing two spaces makes one) */
function ppfIn(text,o){const out=[];if(!o.t||!text)return out;const re=new RegExp(o.t.replace(/\u00a0/g,' ').replace(/[.*+?^${}()|[\]\\\/]/g,'\\$&').replace(/ /g,'[ \\u00a0]'),o.mc?'gu':'giu'),L=/[\p{L}\p{N}\p{M}_]/u;let m;
 while((m=re.exec(text))){const s=m.index,e=s+m[0].length;if(o.whole){const a=[...text.slice(Math.max(0,s-2),s)].at(-1),z=[...text.slice(e,e+2)][0],f=[...m[0]];if(a&&L.test(a)&&L.test(f[0])||z&&L.test(z)&&L.test(f.at(-1))){re.lastIndex=s+f[0].length;continue}}out.push([s,e])}
 return out}
/* o.t replaced by rep in an object's html: everywhere, or (only: {b, s}) in one place. Gives [the new html, how many] */
function ppfHtml(html,o,rep,only){const d=ppfDoc(html);let n=0;ppfBlocks(d).forEach((b,bi)=>{if(only&&only.b!=bi)return;
  for(const[s,e]of ppfIn(b.t,o).reverse()){if(only&&only.s!=s)continue;n++;let r=rep.replace(/ {2}/g,' \u00a0');if(!s)r=r.replace(/^ /,'\u00a0');if(e==b.t.length)r=r.replace(/ $/,'\u00a0');   /* (a space there would not show) */
   let first=true;for(const[x,at]of b.n){const len=x.__l??(x.__l=x.nodeValue.length);if(at+len<=s||at>=e)continue;const v=x.nodeValue,a=Math.max(0,s-at),z=Math.min(len,e-at);x.nodeValue=v.slice(0,a)+(first?r:'')+v.slice(z);first=false}}
  /* formatting left around nothing goes; a paragraph left empty keeps its line */
  for(const[x]of b.n){if(x.nodeValue)continue;let p=x.parentNode;x.remove();while(p&&p!==d&&!PPF_BLK.test(p.tagName)&&!p.childNodes.length){const u=p.parentNode;p.remove();p=u}if(p&&p!==d&&!p.childNodes.length)p.appendChild(document.createElement('br'))}});
 return[n?d.innerHTML:html,n]}
function ppfText(text,o,rep,only){let n=0,t=text;for(const[s,e]of ppfIn(text,o).reverse()){if(only&&only.s!=s)continue;n++;t=t.slice(0,s)+rep+t.slice(e)}return[t,n]}
/* the bar. K: the window's own {D, cur, sel, editing (read), pick(slide, object), change, endEdit, stage, box, ov, notes, focus()} */
function ppFind(X,K){
 const bar=document.createElement('div');bar.className='wp-fb pp-fb';bar.style.display='none';bar.setAttribute('role','search');bar.setAttribute('aria-label','Find and replace');
 bar.innerHTML=ttUi`<input class='pf-t' placeholder='Find' aria-label='Find' spellcheck='false'><input class='pf-r' placeholder='Replace with' aria-label='Replace with' spellcheck='false'><label title='Match case'><input type='checkbox' class='pf-c' aria-label='Match case'> Aa</label><label><input type='checkbox' class='pf-w'> Whole word</label><button class='pf-p' title='Previous (Shift+F3)' aria-label='Previous'>▲</button><button class='pf-n' title='Next (F3)' aria-label='Next'>▼</button><button class='pf-1'>Replace</button><button class='pf-a'>Replace all</button><span class='fcnt' role='status'></span><button class='pf-x' title='Close (Esc)' aria-label='Close'>✕</button>`;
 X.q('.wp-tb').after(bar);const g=c=>bar.querySelector(c),fi=g('.pf-t'),ri=g('.pf-r'),cnt=g('.fcnt');
 const lay=document.createElement('div');lay.className='pp-fm';lay.setAttribute('aria-hidden','true');K.box.appendChild(lay);
 const nl=document.createElement('div');nl.className='pp-fnm';nl.setAttribute('aria-hidden','true');K.notes.after(nl);
 let at=null,base=null,last=null;   /* the match shown, where the search began, and what was shown last: places, [slide, object, row, column, paragraph, letter] */
 const NOTES=1e9,open=()=>bar.style.display!='none',opt=()=>({t:fi.value,mc:g('.pf-c').checked,whole:g('.pf-w').checked});
 const cmp=(a,b)=>{for(let i=0;i<6;i++){const d=(a[i]??-1)-(b[i]??-1);if(d)return d}return 0};
 /* every match of the deck, in the order of the slides; the paragraphs of a text already read are kept while the bar is open */
 const seen=new Map(),paras=html=>{let v=seen.get(html);if(!v)seen.set(html,v=ppfBlocks(ppfDoc(html)).map(b=>b.t));return v};
 function pieces(s){const out=[];s.objs.forEach((o,oi)=>{if((o.t=='text'||o.t=='shape')&&o.html)out.push({p:[oi,0,0],html:o.html,set:v=>{o.html=v}});else if(o.t=='table')(o.rows||[]).forEach((r,ri_)=>r.forEach((c,ci)=>{if(c)out.push({p:[oi,ri_,ci],html:c,set:v=>{r[ci]=v}})}))});if(s.notes)out.push({p:[NOTES,0,0],text:s.notes,set:v=>{s.notes=v}});return out}
 function hits(only){const o=opt(),H=[];if(!o.t)return H;K.D.slides.forEach((s,i)=>{if(only!=null&&i!=only)return;for(const x of pieces(s))(x.html!=null?paras(x.html):[x.text]).forEach((t,b)=>{for(const[a]of ppfIn(t,o))H.push([i,...x.p,b,a])})});return H}
 /* from where the next one is looked for: the match shown, or, once another slide or object was chosen, that */
 const si=()=>K.sel.length?K.D.slides[K.cur].objs.findIndex(o=>o.id==K.sel[0]):-1,still=x=>x[0]==K.cur&&(x[1]==NOTES||!K.sel.length||x[1]==si()),here=()=>at&&still(at)?at:[K.cur,si()];
 function place(h){const s=K.D.slides[h[0]],o=s.objs[h[1]];return`slide ${h[0]+1}`+(s.hidden?' (hidden)':'')+(h[1]==NOTES?', notes':o&&o.t=='table'?', table':'')}
 function show(h,H,more){at=last=h;const f=document.activeElement;K.pick(h[0],h[1]==NOTES?null:K.D.slides[h[0]].objs[h[1]].id);if(h[1]==NOTES)K.showNotes();draw(true);if(bar.contains(f)&&document.activeElement!==f)f.focus({preventScroll:true});cnt.textContent=`${H.findIndex(x=>!cmp(x,h))+1} of ${H.length} · ${place(h)}${more||''}`}
 function step(d){if(!fi.value){fi.focus();return}K.endEdit();const a=here(),H=hits();if(!H.length){at=null;draw();cnt.textContent='No matches';return}
  const h=d>0?H.find(x=>cmp(x,a)>0):H.findLast(x=>cmp(x,a)<0);show(h||(d>0?H[0]:H.at(-1)),H,h?'':d>0?' (from the first slide again)':' (from the last slide again)');base=at}
 function typed(){at=null;K.endEdit();if(!still(last||[base[0],si()]))base=here();const H=hits();if(!H.length){draw();cnt.textContent=fi.value?'No matches':'';return}show(H.find(x=>cmp(x,base)>=0)||H[0],H)}
 function one(){if(!fi.value)return fi.focus();K.endEdit();const h=at&&here()===at&&hits(at[0]).find(x=>!cmp(x,at));if(!h)return step(1);
  K.change('Replace',()=>{const x=pieces(K.D.slides[h[0]]).find(x=>!cmp([0,...x.p],[0,h[1],h[2],h[3]])),w={b:h[4],s:h[5]};x.set((x.html!=null?ppfHtml(x.html,opt(),ri.value,w):ppfText(x.text,opt(),ri.value,w))[0])});
  at=[...h.slice(0,5),h[5]+ri.value.length-.5];step(1)}   /* (on from behind the new words: "a" for "aa" does not find itself) */
 function all(){if(!fi.value)return fi.focus();K.endEdit();if(!hits().length){cnt.textContent='No matches';return}let n=0,sl=0;
  K.change('Replace all',()=>K.D.slides.forEach(s=>{let k=0;for(const x of pieces(s)){const[v,m]=x.html!=null?ppfHtml(x.html,opt(),ri.value):ppfText(x.text,opt(),ri.value);if(m){x.set(v);k+=m}}n+=k;if(k)sl++}));
  at=null;draw();cnt.textContent=`${n} replaced on ${sl} slide${sl==1?'':'s'}`}
 /* the marks: over the slide shown, where its letters are on the screen, and over the notes (the same words in the same type, unseen but for the marks) */
 function draw(scroll){lay.replaceChildren();nl.replaceChildren();if(!open()||!fi.value||K.editing)return;const s=K.D.slides[K.cur],B=K.box.getBoundingClientRect();if(!s||!B.width)return;const el={};
  for(const h of hits(K.cur)){if(h[1]==NOTES)continue;const k=h.slice(1,4).join();if(!(k in el)){const o=s.objs[h[1]],e=[...K.stage.querySelectorAll('.pp-o')].find(x=>x.dataset.id==o.id);const c=e&&(o.t=='table'?e.querySelector('table')?.rows[h[2]]?.cells[h[3]]:e.querySelector('.pp-ti'));el[k]=c?ppfBlocks(c):null}
   const b=el[k]&&el[k][h[4]],q=b&&ppfIn(b.t,opt()).find(x=>x[0]==h[5]);if(!q)continue;const r=document.createRange(),pt=(v,end)=>{const x=b.n.findLast(([,p])=>end?p<v:p<=v);return[x[0],v-x[1]]};r.setStart(...pt(q[0]));r.setEnd(...pt(q[1],true));const now=at&&!cmp(h,at);
   const C=[];for(const c of r.getClientRects()){if(c.width<.5)continue;const l=C.at(-1);if(l&&Math.abs(c.left-l.right)<1&&c.top<l.bottom&&c.bottom>l.top){l.right=c.right;l.top=Math.min(l.top,c.top);l.bottom=Math.max(l.bottom,c.bottom)}else C.push({left:c.left,top:c.top,right:c.right,bottom:c.bottom})}   /* (one mark for a word formatted in two ways) */
   for(const c of C){const m=document.createElement('i');if(now)m.className='cur';m.style.cssText=`left:${(c.left-B.left)/B.width*100}%;top:${(c.top-B.top)/B.height*100}%;width:${(c.right-c.left)/B.width*100}%;height:${(c.bottom-c.top)/B.height*100}%`;lay.appendChild(m)}}
  const c=lay.querySelector('.cur');if(c&&scroll)c.scrollIntoView({block:'nearest',inline:'nearest'});
  const v=K.notes.value,N=ppfIn(v,opt());if(!N.length)return;let p=0;for(const[a,z]of N){nl.append(v.slice(p,a));const m=document.createElement('mark');m.textContent=v.slice(a,z);if(at&&at[0]==K.cur&&at[1]==NOTES&&at[5]==a)m.className='cur';nl.append(m);p=z}nl.append(v.slice(p)+'\n');
  nl.style.width=K.notes.clientWidth+'px';nl.style.height=K.notes.clientHeight+'px';const m=nl.querySelector('.cur');if(m&&scroll)K.notes.scrollTop=Math.max(0,m.offsetTop-20);nl.scrollTop=K.notes.scrollTop}
 /* the slide was drawn anew (an edit, an undo, another slide or size): the marks and the count follow */
 function redrawn(){if(!open())return;draw();const H=hits(),i=at?H.findIndex(x=>!cmp(x,at)):-1;if(fi.value)cnt.textContent=!H.length?'No matches':i>=0&&at[0]==K.cur?`${i+1} of ${H.length} · ${place(at)}`:H.length+' found'}
 function start(rep){let t='';const n=K.notes;if(K.editing)t=getSelection().toString();else if(document.activeElement===n)t=n.value.slice(n.selectionStart,n.selectionEnd);const was=open();K.endEdit();if(!was)at=null;base=here();last=null;bar.style.display='flex';if(t.trim()&&!/\n/.test(t)&&t.length<200)fi.value=t;
  const f=rep&&fi.value?ri:fi;f.focus();f.select();if(fi.value&&!(was&&!t))typed()}
 function close(){const n=at&&at[1]==NOTES&&at[0]==K.cur&&ppfIn(K.notes.value,opt()).find(x=>x[0]==at[5]);bar.style.display='none';lay.replaceChildren();nl.replaceChildren();seen.clear();if(n){K.notes.focus();K.notes.setSelectionRange(...n)}else K.focus()}
 fi.oninput=g('.pf-c').onchange=g('.pf-w').onchange=typed;K.notes.addEventListener('input',redrawn);K.notes.addEventListener('scroll',()=>{nl.scrollTop=K.notes.scrollTop});
 g('.pf-n').onclick=()=>step(1);g('.pf-p').onclick=()=>step(-1);g('.pf-1').onclick=one;g('.pf-a').onclick=all;g('.pf-x').onclick=close;
 bar.addEventListener('keydown',e=>{if(e.key=='Escape'){e.preventDefault();e.stopPropagation();close()}else if(e.key=='Enter'&&!e.isComposing&&(e.target===fi||e.target===ri)){e.preventDefault();e.target===ri?one():step(e.shiftKey?-1:1)}});
 /* the keys, wherever in the window the typing is: the slide, a text being typed, the notes, the list; a question's window keeps its own */
 X.root.addEventListener('keydown',e=>{if(e.metaKey||e.altKey||e.target.closest('.wp-dlg'))return;const k=e.key.toLowerCase();if(e.ctrlKey&&!e.shiftKey&&(k=='f'||k=='h')){e.preventDefault();e.stopPropagation();if(!e.repeat)start(k=='h')}
  else if(e.key=='F3'&&!e.ctrlKey){e.preventDefault();e.stopPropagation();if(!open()){start(false);if(!fi.value)return}else step(e.shiftKey?-1:1)}},true);
 return{start,step,one,all,close,redrawn,get open(){return open()},get at(){return at},hits:()=>hits(),count:()=>cnt.textContent}}
