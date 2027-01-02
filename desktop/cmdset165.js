/* ===== 1.6.5 (docs/plan-1.6.5.md Part 7): the Command Prompt does what Settings does, by the same way =====
   It gains no power of its own: a command calls the very function behind its Settings row. Here so far: SETTINGS [words] (item 1), which opens
   Settings where the words lead and changes nothing. The words are looked up in Settings' own search (setsearch59.js: ssAll, ssMatch).
   And what only reads (item 2): WIFI LIST, FIREWALL STATUS, ACCOUNT LIST, UPDATE CHECK, by the requests Settings' own pages send, in their words
   where they have them (wifi26.js wfNets, sysupd25.js sysuLine). Whoever is not let into Settings (parental controls) gets nothing here either.
   A command of this file comes last of all (base_v24.html exec): an account's own SETTINGS.LUA or .BAT, or a package's command, runs as before. */
const CX_ROWS=`Several settings match. Type a number and press Enter to open one:|Coinciden varios ajustes. Escribe un número y pulsa Intro para abrir uno:|Várias configurações correspondem. Digite um número e pressione Enter para abrir uma:|Plusieurs paramètres correspondent. Tapez un numéro et appuyez sur Entrée pour en ouvrir un :|Mehrere Einstellungen passen. Geben Sie eine Nummer ein und drücken Sie die Eingabetaste, um eine zu öffnen:|Найдено несколько параметров. Введите номер и нажмите Enter, чтобы открыть один из них:|有多个设置匹配。输入编号并按回车键打开其中一个：|複数の設定が見つかりました。番号を入力して Enter キーを押すと開きます：|여러 설정이 일치합니다. 번호를 입력하고 Enter 키를 누르면 열립니다:
No settings match. Type SETTINGS alone to open Settings.|Ningún ajuste coincide. Escribe solo SETTINGS para abrir Configuración.|Nenhuma configuração corresponde. Digite apenas SETTINGS para abrir as Configurações.|Aucun paramètre ne correspond. Tapez SETTINGS seul pour ouvrir les Paramètres.|Keine Einstellung passt. Geben Sie nur SETTINGS ein, um die Einstellungen zu öffnen.|Ничего не найдено. Введите только SETTINGS, чтобы открыть Параметры.|没有匹配的设置。只输入 SETTINGS 可打开“设置”。|一致する設定はありません。SETTINGS だけを入力すると設定が開きます。|일치하는 설정이 없습니다. SETTINGS만 입력하면 설정이 열립니다.
There are more: add a word to find fewer.|Hay más: añade una palabra para reducir la lista.|Há mais: adicione uma palavra para reduzir a lista.|Il y en a d’autres : ajoutez un mot pour réduire la liste.|Es gibt noch mehr: Ein weiteres Wort verkürzt die Liste.|Есть и другие: добавьте слово, чтобы сократить список.|还有更多：再加一个词可缩小范围。|ほかにもあります。言葉を足すと絞り込めます。|더 있습니다. 단어를 추가하면 목록이 줄어듭니다.
There is no such number in the list.|Ese número no está en la lista.|Esse número não está na lista.|Ce numéro n’est pas dans la liste.|Diese Nummer steht nicht in der Liste.|Такого номера нет в списке.|列表中没有这个编号。|その番号はリストにありません。|목록에 없는 번호입니다.
Opening|Abriendo|Abrindo|Ouverture de|Wird geöffnet:|Открывается:|正在打开|開いています：|여는 중:
Settings is turned off for this account by an administrator.|Un administrador ha desactivado Configuración para esta cuenta.|Um administrador desativou as Configurações para esta conta.|Un administrateur a désactivé les Paramètres pour ce compte.|Ein Administrator hat die Einstellungen für dieses Konto deaktiviert.|Администратор отключил Параметры для этой учётной записи.|管理员已为此帐户关闭“设置”。|管理者がこのアカウントの設定を無効にしています。|관리자가 이 계정에서 설정을 사용하지 못하게 했습니다.
This needs Rudolf OS started from its disc, a USB drive or a hard disk.|Esto requiere que Rudolf OS se haya iniciado desde su disco, una unidad USB o un disco duro.|Isto requer o Rudolf OS iniciado do disco dele, de uma unidade USB ou de um disco rígido.|Cela nécessite que Rudolf OS soit démarré depuis son disque, une clé USB ou un disque dur.|Dafür muss Rudolf OS von seiner Disc, einem USB-Laufwerk oder einer Festplatte gestartet sein.|Для этого Rudolf OS должна быть запущена со своего диска, USB-накопителя или жёсткого диска.|这需要从光盘、U 盘或硬盘启动 Rudolf OS。|これには、Rudolf OS をディスク、USB ドライブ、またはハードディスクから起動する必要があります。|디스크, USB 드라이브 또는 하드 디스크에서 시작한 Rudolf OS가 필요합니다.
Usage:|Uso:|Uso:|Utilisation :|Verwendung:|Использование:|用法：|使い方：|사용법:
The rest is in Settings. Type:|El resto está en Configuración. Escribe:|O resto está nas Configurações. Digite:|Le reste est dans les Paramètres. Tapez :|Alles andere steht in den Einstellungen. Geben Sie ein:|Остальное — в Параметрах. Введите:|其余的在“设置”中。输入：|ほかは設定にあります。入力：|나머지는 설정에 있습니다. 입력:
No Wi-Fi adapter was found.|No se ha encontrado ningún adaptador Wi-Fi.|Nenhum adaptador Wi-Fi foi encontrado.|Aucun adaptateur Wi-Fi n’a été trouvé.|Es wurde kein WLAN-Adapter gefunden.|Адаптер Wi-Fi не найден.|未找到 Wi-Fi 适配器。|Wi-Fi アダプターが見つかりません。|Wi-Fi 어댑터를 찾을 수 없습니다.
This system has no Wi-Fi tools.|Este sistema no tiene herramientas de Wi-Fi.|Este sistema não tem ferramentas de Wi-Fi.|Ce système n’a pas d’outils Wi-Fi.|Dieses System hat keine WLAN-Werkzeuge.|В этой системе нет средств Wi-Fi.|此系统没有 Wi-Fi 工具。|このシステムには Wi-Fi ツールがありません。|이 시스템에는 Wi-Fi 도구가 없습니다.
No networks found. Check that the router is on and nearby.|No se han encontrado redes. Comprueba que el router esté encendido y cerca.|Nenhuma rede encontrada. Verifique se o roteador está ligado e por perto.|Aucun réseau trouvé. Vérifiez que le routeur est allumé et à proximité.|Keine Netzwerke gefunden. Prüfen Sie, ob der Router eingeschaltet und in der Nähe ist.|Сети не найдены. Проверьте, что роутер включён и находится рядом.|未找到网络。请检查路由器是否已打开并在附近。|ネットワークが見つかりません。ルーターの電源が入っていて近くにあるか確認してください。|네트워크를 찾을 수 없습니다. 공유기가 켜져 있고 가까이 있는지 확인하세요.
Incoming connections blocked since start-up:|Conexiones entrantes bloqueadas desde el arranque:|Conexões de entrada bloqueadas desde a inicialização:|Connexions entrantes bloquées depuis le démarrage :|Seit dem Start blockierte eingehende Verbindungen:|Заблокировано входящих подключений с момента запуска:|启动以来阻止的传入连接：|起動後にブロックした受信接続：|시작 후 차단한 들어오는 연결:
Remote access is allowed from the local network.|Se permite el acceso remoto desde la red local.|O acesso remoto é permitido pela rede local.|L’accès à distance est autorisé depuis le réseau local.|Fernzugriff ist aus dem lokalen Netzwerk erlaubt.|Удалённый доступ разрешён из локальной сети.|允许从本地网络进行远程访问。|ローカル ネットワークからのリモート アクセスが許可されています。|로컬 네트워크에서의 원격 접속이 허용됩니다.
Other computers can reach programs that listen for connections.|Otros equipos pueden acceder a los programas que esperan conexiones.|Outros computadores podem acessar programas que aguardam conexões.|D’autres ordinateurs peuvent atteindre les programmes qui attendent des connexions.|Andere Computer können Programme erreichen, die auf Verbindungen warten.|Другие компьютеры могут обращаться к программам, ожидающим подключений.|其他计算机可以访问正在监听连接的程序。|ほかのコンピューターから、接続を待ち受けるプログラムに到達できます。|다른 컴퓨터가 연결을 기다리는 프로그램에 접근할 수 있습니다.
The firewall did not answer.|El cortafuegos no ha respondido.|O firewall não respondeu.|Le pare-feu n’a pas répondu.|Die Firewall hat nicht geantwortet.|Брандмауэр не ответил.|防火墙没有响应。|ファイアウォールが応答しませんでした。|방화벽이 응답하지 않았습니다.
This is a guest session: it does not show the accounts of this computer.|Esta es una sesión de invitado: no muestra las cuentas de este equipo.|Esta é uma sessão de convidado: ela não mostra as contas deste computador.|Ceci est une session invité : elle n’affiche pas les comptes de cet ordinateur.|Dies ist eine Gastsitzung: Die Konten dieses Computers werden nicht angezeigt.|Это гостевой сеанс: учётные записи этого компьютера не показываются.|这是访客会话：不显示此计算机的帐户。|これはゲスト セッションです。このコンピューターのアカウントは表示されません。|게스트 세션에서는 이 컴퓨터의 계정을 표시하지 않습니다.
(you)|(tú)|(você)|(vous)|(Sie)|(вы)|（您）|（あなた）|(나)
Looking for updates…|Buscando actualizaciones…|Procurando atualizações…|Recherche de mises à jour…|Es wird nach Updates gesucht…|Поиск обновлений…|正在查找更新…|更新を探しています…|업데이트를 찾는 중…
This Rudolf OS has no automatic updates.|Este Rudolf OS no tiene actualizaciones automáticas.|Este Rudolf OS não tem atualizações automáticas.|Ce Rudolf OS n’a pas de mises à jour automatiques.|Dieses Rudolf OS hat keine automatischen Updates.|В этой Rudolf OS нет автоматических обновлений.|此 Rudolf OS 没有自动更新。|この Rudolf OS には自動更新がありません。|이 Rudolf OS에는 자동 업데이트가 없습니다.
The check for updates did not finish.|La búsqueda de actualizaciones no ha terminado.|A procura por atualizações não terminou.|La recherche de mises à jour n’a pas abouti.|Die Suche nach Updates wurde nicht abgeschlossen.|Поиск обновлений не завершён.|查找更新未完成。|更新の確認を完了できませんでした。|업데이트 확인을 마치지 못했습니다.`;
CX_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
const CX_MAX=20;
const cxPlace=e=>(e.p+' › '+e.t).split(' › ').map(T_).join(' › ');   /* (an entry's place, then its own name, in the account's language) */
const cxFlat=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,'');   /* ("Wi-Fi", "wi fi" and "WIFI" are one name) */
/* what WORDS find: one entry when they are a setting's whole name or its whole place (a page before a setting of that name), else all the search
   finds, by the names in the account's language too */
