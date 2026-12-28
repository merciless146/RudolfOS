/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 2): File Explorer's sidebar holds places only.
   - The actions left it: "Import a folder…", "Export selection to a folder…" and "Add a cloud…" are in the toolbar's ⋯ menu and the right-click menus
     (xbar165.js); "Add a cloud…" is also the one line of a Cloud section without a cloud, and in its heading's menu. The Trash is a row of This computer.
     Why no disc drive is seen is said by Drives' heading (its hover text, marked ⓘ), not by a paragraph.
   - A click on a section's heading folds it, kept per account (bd95xside:<id>: the folded ones).
   - ▸ beside a folder, or a drive that is open, opens its folders under it, read only then: the home's from the page's own tree (a folder not read yet:
     home/list, one level), a drive's by fs/list. At most 200 of them, then a line that opens the folder. A folder known to have none has no ▸.
   - Favourites is there before one is made, and says how: a folder or a file dragged to it, or to the sidebar's empty end, becomes a favourite.
   - For the keyboard and a screen reader one tree: one stop for Tab; Up, Down, Home and End (xkeys165.js), Right opens or goes in, Left closes or goes
     out, letters go to the next name that begins so, Enter opens a place and folds a section.
   files25.js draws the places (drawSide), says which folder each is (to) and calls dress(); a name of a file is only ever put in as text.
   Tests: iso/qt/shell2/xside165_t.js, iso/qt/webkit/xside165_ci.py, iso/qt/native/xside165_t.js. */
