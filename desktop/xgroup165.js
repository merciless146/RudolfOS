/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 6 a): File Explorer's list in groups, by type, by when each was changed or by size.
   - Chosen in the sort list (its lower half) and in the right-click menu of an empty place (Group by…), kept for each folder as its order is
     (bd95xgrp:<id>: path -> [by what, the folded ones]); "Use this order for all folders" takes the grouping with it. At first there is none.
   - A heading for each group that has something in it, with how many. A click folds it, so does the keyboard: Tab goes from the list to the headings,
     Up, Down, Home and End along them, Enter or Space folds and unfolds, Left folds, Right unfolds, Escape goes back to the list.
   - The order within a group is the folder's own, "Folders first" too. The groups go newest first, largest first, or A to Z; the other way round when the
     folder is sorted by the same thing the other way round.
   - What is folded away is not selected, and is not counted as selected: Delete never takes what is not seen. A new file, or one shown from elsewhere,
     opens its group. While a search narrows the list every group is open.
   - Not in Recent, in what a search found, on a drive (none of them has an order to choose), or in a chooser.
   The headings are rows of the list among the others (xbig165.js for thousands of them); the type is the one its column shows, put in as text.
   grKit(W, A) -> what files25.js, xkeys165.js and xbar165.js call. Tests: iso/qt/shell2/xgroup165_t.js, iso/qt/webkit/xgroup165_ci.py, iso/qt/native/xgroup165_t.js. */