function cxFind(q){const L=ssAll(setSec()).map(e=>Object.assign({},e,{kw:e.kw+' '+T_(e.t)})),f=cxFlat(q);if(!f)return[];
 const ex=L.filter(e=>[e.t,T_(e.t)].some(t=>cxFlat(t)==f)),pg=ex.filter(e=>e.page),pl=L.filter(e=>[cxPlace(e),e.p+e.t].some(t=>{t=cxFlat(t);return t==f||t==cxFlat(T_('Settings'))+f||t=='settings'+f}));
 if(pl.length==1)return pl;if(pg.length==1)return pg;if(ex.length==1)return ex;
 const R=ssMatch(L,q);return R.length?R:L.filter(e=>cxFlat(T_(e.t)).includes(f))}   /* (letters the search does not know, as Russian or Japanese: part of the name) */
/* Settings (or Personalize) at E; on the native desktop another window does it, which is given the page and the row's number */
function cxOpen(e){const ps=e.app=='personalize';
 if(typeof ONEAPP!='undefined'&&ONEAPP&&(OA.main||OA_SVC)&&oaOut())return(ps?personalize:settings)(ssAt(e));
 (ps?personalize:settings)(e.k);const W=ps?PSW:SW;if(W)ssOpen(W,e,1)}
function cxShow(P,e){P.print(T_('Opening')+' '+cxPlace(e));cxOpen(e)}
/* ---------- what only reads (item 2) ---------- */
/* text from outside (a network's name, an account's, a release's notes) is one line of plain letters: no line of its own, no reversed order */
const cxClean=s=>String(s).replace(/(?!\u200d)[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cs}]/gu,'\ufffd');
const cxW=s=>[...s].reduce((n,c)=>n+(/\p{M}|\u200d/u.test(c)?0:/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u.test(c)?2:1),0);
/* rows in columns, the last one as it is */
function cxTable(P,R){const w=R[0].map((_,i)=>Math.max(...R.map(r=>cxW(r[i]))));R.forEach(r=>P.print('  '+r.map((c,i)=>i==r.length-1?c:c+' '.repeat(w[i]-cxW(c)+2)).join('').trimEnd()))}
async function cxWifi(P){const n=await rd('net');if(!(n.interfaces||[]).some(i=>i.wireless))return P.print(T_('No Wi-Fi adapter was found.'));if(!n.wifiTools)return P.print(T_('This system has no Wi-Fi tools.'));
 P.say(T_('Looking for networks…'));const st=wfStatus((await rd('wifi/status')).raw);let L=[];
 for(let i=0;i<2&&!L.length;i++){if(i)await new Promise(r=>setTimeout(r,4000));L=wfSort(wfNets((await rdPost('wifi/scan')).raw),st)}   /* (once more after 4 seconds, as Settings looks) */
 if(!L.length)return P.print(T_('No networks found. Check that the router is on and nearby.'));
 cxTable(P,L.map(x=>{const k=wfKind(x.f),b=x.s>=-55?4:x.s>=-67?3:x.s>=-75?2:1;return['■'.repeat(b)+'□'.repeat(4-b),cxClean(x.n),k=='open'||k=='owe'?T_('No password'):wfSec(x.f),wfBand(x.fr),x.n==st.ssid&&st.wpa_state=='COMPLETED'?T_('Connected'):st.saved.some(y=>y.ssid==x.n)?T_('Known network'):'']}))}
