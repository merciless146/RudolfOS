/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 5 b and c; docs/plan-1.6.4.md, track A2 item 14): the keyboard in File Explorer, the same in a folder of
   the home, in Recent, in what a search found, on a drive, a share or a phone, and in a chooser (which gets none that changes a file).
   - In the list: the arrows (Left and Right in the icon views, where Up and Down go by a row), Home, End, Page Up, Page Down; with Shift the
     range from where it began (with Ctrl too: added to what is chosen); with Ctrl moved without choosing, and Ctrl+Space chooses or lets go;
     Escape lets go of all. A name's first letters, typed within a second of each other, choose the next name that begins so; the same letter
     again, the one after it.
   - In the whole window: Ctrl+L, Alt+D or F4 the address (Escape: back as it was, and to the list), Ctrl+F the search, Ctrl+T, Ctrl+W, Ctrl+Tab,
     Ctrl+Shift+Tab, F3, F6 (the places at the left and back; Shift+F6 goes on to the desktop and the taskbar, as before: a11y25.js), Alt+Left,
     Alt+Right, Alt+Up, Alt+P, Ctrl+Shift+N, Ctrl+H (hidden files: hid165.js). In the places: Up, Down, Home, End, and Enter.
   - Every redraw put the keyboard nowhere (the element that had it was replaced), so after opening a folder no key did anything until a click.
     hold() notes which part had it before a redraw and gives it back after.
   - For a screen reader: the list keeps the focus and says which row is the current one (aria-activedescendant), whether it is chosen, and its
     number of how many, which are not all in the page (xbig165.js).
   pn.xkc: the row the keys are at, pn.xkp the place it is in; pn.xkf: the choice as it was when they went there without choosing it (another choice made
   since: they are at that one), pn.xkv: the same, and shown by a frame; pn.anchor: where a range begins, as a Shift+click has it (pn.xka: set by a key).
   Nothing here acts while a name is being typed (its box keeps its keys), and nothing here changes a file.
   xkKit(W, A) -> what files25.js calls. A: its own functions (P, T, rows, name, row, mark, q, say...). */
