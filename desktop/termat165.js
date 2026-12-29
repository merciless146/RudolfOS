/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 9): "Open in Terminal" in File Explorer's right-click menu, of a folder and of the empty part of one: the
   Terminal in that folder. The Linux terminal (Debian) where it is set up and sees the folder: the account's home with its hidden folders and Wine's C:
   drive in it; a folder of the page's files that Debian does not see, or no Debian: the Command Prompt. A drive, a phone, a share, a cloud, the disk's
   own folders: Debian does not see them, so the row is not there.
   A folder's name is data and never part of a command: it goes to rudolfd as the body of term/open (term26.js DebSession), from there to rudolf-debian as
   one argument, and is only ever given to chdir(), as Debian's own user, inside Debian; the Command Prompt is given the folder itself, no line of text. */
const TA_ROWS=`Open in Terminal|Abrir en la Terminal|Abrir no Terminal|Ouvrir dans le Terminal|Im Terminal öffnen|Открыть в терминале|在终端中打开|ターミナルで開く|터미널에서 열기
That folder is not there any more.|Esa carpeta ya no está ahí.|Essa pasta não está mais lá.|Ce dossier n’est plus là.|Diesen Ordner gibt es nicht mehr.|Этой папки больше нет.|该文件夹已不存在。|そのフォルダーはもうありません。|그 폴더는 더 이상 없습니다.
The Linux terminal is not ready, and the Command Prompt cannot open this folder.|La terminal de Linux no está lista y el símbolo del sistema no puede abrir esta carpeta.|O terminal do Linux não está pronto, e o Prompt de Comando não pode abrir esta pasta.|Le terminal Linux n’est pas prêt, et l’invite de commandes ne peut pas ouvrir ce dossier.|Das Linux-Terminal ist nicht bereit, und die Eingabeaufforderung kann diesen Ordner nicht öffnen.|Терминал Linux не готов, а командная строка не может открыть эту папку.|Linux 终端尚未就绪，而命令提示符无法打开此文件夹。|Linux ターミナルの準備ができておらず、コマンド プロンプトではこのフォルダーを開けません。|Linux 터미널이 준비되지 않았고, 명령 프롬프트로는 이 폴더를 열 수 없습니다.`;
TA_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
/* a folder: {p: its path in the page's files} and/or {d: the folder on the disk, as rudolfd names it} */
const taDeb=()=>!!RD&&!!USER&&USER.r!='guest'&&!!(DEB.st&&DEB.st.installed);
let taAt=0;function taAsk(){if(RD&&USER&&USER.r!='guest'&&Date.now()-taAt>30000){taAt=Date.now();debStatus()}}   /* (for the next menu: a menu does not wait) */
/* P of the page's files on the disk, where Debian sees it ('' where it does not): the home; for an account kept in the browser's storage, the shared
   folders of the account they belong to (linux26.js lxSync) */
function taDisk(p){if(!RD||!USER||USER.r=='guest')return'';if(typeof hdOn=='function'&&hdOn())return fwCPath(p);if(lxOwner()!=uid())return'';
 for(const[k,r]of LX_SHARED)if(pkey(p)==pkey(homePath(k)))return'/home/rudolf/'+r;return lxRealPath(p)||''}
/* the menu's row for the folder X, or null. A place that is not in the page's files is only Debian's */
function taItem(x){taAsk();if(!x||!x.p&&!(x.d&&taDeb()))return null;return[T_('Open in Terminal'),()=>termAt(x),true,{icon:'⬛'}]}
const taRemote=(r,name)=>r&&(r.hid||r.dev=='wine')?{d:name?xfRJoin(r.path,name):r.path}:null;   /* (of a place on the disk: the home's hidden folders and Wine's C: drive) */
/* the row for what is right-clicked in pane PN: ONE, the one thing selected (a path, or a drive's item); none, the folder itself */
function taRow(pn,one){if(pn.remote)return taItem(one?one.dir&&!one.bad&&!one.to?taRemote(pn.remote,one.name):null:taRemote(pn.remote));
 if(one)return isDir(node(one))?taItem({p:one.slice()}):null;return pn.special?null:taItem({p:pn.path.slice()})}
/* the menu key or Shift+F10 with something selected in the list BOX: whose menu it is (base_v24.html's keyboard menu): the selection's, as in Mint and
   Windows, no longer the empty part's, which put the selection away */
const taMenuAt=(pn,box)=>pn.sel.size?[...box.querySelectorAll('[data-k]')].find(x=>pn.sel.has(x.dataset.k)):null;
/* the folder X in the Terminal. On the native desktop the Terminal is a window (a page) of its own: the folder is handed over as JSON, so what was cut
   short on the way is no folder at all, never another one */
const TA_MSG='@dir:';
function termAt(x){if(x.p)x={p:x.p,d:taDisk(x.p)};
 if(typeof ONEAPP!='undefined'&&ONEAPP&&ONEAPP.k!='terminal'&&(OA.main||OA_SVC)&&oaOut()){oaDrained().then(()=>oaPost({op:'open',app:'terminal',file:TA_MSG+JSON.stringify(x)}));return Promise.resolve(null)}
 return taRun(x)}
function termAtMsg(s){let x=null;try{x=JSON.parse(String(s).slice(TA_MSG.length))}catch(e){}
 const ok=x&&typeof x=='object'&&(x.p===undefined||Array.isArray(x.p)&&x.p.length&&x.p.every(k=>typeof k=='string'))&&(x.d===undefined||typeof x.d=='string');return taRun(ok?x:{})}
async function taRun(x){let ui=termOpen();if(ui&&!ui.W.body.classList.contains('dterm'))ui=null;   /* (a window showing Debian's set-up has no tabs) */
 if(ui)ui.W.focus();else ui=termUI(win('Terminal','⬛',820,520));const W=ui.W;
 const lx=!!x.d&&await termLinuxOk();if(!W.el.isConnected)return null;if(x.d)ui.linux=lx;
 if(lx){try{if(typeof hdOn=='function'&&hdOn())await rpSettle();else{fsFlush();await lxSync()}}catch(e){}   /* (a folder just made is on the disk first) */
  if(!W.el.isConnected)return null;const t=ui.add('linux',undefined,x.d);lxSync();return t}
 const first=!ui.tabs().length,t=x.p||first?ui.add('cmd'):null;
 if(!x.p){ui.info(T_(x.d?'The Linux terminal is not ready, and the Command Prompt cannot open this folder.':'That folder is not there any more.'));return t}
 /* (the native desktop's new Terminal page reads the home after it opened) */
 let p=null;for(let i=0;i<50&&!p&&W.el.isConnected;i++){p=typeof hdReach=='function'&&hdNeeds(x.p)?await hdReach(x.p):x.p;if(!p||!isDir(node(p))){p=null;await new Promise(r=>setTimeout(r,100));if(typeof ONEAPP=='undefined'||!ONEAPP)break}}
 if(p){t.P.cwd=p.slice();t.P.ps()}else if(W.el.isConnected)ui.info(T_('That folder is not there any more.'));return t}