async function cxFire(P){const s=await fwStatus();if(!s)return P.print(T_('The firewall did not answer.'));P.print(T_('Firewall')+': '+T_(s.on?'On':'Off'));
 P.print(s.on?T_('Incoming connections blocked since start-up:')+' '+s.blocked:T_('Other computers can reach programs that listen for connections.'));if(s.on&&s.remote)P.print(T_('Remote access is allowed from the local network.'))}
function cxAcct(P){if(!USER||USER.r=='guest')return P.print(T_('This is a guest session: it does not show the accounts of this computer.'));
 cxTable(P,ACCTS.map(a=>[cxClean(a.n),T_(a.r=='admin'?'Admin':'User'),a===USER||a.id&&a.id==USER.id?T_('(you)'):'']))}
/* the line of Settings' card, its words without its looks, a part of it a line */
function cxSay(line){const d=document.createElement('div');d.innerHTML=ttUi`${line}`;const w=document.createTreeWalker(d,NodeFilter.SHOW_TEXT);while(w.nextNode())w.currentNode.nodeValue=w.currentNode.nodeValue.replace(/\s+/g,' ');d.querySelectorAll('div').forEach(x=>x.before('\n'));return d.textContent.split('\n').map(cxClean).filter(x=>x.trim())}
async function cxUpd(P){if(!await sysuStatus())return P.print(T_('This Rudolf OS has no automatic updates.'));P.say(T_('Looking for updates…'));
 const r=await sysuJob('check',l=>{if(l.trim())P.say('  '+cxClean(l))});if(r!==0)P.print(T_('The check for updates did not finish.'));
 /* (a check that failed never says "up to date", which the last good one said) */
 const s=SYSU;if(s&&(r===0||s.available||(s.state||{}).next))cxSay(sysuLine(s).line).forEach(x=>P.print(x))}