`Favourites|Favoritos|Favoritos|Favoris|Favoriten|Избранное|收藏夹|お気に入り|즐겨찾기
This computer|Este equipo|Este computador|Cet ordinateur|Dieser Computer|Этот компьютер|此电脑|このコンピューター|이 컴퓨터
Drives|Unidades|Unidades|Lecteurs|Laufwerke|Диски|驱动器|ドライブ|드라이브
Phones|Teléfonos|Telefones|Téléphones|Telefone|Телефоны|手机|スマートフォン|휴대폰
Cloud|Nube|Nuvem|Cloud|Cloud|Облако|云|クラウド|클라우드
Drag a folder here|Arrastre una carpeta aquí|Arraste uma pasta para cá|Glissez un dossier ici|Ordner hierher ziehen|Перетащите папку сюда|将文件夹拖到此处|フォルダーをここへドラッグ|폴더를 여기로 끌어오세요
Added to Favourites: {a}|Añadido a Favoritos: {a}|Adicionado aos Favoritos: {a}|Ajouté aux Favoris : {a}|Zu den Favoriten hinzugefügt: {a}|Добавлено в избранное: {a}|已添加到收藏夹：{a}|お気に入りに追加しました：{a}|즐겨찾기에 추가됨: {a}
“{a}” is in Favourites already.|«{a}» ya está en Favoritos.|“{a}” já está nos Favoritos.|« {a} » est déjà dans les Favoris.|„{a}“ ist bereits in den Favoriten.|«{a}» уже в избранном.|“{a}”已在收藏夹中。|「{a}」は既にお気に入りにあります。|“{a}”은(는) 이미 즐겨찾기에 있습니다.
Only files and folders of your home can be favourites.|Solo los archivos y carpetas de su carpeta personal pueden ser favoritos.|Só arquivos e pastas da sua pasta pessoal podem ser favoritos.|Seuls les fichiers et dossiers de votre dossier personnel peuvent être des favoris.|Nur Dateien und Ordner Ihres persönlichen Ordners können Favoriten sein.|В избранное можно добавить только файлы и папки из вашей домашней папки.|只有您主文件夹中的文件和文件夹才能加入收藏夹。|お気に入りにできるのは、自分のホームにあるファイルとフォルダーだけです。|내 홈 폴더의 파일과 폴더만 즐겨찾기에 추가할 수 있습니다.
{n} more…|{n} más…|Mais {n}…|{n} de plus…|{n} weitere…|Ещё {n}…|还有 {n} 个…|他 {n} 件…|{n}개 더…
Open {a} to see them all|Abra {a} para verlas todas|Abra {a} para ver todas|Ouvrez {a} pour tous les voir|{a} öffnen, um alle zu sehen|Откройте {a}, чтобы увидеть все|打开 {a} 查看全部|{a} を開くとすべて表示されます|모두 보려면 {a} 열기
Reading…|Leyendo…|Lendo…|Lecture…|Wird gelesen…|Чтение…|正在读取…|読み取り中…|읽는 중…
Import a folder…|Importar una carpeta…|Importar uma pasta…|Importer un dossier…|Ordner importieren…|Импортировать папку…|导入文件夹…|フォルダーを取り込む…|폴더 가져오기…
Export selection to a folder…|Exportar la selección a una carpeta…|Exportar a seleção para uma pasta…|Exporter la sélection vers un dossier…|Auswahl in einen Ordner exportieren…|Экспортировать выбранное в папку…|将所选内容导出到文件夹…|選択した項目をフォルダーに書き出す…|선택 항목을 폴더로 내보내기…
Add a cloud…|Añadir una nube…|Adicionar uma nuvem…|Ajouter un cloud…|Cloud hinzufügen…|Добавить облако…|添加云…|クラウドを追加…|클라우드 추가…`.split('\n').forEach(r=>{const c=r.split('|');['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
TRX.skip+=',.xch';
{const st=document.createElement('style');st.textContent=`.xp25 .xside{--xsp:16px}html.touch .xp25 .xside{--xsp:28px}.xp25 .xside .xsi{position:relative;padding-left:calc(var(--xd,0px) + var(--xsp))}.xp25 .xsi>.xtw{position:absolute;left:var(--xd,0px);top:0;bottom:0;width:var(--xsp);display:flex;align-items:center;justify-content:center;opacity:.7}
.xp25 .xtw::before,.xp25 .xside .xsh::before{content:'';flex:none;box-sizing:border-box;width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateX(-1px) rotate(-45deg)}
.xp25 .xsi[aria-expanded=true]>.xtw::before,.xp25 .xside .xsh[aria-expanded=true]::before{transform:translateY(-1px) rotate(45deg)}.xp25 .xtw:hover{opacity:1}
.xp25 .xside .xsh{display:flex;align-items:center;gap:6px;margin:6px 4px 0;padding:2px 6px 2px 5px;border-radius:6px;cursor:pointer;-webkit-user-select:none;user-select:none}.xp25 .xside .xsh:hover{background:#0000000d}
.xp25 .xsh.why::after{content:'ⓘ';margin-left:auto;font-size:12px;line-height:1;text-transform:none;letter-spacing:0;opacity:.8}.xp25 .xsg.shut>:not(.xsh){display:none!important}
.xp25 .xsh.dt{outline:2px dashed var(--ac);outline-offset:-2px}.xp25 .xsn{margin:0 4px;padding:3px 10px 4px calc(var(--xd,0px) + var(--xsp));font-size:12px;color:var(--mut)}
.xp25 .xside .xsi:focus-visible,.xp25 .xside .xsh:focus-visible{outline:2px solid var(--ac);outline-offset:-2px}.xp25 .xside .xsi.on:focus-visible{outline-color:currentColor}
html.touch .xp25 .xside .xsh{min-height:32px}`;document.head.appendChild(st)}
const xsK=()=>'bd95xside:'+uid(),XS_MAX=200;
function xsKit(W,A){const {q,P,say}=A,side=q('.xside'),nodes=new Map(),pick=!!A.pick;let at=null;
 side.setAttribute('role','tree');
 const shut=()=>{const l=USER?ld(xsK(),[]):[];return Array.isArray(l)?l:[]};
 /* which folder a row is: p, one of the home's; r, one on the disk (a pane's remote) */
 const to=(d,p,r)=>{if(p)d.xp=p;if(r)d.xr=r;return d};
 const here=x=>{const pn=P();return x.p?!pn.remote&&!pn.special&&pkey(pn.path)==pkey(x.p):!!pn.remote&&pn.remote.path===x.r.path},xOf=d=>d.xp?{p:d.xp,n:d.dataset.lab}:d.xr?{r:d.xr,n:d.dataset.lab}:null;
 /* no folder in it, as far as the page knows without asking (one of thousands of files is not looked through at every draw: it gets its ▸) */
 const bare=d=>{const n=nodes.get(d.dataset.sk),x=xOf(d);if(n&&n.bare&&Date.now()-n.t<60000)return true;if(x.r||A.hid())return false;const o=node(x.p);if(!isDir(o))return true;if(typeof hdNeeds=='function'&&hdNeeds(x.p))return false;
  let i=0;for(const k in o){if(isDir(o[k])||++i>2000)return false}return true};
 const all=()=>[...side.querySelectorAll('.xsh,.xsi')],rowOf=k=>all().find(e=>e.dataset.sk===k);
 /* ---- a section's heading */
 function head(g){const h=g.firstChild,t=g.dataset.sec;if(!h.dataset.sk){h.dataset.sk='#'+t;h.setAttribute('role','treeitem');h.setAttribute('aria-level','1');h.tabIndex=-1}const s=shut().includes(t);g.classList.toggle('shut',s);h.setAttribute('aria-expanded',s?'false':'true')}
 function fold(g,on){const t=g.dataset.sec,l=shut().filter(x=>x!==t);if(on)l.push(t);if(USER)svj(xsK(),l);head(g);spot()}
 /* ---- a row: its ▸, and its folders when it is open */
 function row(d,sec,deep,still){if(!d.dataset.sk){const x=xOf(d);d.dataset.sk=sec+'|'+(x?x.p?pkey(x.p):x.r.path:d.dataset.lab)}
  if(!d.xsd){d.xsd=1;d.setAttribute('role','treeitem');d.setAttribute('aria-level',2+deep);d.tabIndex=-1}
  if(d.classList.contains('on'))d.setAttribute('aria-current','true');else d.removeAttribute('aria-current');
  let t=d.querySelector(':scope>.xtw');const can=!!xOf(d)&&!d.dataset.no&&!bare(d),n=nodes.get(d.dataset.sk),open=can&&!!n&&n.open;
  if(!can){if(t)t.remove();d.removeAttribute('aria-expanded')}else{if(!t){t=document.createElement('b');t.className='xtw';t.setAttribute('aria-hidden','true');d.prepend(t)}d.setAttribute('aria-expanded',open?'true':'false')}
  if(open){kids(d,n,sec,deep);if(!still)fresh(d,n)}else if(n&&n.box){n.box.remove();n.box=null}}
 /* what is under an open one: drawn anew only when it is not the same (a redraw of the window puts it back as it was) */
 function kids(d,n,sec,deep){if(!n.L&&!n.wait)return;const x=xOf(d),pn=P(),sig=[S.lang,pn.special||'',pn.remote?pn.remote.path:pkey(pn.path)].join('|');let b=n.box;
  if(b&&n.L&&b.xL===n.L&&b.xs===sig){if(d.nextElementSibling!==b)d.after(b);for(const c of b.children)if(c.classList.contains('xch'))row(c,sec,deep+1);return}
  const f=b&&b.contains(document.activeElement)?document.activeElement.dataset.sk:'';if(b)b.remove();
  b=n.box=document.createElement('div');b.xL=n.L;b.xs=sig;b.setAttribute('role','group');const pad=Math.min(6,deep+1)*13;
  const line=(t,c)=>{const e=document.createElement('div');e.className=c;e.textContent=t;e.style.setProperty('--xd',pad+'px');b.appendChild(e);return e};
  if(!n.L)line(T_('Reading…'),'xsn');
  else{for(const k of n.L.slice(0,XS_MAX)){const c=document.createElement('div'),i=document.createElement('i'),s=document.createElement('span');c.className='xsi xch';c.dataset.lab=k.n;c.dataset.sk=d.dataset.sk+'/'+k.k;c.style.setProperty('--xd',pad+'px');
     i.textContent='📁';s.textContent=k.n;if(k.n.length>16)c.title=k.n;c.append(i,s);to(c,k.p,k.r);if(here(k))c.classList.add('on');c.onclick=()=>k.p?A.go(P(),k.p):A.openRemote(P(),Object.assign({},k.r));
     if(k.p&&!pick)takes(c,e=>A.drop(k.p,e));b.appendChild(c);c.tabIndex=-1;row(c,sec,deep+1)}
   const more=n.L.length-XS_MAX;if(more>0){const c=line(xlT('{n} more…',{n:more.toLocaleString(S.lang||'en')}),'xsi xch');c.dataset.lab=c.textContent;c.dataset.sk=d.dataset.sk+'/\u2026';c.title=xlT('Open {a} to see them all',{a:x.n});c.onclick=()=>d.click();c.xsd=1;c.setAttribute('role','treeitem');c.setAttribute('aria-level',3+deep);c.tabIndex=-1}}
  d.after(b);if(f){const c=[...b.children].find(e=>e.dataset.sk===f)||d;c.focus({preventScroll:true})}}
 const depth=d=>+d.getAttribute('aria-level')-2,secOf=d=>d.closest('.xsg').dataset.sec;
 /* read now, or again: the home's at every draw (it is the page's own), what is asked of rudolfd at most every 10 s (a phone or a cloud, slower: 60),
    1 s where its folder is the one shown; one of thousands every 5 s */
 function fresh(d,n){const x=xOf(d),slow=x.r&&(x.r.phone||x.r.cloud),age=Date.now()-(n.t||0),min=!n.L?0:x.r?slow?60000:here(x)?1000:10000:A.hid()?1000:n.L.length>2000?5000:0;
  if(n.busy)return void(n.again=1);if(age>=min)return fill(d,n);if(!slow&&!n.due)n.due=setTimeout(()=>{n.due=0;const e=W.el.isConnected&&n.open&&rowOf(d.dataset.sk);if(e)fresh(e,n)},min-age+20)}
 async function fill(d,n){const k=d.dataset.sk,x=xOf(d),first=!n.L;n.busy=1;n.again=0;let L=null,err='';const tell=first&&setTimeout(()=>{n.wait=1;show(k,n)},300);
  try{if(x.p&&typeof hdNeeds=='function'&&hdNeeds(x.p)&&!await hdReach(x.p))throw new Error('');L=await A.inside(x)}catch(e){err=e.message||'';L=null}
  clearTimeout(tell);n.wait=0;n.busy=0;n.t=Date.now();if(!W.el.isConnected||!n.open)return;
  if(!L){if(first){n.open=false;say(xlT('“{a}” could not be read.',{a:x.n})+(err?' '+err:''),true)}}
  else if(!L.length){n.open=false;n.bare=true;n.L=null;if(first)say(xlT('There are no folders in “{a}”.',{a:x.n}))}
  else{n.bare=false;if(!n.L||n.L.length!==L.length||n.L.some((a,i)=>a.k!==L[i].k||a.n!==L[i].n))n.L=L}
  show(k,n);if(n.again&&n.open){const e=rowOf(k);if(e)fresh(e,n)}}
 function show(k,n){const d=rowOf(k);if(!d)return;const f=n.box&&n.box.contains(document.activeElement);row(d,secOf(d),depth(d),1);if(f&&!side.contains(document.activeElement))d.focus({preventScroll:true});only();spot()}
 function open(d,on){const k=d.dataset.sk;let n=nodes.get(k);if(!n)nodes.set(k,n={});n.open=on;if(on)n.t=0;row(d,secOf(d),depth(d));only();spot()}
 /* (a drive's row is marked for every folder of it: not beside one of them that is marked itself) */
 function only(){for(const b of side.querySelectorAll('.xsi:not(.xch)'))if(b.xon||b.classList.contains('on')){b.xon=1;const n=nodes.get(b.dataset.sk),k=!!(n&&n.box&&n.box.isConnected&&n.box.querySelector('.on'));b.classList.toggle('on',!k);if(k)b.removeAttribute('aria-current');else b.setAttribute('aria-current','true')}}
 /* the one stop for Tab: the row last at, else the place shown, else the first */
 function spot(){const L=all(),in_=e=>!!e&&(e.classList.contains('xsh')||!e.closest('.shut'));let e=L.find(x=>x.dataset.sk===at);if(e&&!in_(e))e=e.closest('.xsg').firstChild;if(!e)e=L.find(x=>x.classList.contains('on')&&in_(x))||L.find(x=>!x.classList.contains('xsh')&&in_(x))||L[0];
  for(const x of L){const t=x===e?0:-1;if(x.tabIndex!==t)x.tabIndex=t}}
 side.addEventListener('focusin',e=>{const r=e.target.closest('.xsi,.xsh');if(r&&r.dataset.sk!==at){at=r.dataset.sk;spot()}});
 /* ---- the mouse */
 side.addEventListener('click',e=>{const h=e.target.closest('.xsh');if(h){fold(h.parentNode,h.getAttribute('aria-expanded')=='true');return}const t=e.target.closest('.xtw');if(!t)return;e.stopPropagation();e.preventDefault();const d=t.parentNode;open(d,d.getAttribute('aria-expanded')!='true')},true);
 side.addEventListener('contextmenu',e=>{if(e.defaultPrevented)return;const h=e.target.closest('.xsh'),d=e.target.closest('.xsi');
  if(h){const c=h.dataset.sk=='#Cloud'&&A.cloud();e.preventDefault();e.stopPropagation();if(c)cmenu(e.clientX,e.clientY,[c],{title:T_('Cloud')});return}
  if(!d||d.dataset.no||d.oncontextmenu)return;const x=xOf(d);e.preventDefault();e.stopPropagation();if(!x)return;
  cmenu(e.clientX,e.clientY,[['Open',()=>d.click(),true,{icon:'📂'}],x.p&&!pick?['Open in new tab',()=>A.newTab(x.p)]:null,...(x.p&&!pick&&USER?['-',[isFav(x.p)?'Remove from favourites':'Add to favourites',()=>favToggle(x.p),x.p.length>1,{icon:'⭐'}],['Properties',()=>fileProps(x.p),true]]:[])],{title:x.n})});
 /* ---- dragged onto it: a folder of the tree takes it (as the places do); Favourites and the empty end make it a favourite */
 function takes(d,f){d.ondragover=e=>{if(!xDragOk(e))return;e.preventDefault();xDropFx(e);d.classList.add('dt')};d.ondragleave=()=>d.classList.remove('dt');d.ondrop=e=>{e.preventDefault();d.classList.remove('dt');f(e)}}
 const favHead=()=>side.querySelector('.xsg[data-sec="Favourites"]>.xsh'),mark=on=>{const h=favHead();if(h)h.classList.toggle('dt',on)};
 const favAt=e=>!pick&&!!USER&&!!(FC.drag&&FC.drag.length||FC.dragR)&&!!favHead()&&(e.target===side||!!e.target.closest('.xsg[data-sec="Favourites"]')&&!(e.target.closest('.xsi')||{}).ondragover);
 side.addEventListener('dragover',e=>{if(e.defaultPrevented)return mark(false);const on=favAt(e);mark(on);if(!on)return;e.preventDefault();try{e.dataTransfer.dropEffect='copy'}catch(x){}});
 side.addEventListener('dragleave',e=>{if(!side.contains(e.relatedTarget))mark(false)});
 side.addEventListener('drop',e=>{mark(false);if(e.defaultPrevented||!favAt(e))return;e.preventDefault();const L=FC.drag||[];FC.drag=FC.dragR=null;const mine=L.filter(p=>node(p)!=null&&p.length>1);if(!mine.length)return say(T_('Only files and folders of your home can be favourites.'),true);
  const add=mine.filter(p=>!isFav(p));add.forEach(favToggle);say(add.length?xlT('Added to Favourites: {a}',{a:add.map(p=>pName(p)).join(', ')}):xlT('“{a}” is in Favourites already.',{a:pName(mine[0])}))});
 /* ---- the keyboard, but for Up, Down, Home and End (xkeys165.js) */
 let buf='',bufT=0;const seen=()=>all().filter(e=>e.offsetParent),goTo=e=>{if(!e)return;e.focus({preventScroll:true});e.scrollIntoView({block:'nearest'})};
 side.addEventListener('keydown',e=>{const d=e.target;if(!d.matches||!d.matches('.xsi,.xsh')||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;const k=e.key,h=d.classList.contains('xsh'),x=d.getAttribute('aria-expanded'),take=()=>{e.preventDefault();e.stopPropagation()};
  if(k=='ArrowRight'){take();if(x=='false')h?fold(d.parentNode,false):open(d,true);else if(x=='true'){const L=seen(),n=L[L.indexOf(d)+1];if(n&&+n.getAttribute('aria-level')>+d.getAttribute('aria-level'))goTo(n)}}
  else if(k=='ArrowLeft'){take();if(x=='true')h?fold(d.parentNode,true):open(d,false);else if(!h){const L=seen(),v=+d.getAttribute('aria-level');for(let i=L.indexOf(d)-1;i>=0;i--)if(+L[i].getAttribute('aria-level')<v){goTo(L[i]);break}}}
  else if(h&&(k=='Enter'||k==' ')){take();fold(d.parentNode,x=='true')}
  else if(d.classList.contains('xch')&&k=='Enter'){take();d.click()}
  else if(k!=' '&&xkLetter(e)){take();if(Date.now()-bufT>1000)buf='';bufT=Date.now();buf+=k;const w=xkBare(buf),one=[...w].every((c,i,a)=>c==a[0]),L=seen(),n=L.length,i=L.indexOf(d);for(let j=one?1:0;j<=n;j++){const r=L[(i+j)%n];if(xkBare(r.classList.contains('xsh')?r.textContent:r.querySelector('span').textContent).startsWith(one?w[0]:w)){goTo(r);break}}}});
 return{to,
  /* the places are drawn (again when the drives have answered) */
  dress(){for(const g of side.children)if(g.dataset.sec){head(g);for(const d of g.querySelectorAll('.xsi:not(.xch)'))row(d,g.dataset.sec,0)}only();spot()},
  /* Favourites with nothing in it yet */
  hint(g){const e=document.createElement('div');e.className='xsn';e.textContent=T_('Drag a folder here');g.appendChild(e)},
  why(g,t){const h=g.firstChild;h.title=t;h.setAttribute('aria-description',t);h.classList.add('why')},
  /* F5: what is open is read again */
  stale(){for(const n of nodes.values()){n.t=0;n.bare=false}}}}
