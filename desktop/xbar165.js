/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 3): File Explorer's toolbar.
   - A button that cannot act now is greyed (aria-disabled, so it is still there for Tab and a screen reader): Paste with nothing copied, Cut, Copy,
     Rename, Delete, Compress and Download with nothing selected, Undo with nothing to undo, and all that write in a place that is only looked at.
     Pressed anyway, it says why.
   - On an installed Rudolf OS "Upload" and "Download" are "Copy in from…" and "Copy out to…", in the ⋯ menu (and the right-click menu): they bring a
     file from, or to, a folder that is chosen. The browser-only version has the two buttons and the two words, where they are true.
   - One line, whatever the window's width: the words go first, a group at a time (Preview and Split; Undo to Scan; Cut to Delete; New), each icon with
     its hover text and its name; then the last buttons go into the ⋯ menu. Nothing is cut off, and nothing wraps.
   - For the keyboard one stop: Left, Right, Home and End go along it, Escape goes back to the list.
   The buttons are files25.js's own (their classes and what they do); a later module's (scan62.js) comes in by itself. Called by files25.js. */
const XB_ROWS=`New file|Nuevo archivo|Novo arquivo|Nouveau fichier|Neue Datei|Новый файл|新建文件|新しいファイル|새 파일
Compress|Comprimir|Compactar|Compresser|Komprimieren|Сжать|压缩|圧縮|압축
Scan|Escanear|Digitalizar|Numériser|Scannen|Сканировать|扫描|スキャン|스캔
Scan into this folder|Escanear en esta carpeta|Digitalizar para esta pasta|Numériser dans ce dossier|In diesen Ordner scannen|Сканировать в эту папку|扫描到此文件夹|このフォルダーにスキャン|이 폴더로 스캔
Split|Dividir|Dividir|Diviser|Teilen|Разделить|拆分|分割|분할
Details|Detalles|Detalhes|Détails|Details|Таблица|详细信息|詳細|자세히
Icons|Iconos|Ícones|Icônes|Symbole|Значки|图标|アイコン|아이콘
Thumbnails|Miniaturas|Miniaturas|Miniatures|Miniaturen|Эскизы|缩略图|サムネイル|미리 보기 그림
Date modified|Fecha de modificación|Data de modificação|Date de modification|Änderungsdatum|Дата изменения|修改日期|更新日時|수정한 날짜
Type|Tipo|Tipo|Type|Typ|Тип|类型|種類|유형
Size|Tamaño|Tamanho|Taille|Größe|Размер|大小|サイズ|크기
Sort by: {a}|Ordenar por: {a}|Ordenar por: {a}|Trier par : {a}|Sortieren nach: {a}|Сортировка: {a}|排序方式：{a}|並べ替え：{a}|정렬 기준: {a}
Descending order|Orden descendente|Ordem decrescente|Ordre décroissant|Absteigend|По убыванию|降序|降順|내림차순
More commands|Más comandos|Mais comandos|Plus de commandes|Weitere Befehle|Другие команды|更多命令|その他のコマンド|기타 명령
Copy in from…|Copiar aquí desde…|Copiar para cá de…|Copier ici depuis…|Hierher kopieren von…|Скопировать сюда из…|从其他位置复制到此处…|別の場所からここにコピー…|다른 위치에서 여기로 복사…
Copy out to…|Copiar a…|Copiar para…|Copier vers…|Kopieren nach…|Скопировать в…|复制到其他位置…|別の場所にコピー…|다른 위치로 복사…
Copied to “{a}”: {n}|Copiado a «{a}»: {n}|Copiado para “{a}”: {n}|Copié vers « {a} » : {n}|Nach „{a}“ kopiert: {n}|Скопировано в «{a}»: {n}|已复制到“{a}”：{n}|「{a}」にコピーしました：{n}|“{a}”(으)로 복사됨: {n}
Open one of your own folders first.|Abra primero una de sus carpetas.|Abra primeiro uma das suas pastas.|Ouvrez d’abord un de vos dossiers.|Öffnen Sie zuerst einen Ihrer Ordner.|Сначала откройте одну из своих папок.|请先打开您自己的一个文件夹。|先に自分のフォルダーを開いてください。|먼저 내 폴더 중 하나를 여세요.
This place can only be looked at.|Este lugar solo se puede ver.|Este local só pode ser visto.|Cet emplacement est en lecture seule.|Dieser Ort kann nur angesehen werden.|Это место можно только просматривать.|此位置只能查看。|この場所は表示のみです。|이 위치는 보기만 할 수 있습니다.
This is not done here: copy it to one of your own folders first.|Aquí no se puede: cópielo antes a una de sus carpetas.|Não é possível aqui: copie antes para uma das suas pastas.|Impossible ici : copiez-le d’abord dans un de vos dossiers.|Hier nicht möglich: Kopieren Sie es zuerst in einen Ihrer Ordner.|Здесь это невозможно: сначала скопируйте в одну из своих папок.|此处无法执行：请先将其复制到您自己的文件夹。|ここではできません。先に自分のフォルダーにコピーしてください。|여기서는 할 수 없습니다. 먼저 내 폴더로 복사하세요.`;
XB_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
{const st=document.createElement('style');st.textContent=`.xp25 .xcmd{flex-wrap:nowrap}.xp25 .xcmd>*{flex:none;white-space:nowrap}.xp25 .xcmd>span{flex:1 1 0;min-width:0}.xp25 .xcmd{position:relative}.xp25 .xcmd>.xbz{position:absolute;left:0;right:0;top:0;height:1em;visibility:hidden;pointer-events:none}.xp25 .xcmd>[hidden],.xp25 .xcmd>.stow{display:none!important}
.xp25 .xcmd .xbi{font-style:normal}.xp25 .xcmd .xbw{margin-left:.3em}.xp25 .xcmd .now .xbw{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.xp25 .xcmd button{position:relative}.xp25 .xcmd button.now{padding-left:6px;padding-right:6px;min-width:30px}
html body .win .body.xp25 .xcmd button[aria-disabled=true]{opacity:.42;cursor:default}html body .win .body.xp25 .xcmd button[aria-disabled=true]:hover{filter:none}
html.touch .xp25 .xcmd button.now{min-width:40px}`;document.head.appendChild(st)}
const XB_KEY={nf:'Ctrl+Shift+N',cu:'Ctrl+X',cp:'Ctrl+C',ps:'Ctrl+V',rn:'F2',dl:'Del',un:'Ctrl+Z',pv:'Alt+P',spl:'F3'},XB_TIP={xscan:'Scan into this folder'};
/* the groups whose words go, the first first; and the order in which what still has no room goes into the menu (so with sod: the sorting is one) */
const XB_WORDS=[['pv','spl'],['un','zp','xscan','ul','dn'],['cu','cp','ps','rn','dl'],['nf','nt']],XB_STOW=['spl','pv','xscan','dn','ul','zp','un','so','vw','nt','rn','dl','ps','cp','cu','nf'];
function xbKit(W,A){const {q,P,say}=A,bar=q('.xcmd'),none={sync(){},inn(){},out(){},inRow:()=>null,outRow:()=>null,importRow:()=>null,exportRow:()=>null,cloudRow:()=>null};if(A.pick||!bar)return none;
 const outside=!!RD&&typeof showDirectoryPicker=='function',cls=b=>[...b.classList].find(c=>XB_STOW.includes(c)||c=='sod')||'',btn=c=>bar.querySelector('.'+c),word=b=>{const w=b.querySelector('.xbw');return w?w.textContent:''};
 const more=document.createElement('button');more.className='xmore';more.textContent='⋯';more.setAttribute('aria-haspopup','menu');bar.appendChild(more);
 /* (as wide as the bar and as high as its letters, whatever is in it: what the bar is measured by; its own height follows what fit() does) */
 const ruler=document.createElement('span');ruler.className='xbz';ruler.setAttribute('aria-hidden','true');bar.appendChild(ruler);
 if(outside)for(const c of ['ul','dn'])btn(c).hidden=true;
 /* a button's icon and its word apart ("✂ Cut") */
 const adopt=b=>{if(b.tagName!='BUTTON'||b.__xb||b===more||!cls(b)||b.classList.contains('sod'))return;const m=/^(\S+)\s+([\s\S]+)$/.exec(b.textContent);if(!m)return;b.__xb=1;const i=document.createElement('i'),w=document.createElement('span');i.className='xbi';i.setAttribute('aria-hidden','true');i.textContent=m[1];w.className='xbw';w.textContent=m[2];b.replaceChildren(i,w)};
 const tip=b=>{const c=cls(b);if(!b.__xb)return;const t=XB_TIP[c]?T_(XB_TIP[c]):word(b)+(XB_KEY[c]?' ('+XB_KEY[c]+')':'');if(b.title!==t){b.removeAttribute('data-i18n-title');b.title=t}};
 /* ---- what can be done now. true, or why not ('': what the button does says it itself) */
 function can(c){const pn=P(),R=pn.remote,sp=!!pn.special,OWN='Open one of your own folders first.',LOOK='This place can only be looked at.',NOT='This is not done here: copy it to one of your own folders first.';
  /* (rBad: a place that could not be read) */
  const read=!R||pn.rBad!==R.path,puts=sp?OWN:R?(R.ro?LOOK:read||LOOK):fsCanWrite(pn.path)||'';
  /* (the first that will do is enough: 20,000 may be selected) */
  const some=f=>{if(R)return A.cur(pn).length>0;for(const k of pn.sel){const p=k.split('/');if(node(p)!=null&&(!f||f(p)))return true}return false},hid=()=>R||!pn.sel.size?[]:A.hidden(pn).filter(i=>!i.bad);
  const free=p=>!isProt(p)&&fsCanWrite(p),any=some(),h=any?[]:hid();
  if(c=='nf')return puts;if(c=='nt')return R?NOT:puts;if(c=='ul')return puts;if(c=='xscan')return R||sp?OWN:puts;
  if(c=='un')return A.undo.length>0||'';
  if(c=='ps'){const got=FC.op&&(FC.r&&FC.r.items.length||(FC.items||[]).length);if(!got)return'';if(R&&R.hid)return FC.op=='cut'&&!!(FC.r&&FC.r.r&&FC.r.r.hid)||'';return R&&R.ro?'':puts}
  if(!pn.sel.size)return'';if(c=='cp')return any||h.length>0||'';
  if(c=='cu')return R?any&&(!R.ro||!!R.hid)||'':some(free)||h.some(i=>!i.to)||(any?'System items cannot be moved.':'');
  if(c=='dl')return R?any&&(!R.ro||!!R.hid)||'':some(p=>fsCanWrite(p.slice(0,-1)))||h.length>0||'';
  if(c=='rn')return R?(R.hid?A.cur(pn).length==1||'':NOT):some(free)||h.length==1&&!h[0].to||(any?'System items cannot be renamed.':'');
  if(c=='zp')return R?NOT:any?fsCanWrite(pn.path)||'':'';if(c=='dn')return R?NOT:any||'';return true}
 const ALL=['nf','nt','cu','cp','ps','rn','dl','un','zp','xscan','ul','dn'];
 function sync(){for(const c of ALL){const b=btn(c);if(!b)continue;const off=can(c)!==true;if((b.getAttribute('aria-disabled')=='true')!==off)off?b.setAttribute('aria-disabled','true'):b.removeAttribute('aria-disabled')}
  const s=btn('spl'),two=A.split()?'true':'false';if(s&&s.getAttribute('aria-pressed')!==two)s.setAttribute('aria-pressed',two)}
 const fresh=()=>{fcTake();sync()};
 bar.addEventListener('pointerenter',e=>{fresh();for(const b of bar.querySelectorAll('button'))tip(b)});
 bar.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;stop(b);if(b===more)return;fresh();const w=can(cls(b));if(w===true||w==='')return;e.preventDefault();e.stopPropagation();say(T_(w),true)},true);
 /* (what is copied in another window of the native desktop; what is put on Undo's pile after the window was drawn) */
 const got=e=>{if(!W.el.isConnected){removeEventListener('storage',got);removeEventListener('focus',got);return}if(e.type=='focus'||!e.key||/^bd95fc:/.test(e.key))fresh()};addEventListener('storage',got);addEventListener('focus',got);
 for(const f of ['push','pop']){const o=A.undo[f];A.undo[f]=function(){const r=o.apply(this,arguments);queueMicrotask(()=>{if(W.el.isConnected)sync()});return r}}
 /* ---- the width: the words, then the buttons */
 const parts=()=>[...bar.children].filter(b=>!b.hidden&&b!==more&&b!==ruler&&b.tagName!='INPUT');
 const menuHas=()=>outside||!!importRow()||!!A.hidItem();
 function fit(){const w=bar.clientWidth;if(!w)return;const L=parts(),cs=getComputedStyle(bar),gap=parseFloat(cs.columnGap)||0,room=w-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
  /* (each measured twice, with its word and without: one layout for each) */
  const wide=()=>new Map(L.map(b=>{if(b.tagName=='SPAN')return[b,0];const s=getComputedStyle(b);return[b,b.offsetWidth+.5+(parseFloat(s.marginLeft)||0)+(parseFloat(s.marginRight)||0)]}));
  for(const b of L){b.classList.remove('now','stow')}more.classList.remove('stow');const full=wide(),mw=more.offsetWidth+.5;for(const b of L)if(b.__xb)b.classList.add('now');const bare=wide();
  const now=new Set(),stow=new Set(),need=()=>{let t=0,n=0;for(const b of L){const c=cls(b);if(c&&stow.has(c=='sod'?'so':c))continue;t+=(now.has(c)?bare:full).get(b);n++}if(stow.size||menuHas()){t+=mw;n++}return t+gap*Math.max(0,n-1)<=room};
  for(const g of XB_WORDS){if(need())break;g.forEach(c=>now.add(c))}
  for(const c of XB_STOW){if(need())break;if(L.some(b=>cls(b)==c))stow.add(c)}
  const f=document.activeElement;for(const b of L){const c=cls(b);b.classList.toggle('now',!!b.__xb&&now.has(c));b.classList.toggle('stow',!!c&&stow.has(c=='sod'?'so':c));tip(b)}more.classList.toggle('stow',!stow.size&&!menuHas());
  more.title=T_('More commands');more.setAttribute('aria-label',more.title);
  if(f&&bar.contains(f)&&f.classList.contains('stow')){stop(more);more.focus({preventScroll:true})}else if(!stops().some(b=>b.tabIndex==0))stop(stops()[0])}
 if(typeof ResizeObserver=='function')new ResizeObserver(fit).observe(ruler);
 /* (another language, another module's button) */
 new MutationObserver(()=>{[...bar.children].forEach(adopt);fit();sync()}).observe(bar,{childList:true,subtree:true,characterData:true});
 /* ---- the ⋯ menu: what has no room, then what is only there */
 const row=c=>{const b=btn(c);if(!b||b.hidden||!b.classList.contains('stow'))return[];const i=(b.querySelector('.xbi')||{}).textContent;
  if(c=='vw')return[...b.options].map(o=>[T_({list:'Details',icons:'Icons',thumbs:'Thumbnails'}[o.value]||o.value),()=>{b.value=o.value;b.onchange({target:b})},true,{check:b.value==o.value}]);
  if(c=='so'){const pn=P(),on=!b.disabled;return[...XSORTS.map(([k,l])=>[xlT('Sort by: {a}',{a:T_(l)}),()=>{b.value=k;b.onchange({target:b})},on,{check:pn.sk==k}]),[T_('Descending order'),()=>btn('sod').click(),on,{check:pn.sd<0}]]}
  const o={key:XB_KEY[c]||''};if(c=='pv'||c=='spl')o.check=b.getAttribute('aria-pressed')=='true';else o.icon=i;return[[word(b),()=>b.click(),b.getAttribute('aria-disabled')!='true',o]]};
 const inn=()=>q('.fi').click(),out=()=>outside?A.export():A.down();
 const inRow=()=>[T_(outside?'Copy in from…':'Upload'),inn,can('ul')===true,{icon:'📥'}],outRow=()=>[T_(outside?'Copy out to…':'Download'),out,can('dn')===true,{icon:'📤'}];
 /* (1.6.5 Part 18, item 2: what the sidebar had that is no place. On an installed Rudolf OS the export is Copy out to…) */
 const hasPick=typeof showDirectoryPicker=='function';
 function importRow(){return hasPick?[T_('Import a folder…'),()=>A.import(),can('nt')===true,{icon:'📂'}]:null}
 function exportRow(){return hasPick&&!outside?[T_('Export selection to a folder…'),()=>A.export(),can('dn')===true,{icon:'💾'}]:null}
 function cloudRow(){return RD&&typeof clMine=='function'&&clMine()?[T_('Add a cloud…'),()=>clAddWin(),CL.who=='account',{icon:'☁️'}]:null}
 const items=()=>{const o=[],g=(...c)=>{const r=c.flatMap(row);if(r.length)o.push(...r,'-')};g('nf','nt');g('cu','cp','ps','rn','dl');g('un','zp','xscan','ul','dn');{const x=(outside?[inRow(),importRow(),outRow(),cloudRow()]:[importRow(),exportRow()]).filter(Boolean);if(x.length)o.push(...x,'-')}g('vw');g('so');if(btn('so').classList.contains('stow')){const r=more.getBoundingClientRect(),x=A.group(r.left,r.bottom+2);if(x)o.splice(o.length-1,0,x)}g('pv','spl');o.push(A.hidItem());return o};
 more.onclick=e=>{const r=more.getBoundingClientRect(),m=cmenu(r.left,r.bottom+2,items(),{kbd:!e.detail});if(!m||!m.isConnected)return;
  /* (under its button at every scaling of the display: a menu's place is in the page's own pixels, a rectangle may not be) */
  const a=m.getBoundingClientRect(),k=m.offsetWidth?a.width/m.offsetWidth||1:1,B=document.documentElement.getBoundingClientRect(),x=Math.max(2,Math.min(r.left,B.right-a.width-4)),low=r.bottom+2+a.height>Math.max(B.bottom,innerHeight);
  if(Math.abs(x-a.left)>1)m.style.left=(parseFloat(m.style.left)||0)+(x-a.left)/k+'px';if(!low&&Math.abs(r.bottom+2-a.top)>1)m.style.top=(parseFloat(m.style.top)||0)+(r.bottom+2-a.top)/k+'px'};
 /* ---- the keyboard: one stop */
 const stops=()=>[...bar.querySelectorAll('button,select')].filter(b=>!b.hidden&&!b.classList.contains('stow')&&!b.disabled);
 const stop=b=>{bar.querySelectorAll('button,select').forEach(x=>{x.tabIndex=x===b?0:-1})};
 bar.addEventListener('focusin',e=>{const b=e.target.closest('button,select');if(b)stop(b)});
 bar.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;const k=e.key,L=stops(),i=L.indexOf(e.target.closest('button,select')),sel=e.target.tagName=='SELECT';if(i<0)return;let to=null;
  if(k=='ArrowRight')to=L[Math.min(L.length-1,i+1)];else if(k=='ArrowLeft')to=L[Math.max(0,i-1)];else if(k=='Home'&&!sel)to=L[0];else if(k=='End'&&!sel)to=L[L.length-1];else if(k=='Escape'&&!sel){e.preventDefault();e.stopPropagation();return A.list()}else return;
  e.preventDefault();e.stopPropagation();stop(to);to.focus()});
 [...bar.children].forEach(adopt);stop(stops()[0]);
 return{sync,inn,out,inRow,outRow,importRow,exportRow,cloudRow,fit}}
/* the names a folder outside has already, in small letters (a USB stick takes A.txt and a.txt for one), and the first free name beside them */
async function xbNames(h){const s=new Set();for await(const[n]of h.entries())s.add(n.toLowerCase());return s}
function xbFree(s,n,dir){for(let i=1;;i++){const x=i==1?n:dir?`${n} (${i})`:n.replace(/(\.[^.]*)?$/,e=>` (${i})${e}`);if(!s.has(x.toLowerCase())){s.add(x.toLowerCase());return x}}}