/* NAME WHAT: what it runs, and the page of Settings for all the rest */
const CX_READ={WIFI:{LIST:cxWifi,page:'Network Settings',rd:1},FIREWALL:{STATUS:cxFire,page:'Security Settings',rd:1},ACCOUNT:{LIST:cxAcct,page:'User Settings'},UPDATE:{CHECK:cxUpd,page:'Update and recovery',rd:1}};
const cxOff=()=>!appAllowed('Settings');
async function cxRead(P,u,a){const c=CX_READ[u],w=(a[0]||'').toUpperCase(),W=Object.keys(c).filter(k=>/^[A-Z]+$/.test(k));
 if(cxOff())return P.print(T_('Settings is turned off for this account by an administrator.'));
 if(a.length!=1||!W.includes(w)){P.print(T_('Usage:')+' '+W.map(k=>u+' '+k).join(' | '));return P.print(T_('The rest is in Settings. Type:')+' SETTINGS '+T_(c.page))}
 if(c.rd&&!RD)return P.print(T_('This needs Rudolf OS started from its disc, a USB drive or a hard disk.'));
 const Q=Object.create(P);if(!Q.say)Q.say=s=>P.print(s);   /* (say: what goes on meanwhile, left out of a pipe or a file) */
 try{await c[w](Q)}catch(e){P.print(cxClean(e&&e.message||e))}}
