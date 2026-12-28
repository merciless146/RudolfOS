/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 5 a): File Explorer's address as buttons, Home › Documents › Taxes, in the home, on a drive, a share, a
   phone, a cloud, in a hidden folder and in a chooser.
   - A folder's name goes there. The › after it lists the folders in it (so the ones beside the next name), the one on the way ticked. Where the
     whole path has no room the first ones are behind a "…", and the last name is cut short before it goes.
   - A click on the empty rest of the bar, Ctrl+L, Alt+D or F4: the text box of before, the whole address chosen; Escape or a click elsewhere: the
     buttons again. After Enter the list has the keyboard, and the buttons are back. A right click: Copy the address, Edit the address.
   - By the keyboard: Tab comes to the buttons (one stop: the last one used, else where one is), Left, Right, Home and End go along them, Down opens
     the list of the one it is at; in that list the arrows, Page Up and Down, a name's first letters, Enter, Escape.
   The text box (.ad) is always there under the buttons, its words the address (its own words are only not painted meanwhile), so whatever read it or
   typed into it still does. ad.xat: the address as it is; what is being typed is never put back to it by a redraw nobody asked for.
   A list of folders is a list of this window's own, not cmenu: the native desktop's menus hold 24 rows; here only the rows in view are made (a
   folder of 20,000). A name is only ever put in as text, and never translated ("Music" made by a person is Music).
   xpKit(W, A) -> what files25.js calls. A: its own functions (q, P, go, openRemote, say, pick, list: the keyboard to the list, hid: hid165.js's).
   Tests: iso/qt/shell2/xpath165_t.js, iso/qt/webkit/xpath165_ci.py, iso/qt/native/xpath165_t.js. */
`Folders in “{a}”|Carpetas en «{a}»|Pastas em “{a}”|Dossiers dans « {a} »|Ordner in „{a}“|Папки в «{a}»|“{a}”中的文件夹|「{a}」内のフォルダー|“{a}”의 폴더
There are no folders in “{a}”.|No hay carpetas en «{a}».|Não há pastas em “{a}”.|Il n’y a aucun dossier dans « {a} ».|In „{a}“ sind keine Ordner.|В «{a}» нет папок.|“{a}”中没有文件夹。|「{a}」にフォルダーはありません。|“{a}”에 폴더가 없습니다.
“{a}” could not be read.|No se pudo leer «{a}».|Não foi possível ler “{a}”.|Impossible de lire « {a} ».|„{a}“ konnte nicht gelesen werden.|Не удалось прочитать «{a}».|无法读取“{a}”。|「{a}」を読み取れませんでした。|“{a}”을(를) 읽을 수 없습니다.
The folders before these|Las carpetas anteriores|As pastas anteriores|Les dossiers précédents|Die Ordner davor|Предыдущие папки|前面的文件夹|この前のフォルダー|이전 폴더
Where you are|Dónde está|Onde você está|Où vous êtes|Wo Sie sind|Где вы находитесь|当前位置|現在の場所|현재 위치
Click here to type an address (Ctrl+L)|Haga clic aquí para escribir una dirección (Ctrl+L)|Clique aqui para digitar um endereço (Ctrl+L)|Cliquez ici pour saisir une adresse (Ctrl+L)|Hier klicken, um eine Adresse einzugeben (Strg+L)|Щёлкните здесь, чтобы ввести адрес (Ctrl+L)|单击此处输入地址 (Ctrl+L)|ここをクリックしてアドレスを入力 (Ctrl+L)|여기를 클릭하여 주소 입력 (Ctrl+L)
Copy the address|Copiar la dirección|Copiar o endereço|Copier l’adresse|Adresse kopieren|Копировать адрес|复制地址|アドレスをコピー|주소 복사
Edit the address|Editar la dirección|Editar o endereço|Modifier l’adresse|Adresse bearbeiten|Изменить адрес|编辑地址|アドレスを編集|주소 편집
The address was copied.|Se copió la dirección.|O endereço foi copiado.|L’adresse a été copiée.|Die Adresse wurde kopiert.|Адрес скопирован.|地址已复制。|アドレスをコピーしました。|주소를 복사했습니다.
The address could not be copied: press Ctrl+L, then Ctrl+C.|No se pudo copiar la dirección: pulse Ctrl+L y luego Ctrl+C.|Não foi possível copiar o endereço: pressione Ctrl+L e depois Ctrl+C.|Impossible de copier l’adresse : appuyez sur Ctrl+L, puis Ctrl+C.|Die Adresse konnte nicht kopiert werden: Drücken Sie Strg+L, dann Strg+C.|Не удалось скопировать адрес: нажмите Ctrl+L, затем Ctrl+C.|无法复制地址：请按 Ctrl+L，然后按 Ctrl+C。|アドレスをコピーできませんでした。Ctrl+L、続いて Ctrl+C を押してください。|주소를 복사할 수 없습니다. Ctrl+L을 누른 다음 Ctrl+C를 누르세요.`.split('\n').forEach(r=>{const c=r.split('|');['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
TRX.skip+=',.xcr,.xpl';
{const st=document.createElement('style');st.textContent=`.xp25 .xad{position:relative;flex:1 1 200px;min-width:60px;display:flex}.xp25 .xad .ad{flex:1;width:0;min-width:0}.xp25 .xad:not(.txt) .ad{-webkit-text-fill-color:transparent}.xp25 .xad.txt .xcr{display:none}
.xp25 .xcr{position:absolute;inset:1px;display:flex;align-items:stretch;overflow:hidden;padding:0 26px 0 3px;cursor:text;font-size:13px;color:var(--fg,#111);-webkit-user-select:none;user-select:none}
.xp25 .xcs{display:flex;flex:none;min-width:0}.xp25 .xcs:last-child{flex:0 1 auto}.xp25 .xcs.cut{display:none}
html body .win .body.xp25 .xcr button{border:0!important;background:transparent!important;box-shadow:none!important;color:inherit!important;font:inherit;min-height:0;margin:0;border-radius:4px;cursor:pointer;line-height:1.2;text-shadow:none}
html body .win .body.xp25 .xcr .xcb{padding:0 4px;overflow:hidden;text-overflow:ellipsis;white-space:pre;min-width:0;max-width:260px}html body .win .body.xp25 .xcs:last-child .xcb{max-width:none;font-weight:600}
html body .win .body.xp25 .xcr .xca{padding:0 3px;flex:none;min-width:15px;opacity:.75}html body .win .body.xp25 .xcr button:hover,html body .win .body.xp25 .xcr button.on{background:color-mix(in srgb,currentColor 14%,transparent)!important;opacity:1}
html body .win .body.xp25 .xcr button:focus-visible{outline:2px solid var(--ac)!important;outline-offset:-2px}
html.touch body .win .body.xp25 .xcr .xca{min-width:28px}
.ctx.xpl{position:fixed;overflow:auto;outline:0;padding:4px;min-width:170px;max-width:420px;box-sizing:border-box;-webkit-user-select:none;user-select:none}.ctx.xpl .cmi{position:absolute;left:4px;right:4px;display:flex;gap:8px;align-items:center;padding:5px 10px 5px 6px;box-sizing:border-box}
.ctx.xpl .cmi i{width:18px;text-align:center;font-style:normal;flex:none}.ctx.xpl .cmi span{flex:1;white-space:pre;overflow:hidden;text-overflow:ellipsis}.ctx.xpl .cmi:hover:not(.hi){background:transparent;color:inherit}.ctx.xpl .cmi.hi{background:var(--ac);color:#fff}`;document.head.appendChild(st)}
let XPLN=0;
/* a list of folders under a button: rows [{n: its words, on: ticked, go}], the rows in view made. close(true): the keyboard back to the button */
function xpList(W,btn,label,rows){document.querySelectorAll('.ctx').forEach(c=>c.remove());if(typeof cmenuClose=='function')cmenuClose();
 const m=document.createElement('div'),sz=document.createElement('div'),id='xpl'+(++XPLN);m.className='ctx xpl';m.tabIndex=-1;m.setAttribute('role','listbox');m.setAttribute('aria-label',label);sz.style.cssText='position:relative;padding:0;pointer-events:none';sz.setAttribute('role','presentation');m.appendChild(sz);
 let cur=rows.findIndex(r=>r.on),h=0,buf='',bufT=0,shut=false;
 const mk=i=>{const r=rows[i],d=document.createElement('div');d.className='cmi'+(i==cur?' hi':'');d.id=id+'-'+i;d.dataset.i=i;d.setAttribute('role','option');d.setAttribute('aria-selected',i==cur?'true':'false');d.setAttribute('aria-posinset',i+1);d.setAttribute('aria-setsize',rows.length);if(r.on)d.setAttribute('aria-current','true');
  const a=document.createElement('i'),b=document.createElement('span');a.textContent=r.on?'✓':'📁';b.textContent=r.n;if(r.n.length>40)d.title=r.n;d.append(a,b);return d};
 const paint=()=>{const a=Math.max(0,Math.floor(m.scrollTop/h)-4),b=Math.min(rows.length,a+Math.ceil(m.clientHeight/h)+9),L=[sz];for(let i=a;i<b;i++){const d=mk(i);d.style.top=4+i*h+'px';d.style.height=h+'px';L.push(d)}m.replaceChildren(...L);
  if(cur>=0)m.setAttribute('aria-activedescendant',id+'-'+cur)};
 const to=i=>{if(!rows.length)return;cur=Math.max(0,Math.min(rows.length-1,i));const t=cur*h,v=m.clientHeight-8;if(t<m.scrollTop)m.scrollTop=t;else if(t+h>m.scrollTop+v)m.scrollTop=t+h-v;paint();if(S.sr)try{srSpeak(rows[cur].n)}catch(e){}};
 const out=e=>{if(m.contains(e.target))return;close();if(btn.contains(e.target)){btn.__xpl=1;setTimeout(()=>{btn.__xpl=0},700)}},gone=()=>close();   /* (pressed on its own button: that press closes it, and does not open it again) */
 function close(back){if(shut)return;shut=true;removeEventListener('pointerdown',out,true);removeEventListener('blur',gone);removeEventListener('resize',gone);mo.disconnect();const mine=m.contains(document.activeElement);m.remove();btn.classList.remove('on');btn.setAttribute('aria-expanded','false');if(back||mine){if(btn.isConnected&&btn.offsetParent)btn.focus({preventScroll:true});else W.xkBack&&W.xkBack()}}
 const pick=i=>{const r=rows[i];if(!r)return;close();r.go()};
 /* (as wide as its longest name: measured on the longest of them, not on 20,000) */
 document.body.appendChild(m);{const L=rows.map((r,i)=>[r.n.length,i]).sort((a,b)=>b[0]-a[0]).slice(0,12);let w=0;for(const[,i]of L){const d=mk(i);d.style.position='relative';d.style.left=d.style.right='0';d.style.width='max-content';m.appendChild(d);w=Math.max(w,d.offsetWidth);h=Math.max(h,d.offsetHeight);d.remove()}
  const z=parseFloat(document.documentElement.style.zoom)||1,B=W.body.getBoundingClientRect(),r=(btn.offsetWidth?btn:W.body.querySelector('.xcr')).getBoundingClientRect(),k0=m.offsetWidth?m.getBoundingClientRect().width/m.offsetWidth||1:1,k=Math.abs(k0-z)<.05?z:Math.abs(k0-1)<.05?1:k0;   /* (k: the display's scaling, in this engine's rectangles or not) */
  const room=Math.max(3*h+10,(Math.min(B.bottom,innerHeight*k/z)-r.bottom)/k-8),full=rows.length*h+8;sz.style.height=rows.length*h+'px';m.style.height=Math.min(full+2,room,h*14+10)+'px';m.style.width=Math.min(420,Math.max(170,w+12+(full+2>Math.min(room,h*14+10)?18:0)))+'px';
  m.style.left=Math.max(2,Math.min(r.left/k,(B.right/k)-m.offsetWidth-4))+'px';m.style.top=r.bottom/k+3+'px'}
 m.addEventListener('scroll',paint);m.addEventListener('pointermove',e=>{const d=e.target.closest('.cmi');if(d&&+d.dataset.i!=cur){cur=+d.dataset.i;m.querySelectorAll('.cmi').forEach(x=>{const on=+x.dataset.i==cur;x.classList.toggle('hi',on);x.setAttribute('aria-selected',on?'true':'false')});m.setAttribute('aria-activedescendant',id+'-'+cur)}});
 m.addEventListener('click',e=>{const d=e.target.closest('.cmi');if(d)pick(+d.dataset.i)});m.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation()});
 m.addEventListener('keydown',e=>{const k=e.key,pg=Math.max(1,Math.floor((m.clientHeight-8)/h)-1);if(e.ctrlKey||e.metaKey||e.altKey)return;e.stopPropagation();
  if(k=='Escape'||k=='Tab'||k=='ArrowLeft')close(true);else if(k=='Enter'||k==' '&&!(buf&&Date.now()-bufT<1000))pick(cur);
  else if(k=='ArrowDown')to(cur+1);else if(k=='ArrowUp')to(cur<0?rows.length-1:cur-1);else if(k=='Home')to(0);else if(k=='End')to(rows.length-1);else if(k=='PageDown')to(cur+pg);else if(k=='PageUp')to(cur-pg);
  else if([...k].length==1){if(Date.now()-bufT>1000)buf='';bufT=Date.now();buf+=k;const same=[...xkLow(buf)].every((x,i,a)=>x==a[0]),w=same?k:buf,n=rows.length;
   for(const f of [xkLow,xkBare]){let x=-1;for(let j=same?1:0;j<=n;j++){const i=(Math.max(cur,same?-1:0)+j)%n;if(f(rows[i].n).startsWith(f(w))){x=i;break}}if(x>=0){to(x);break}}}
  else return;e.preventDefault()});
 /* (closed with its window, by another menu, or when the button is drawn anew) */
 const mo=new MutationObserver(()=>{if(!m.isConnected||!btn.isConnected||!W.el.isConnected)close()});mo.observe(document.body,{childList:true});mo.observe(W.el,{childList:true,subtree:true});
 addEventListener('pointerdown',out,true);addEventListener('blur',gone);addEventListener('resize',gone);
 btn.classList.add('on');btn.setAttribute('aria-expanded','true');if(cur>=0)m.scrollTop=Math.max(0,cur*h-m.clientHeight/2);paint();m.focus({preventScroll:true});if(cur<0&&btn.matches(':focus-visible'))to(0);m.xpRows=rows;m.xpClose=close;return m}
function xpKit(W,A){const {q,P,say}=A,ad=q('.ad'),box=document.createElement('span'),nav=document.createElement('div');box.className='xad';nav.className='xcr';nav.setAttribute('role','group');ad.replaceWith(box);box.append(ad,nav);ad.tabIndex=-1;ad.xat='';
 let sig=null,at=-1,asked=0,parts=[];
 /* the places on the way: {n: the name, p: a folder of the home, or r: one on the disk (a pane's remote), here: the one shown} */
 const homeWay=p=>{const o=[];let a=pCanon(p);for(;;){o.unshift({n:pName(a,'C:'),p:a});const u=pUp(a);if(u.length>=a.length||!u.every((x,i)=>x===a[i]))return o;a=u}};
 function way(pn){let o;const R=pn.remote;if(!R)o=pn.special?[{n:T_(pn.special=='network'?'Network':'Recent')}]:homeWay(pn.path);
  else{o=R.hid&&R.from?homeWay(R.from):[];let x=o.length?fwCPath(R.from):'';   /* (a hidden folder: the home's folders above it are the home's own) */
   const h=!!x&&R.path.startsWith(x+'/');if(!h){x=R.root;o=[{n:R.dev=='path'?R.root:R.label,r:Object.assign({},R,{path:x})}]}const top=h?x+'/'+R.path.slice(x.length+1).split('/')[0]:'';
   for(const s of R.path.slice(x.length).split('/').filter(Boolean)){x=x.replace(/\/$/,'')+'/'+s;o.push({n:s,r:Object.assign({},R,h?{root:top,label:top.split('/').pop(),path:x}:{path:x})})}}
  o[o.length-1].here=1;return o}
 W.xkBack=A.list;
 /* (gone there, or there already: the keyboard is in the list) */
 const then=f=>{f();setTimeout(()=>{if(W.el.isConnected&&nav.contains(document.activeElement))A.list()},0)};
 const goTo=x=>{if(x.here)return A.list();then(()=>x.p?A.go(P(),x.p):A.openRemote(P(),x.r))};
 const byName=(a,b)=>a.n.toLowerCase()<b.n.toLowerCase()?-1:a.n.toLowerCase()>b.n.toLowerCase()?1:a.n<b.n?-1:1;
 /* the folders in x, by name; next: the one on the way. The home's from the page's own tree; the hidden ones, while they are shown, and what is
    on a drive as rudolfd lists it */
 async function inside(x,next){const pn=P(),o=[];
  if(x.p){const d=node(x.p)||{},ks=Object.keys(d);if(d===fs['C:']&&typeof FSSYSC!='undefined'&&FSSYSC&&isDir(d.USERS)&&!ks.includes('USERS'))ks.push('USERS');
   for(const k of ks)if(isDir(d[k]))o.push({n:pName([...x.p,k]),k,p:[...x.p,k],go:()=>A.go(P(),[...x.p,k])});
   const c=A.hid()?fwCPath(x.p):'';if(c)try{for(const i of(await rd('fs/list?path='+encodeURIComponent(c)+'&all=1')).items||[])if(i.dir&&!i.bad&&i.name[0]=='.'&&!(i.name in d)){const at=xfRJoin(c,i.name),r={dev:'hid',hid:1,root:at,path:at,label:i.name,ro:true,from:x.p.slice()};o.push({n:i.name,k:i.name,r,go:()=>A.openRemote(P(),Object.assign({},r))})}}catch(e){}
   const w=next&&(next.p?next.p.at(-1):next.n);o.forEach(r=>{r.on=!!next&&r.k===w})}
  else for(const i of(await rd('fs/list?path='+encodeURIComponent(x.r.path))).items||[])if(i.dir&&!i.bad){const r=Object.assign({},x.r,{path:xfRJoin(x.r.path,i.name)});o.push({n:i.name,k:i.name,r,on:!!next&&next.n===i.name,go:()=>A.openRemote(P(),Object.assign({},r))})}
  o.forEach(r=>{const f=r.go;r.go=()=>then(f)});return o.sort(byName)}
 async function open(b){const i=+b.dataset.w,x=parts[i],n=++asked,s=sig;if(b.__xpl){b.__xpl=0;return}
  if(b.classList.contains('xcm')){const L=parts.slice(0,+b.dataset.n).reverse();return xpList(W,b,T_('The folders before these'),L.map(p=>({n:p.n,go:()=>goTo(p)})))}
  b.setAttribute('aria-busy','true');let L=null,err='';try{L=await inside(x,parts[i+1])}catch(e){err=e.message}b.removeAttribute('aria-busy');
  if(n!=asked||s!==sig||!b.isConnected||!W.el.isConnected)return;if(!L)return say(xlT('“{a}” could not be read.',{a:x.n})+(err?' '+err:''),true);
  if(!L.length)return say(xlT('There are no folders in “{a}”.',{a:x.n}));xpList(W,b,xlT('Folders in “{a}”',{a:x.n}),L)}
 const btns=()=>[...nav.querySelectorAll('button')].filter(b=>!b.closest('.cut'));
 const stop=b=>{nav.querySelectorAll('button').forEach(x=>{x.tabIndex=x===b?0:-1})};
 /* a folder with no folder in it, where the page knows: no › after it */
 const bare=x=>{if(!x.p)return !x.r;if(A.hid())return false;const d=node(x.p);if(!isDir(d)||typeof hdNeeds=='function'&&hdNeeds(x.p))return false;for(const k in d)if(isDir(d[k]))return false;return true};
 function draw(pn){parts=way(pn);const s=JSON.stringify([S.lang,parts.map(x=>[x.n,x.p||x.r&&[x.r.dev,x.r.path],bare(x)])]);if(s===sig)return;sig=s;nav.replaceChildren();nav.setAttribute('aria-label',T_('Where you are'));nav.title=T_('Click here to type an address (Ctrl+L)');
  const btn=(c,t,l)=>{const b=document.createElement('button');b.type='button';b.className=c;b.textContent=t;b.tabIndex=-1;if(l){b.setAttribute('aria-label',l);b.title=l}return b},cell=(...b)=>{const c=document.createElement('span');c.className='xcs';c.append(...b);nav.appendChild(c);return c},menu=b=>{b.setAttribute('aria-haspopup','listbox');b.setAttribute('aria-expanded','false');return b};
  cell(menu(btn('xca xcm','…',T_('The folders before these')))).classList.add('cut');
  parts.forEach((x,i)=>{const b=btn('xcb',x.n);b.dataset.w=i;b.title=x.n;if(x.here)b.setAttribute('aria-current','location');const c=[b];if(!bare(x)){const a=menu(btn('xca','›',xlT('Folders in “{a}”',{a:x.n})));a.dataset.w=i;c.push(a)}cell(...c)});
  stop(nav.lastChild.firstChild);fit()}
 /* what has room: the last ones, and "…" for the rest */
 let was='';function fit(){const c=[...nav.children],w=nav.clientWidth;if(!w||c.length<2)return;c.forEach(x=>x.classList.remove('cut'));const L=c.slice(1),last=L[L.length-1];last.style.flex='none';const wd=c.map(x=>x.offsetWidth+.5);last.style.flex='';
  const cs=getComputedStyle(nav),room=w-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);let k=L.length-1,t=wd[k+1];while(k>0&&t+wd[k]+(k>1?wd[0]:0)<=room)t+=wd[k--];
  L.forEach((x,i)=>x.classList.toggle('cut',i<k));c[0].classList.toggle('cut',!k);c[0].firstChild.dataset.n=k;if(!btns().some(b=>b.tabIndex==0))stop(last.firstChild)}
 if(typeof ResizeObserver=='function')new ResizeObserver(()=>{const w=nav.clientWidth+'';if(w!==was){was=w;fit()}}).observe(nav);
 /* ---- the text box */
 const edit=()=>{if(document.activeElement!==ad)ad.value=ad.xat;ad.focus();ad.select()};
 ad.addEventListener('focus',()=>box.classList.add('txt'));
 /* (left for a menu of its own, Paste, or for another window: it stays) */
 const left=()=>setTimeout(()=>{const a=document.activeElement;if(a===ad||a&&a.closest&&a.closest('.ctx')&&!a.classList.contains('xpl')){if(a!==ad)a.addEventListener('blur',left,{once:true});return}box.classList.remove('txt');fit()},0);
 ad.addEventListener('blur',left);
 nav.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return edit();stop(b);if(b.classList.contains('xca'))open(b);else goTo(parts[+b.dataset.w])});
 nav.addEventListener('auxclick',e=>{if(e.button==1)e.preventDefault()});
 nav.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[[T_('Copy the address'),()=>{const no=()=>say(T_('The address could not be copied: press Ctrl+L, then Ctrl+C.'),true);try{navigator.clipboard.writeText(ad.xat).then(()=>say(T_('The address was copied.')),no)}catch(x){no()}},true,{icon:'📋'}],[T_('Edit the address'),()=>setTimeout(edit,0),true,{icon:'✏',key:'Ctrl+L'}]])});
 nav.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const k=e.key,L=btns(),i=L.indexOf(e.target.closest('button'));if(i<0)return;let to=null;
  if(k=='ArrowRight')to=L[Math.min(L.length-1,i+1)];else if(k=='ArrowLeft')to=L[Math.max(0,i-1)];else if(k=='Home')to=L[0];else if(k=='End')to=L[L.length-1];
  else if(k=='ArrowDown'){const b=L[i].classList.contains('xca')?L[i]:L[i].nextElementSibling;if(b)open(b)}else if(k=='Escape')A.list();else return;
  e.preventDefault();e.stopPropagation();if(to){stop(to);to.focus()}});
 return{/* files25.js's draw: the address of the pane in front, in words */
  at:t=>{const typed=document.activeElement===ad&&ad.value!==ad.xat&&ad.xat===t;ad.xat=t;if(!typed)ad.value=t;draw(P());return t},
  /* Enter was pressed in the box: unless it said no (stay), the list has the keyboard, and the buttons are back */
  went:()=>{ad.xno=0;setTimeout(()=>{if(W.el.isConnected&&document.activeElement===ad&&!ad.xno)A.list()},0)},stay:()=>{ad.xno=1},edit,
  /* the folders in a place, {p} or {r}, by name: the sidebar's ▸ too (xside165.js) */
  inside}}
