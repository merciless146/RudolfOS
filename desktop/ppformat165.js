/* ===== 1.6.5 (ppformat165; docs/plan-1.6.5.md Part 25, item 8): PresentPro's formatting copied and pasted (Ctrl+Shift+C, Ctrl+Shift+V) and its
   Font window (Ctrl+T), for the words chosen while typing, the word the caret is in, or the chosen objects.
   A letter's look is {font,size,b,i,u,s,v,color,hl}: v 'sup', 'sub' or '', hl '' for no highlight. An object keeps font, size, bold and colour
   for all of its words; the rest is in its html. ppkMap writes that html anew: the same letters, lines, lists and links, each run of letters with
   only what differs from its surroundings, so a look put on and taken off again leaves nothing behind. Text stays text nodes, and the html goes
   in and out through ppClean. An object's own look (fill, outline, shadow …) is taken as it is drawn, so "as the theme has it" becomes a colour
   where the object it is put on would show another. ===== */
const PPK_CSS=['color','font-family','font-size','font-weight','font-style','text-decoration','text-decoration-line','background-color'],ppkTheme=D=>PP_THEMES[D.theme]||PP_THEMES.office,ppkHex=c=>{const h=ppHex(c);if(h||!c)return h;const g=document.createElement('canvas').getContext('2d');g.fillStyle=String(c);return ppHex(g.fillStyle)},   /* (a colour may be a name) */
 ppkSame=(k,a,b)=>k=='color'||k=='hl'?a===b||(ppkHex(a)||'')==(ppkHex(b)||''):k=='font'?String(a).toLowerCase()==String(b).toLowerCase():(a||0)==(b||0);
