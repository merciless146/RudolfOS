/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 4; docs/plan-1.6.4.md, track A2 item 20): File Explorer's status line and its details view's columns.
   - The free space of the disk the open folder is on ("7 items · 174.0 GB free of 238.0 GB"): it said "Storage: 67.55 MB of 9.6 GB used", what the
     page keeps in the browser's own store, which is nothing the person has. The account's folders: rudolfd's dl/space (statvfs, as df), asked
     for at most every 20 s, and only while a window shows them; what is known is shown at once and drawn anew when the answer comes, so
     nothing waits for it. A drive, a share, a phone or a cloud: with its own listing (fs/list says what the folder's own disk has). A figure
     that is not known is left out. In the browser-only version there is no disk to ask about: what the page keeps, "in this browser".
   - A column's edge dragged sizes it, a double click on it fits the column to what it holds; kept for the account (bd95xcol:<id>, {name, date,
     type, size}: pixels), for every folder. An account that never sized one has the columns as before: shared out by the browser.
   Called by files25.js (updStat, rStat, drawPane, drawRemote). */
const XL_ROWS=`{n} items|{n} elementos|{n} itens|{n} éléments|{n} Elemente|Объектов: {n}|{n} 个项目|{n} 個の項目|항목 {n}개
1 item|1 elemento|1 item|1 élément|1 Element|Объектов: 1|1 个项目|1 個の項目|항목 1개
{n} of {m} items|{n} de {m} elementos|{n} de {m} itens|{n} éléments sur {m}|{n} von {m} Elementen|Объектов: {n} из {m}|{n} / {m} 个项目|{m} 個中 {n} 個の項目|항목 {m}개 중 {n}개
{n} selected|{n} seleccionados|{n} selecionados|{n} sélectionnés|{n} ausgewählt|Выбрано: {n}|已选择 {n} 个|{n} 個を選択|{n}개 선택됨
{f} free of {t}|{f} libres de {t}|{f} livres de {t}|{f} libres sur {t}|{f} frei von {t}|Свободно {f} из {t}|{f} 可用，共 {t}|空き {f} / {t}|{t} 중 {f} 사용 가능
{f} used in this browser|{f} usados en este navegador|{f} usados neste navegador|{f} utilisés dans ce navigateur|{f} in diesem Browser belegt|Занято в этом браузере: {f}|此浏览器中已使用 {f}|このブラウザーで {f} を使用中|이 브라우저에서 {f} 사용 중
{f} of {t} used in this browser|{f} de {t} usados en este navegador|{f} de {t} usados neste navegador|{f} sur {t} utilisés dans ce navigateur|{f} von {t} in diesem Browser belegt|Занято в этом браузере: {f} из {t}|此浏览器中已使用 {f}，共 {t}|このブラウザーで {t} 中 {f} を使用中|이 브라우저에서 {t} 중 {f} 사용 중
Standard column widths|Anchos de columna estándar|Larguras de coluna padrão|Largeurs de colonne standard|Standardspaltenbreiten|Обычная ширина столбцов|标准列宽|標準の列幅|기본 열 너비
Drag to size the column; double-click to fit it|Arrastra para cambiar el ancho; doble clic para ajustarlo|Arraste para mudar a largura; clique duas vezes para ajustar|Glissez pour changer la largeur ; double-cliquez pour l’ajuster|Ziehen ändert die Breite; Doppelklick passt sie an|Перетащите, чтобы изменить ширину; двойной щелчок — по содержимому|拖动可调整列宽；双击可自动适应|ドラッグで幅を変更、ダブルクリックで内容に合わせる|끌어서 너비 조정, 두 번 클릭하면 내용에 맞춤`;
XL_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
const xlT=(en,v)=>T_(en).replace(/\{([a-z])\}/g,(m,k)=>v&&k in v?String(v[k]):m);
/* ---------- the free space */
const XLF={at:0,q:null,v:null,k:'',cb:new Set()},XLF_AGE=20000;
/* a disk's figures, or null: both must be numbers that can be true (a cloud that does not say how much room it has gives none) */
function xlSpace(j){const t=+(j&&j.total),f=j&&j.free!=null?+j.free:NaN;return t>0&&f>=0&&f<=t?{f,t}:null}
/* of the disk the account's folders are on: what is known now ({f,t}, {used,t} in a browser alone, or null); then() when an answer changed it */
function xlHome(then){const k=RD?'disk':'browser';if(XLF.k!==k){XLF.k=k;XLF.v=null;XLF.at=0}
 if(Date.now()-XLF.at<XLF_AGE)return XLF.v;if(then)XLF.cb.add(then);if(XLF.q)return XLF.v;
 const q=XLF.q=(RD?rd('dl/space').then(xlSpace):storageInfo().then(s=>({used:s.used,t:s.quota}))).catch(()=>null).then(v=>{if(XLF.q!==q)return;XLF.q=null;XLF.at=Date.now();
  const ch=JSON.stringify(v)!==JSON.stringify(XLF.v);XLF.v=v;const L=[...XLF.cb];XLF.cb.clear();if(ch)L.forEach(f=>{try{f()}catch(e){}})});return XLF.v}