`Group by|Agrupar por|Agrupar por|Grouper par|Gruppieren nach|Группировать|分组依据|グループ化|분류 방법
Group by…|Agrupar por…|Agrupar por…|Grouper par…|Gruppieren nach…|Группировать…|分组依据…|グループ化…|분류 방법…
Group by: {a}…|Agrupar por: {a}…|Agrupar por: {a}…|Grouper par : {a}…|Gruppieren nach: {a}…|Группировка: {a}…|分组依据：{a}…|グループ化：{a}…|분류 방법: {a}…
No groups|Sin grupos|Sem grupos|Sans groupes|Keine Gruppen|Без групп|不分组|グループなし|분류 안 함
Date modified|Fecha de modificación|Data de modificação|Date de modification|Änderungsdatum|Дата изменения|修改日期|更新日時|수정한 날짜
Type|Tipo|Tipo|Type|Typ|Тип|类型|種類|유형
Size|Tamaño|Tamanho|Taille|Größe|Размер|大小|サイズ|크기
In the future|En el futuro|No futuro|Dans le futur|In der Zukunft|В будущем|将来|未来|미래
Today|Hoy|Hoje|Aujourd’hui|Heute|Сегодня|今天|今日|오늘
Yesterday|Ayer|Ontem|Hier|Gestern|Вчера|昨天|昨日|어제
Earlier this week|A principios de esta semana|No início desta semana|Plus tôt cette semaine|Anfang dieser Woche|Ранее на этой неделе|本周早些时候|今週の初め|이번 주 초
This month|Este mes|Este mês|Ce mois-ci|Dieser Monat|В этом месяце|本月|今月|이번 달
This year|Este año|Este ano|Cette année|Dieses Jahr|В этом году|今年|今年|올해
Older|Más antiguos|Mais antigos|Plus anciens|Älter|Ранее|更早|それ以前|오래 전
Not known|Desconocido|Desconhecido|Inconnu|Unbekannt|Неизвестно|未知|不明|알 수 없음
Folders|Carpetas|Pastas|Dossiers|Ordner|Папки|文件夹|フォルダー|폴더
Empty files|Archivos vacíos|Arquivos vazios|Fichiers vides|Leere Dateien|Пустые файлы|空文件|空のファイル|빈 파일
Up to {a}|Hasta {a}|Até {a}|Jusqu’à {a}|Bis {a}|До {a}|{a} 以下|{a} まで|{a} 이하
{a} to {b}|De {a} a {b}|De {a} a {b}|De {a} à {b}|{a} bis {b}|От {a} до {b}|{a} 到 {b}|{a} ～ {b}|{a} ~ {b}
Over {a}|Más de {a}|Mais de {a}|Plus de {a}|Über {a}|Более {a}|超过 {a}|{a} を超える|{a} 초과
Fold all groups|Contraer todos los grupos|Recolher todos os grupos|Réduire tous les groupes|Alle Gruppen einklappen|Свернуть все группы|折叠所有组|すべてのグループを折りたたむ|모든 그룹 접기
Unfold all groups|Expandir todos los grupos|Expandir todos os grupos|Développer tous les groupes|Alle Gruppen ausklappen|Развернуть все группы|展开所有组|すべてのグループを展開|모든 그룹 펼치기`.split('\n').forEach(r=>{const c=r.split('|');['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
{const st=document.createElement('style');st.textContent=`html body .win .body.xp25 .xgh button{display:flex;align-items:center;gap:7px;width:100%;margin:0;padding:7px 6px 3px;border:0;background:none!important;color:inherit!important;font:inherit;font-size:13px;font-weight:600;line-height:18px;text-align:left;cursor:pointer;border-radius:4px;min-height:0;box-shadow:none}
.xp25 .xgh button::before{content:'';flex:none;box-sizing:border-box;width:7px;height:7px;margin:0 2px 0 1px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-1px) rotate(45deg)}.xp25 .xgh button[aria-expanded=false]::before{transform:translateX(-1px) rotate(-45deg)}
.xp25 .xgh button::after{content:'';flex:1;border-top:1px solid var(--bd);margin-left:3px}.xp25 .xgh .xgt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xp25 .xgh .xgc{font-weight:400;opacity:.75;flex:none}
.xp25 .xgh button:focus-visible{outline:2px solid var(--ac);outline-offset:-2px}.xp25 tr.xgh td{max-width:none;padding:0}.xp25 .xg>.xgh{grid-column:1/-1;margin:0;min-width:0;font-size:13px}
html.touch body .win .body.xp25 .xgh button{padding-top:12px;padding-bottom:10px}`;document.head.appendChild(st)}
const GRK=()=>'bd95xgrp:'+uid(),GR_BY=[['','No groups'],['type','Type'],['date','Date modified'],['size','Size']],GR_FOLDS=60;
/* sizes: each group's largest, in bytes, and how that is said */
const GR_SIZES=[[102400,'100 KB'],[1048576,'1 MB'],[10485760,'10 MB'],[104857600,'100 MB'],[1073741824,'1 GB']];
const GR_DATES=[['future','In the future'],['today','Today'],['yday','Yesterday'],['week','Earlier this week'],['month','This month'],['year','This year'],['old','Older']];
/* where a time falls (ms -> one of GR_DATES), for a list drawn now; weeks begin on Sunday, as in the desktop's calendar */
function grWhen(now){const n=new Date(now),y=n.getFullYear(),m=n.getMonth(),d=n.getDate(),at=(...a)=>new Date(...a).getTime(),L=[['future',at(y,m,d+1)],['today',at(y,m,d)],['yday',at(y,m,d-1)],['week',at(y,m,d-n.getDay())],['month',at(y,m,1)],['year',at(y,0,1)]];
 return t=>{if(!(t>0))return'none';for(const[k,s]of L)if(t>=s)return k;return'old'}}
function grKit(W,A){const {q,P}=A,pick=!!A.pick,so=q('.so');let cur=null;
 const no=pn=>pick||!!pn.remote||!!pn.special||!!(pn.filt&&pn.deep);
 /* ---- what is kept: by what this folder is grouped, and its folded groups */
 function get(p){const w=ld(GRK(),{}),r=w&&w[p.join('\\')];if(Array.isArray(r))return{k:String(r[0]||''),f:Array.isArray(r[1])?r[1].map(String):[]};
  const own=typeof downloadsPath=='function'&&USER&&pkey(p)==pkey(downloadsPath()),df=own?null:ld('bd95xsortdef:'+uid(),null);return{k:df&&df[2]||'',f:[]}}
 function keep(pn){if(!USER)return;const w=ld(GRK(),{});w[pn.path.join('\\')]=pn.gf.size?[pn.gk,[...pn.gf].slice(-GR_FOLDS)]:[pn.gk];svj(GRK(),w)}
 function at(pn){const k=pkey(pn.path);if(pn.ga!==k){const g=get(pn.path);pn.ga=k;pn.gk=GR_BY.some(x=>x[0]==g.k)?g.k:'';pn.gf=new Set(g.f);pn.gn=0}return pn.gk}
 /* (what the rows depend on: files25.js keeps them until it changes) */
 const v=pn=>no(pn)||!at(pn)?'':pn.gk+pn.gn;
 /* ---- the rows of a folder, in their order, put into their groups: each group's together, the folded ones' left out; pn.gl: the groups */
 function order(pn,rows){if(no(pn))return rows;if(!at(pn)){pn.gl=null;return rows}const by=pn.gk,G=new Map(),when=by=='date'?grWhen(Date.now()):null,T1=by=='type'?new Map():null;
  /* (a text's bytes are counted only when its letters leave it open which group it is in: thousands of them are drawn at every change) */
  const bytes=v=>{if(typeof v=='string'&&v.length&&!/^(data|rudolf\w*):/.test(v.slice(0,20))){const i=GR_SIZES.findIndex(x=>v.length<=x[0]);if(i<0||3*v.length<=GR_SIZES[i][0])return v.length}return sizeOf(v)};
  const id=r=>{const o=r.drive||r.hid,dir=o?o.dir:isDir(r.v);
   if(by=='date')return when(+(o?r.mtime:(fileMeta(r.p)||{}).m)||0);if(dir)return'dir';
   if(by=='size'){const n=o?+r.size:bytes(r.v);if(!(n>=0))return'none';if(!n)return's0';for(let i=0;i<GR_SIZES.length;i++)if(n<=GR_SIZES[i][0])return's'+(i+1);return's'+(GR_SIZES.length+1)}
   const t=fType(r.n,r.v).replace(' \u00b7 on the disk','');let k=T1.get(t);if(!k)T1.set(t,k='t:'+t);return k};
  for(const r of rows){const k=id(r);let g=G.get(k);if(!g)G.set(k,g={id:k,rows:[]});g.rows.push(r)}
  const same=pn.sk==by,up=same?pn.sd>0:by=='type',ff=xfoldFirst(),D=GR_DATES.map(x=>x[0]),nm=g=>g.id=='dir'?'Folder':g.id.slice(2);
  /* (what has no place in the order, last; the folders, where they stand by themselves: first when folders are) */
  const rank=g=>g.id=='none'?2:g.id=='dir'&&(ff||by=='size')?ff?-1:1:0;
  const L=[...G.values()].sort((a,b)=>{const x=rank(a),y=rank(b);if(x!=y)return x-y;const c=by=='type'?nm(a).localeCompare(nm(b)):by=='date'?D.indexOf(b.id)-D.indexOf(a.id):a.id<b.id?-1:a.id>b.id?1:0;return up?c:-c});
  const all=!!pn.filt,out=[];let was=pn.gf.size;
  for(const g of L){g.n=g.rows.length;g.shut=!all&&pn.gf.has(g.id);if(g.shut&&pn.sel.size&&g.rows.some(r=>pn.sel.has(pkey(r.p)))){g.shut=false;pn.gf.delete(g.id)}
   g.s=out.length;if(!g.shut)for(const r of g.rows)out.push(r);g.rows=null}
  if(was!=pn.gf.size)keep(pn);pn.gl=L;return out}
 const on=pn=>!no(pn)&&at(pn)&&pn.gl||null,hidden=pn=>(on(pn)||[]).reduce((n,g)=>n+(g.shut?g.n:0),0);
 /* the rows with their headings among them: what the pane lists ({gh: a group} for a heading), .heads: the headings' places */
 function mix(pn,rows,off){const L=on(pn);if(!L)return rows;const o=[];o.heads=[];for(const g of L){o.heads.push(o.length+(off||0));o.push({gh:g});if(!g.shut)for(let i=0;i<g.n;i++)o.push(rows[g.s+i])}return o}
 const name=g=>{const i=+g.id.slice(1),z=GR_SIZES;return g.id=='none'?T_('Not known'):g.id=='dir'?T_('Folders'):g.id.startsWith('t:')?g.id.slice(2):g.id=='s0'?T_('Empty files'):/^s\d$/.test(g.id)?i==1?xlT('Up to {a}',{a:z[0][1]}):i>z.length?xlT('Over {a}',{a:z[z.length-1][1]}):xlT('{a} to {b}',{a:z[i-2][1],b:z[i-1][1]}):T_((GR_DATES.find(x=>x[0]==g.id)||[,g.id])[1])};
 /* a heading: a row of the table, or a line across the icons */
 function head(pn,g,tr){const b=document.createElement('button'),t=document.createElement('span'),c=document.createElement('span'),nm=name(g);b.type='button';b.dataset.g=g.id;t.className='xgt';t.textContent=nm;c.className='xgc';c.textContent=g.n.toLocaleString(LOC());b.append(t,c);
  b.setAttribute('aria-expanded',g.shut?'false':'true');b.setAttribute('aria-label',nm+', '+(g.n==1?xlT('1 item'):xlT('{n} items',{n:g.n})));b.tabIndex=stop(pn)==g.id?0:-1;
  b.onclick=e=>{e.stopPropagation();fold(pn,g.id,!g.shut,!e.detail)};b.ondblclick=e=>e.stopPropagation();b.onkeydown=e=>keys(e,pn,g);b.onfocus=()=>{pn.gt=g.id;for(const x of heads(pn))x.tabIndex=x===b?0:-1};
  let e;if(tr){e=document.createElement('tr');const d=document.createElement('td');d.colSpan=4;d.appendChild(b);e.appendChild(d)}else{e=document.createElement('h4');e.setAttribute('role','presentation');e.appendChild(b)}
  e.className='xgh';e.oncontextmenu=x=>{x.preventDefault();x.stopPropagation();menu(x.clientX,x.clientY,pn)};return e}
 const boxOf=pn=>A.box(pn),heads=pn=>{const b=boxOf(pn);return b?[...b.querySelectorAll('.xgh button')]:[]},stop=pn=>{const L=on(pn)||[];return L.some(g=>g.id==pn.gt)?pn.gt:(L[0]||{}).id};
 /* a heading brought into view and given the keyboard */
 function focus(pn,id){const L=on(pn),b=boxOf(pn);if(!L||!b||!L.some(g=>g.id==id))return false;let h=heads(pn).find(x=>x.dataset.g==id);
  if(!h&&b.__xv){let i=A.links(pn);for(const g of L){if(g.id==id)break;i+=1+(g.shut?0:g.n)}b.__xv.show(i);h=heads(pn).find(x=>x.dataset.g==id)}
  if(!h)return false;h.focus({preventScroll:true});const r=h.getBoundingClientRect(),t=b.getBoundingClientRect(),th=b.querySelector('thead');const up=t.top+(th?th.getBoundingClientRect().height:0)-r.top;if(up>0)b.scrollTop-=up;else if(r.bottom>t.bottom)b.scrollTop+=r.bottom-t.bottom;return true}
 function keys(e,pn,g){if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;const k=e.key,L=on(pn)||[],i=L.findIndex(x=>x.id==g.id);let to=-1;
  if(k=='ArrowDown')to=Math.min(L.length-1,i+1);else if(k=='ArrowUp')to=Math.max(0,i-1);else if(k=='Home')to=0;else if(k=='End')to=L.length-1;
  else if(k=='Enter'||k==' '){if(!e.repeat)fold(pn,g.id,!g.shut,true)}else if(k=='ArrowLeft'){if(!g.shut)fold(pn,g.id,true,true)}else if(k=='ArrowRight'){if(g.shut)fold(pn,g.id,false,true)}
  else if(k=='Escape')A.list();else return;e.preventDefault();e.stopPropagation();if(to>=0)focus(pn,L[to].id)}
 /* ---- folding: ids of the groups (one, or all), on or off. key: by the keyboard, which stays at the heading. The list stays where it is */
 function fold(pn,ids,shut,key){const L=on(pn);if(!L||pn.filt)return;const S=new Set([].concat(ids));if(shut){const rows=A.rows(pn);for(const g of L)if(S.has(g.id)&&!g.shut)for(let i=0;i<g.n;i++)pn.sel.delete(pkey(rows[g.s+i].p))}
  for(const x of S){if(shut)pn.gf.add(x);else pn.gf.delete(x)}pn.gn++;keep(pn);const b=boxOf(pn),top=b?b.scrollTop:0;A.draw();const n=boxOf(pn);if(n){n.scrollTop=top;if(pn.xvm)pn.xvm.top=top}
  if(key&&S.size==1)focus(pn,[...S][0]);else A.list()}
 function by(pn,k){if(no(pn))return;at(pn);if(pn.gk===k)return;pn.gk=k;pn.gf=new Set();pn.gt=null;pn.gn++;keep(pn);pn.xvm=null;A.draw()}
 /* ---- the menus: a row of the right-click menu (and of the toolbar's ⋯, when the sort list has no room), which opens the groups' own */
 function menu(x,y,pn){at(pn);const L=on(pn),f=!!L&&!pn.filt;cmenu(x,y,[...GR_BY.map(([k,l])=>[T_(l),()=>by(pn,k),true,{check:pn.gk==k}]),'-',[T_('Fold all groups'),()=>fold(pn,L.map(g=>g.id),true),f&&L.some(g=>!g.shut)],[T_('Unfold all groups'),()=>fold(pn,L.map(g=>g.id),false),f&&L.some(g=>g.shut)]],{title:T_('Group by'),kbd:true})}
 function item(x,y){if(pick)return null;const pn=P(),off=no(pn),k=off?'':at(pn);return[k?xlT('Group by: {a}…',{a:T_(GR_BY.find(g=>g[0]==k)[1])}):T_('Group by…'),()=>menu(x,y,pn),!off,{icon:'🗂️'}]}
 /* ---- the sort list's lower half: the choice is told from an order by its value, and the list goes on showing the order */
 const og=document.createElement('optgroup');
 if(!pick&&so){for(const[k]of GR_BY){const o=document.createElement('option');o.value='g:'+k;og.appendChild(o)}so.appendChild(og);
  so.parentNode.addEventListener('change',e=>{if(e.target!==so||!so.value.startsWith('g:'))return;e.stopPropagation();const k=so.value.slice(2);so.value=P().sk;by(P(),k)},true)}
 function sync(){if(pick||!so)return;const pn=P(),k=no(pn)?'':at(pn),l=T_('Group by');if(og.label!==l)og.label=l;[...og.children].forEach((o,i)=>{const t=(GR_BY[i][0]===k?'✓ ':'\u2003 ')+T_(GR_BY[i][1]);if(o.textContent!==t)o.textContent=t})}
 if(!pick&&so)so.addEventListener('pointerdown',sync,true);
 /* ---- the arrow keys among the icons: from row i, d lines on, c columns (undefined: not in groups; xkeys165.js goes on as it did). The column is kept
    where a line has one; a group's last line is stopped at before the next group */
 function step(pn,i,d,c,far){const L=(on(pn)||[]).filter(g=>!g.shut);if(!L.length)return;const n=L[L.length-1].s+L[L.length-1].n;let g=L.findIndex(x=>i<x.s+x.n);if(g<0)return i;const col=(i-L[g].s)%c;
  for(let k=Math.abs(d);k;k--){const p=i-L[g].s,m=L[g].n-1,r=Math.floor(p/c);
   if(d>0){if(r<Math.floor(m/c))i=L[g].s+Math.min(m,(r+1)*c+col);else if(L[g+1]){g++;i=L[g].s+Math.min(col,L[g].n-1)}else return far?n-1:i}
   else if(r)i=L[g].s+(r-1)*c+col;else if(L[g-1]){g--;const l=L[g].n-1;i=L[g].s+Math.min(l,Math.floor(l/c)*c+col)}else return far?0:i}
  return i}
 /* the heading that has the keyboard, noted before a redraw: the function that gives it back to it */
 function held(f){const h=f&&f.closest&&f.closest('.xgh button');if(!h)return null;const pn=P(),id=h.dataset.g;return()=>focus(pn,id)}
 return{v,order,hidden,mix,head,item,sync,step,held,key:pn=>no(pn)?'':at(pn),by:k=>by(P(),k)}}