/* the look of an element's letters, in something of the look k */
function ppkIn(e,k){const t=e.tagName,c=e.style,n={...k};if(t=='B'||t=='STRONG')n.b=1;if(t=='I'||t=='EM')n.i=1;if(t=='U')n.u=1;if(t=='S'||t=='STRIKE')n.s=1;if(t=='SUP'||t=='SUB')n.v=t.toLowerCase();
 if(c.fontWeight)n.b=c.fontWeight=='bold'||+c.fontWeight>=600?1:0;if(c.fontStyle)n.i=/italic|oblique/.test(c.fontStyle)?1:0;const d=c.textDecorationLine||c.textDecoration||'';if(/underline/.test(d))n.u=1;if(/line-through/.test(d))n.s=1;
 if(c.color)n.color=c.color;if(c.backgroundColor&&!/^transparent$|^rgba.*, ?0\)$/.test(c.backgroundColor))n.hl=c.backgroundColor;if(c.fontFamily)n.font=c.fontFamily.split(',')[0].replace(/["']/g,'').trim();
 const z=/^([\d.]+)(px|pt|em|%)$/.exec(c.fontSize);if(z)n.size=Math.round(+z[1]*({px:1,pt:4/3,em:k.size,'%':k.size/100}[z[2]])*100)/100;return n}
/* an object's look for words that say nothing of their own, as ppObjEl draws it */
const ppkBase=(D,o)=>{const th=ppkTheme(D);return{font:String(o.font||(o.ph=='title'?th.tf:th.bf)),size:+o.fs||24,b:o.bold?1:0,i:0,u:0,s:0,v:'',color:String(o.color||(o.t=='shape'?'#ffffff':th.fg)),hl:''}};
/* the colour its words have by themselves: a placeholder's is written in it, and follows the theme all the same */
const ppkAuto=(D,o)=>o.ph?ppkTheme(D)[o.ph=='title'?'title':'fg']:ppkBase(D,{...o,color:null}).color;
/* an object's html written anew. was, now: the object's look before and after; f(letters, their look, where they begin) gives [[letters, look], …];
   drop: what the lines and lists themselves no longer say */
function ppkMap(html,was,now,f,drop){const out=document.createElement('div');let at=0;
 const put=(dst,t,k,kd,a)=>{const L=dst.__l,key=JSON.stringify(k);if(L&&L.a===a&&L.key==key&&dst.lastChild===L.top){L.x.nodeValue+=t;return}
  let top=null,e=null;const add=n=>{if(e)e.appendChild(n);else top=n;e=n};const st=document.createElement('span'),S=(p,v)=>st.style.setProperty(p,v);
  if(!ppkSame('font',k.font,kd.font))S('font-family',/^[\w-]+$/.test(k.font)?k.font:`"${k.font}"`);if(!ppkSame('size',k.size,kd.size))S('font-size',k.size+'px');if(!ppkSame('color',k.color,kd.color))S('color',k.color);if(k.hl)S('background-color',k.hl);if(kd.b&&!k.b)S('font-weight','normal');if(kd.i&&!k.i)S('font-style','normal');
  if(st.getAttribute('style'))add(st);if(k.b&&!kd.b)add(document.createElement('b'));if(k.i&&!kd.i)add(document.createElement('i'));if(k.u)add(document.createElement('u'));if(k.s)add(document.createElement('s'));if(k.v)add(document.createElement(k.v));const x=document.createTextNode(t);add(x);
  let to=dst;if(a){to=L&&L.a===a&&dst.lastChild===L.top?L.top:dst.appendChild(a.cloneNode(false))}to.appendChild(top);dst.__l={a,key,x,top:a?to:top}};
 const walk=(src,dst,k,kd,a)=>{for(const n of src.childNodes){if(n.nodeType==3){const t=n.nodeValue;if(t)for(const[p,l]of f(t,k,at))if(p)put(dst,p,l,kd,a);at+=t.length;continue}if(n.nodeType!=1)continue;
   if(n.tagName=='BR'){dst.appendChild(document.createElement('br'));continue}
   if(PPF_BLK.test(n.tagName)){const e=n.cloneNode(false),len=n.textContent.length,own=ppkIn(n,k);e.style.removeProperty('text-decoration');e.style.removeProperty('text-decoration-line');e.style.removeProperty('background-color');if(drop&&drop(at,at+len))for(const p of PPK_CSS)e.style.removeProperty(p);if(!e.getAttribute('style'))e.removeAttribute('style');dst.appendChild(e);walk(n,e,own,{...ppkIn(e,kd),u:0,s:0,hl:''},a);continue}
   walk(n,dst,ppkIn(n,k),kd,n.tagName=='A'?n:a)}};walk(ppfDoc(html||''),out,was,now,null);return ppClean(out.innerHTML)}
/* the letters from a to z of an object's html and their looks: [[letters, look], …] */
function ppkRuns(html,base,a,z){const L=[];ppkMap(html,base,base,(t,k,at)=>{const p=t.slice(Math.max(0,a-at),Math.max(0,z-at));if(p)L.push([p,k]);return[[t,k]]});return L}
/* a look (any of its keys) put on the letters from a to z: on all of them, the object keeps what it can keep itself. color '' is the automatic one */
function ppkSet(D,o,look,a,z){const was=ppkBase(D,o),n=ppText(o.html)?ppfDoc(o.html).textContent.length:0,all=a<=0&&z>=n,own=k=>{const v={...k,...look};if(!v.color)v.color=ppkAuto(D,o);return v};
 if(all){if('font'in look)o.font=look.font;if('size'in look)o.fs=look.size;if('b'in look)o.bold=look.b?1:undefined;if('color'in look)o.color=look.color||(o.ph?ppkAuto(D,o):undefined)}
 if(!n)return;const now=ppkBase(D,o);o.html=ppkMap(o.html,was,now,(t,k,at)=>{const i=Math.max(0,Math.min(t.length,a-at)),j=Math.max(i,Math.min(t.length,z-at));return[[t.slice(0,i),k],[t.slice(i,j),own(k)],[t.slice(j),k]]},all?()=>true:(s,e)=>e>s&&s>=a&&e<=z)}
/* ---- an object's own look ---- */
const ppkLine=o=>o.t=='shape'&&/^(line|arrow|conn)$/.test(o.shape),ppkWords=o=>o.t=='text'||o.t=='shape'&&!ppkLine(o);
/* a look kept to be pasted: auto says on what kind of thing its colour was the automatic one, which it then stays on another of that kind */
const ppkKeep=(D,o,k)=>({...k,auto:!o.ph&&ppkSame('color',k.color,ppkAuto(D,o))?o.t:''}),ppkFor=(k,o)=>{const{auto,...v}=k;if(auto&&auto==o.t&&!o.ph)v.color='';return v};
function ppkTake(D,o){const th=ppkTheme(D),ln=ppkLine(o),c={t:o.t,op:o.op,shadow:o.shadow},w=o.t=='shape'?o.lw??(ln?3:0):o.lw||(o.t=='img'?2:1);
 if(o.t=='table')return{t:'table',tb:{color:o.color,line:o.line,band:o.band},k:{size:o.fs||16}};
 c.line=ln?{c:o.line||th.fg,w}:o.line&&o.line!='none'&&w?{c:o.line,w}:null;if(c.line)c.line.dash=o.dash;if(o.t=='img')c.pic={round:o.round,br:o.br,ct:o.ct};
 if(ppkWords(o)){c.fill=o.fill??(o.t=='shape'?th.acc[0]:'none');const r=ppkRuns(o.html,ppkBase(D,o),0,1/0),f=r.find(x=>x[0].trim());
  if(f){c.k=ppkKeep(D,o,f[1]);const l=[...ppfDoc(o.html).querySelectorAll('p,div,li')].find(e=>e.textContent.trim());c.par={align:l&&l.style.textAlign||o.align||(o.t=='shape'?'center':'left'),valign:o.valign||(o.t=='shape'?'middle':'top'),ls:o.ls}}}
 return c}
/* …and put on another; false: there is nothing in it for that one. The words' look alone (from words): only k */
function ppkGive(D,c,o){let did=false;const k=c.k&&ppkFor(c.k,o);
 if(o.t=='table'){if(c.tb){for(const x in c.tb){if(c.tb[x]===undefined)delete o[x];else o[x]=c.tb[x]}did=true}if(k){o.fs=k.size;did=true}return did}
 if(o.t=='chart'||o.t=='icon')return false;
 if(c.t&&c.t!='table'){did=true;for(const x of['op','shadow'])if(c[x])o[x]=c[x];else delete o[x];
  if(c.line){o.line=c.line.c;o.lw=c.line.w;if(c.line.dash)o.dash=c.line.dash;else delete o.dash}else if(!ppkLine(o)){delete o.line;delete o.lw;delete o.dash}
  if(c.fill!=null&&ppkWords(o)){if(c.fill=='none'&&o.t=='text')delete o.fill;else o.fill=c.fill}
  if(c.pic&&o.t=='img')for(const x in c.pic)if(c.pic[x]===undefined)delete o[x];else o[x]=c.pic[x];
  if(c.par&&ppkWords(o)){o.align=c.par.align;o.valign=c.par.valign;if(c.par.ls)o.ls=c.par.ls;else delete o.ls;/* lines that say their own side no longer do */const d=ppfDoc(o.html||'');d.querySelectorAll('[style]').forEach(e=>{e.style.removeProperty('text-align');if(!e.getAttribute('style'))e.removeAttribute('style')});if(o.html)o.html=d.innerHTML}}
 if(k&&ppkWords(o)){ppkSet(D,o,k,0,1/0);did=true}return did}
/* the colours by name, for a list that is read out */
const PPK_COLORS=['Black','Dark grey','Grey','Light grey','Pale grey','White','Dark red','Red','Orange','Yellow','Light green','Green','Light blue','Blue','Dark blue','Purple','Pale red','Pale orange','Pale yellow','Pale green','Pale teal','Pale blue','Pale purple','Pale pink'];
let PPK_CLIP=null;   /* what was copied: of an object (ppkTake's) or of words ({k}); one for every window of PresentPro */
/* ---- the window's ---- K: {D, sel, editing (read), stage, objOf, change, endEdit, startEdit, say} */
function ppFormat(X,K){
 const live=document.createElement('div');live.className='pp-live';live.setAttribute('role','status');X.root.appendChild(live);const tell=t=>{K.say(t);live.textContent='';setTimeout(()=>{live.textContent=t},30)};
 const ti=()=>K.editing?K.stage.querySelector('.pp-o.editing .pp-ti'):null,len=r=>r.toString().length,objs=()=>K.sel.map(K.objOf).filter(Boolean);let kept=null;
 /* what is chosen in the text being typed: {a, z} letters from its beginning; car: nothing is, and {b, o} its paragraph and place there, a to z the word around it */
 function words(){const t=ti(),s=getSelection();if(!t||!s.rangeCount)return null;const r=s.getRangeAt(0);if(!t.contains(r.startContainer)||!t.contains(r.endContainer))return null;const m=document.createRange();m.selectNodeContents(t);m.setEnd(r.startContainer,r.startOffset);const a=len(m),z=a+len(r);if(z>a)return{a,z};
  const B=ppfBlocks(t);let g=0,b=-1,o=0,n=r.startContainer;if(n.nodeType==1)n=n.childNodes[r.startOffset]||n.childNodes[r.startOffset-1]||n;B.forEach((x,i)=>{const in_=x.n.some(([y])=>y===n||n.nodeType==1&&n.contains(y)||r.startContainer===y);if(a>=g&&a<=g+x.t.length&&(b<0||in_)){b=i;o=a-g;x.g=g}g+=x.t.length});
  if(b<0)return{a,z:a,car:1,b:0,o:0};const T=B[b].t,p=/[^\s\u00a0]*$/.exec(T.slice(0,o))[0].length,q=/^[^\s\u00a0]*/.exec(T.slice(o))[0].length;
  /* (an empty line between two others has no letters, and no word) */const here=B[b].n.some(([y])=>y===n||n.nodeType==1&&n.contains(y));return here?{a:B[b].g+o-p,z:B[b].g+o+q,car:1,b,o,c:a,s:B[b].g}:{a,z:a,car:1,b:-1,o:0,n:r.cloneRange()}}
 /* …and chosen again, in the text as it was drawn anew */
 function choose(w){const t=ti();if(!t||!w)return;t.focus({preventScroll:true});const s=getSelection(),B=ppfBlocks(t);if(w.car){if(w.n&&t.contains(w.n.startContainer)){s.removeAllRanges();s.addRange(w.n);return}const b=B[w.b];if(!b)return;const x=b.n.findLast(([,p],i)=>!i||p<w.o);s.collapse(x[0],w.o-x[1]);return}
  let g=0,S=null,E=null;for(const b of B)for(const[x]of b.n){const l=x.nodeValue.length;if(!S&&g+l>w.a)S=[x,w.a-g];if(g<w.z)E=[x,Math.min(l,w.z-g)];g+=l}if(S&&E){const r=document.createRange();r.setStart(...S);r.setEnd(...E);s.removeAllRanges();s.addRange(r)}}
 const fresh=o=>o&&!ppText(o.html);   /* (nothing typed yet: the look is the whole object's) */
 /* done to the words of w in the text being typed: one step to undo, the text still being typed and the same words chosen */
 function onWords(label,w,f){const id=K.editing;kept=null;K.endEdit();const o=K.objOf(id);if(!o)return;const j=JSON.stringify(o);const t=JSON.parse(j);f(t);if(JSON.stringify(t)!=j)K.change(label,()=>{for(const k in o)if(!(k in t))delete o[k];Object.assign(o,t)});K.startEdit(id);choose(w)}
 function copy(){if(K.editing){const w=words(),o=K.objOf(K.editing);if(!w)return;const b=ppkBase(K.D,o);/* the first letter chosen; with nothing chosen the one before the caret, at a line's beginning the one behind it */
   const[a,z]=!w.car?[w.a,w.z]:w.b<0?[0,0]:w.c>w.s?[w.c-1,w.c]:[w.c,w.c+1],r=ppkRuns(ti().innerHTML,b,a,z),f=r.find(x=>x[0].trim())||r[0];PPK_CLIP={k:ppkKeep(K.D,o,f?f[1]:b)};return tell('Formatting of the words copied')}
  const o=objs()[0];if(!o)return tell('Select words or an object first');if(o.t=='chart'||o.t=='icon')return tell(`${o.t=='chart'?'A chart':'An icon'} has no formatting to copy`);PPK_CLIP=ppkTake(K.D,o);tell('Formatting copied')}
 function paste(){const c=PPK_CLIP;if(!c)return tell('Copy formatting first (Ctrl+Shift+C)');
  if(K.editing){const w=words(),o=K.objOf(K.editing);if(!w)return;if(!c.k||c.t=='table')return tell('What was copied has no formatting for words');if(w.a==w.z&&!fresh(o))return tell('Select the words first');const k=ppkFor(c.k,o);
   onWords('Paste formatting',w,o=>ppkSet(K.D,o,k,w.a,w.z));return tell('Formatting pasted')}
  const os=objs();if(!os.length)return tell('Select words or an object first');if(!os.some(o=>ppkGive(K.D,c,JSON.parse(JSON.stringify(o)))))return tell('What was copied has no formatting for this');K.change('Paste formatting',()=>os.forEach(o=>ppkGive(K.D,c,o)));tell('Formatting pasted')}
 /* ---- the Font window ---- only what is changed in it is changed in the words: where they differ, it says so and leaves them */
 const val=e=>{const o={font:e('fo').value,size:e('z').value,v:e('v').value};for(const k of'bius')o[k]=e(k).indeterminate?null:e(k).checked?1:0;for(const[k,c]of[['color','c'],['hl','h']])o[k]=e(c).value=='own'?e(c+'c').value:e(c).value;return o};
 function font(){const w=K.editing?words():null;let os,tb=false,none=false;
  if(K.editing){const o=K.objOf(K.editing);if(!w)return;if(w.a==w.z&&!fresh(o))return tell('Select the words first');os=[o];kept=w;none=fresh(o)}
  else{os=objs().filter(o=>ppkWords(o)||o.t=='table');if(!os.length)return tell(K.sel.length?'There are no words in this':'Select words or an object first');tb=os.some(o=>o.t=='table');none=os.every(o=>o.t=='table'||fresh(o))}
  const only=os.every(o=>o.t=='table'),R=os.flatMap(o=>{if(o.t=='table')return[['x',{size:o.fs||16}]];const b=ppkBase(K.D,o),r=ppkRuns(o.html,b,w&&!fresh(o)?w.a:0,w&&!fresh(o)?w.z:1/0);return(r.length?r:[['x',b]]).map(([t,k])=>[t,{...k,au:ppkSame('color',k.color,ppkAuto(K.D,o))}])}).map(x=>x[1]),W=R.filter(k=>k.font),was={};
  for(const k of['font','size','b','i','u','s','v','color','hl']){const L=k=='size'?R:W;was[k]=L.length&&L.every(x=>ppkSame(k,x[k],L[0][k]))?L[0][k]:undefined}
  const auto=W.length>0&&W.every(k=>k.au);let snap=null;
  const fonts=was.font&&!OFF_FONTS.some(f=>f.toLowerCase()==was.font.toLowerCase())?[was.font,...OFF_FONTS]:OFF_FONTS,mix="<option value='' hidden>(different ones)</option>",box=(c,t)=>`<label><input type='checkbox' class='${c}'> ${t}</label>`,colors=(c,t,n)=>`<label for='ppk-${c}'>${t}</label><span><select id='ppk-${c}' class='${c}'>${mix}<option value='auto'>${n}</option>${OFF_PALETTE.map((h,i)=>`<option value='${h}'>${PPK_COLORS[i]}</option>`).join('')}<option value='own'>Another colour</option></select> <input type='color' class='${c}c' aria-label='${t}: another colour'></span>`;
  X.dialog('Font',`<div class='pp-fd'><label for='ppk-f'>Font</label><select id='ppk-f' class='fo'>${mix}${fonts.map(f=>`<option>${offEsc(f)}</option>`).join('')}</select><label for='ppk-z'>Size</label><input id='ppk-z' class='z' type='number' min='4' max='400' step='any' placeholder='(different ones)'><span>Style</span><span class='r' role='group' aria-label='Style'>${box('b','Bold')}${box('i','Italic')}${box('u','Underline')}${box('s','Strikethrough')}</span><label for='ppk-v'>Position</label><select id='ppk-v' class='v'>${mix}<option value='n'>Normal</option><option value='sup'>Superscript</option><option value='sub'>Subscript</option></select>${colors('c','Text colour','Automatic')}${colors('h','Highlight','None')}</div><div class='pp-fp' aria-hidden='true'><div><i>Aa </i><span></span></div></div><p class='pp-fn'></p><p class='er' role='alert'></p>`,
   [['Cancel'],['OK',d=>{const e=c=>d.querySelector('.'+c),set={},z=e('z'),now=val(e);if(z.validity.badInput||(z.value===''?was.size!==undefined:!(+z.value>=4&&+z.value<=400))){e('er').textContent='The size is a number from 4 to 400.';z.focus();return false}
     for(const k in now)if(now[k]!==snap[k]&&now[k]!==''&&now[k]!=null)set[k]=k=='size'?Math.round(now[k]*10)/10:k=='v'&&now.v=='n'||(k=='color'||k=='hl')&&now[k]=='auto'?'':now[k];
     if(!Object.keys(set).length)return;
     if(K.editing)onWords('Font',w,o=>ppkSet(K.D,o,set,w.a,w.z));else K.change('Font',()=>os.forEach(o=>{if(o.t=='table'){if(set.size)o.fs=set.size}else ppkSet(K.D,o,set,0,1/0)}))},1]],d=>{
    d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','Font');const e=c=>d.querySelector('.'+c),sm=d.querySelector('.pp-fp span'),say=((w?ti().textContent.slice(w.a,w.z):'')||os.map(o=>ppText(o.html||'')).find(Boolean)||'').replace(/\s+/g,' ').trim().slice(0,40)||'Sample';sm.textContent=say;
    e('fo').value=was.font===undefined?'':fonts.find(f=>f.toLowerCase()==was.font.toLowerCase());e('z').value=was.size??'';for(const k of'bius'){e(k).checked=!!was[k];e(k).indeterminate=was[k]===undefined}e('v').value=was.v===undefined?'':was.v||'n';
    const show=(c,v,a)=>{const h=v&&ppkHex(v),p=h&&OFF_PALETTE.find(x=>ppHex(x)==h);e(c).value=a?'auto':v===undefined?'':p||'own';e(c+'c').value=h?'#'+h.toLowerCase():c=='h'?'#ffff00':'#000000'};show('c',was.color,auto);show('h',was.hl,was.hl==='');
    snap=val(e);
    if(only)for(const c of['fo','b','i','u','s','v','c','cc','h','hc'])e(c).disabled=true;if(none&&!only)for(const c of['i','u','s','v','h','hc'])e(c).disabled=true;
    d.querySelector('.pp-fn').textContent=only?'In a table, only the size can be chosen.':none?'Type the words first for italic, underline and the rest.':tb?'In the table, only the size changes.':'';
    const base=os.find(o=>o.t!='table'),bb=base?ppkBase(K.D,base):{font:'Calibri',color:'#111',size:16},pv=()=>{const s=sm.style,c=e('c').value,h=e('h').value;s.fontFamily=`"${(e('fo').value||bb.font).replace(/["\\]/g,'')}",Calibri,Carlito,Arial,sans-serif`;s.fontSize=Math.max(8,Math.min(44,+e('z').value||bb.size))*(e('v').value.length==3?.66:1)+'px';s.fontWeight=e('b').checked?'bold':'normal';s.fontStyle=e('i').checked?'italic':'normal';s.textDecoration=[e('u').checked&&'underline',e('s').checked&&'line-through'].filter(Boolean).join(' ')||'none';const v=e('v').value,i=sm.previousSibling;s.verticalAlign=v=='sup'?'super':v;i.style.display=v=='sup'||v=='sub'?'':'none';i.style.font=`normal ${Math.max(8,Math.min(44,+e('z').value||bb.size))}px Calibri,Carlito,Arial,sans-serif`;
      const col=c=='own'?e('cc').value:c=='auto'&&base?ppkAuto(K.D,base):/^#/.test(c)?c:bb.color;s.color=col;s.backgroundColor=h=='own'?e('hc').value:h=='auto'||!h?'':h;const r=ppkHex(col)||'000000',l=[0,2,4].map(i=>parseInt(r.slice(i,i+2),16));/* (behind white words something dark, as on their slide) */d.querySelector('.pp-fp').classList.toggle('dk',l[0]*.3+l[1]*.59+l[2]*.11>170)};
    for(const c of['c','h']){e(c+'c').oninput=()=>{e(c).value='own'};e(c).addEventListener('change',()=>{const v=e(c).value;if(/^#/.test(v))e(c+'c').value=v})}d.addEventListener('input',pv);d.addEventListener('change',pv);pv();setTimeout(()=>{if(only)e('z').focus()},0)})}
 X.root.addEventListener('keydown',e=>{if(!e.ctrlKey||e.altKey||e.metaKey||!e.target.closest('.pp-wrap'))return;const k=e.key.toLowerCase(),f=e.shiftKey?{c:copy,v:paste}[k]:k=='t'?font:null;if(!f)return;e.preventDefault();e.stopPropagation();if(!e.repeat)f()},true);
 const items=()=>[['Copy formatting','Ctrl+Shift+C',copy],['Paste formatting','Ctrl+Shift+V',paste,false,!PPK_CLIP],['Font…','Ctrl+T',font]];
 return{copy,paste,font,items,back(){if(!kept)return false;const w=kept;kept=null;if(!ti())return false;choose(w);return true}}}