const xlSaid=v=>!v?'':v.used!=null?xlT(v.t?'{f} of {t} used in this browser':'{f} used in this browser',{f:fmtB(v.used),t:fmtB(v.t||0)}):xlT('{f} free of {t}',{f:fmtB(v.f),t:fmtB(v.t)});
/* the status line: n shown (of m, when a folder is shown in part), sel selected, on a drive its name, then the disk's figures */
function xlLine(o){const c=o.m>o.n?xlT('{n} of {m} items',{n:o.n,m:o.m}):o.n==1?xlT('1 item'):xlT('{n} items',{n:o.n});return[o.on?c+' — '+o.on:c,o.sel?xlT('{n} selected',{n:o.sel}):'',xlSaid(o.v)].filter(Boolean).join(' · ')}
/* a drive's own, from its listing: a read-only one with nothing free (a disc, always full) says nothing of it */
function xlRemote(pn){const s=pn.rSpace;if(!s||!pn.remote||s.at!==pn.remote.path)return null;return pn.remote.ro&&s.v&&!s.v.f?null:s.v}
/* ---------- the columns */
const XLC_MIN=44,XLC_MAX=2000,XLC_DEF={name:320,date:110,type:160,size:100},xlcK=()=>'bd95xcol:'+uid();
function xlcGet(){const w=ld(xlcK(),null),o={};if(w&&typeof w=='object')for(const k in XLC_DEF){const n=+w[k];if(n>=XLC_MIN&&n<=XLC_MAX)o[k]=Math.round(n)}return Object.keys(o).length?o:null}
const xlcKept=()=>!!xlcGet();
/* t: the table drawn; keys: its columns; fit(k): the texts of every row in that column (those not made too), or null: the rows made are enough */
function xlCols(t,keys,fit){const ths=[...t.tHead.rows[0].cells];let W=xlcGet();
 const put=w=>{let g=t.querySelector('colgroup');if(!w){if(g)g.remove();t.classList.remove('xcolw');t.style.width='';return}
  if(!g){g=document.createElement('colgroup');keys.forEach(()=>g.appendChild(document.createElement('col')));t.prepend(g)}
  let s=0;keys.forEach((k,i)=>{const x=w[k]||XLC_DEF[k];s+=x;g.children[i].style.width=x+'px'});t.classList.add('xcolw');t.style.width=s+'px'};
 t.__xlc=()=>{W=xlcGet();put(W)};put(W);
 /* (the widths as they are drawn, taken when the first column is sized) */
 const now=()=>{const o=Object.assign({},W);keys.forEach((k,i)=>{if(!t.classList.contains('xcolw')||!o[k])o[k]=Math.max(XLC_MIN,ths[i].offsetWidth)});return o};
 const keep=w=>{W=w;svj(xlcK(),w);document.querySelectorAll('.xp25 .xc table').forEach(x=>{if(x.__xlc)x.__xlc()})};
 ths.forEach((th,i)=>{const k=keys[i],h=document.createElement('i');h.className='xcolh';h.title=T_('Drag to size the column; double-click to fit it');h.setAttribute('aria-hidden','true');h.tabIndex=-1;/* (no stop for Tab: a11y25.js gives one to what is clicked) */th.appendChild(h);
  h.onclick=e=>e.stopPropagation();   /* (never the heading's sort) */
  h.ondblclick=e=>{e.preventDefault();e.stopPropagation();const w=now();w[k]=xlcFit(t,i,fit&&fit(k));keep(w)};
  h.onpointerdown=e=>{if(e.button)return;e.preventDefault();e.stopPropagation();const x0=e.clientX,z=th.offsetWidth?th.getBoundingClientRect().width/th.offsetWidth||1:1,w=now(),w0=w[k];let moved=false,over=false;
   try{h.setPointerCapture(e.pointerId)}catch(x){}h.classList.add('on');
   const mv=v=>{const d=(v.clientX-x0)/z;if(!moved&&Math.abs(d)<3)return;moved=true;w[k]=Math.round(Math.min(XLC_MAX,Math.max(XLC_MIN,w0+d)));put(w)};
   const end=()=>{if(over)return;over=true;h.classList.remove('on');h.onpointermove=h.onpointerup=h.onpointercancel=h.onlostpointercapture=null;if(moved)keep(w)};
   h.onpointermove=mv;h.onpointerup=v=>{mv(v);end()};h.onpointercancel=h.onlostpointercapture=end}})}