`selected|seleccionado|selecionado|sélectionné|ausgewählt|выбрано|已选择|選択済み|선택됨
not selected|no seleccionado|não selecionado|non sélectionné|nicht ausgewählt|не выбрано|未选择|未選択|선택 안 됨
A new folder cannot be made here.|Aquí no se puede crear una carpeta.|Não é possível criar uma pasta aqui.|Impossible de créer un dossier ici.|Hier kann kein Ordner erstellt werden.|Здесь нельзя создать папку.|无法在此处新建文件夹。|ここにはフォルダーを作成できません。|여기에는 폴더를 만들 수 없습니다.`.split('\n').forEach(r=>{const c=r.split('|');['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
const XK_WAIT=1000;let XKN=0,XKF=null;addEventListener('focusin',e=>{XKF=e.target},true);   /* (XKF: what had the keyboard last, in any window) */
/* a name as it is compared with what is typed: whole first (Й is not И), then without its accents (e finds É) */
const xkLow=s=>String(s).normalize('NFC').toLowerCase(),xkBare=s=>xkLow(String(s).normalize('NFKD').replace(/\p{M}+/gu,''));
/* the one letter a key types, or '' (AltGr types letters, and says Ctrl and Alt on some keyboards) */
const xkLetter=e=>[...e.key].length==1&&!e.metaKey&&(!(e.ctrlKey||e.altKey)||e.getModifierState('AltGraph'))?e.key:'';
/* the keys a chooser takes too: they look and choose, and change nothing (xpick63.js) */
function xkLooks(e){const k=e.key,c=e.ctrlKey||e.metaKey;if(xkLetter(e))return true;if(/^(Home|End|Page(Up|Down)|Arrow(Up|Down|Left|Right)|F4|F6)$/.test(k))return true;return c&&!e.shiftKey&&/^[lf ]$/i.test(k)||e.altKey&&k.toLowerCase()=='d'}
function xkKit(W,A){const {q,P,T}=A;let buf='',bufT=0,held=0,acted=false,wasAt='';
 const place=pn=>pn.remote?'R:'+pn.remote.path:pn.special?'S:'+pn.special:pkey(pn.path||[]);
 const boxOf=pn=>A.panes().children[T().panes.indexOf(pn)]||null;
 const grid=pn=>!pn.remote&&pn.view!='list';
 /* the pane's rows in their order: n of them, key(i), name(i), find(key) -> its place or -1, low() and bare() the names to compare with. Nothing is
    worked out for every row unless a letter is typed (a draw of 20,000 rows would pay for it), and that once while the pane has the same rows */
 function list(pn){const mk=(src,rows,key,name,at)=>{let lo=null,ba=null;const L={src,n:rows.length,key,name,find:k=>{if(k==null)return-1;const w=k.slice(k.lastIndexOf('/')+1);for(let i=0;i<rows.length;i++)if(at(i,k,w))return i;return-1}};
   const all=()=>rows.map((r,i)=>name(i));L.low=()=>lo||(lo=all().map(xkLow));L.bare=()=>ba||(ba=all().map(xkBare));return pn.xkl=L};
  if(pn.remote){const s=pn.rItems||[];if(pn.xkl&&pn.xkl.src===s)return pn.xkl;const it=s.filter(i=>!i.bad);return mk(s,it,i=>it[i]&&'R:'+it[i].name,i=>it[i].name,(i,k)=>k.length==it[i].name.length+2&&k.endsWith(it[i].name))}
  const r=A.rows(pn),one=!pn.special&&!(pn.filt&&pn.deep)&&pn.rc;if(one&&pn.xkl&&pn.xkl.src===one)return pn.xkl;
  const s=A.pick&&A.pick.match?r.filter(x=>isDir(x.v)||A.pick.match(x.n)):r;return mk(one||r,s,i=>s[i]&&pkey(s[i].p),i=>A.name(s[i]),(i,k,w)=>s[i].n===w&&pkey(s[i].p)===k)}
 /* where the keys are: the row they were last at, while it is chosen, or nothing is, or they were moved without choosing; else the last one chosen */
 function at(pn,L){if(pn.xkc!=null&&pn.xkp===place(pn)&&(pn.xkf===pn.sel||!pn.sel.size||pn.sel.has(pn.xkc))){const i=L.find(pn.xkc);if(i>=0)return i}return pn.sel.size?L.find([...pn.sel].pop()):-1}
 /* the keys go to row i: how: '' chooses it alone, 'to' the range from the anchor, 'add' that range too, 'see' moves only */
 function put(pn,L,i,how){const k=L.key(i),from=at(pn,L);if(k==null)return;if(A.pick&&!A.pick.multiple&&how!='see')how='';
  if(how=='to'||how=='add'){let a=pn.anchor,x=pn.sel.size&&(pn.sel.has(a)||pn.xka===a&&L.key(from)===pn.xkc)?L.find(a):-1;if(x<0){x=from<0?i:from;a=L.key(x)}pn.anchor=pn.xka=a;const r=[];for(let j=Math.min(x,i);j<=Math.max(x,i);j++)r.push(L.key(j));pn.sel=how=='add'?new Set([...pn.sel,...r]):new Set(r)}
  else if(how!='see'){pn.sel=new Set([k]);pn.anchor=k}
  pn.xkc=k;pn.xkp=place(pn);pn.xkf=pn.xkv=how=='see'?pn.sel:null;after(pn,L,i,how)}
 function after(pn,L,i,how){A.mark(pn);show(pn,L.key(i),i);sync(pn);if(S.sr)said(pn,L,i,how)}
 function said(pn,L,i,how){try{srSpeak(L.name(i)+(how=='see'||how=='space'?', '+T_(pn.sel.has(L.key(i))?'selected':'not selected'):how?', '+xlT('{n} selected',{n:pn.sel.size}):''))}catch(e){}}
 /* the row in view, below the headings that stay at the top (scrollIntoView put it under them) */
 function show(pn,k,i){const b=boxOf(pn),r=A.row(pn,k);if(!b||!r)return;if(!i&&(!r.previousElementSibling||r.previousElementSibling.classList.contains('xgh'))){b.scrollTop=0;return}   /* (a group's heading above the first: seen too) */
  const z=b.offsetHeight?b.getBoundingClientRect().height/b.offsetHeight||1:1,h=b.querySelector('thead th'),bt=b.getBoundingClientRect().top+b.clientTop*z,q0=r.getBoundingClientRect(),up=(q0.top-bt)/z-(h?h.offsetHeight:0),dn=(q0.bottom-bt)/z-b.clientHeight;
  if(up<0||q0.height/z>b.clientHeight)b.scrollTop+=up;else if(dn>0)b.scrollTop+=dn}
 /* the icon views' columns, and the desktop's own shortcuts before the files (they are cells too, and the keys pass over them) */
 function shape(pn,b){if(!grid(pn))return{c:1,o:0};const g=b.querySelector('.xg');return{c:g?getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length||1:1,o:A.links(pn)}}
 function step(pn,L,i,d,b,far){const n=L.n,{c,o}=shape(pn,b);if(i<0)return 0;const gs=c>1?A.step(pn,i,d,c,far):undefined;if(gs!==undefined)return gs;const t=i+o+d*c;
  if(t<o)return far?0:i;if(t<o+n)return t-o;return far||Math.floor((i+o)/c)<Math.floor((n-1+o)/c)?n-1:i}
 function page(b){const r=b.querySelector('[data-k]'),h=b.querySelector('thead th'),g=b.querySelector('.xg'),z=b.offsetHeight?b.getBoundingClientRect().height/b.offsetHeight||1:1;if(!r)return 1;
  return Math.max(1,Math.floor((b.clientHeight-(h?h.offsetHeight:0))/(r.getBoundingClientRect().height/z+(g?parseFloat(getComputedStyle(g).rowGap)||0:0)))-1)}
 function type(pn,ch){const now=Date.now();if(now-bufT>XK_WAIT)buf='';bufT=now;buf+=ch;const L=list(pn),n=L.n,i=at(pn,L),same=[...xkLow(buf)].every((x,j,a)=>x==a[0]);
  /* one letter, or it again: the next name after this one; more of them: this one too, if it still fits */
  const find=(a,w)=>{for(let j=same?1:0;j<=n;j++){const x=(Math.max(i,same?-1:0)+j)%n;if(a[x].startsWith(w))return x}return -1};if(!n)return;
  const w=same?ch:buf;let x=find(L.low(),xkLow(w));if(x<0)x=find(L.bare(),xkBare(w));if(x>=0)put(pn,L,x,'')}
 /* the keys of the list. true: taken */
 function keys(e,pn){const k=e.key,c=e.ctrlKey||e.metaKey,sh=e.shiftKey,b=boxOf(pn);if(!b||e.altKey&&!xkLetter(e))return false;if(e.target.matches&&e.target.matches('[data-k]'))b.focus({preventScroll:true});
  if(k=='Escape'){if(!pn.sel.size||c||sh)return false;pn.sel=new Set();A.mark(pn);sync(pn);return true}
  if(k==' '&&e.target.tagName=='BUTTON')return false;   /* (a drive's own buttons above its list, a search's Stop: Space presses them) */
  if(k==' '&&!(Date.now()-bufT<XK_WAIT&&buf&&!c&&!sh)){const L=list(pn),i=Math.max(0,at(pn,L)),x=L.key(i);if(x==null)return true;if(sh){put(pn,L,i,c?'add':'to');return true}
   if(A.pick&&!A.pick.multiple){put(pn,L,i,'');return true}
   pn.sel=new Set(pn.sel);if(c&&pn.sel.has(x))pn.sel.delete(x);else pn.sel.add(x);pn.anchor=pn.xka=pn.xkc=x;pn.xkp=place(pn);pn.xkf=pn.xkv=pn.sel;after(pn,L,i,'space');return true}
  if(/^(Arrow(Up|Down|Left|Right)|Home|End|Page(Up|Down))$/.test(k)){if(/Left|Right/.test(k)&&!grid(pn))return false;   /* (a list wider than its pane scrolls) */
   const L=list(pn),n=L.n,i=at(pn,L);buf='';if(!n)return true;
   const j=k=='Home'?0:k=='End'?n-1:k=='ArrowUp'?step(pn,L,i,-1,b):k=='ArrowDown'?step(pn,L,i,1,b):k=='PageUp'?step(pn,L,i,-page(b),b,1):k=='PageDown'?step(pn,L,i,page(b),b,1):i<0?0:Math.min(n-1,Math.max(0,i+(k=='ArrowLeft'?-1:1)));
   put(pn,L,j,sh?(c?'add':'to'):c?'see':'');return true}
  const ch=xkLetter(e);if(ch){type(pn,ch);return true}return false}
 /* ---- the whole window. true: taken */
 const sideRows=()=>[...q('.xside').querySelectorAll('.xsh,.xsi')].filter(x=>x.offsetParent);
 function toSide(){const r=sideRows();(r.find(x=>x.classList.contains('on'))||r.find(x=>x.tabIndex==0)||r[0]||q('.xside')).focus()}
 function toList(){const b=boxOf(P());if(b)b.focus({preventScroll:true});sync(P())}
 function win(e){const t=e.target,k=e.key,l=k.toLowerCase(),c=e.ctrlKey||e.metaKey,sh=e.shiftKey,al=e.altKey,pk=!!A.pick,sel=t.tagName=='SELECT';if(e.__xk||t.closest('.dlg'))return false;
  if(c&&!al){if(k=='Tab')A.tab(sh?-1:1);else if(l=='l'&&!sh)toAddr();else if(l=='f'&&!sh){q('.sr').focus();q('.sr').select()}else if(pk)return false;else if(l=='h'&&!sh)A.hid();
   else if(l=='n'&&sh)A.folder();else if(l=='t'&&!sh)A.newTab();else if(l=='w'&&!sh)A.closeTab();else return false}
  else if(al&&!c){if(sel)return false;if(k=='ArrowLeft')q('.bk').click();else if(k=='ArrowRight')q('.fw').click();else if(k=='ArrowUp')q('.up').click();else if(l=='d')toAddr();else if(l=='p'&&!pk)q('.pv').click();else return false}
  else if(c||al||sh)return false;
  else if(k=='F4'&&!sel)toAddr();else if(k=='F3'&&!pk)q('.spl').click();
  else if(t.closest('.xside')&&/^(ArrowUp|ArrowDown|Home|End)$/.test(k)){const r=sideRows(),i=r.indexOf(t.closest('.xsh,.xsi')),x=r[k=='Home'?0:k=='End'?r.length-1:Math.min(r.length-1,Math.max(0,i+(k=='ArrowUp'?-1:1)))];if(x){x.focus();x.scrollIntoView({block:'nearest'})}}
  else return false;return true}
 const take=e=>{if(!win(e))return false;e.__xk=1;e.preventDefault();return true};
 const toAddr=()=>{const a=q('.ad');if(document.activeElement!==a)a.value=a.xat;a.focus();a.select()};   /* (ad.xat: the address as it is, xpath165.js) */
 q('.ad').addEventListener('keydown',e=>{if(e.key!='Escape')return;e.preventDefault();e.stopPropagation();q('.ad').value=q('.ad').xat;toList()});
 W.el.addEventListener('keydown',take);
 /* F6 asked of the window in front (a11y25.js): the places, or back to the list */
 W.xkF6=()=>{const a=document.activeElement;if(a.closest('.dlg'))return false;if(a.tagName=='INPUT'&&a.closest('[data-k]'))return true;   /* (a name being typed) */if(a.closest('.xc'))toSide();else toList();return true};
 /* (given back by a redraw, not by a person: the folder is not read again for it, fswatch64.js fwUse) */
 const quiet=f=>{const w=W.__fw,u=w&&w.used;if(w)w.used=Date.now();f();if(w)w.used=u};
 const none=()=>{const a=document.activeElement;return!a||a===document.body},front=()=>typeof actWin!='function'||actWin()===W;
 /* the window brought to the front by its title bar, Alt+Tab or the taskbar: its list has the keyboard, not the window behind it, nor nothing */
 {const f=W.focus;W.focus=(...a)=>{const r=f(...a);setTimeout(()=>{if(!W.el.isConnected||W.min||!front()||document.querySelector('.rmodal,.ctx'))return;const w=document.activeElement&&document.activeElement.closest('.win');if(none()||w&&w!==W.el)quiet(toList)},0);return r}}
 /* ---- the keyboard kept over a redraw: which part had it, before; the same part after (a place opened from the sidebar: its list) */
 function hold(){if(held)return()=>{};const f=document.activeElement,mine=!!f&&f!==document.body&&W.el.contains(f),side=mine&&f.closest('.xside'),lab=side&&(f.closest('.xsh,.xsi')||{dataset:{}}).dataset.sk,gh=mine&&A.held(f);held=1;queueMicrotask(()=>{held=0});   /* (a draw is one piece of work: over by then, whatever became of it) */
  return()=>{held=0;const now=ti()+place(P()),went=now!==wasAt;wasAt=now;T().panes.forEach(pn=>{left(pn);sync(pn)});if(!W.el.isConnected)return;
   /* (a question's own window, closed: what had the keyboard is gone, and this window is the one in front) */
   if(!mine){if(none()&&XKF&&!XKF.isConnected&&front())quiet(toList);return}if(f.isConnected&&!(side&&none()))return;   /* (a folder of the sidebar's tree is put back as it was, without the keyboard) */
   if(gh&&!went){let r=false;quiet(()=>{r=gh()});if(r)return}   /* (a group's heading had it: xgroup165.js) */
   if(!side||went||acted)return quiet(toList);
   /* (the drives' rows come when rudolfd has answered) */
   const back=n=>{const a=document.activeElement;if(!W.el.isConnected||a&&a!==document.body)return;const x=[...q('.xside').querySelectorAll('.xsh,.xsi')].find(r=>r.dataset.sk===lab);if(x)quiet(()=>x.focus({preventScroll:true}));else if(n)setTimeout(()=>back(n-1),150);else quiet(toList)};back(8)}}
 const ti=()=>A.ti()+'|';
 for(const t of ['click','keydown'])q('.xside').addEventListener(t,e=>{if(t=='click'||e.key=='Enter'){acted=true;setTimeout(()=>{acted=false},0)}},true);
 /* gone up a folder, or several: the keys are at the one that was left, in view */
 function left(pn){const was=pn.xkw,now=place(pn);pn.xkw={p:pn.path.slice(),r:pn.remote&&pn.remote.path,at:now};if(!was||was.at===now||pn.special||pn.sel.size)return;let k=null;
  if(pn.remote){const r=pn.remote.path.replace(/\/$/,'')+'/';if(was.r&&was.r.startsWith(r))k='R:'+was.r.slice(r.length).split('/')[0]}
  else if(!was.r&&was.p.length>pn.path.length&&pkey(was.p.slice(0,pn.path.length))===now)k=pkey(was.p.slice(0,pn.path.length+1));
  if(!k)return;pn.xkc=k;pn.xkp=now;pn.xkf=pn.xkv=null;if(!pn.remote){const i=list(pn).find(k);if(i>0)show(pn,k,i)}}
 /* ---- what a screen reader is told */
 const idOf=(pn,k)=>{pn.xkn=pn.xkn||++XKN;pn.xkm=pn.xkm||new Map();let n=pn.xkm.get(k);if(!n)pn.xkm.set(k,n=pn.xkm.size+1);return'xk'+pn.xkn+'-'+n};
 /* a row made (or drawn again): its number, whether it is chosen, whether the keys are at it without its being the one chosen */
 function dress(pn,el,k){el.id=idOf(pn,k);el.tabIndex=-1;/* (no stop for Tab: every row was one, a11y25.js kbFix) */el.setAttribute('role',grid(pn)?'option':'row');state(pn,el,k)}
 function state(pn,el,k){const on=pn.sel.has(k);el.classList.toggle('s',on);el.setAttribute('aria-selected',on?'true':'false');el.classList.toggle('xcur',pn.xkv===pn.sel&&pn.xkc===k)}
 /* the pane: which row is the current one, with its number and how many there are */
 function sync(pn){const b=boxOf(pn);if(!b||pn.special=='network')return;const L=list(pn),i=at(pn,L),el=i<0?null:b.querySelector('#'+idOf(pn,L.key(i)));
  if(!grid(pn))b.setAttribute('aria-rowcount',L.n);if(!el){b.removeAttribute('aria-activedescendant');return}
  if(grid(pn)){el.setAttribute('aria-posinset',i+1);el.setAttribute('aria-setsize',L.n)}else el.setAttribute('aria-rowindex',i+1);
  if(b.getAttribute('aria-activedescendant')!==el.id)b.setAttribute('aria-activedescendant',el.id)}
 function box(b,pn){if(grid(pn)&&pn.special!='network')b.setAttribute('role','listbox');if(!A.pick||A.pick.multiple)b.setAttribute('aria-multiselectable','true');
  /* (a click is where the keys go on from. The row clicked has the keyboard until then, not after: taken from it while the button is down, the
     drag that may begin there would end) */
  b.addEventListener('click',e=>{const r=e.target.closest('[data-k]');if(r){if(document.activeElement===r)b.focus({preventScroll:true});pn.xkc=r.dataset.k;pn.xkp=place(pn);pn.xkv=null;pn.xkf=null;if((e.ctrlKey||e.metaKey)&&!e.shiftKey){pn.xkf=pn.sel;pn.xka=pn.xkc}buf='';if(S.sr)setTimeout(()=>{const L=list(pn),i=L.find(pn.xkc);if(i>=0)said(pn,L,i,'see')},0)}},true)}
 return{keys:(e,pn)=>take(e)||keys(e,pn),box,dress,state,sync,hold,list:toList,back:()=>{if(W.el.isConnected&&none())toList()}}}