/* until P's command has answered its prompt waits, and so does the next line of a script (cxBat) */
function cxHold(P,p){const i=P.input,w=p.catch(()=>{}).then(()=>{if(!--P.__held&&i){i.disabled=false;if(P.term.contains(document.activeElement)||document.activeElement==document.body)i.focus()}});P.__held=(P.__held||0)+1;if(i)i.disabled=true;P.__wait=w;return w}
/* a .BAT's lines (base_v24.html), one after another: as before, but a line is waited for when it says so */
function cxBat(P,exec,text){const L=text.split('\n'),go=i=>{for(;i<L.length;i++){P.print('>'+L[i]);P.__wait=null;exec(L[i].replace('\r',''));if(P.__wait)return cxHold(P,P.__wait.then(()=>go(i+1)))}};go(0)}
const CX={
 SETTINGS(P,a){const q=a.join(' ').trim();if(!q){settings();return}
  const R=cxFind(q);if(!R.length)return P.print(T_('No settings match. Type SETTINGS alone to open Settings.'));if(R.length==1)return cxShow(P,R[0]);
  const L=P.__pick=R.slice(0,CX_MAX);P.print(T_('Several settings match. Type a number and press Enter to open one:'));L.forEach((e,i)=>P.print(String(i+1).padStart(4)+'  '+cxPlace(e)));
  if(R.length>L.length)P.print('      '+T_('There are more: add a word to find fewer.'))}};
/* exec's last resort before "Bad command": true when the command is one of these */
for(const k in CX_READ)CX[k]=(P,a)=>{cxHold(P,cxRead(P,k,a))};
function cmdSet(P,u,a){if(!Object.hasOwn(CX,u))return false;CX[u](P,a);return true}
/* the number typed after a list: only the next line typed at the prompt, never a script's line; anything else typed is a command as ever */
{const _p=promptMount;promptMount=function(...a){const P=_p(...a),i=P.input;if(!i)return P;
 i.addEventListener('keydown',e=>{if(e.key!='Enter'||e.isComposing||!P.__pick)return;const L=P.__pick,v=i.value.trim();if(!/^\d{1,3}$/.test(v)){if(v)P.__pick=null;return}
  e.preventDefault();e.stopImmediatePropagation();P.print(P.term.querySelector('.pr').textContent+i.value);i.value='';const x=L[+v-1];if(!x)return P.print(T_('There is no such number in the list.'));P.__pick=null;cxShow(P,x)},true);return P}}
/* in a pipe or saved to a file ("wifi list | grep Home", "account list > A.TXT"): what it found, as the other commands' (apps25b.js sh) */
{const _sc=shCmd;shCmd=async function(c,a,inp,P){const u=String(c).toUpperCase();
 if(!Object.hasOwn(CX_READ,u)||typeof PKGS!='undefined'&&PKGS&&PKGS.installed&&PKGS.installed.some(x=>x.kind=='cli'&&(x.commands||'').split(' ').includes(c)))return _sc(c,a,inp,P);
 const b=[];await cxRead({print:s=>b.push(s+'\n'),say(){}},u,a);return b.join('')}}