/* the width that shows the whole of column i: the widest of what is made, and of the texts of the rows that are not */
function xlcFit(t,i,texts){const wide=c=>{const r=document.createRange();r.selectNodeContents(c);const z=c.offsetWidth?c.getBoundingClientRect().width/c.offsetWidth||1:1;return r.getBoundingClientRect().width/z};
 const th=t.tHead.rows[0].cells[i];let m=wide(th)+14,pad=14;const cs=[...t.tBodies[0].rows].filter(r=>!r.classList.contains('xvsp')&&!r.classList.contains('xgh')&&r.cells[i]).map(r=>r.cells[i]);
 if(cs.length){const s=getComputedStyle(cs[0]);pad=parseFloat(s.paddingLeft)+parseFloat(s.paddingRight)+2;let extra=0,g=null;try{g=document.createElement('canvas').getContext('2d');g.font=s.font||`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`}catch(e){}
  for(const c of cs){const w=wide(c);m=Math.max(m,w+pad);if(g&&texts)extra=Math.max(extra,w-g.measureText(c.parentNode.dataset.n||'').width)}
  if(g&&texts&&texts.length>cs.length)for(const x of texts)m=Math.max(m,g.measureText(x).width+(i?0:Math.max(0,Math.min(60,extra)))+pad)}
 return Math.round(Math.min(XLC_MAX,Math.max(XLC_MIN,Math.ceil(m))))}
/* the right-click menus' row, only once a column was sized: the widths as before */
const xlcItem=()=>xlcKept()?['Standard column widths',()=>{try{localStorage.removeItem(xlcK())}catch(e){}document.querySelectorAll('.xp25 .xc table').forEach(x=>{if(x.__xlc)x.__xlc()})},true,{icon:'↔'}]:null;
/* a name that a folder of the home is shown and kept on the disk by already (its key here is DOCUMENTS, its name Documents) */
function xlTwin(dir,nv){const k=typeof HD_TOPR=='object'&&Object.prototype.hasOwnProperty.call(HD_TOPR,nv)?HD_TOPR[nv]:null;return!!k&&k in(node(dir)||{})&&pName([...dir,k])===nv}
