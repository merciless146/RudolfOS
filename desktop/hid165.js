/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 1; the owner, 2026-12-26: "The file explorer needs to show everything that's on the disk. The portions
   hidden on purpose for security are not included in that"): hidden files shown where they are, in the account's own home on the disk.
   View › Show hidden files (the right-click menu of an empty place) or Ctrl+H, off at first, kept for the account (bd95xhid:<id>).
   - HOW THEY ARE LISTED. The page's tree (fs), its saved copies and its deletions go on leaving out every name with a dot (home56.js hdHid), shown or
     not. need() asks rudolfd for the one folder that is drawn (fs/list?all=1) and mix() puts its names with a dot among the rows drawn; they are
     kept for the pane (pn.hid) while it shows that folder, and nothing else has them: what saves, compares or tidies the tree cannot write, move or
     remove one, and a listing that failed or was cut short cannot make anything look deleted (it draws the folder as without them, and says so).
     A hidden folder opens as a place on the disk does (pn.remote, dev 'hid'), its files read when they are opened or copied.
     fs/watch tells of a folder's other names only: a hidden one made by an app is seen when the folder is told of, at F5, or when the window is used.
   - WHAT CHANGES ONE. Rename, Move and Move to the Trash of what is selected, after a question that names the program it belongs to when that is
     known. rudolfd does it with hid=1 (rudolfd-fsuser.inc fsu_hid_*) and decides by itself what stays where it is; its reason is shown. hid=1 is
     sent from here (hidPost) and by the Trash (trash64.js) alone. Never a home/... request for a hidden name.
   - LINKS. The page's tree leaves out a link of any name (rudolfd's home/list does), and what is neither a file nor a folder: they are listed here
     with the hidden ones, or nobody would see them. rudolfd says where a link leads (it.to) when this account may read that place; opened, that
     place is shown as itself (follow), so what is done there is done to the thing and not through the link. A link is not renamed or moved.
   - Nothing here is offered to Guest, in the browser-only version, in a chooser, or for another account's folder.
   Names of files are other people's words: every one goes into the page as text.
   hidKit(W, A) -> what files25.js calls. A: its own functions. Tests: iso/qt/shell2/hid165_t.js, iso/qt/host/fshid165_t.sh. */
const HID_ROWS=`Show hidden files|Mostrar archivos ocultos|Mostrar arquivos ocultos|Afficher les fichiers cachés|Versteckte Dateien anzeigen|Показывать скрытые файлы|显示隐藏文件|隠しファイルを表示|숨김 파일 표시
Hidden files are shown. Ctrl+H hides them again.|Se muestran los archivos ocultos. Ctrl+H los vuelve a ocultar.|Os arquivos ocultos são mostrados. Ctrl+H os oculta de novo.|Les fichiers cachés sont affichés. Ctrl+H les masque à nouveau.|Versteckte Dateien werden angezeigt. Strg+H blendet sie wieder aus.|Скрытые файлы показаны. Ctrl+H снова скроет их.|已显示隐藏文件。按 Ctrl+H 可再次隐藏。|隠しファイルを表示しています。Ctrl+H で再び隠します。|숨김 파일을 표시합니다. Ctrl+H를 누르면 다시 숨깁니다.
Hidden files are not shown.|No se muestran los archivos ocultos.|Os arquivos ocultos não são mostrados.|Les fichiers cachés ne sont pas affichés.|Versteckte Dateien werden nicht angezeigt.|Скрытые файлы не показаны.|不显示隐藏文件。|隠しファイルは表示していません。|숨김 파일을 표시하지 않습니다.
Leads to {p}|Lleva a {p}|Leva a {p}|Mène à {p}|Führt zu {p}|Ведёт в {p}|指向 {p}|リンク先: {p}|{p}(으)로 연결됨
Leads to|Lleva a|Leva a|Mène à|Führt zu|Ведёт в|指向|リンク先|연결 대상
Only the link goes to the Trash. What it leads to stays where it is.|Solo el enlace va a la Papelera. Aquello a lo que lleva se queda donde está.|Só o link vai para a Lixeira. Aquilo a que ele leva fica onde está.|Seul le lien va à la Corbeille. Ce vers quoi il mène reste où il est.|Nur der Link kommt in den Papierkorb. Das, wohin er führt, bleibt, wo es ist.|В Корзину попадёт только ссылка. То, куда она ведёт, останется на месте.|只有链接会移到回收站。它指向的内容保持原位。|ゴミ箱に移動するのはリンクだけです。リンク先はそのまま残ります。|링크만 휴지통으로 이동합니다. 연결 대상은 그대로 있습니다.
A link stays where it is and keeps its name. Open it to work with what it leads to.|Un enlace se queda donde está y conserva su nombre. Ábralo para trabajar con aquello a lo que lleva.|Um link fica onde está e mantém o nome. Abra-o para trabalhar com aquilo a que ele leva.|Un lien reste où il est et garde son nom. Ouvrez-le pour travailler avec ce vers quoi il mène.|Ein Link bleibt, wo er ist, und behält seinen Namen. Öffnen Sie ihn, um mit dem zu arbeiten, wohin er führt.|Ссылка остаётся на месте и сохраняет имя. Откройте её, чтобы работать с тем, куда она ведёт.|链接保持原位和原名。打开它即可处理它指向的内容。|リンクは場所も名前も変わりません。リンク先を扱うには、リンクを開いてください。|링크는 위치와 이름이 그대로 유지됩니다. 연결 대상을 다루려면 링크를 여세요.
The hidden files of this folder could not be listed: {w}|No se pudieron mostrar los archivos ocultos de esta carpeta: {w}|Não foi possível mostrar os arquivos ocultos desta pasta: {w}|Les fichiers cachés de ce dossier n’ont pas pu être affichés : {w}|Die versteckten Dateien dieses Ordners konnten nicht aufgelistet werden: {w}|Не удалось показать скрытые файлы этой папки: {w}|无法列出此文件夹中的隐藏文件：{w}|このフォルダーの隠しファイルを一覧にできませんでした: {w}|이 폴더의 숨김 파일을 나열하지 못했습니다: {w}
Hidden for security: passwords, keys, another account’s files, or something only the system may open.|Oculto por seguridad: contraseñas, claves, archivos de otra cuenta o algo que solo el sistema puede abrir.|Oculto por segurança: senhas, chaves, arquivos de outra conta ou algo que só o sistema pode abrir.|Masqué par sécurité : mots de passe, clés, fichiers d’un autre compte ou élément réservé au système.|Aus Sicherheitsgründen verborgen: Passwörter, Schlüssel, Dateien eines anderen Kontos oder etwas, das nur das System öffnen darf.|Скрыто в целях безопасности: пароли, ключи, файлы другой учётной записи или то, что открывает только система.|出于安全原因隐藏：密码、密钥、其他账户的文件，或只有系统才能打开的内容。|セキュリティのため非表示: パスワード、鍵、別のアカウントのファイル、またはシステムだけが開けるもの。|보안을 위해 숨김: 암호, 키, 다른 계정의 파일 또는 시스템만 열 수 있는 항목입니다.
Hidden folder: programs keep their own files here. You can open, copy, rename or move them, or put them in the Trash. 🔒 marks what stays hidden for security.|Carpeta oculta: los programas guardan aquí sus propios archivos. Puede abrirlos, copiarlos, cambiarles el nombre, moverlos o enviarlos a la Papelera. 🔒 marca lo que queda oculto por seguridad.|Pasta oculta: os programas guardam aqui os próprios arquivos. Você pode abri-los, copiá-los, renomeá-los, movê-los ou colocá-los na Lixeira. 🔒 marca o que fica oculto por segurança.|Dossier caché : les programmes y gardent leurs propres fichiers. Vous pouvez les ouvrir, les copier, les renommer, les déplacer ou les mettre à la Corbeille. 🔒 signale ce qui reste masqué par sécurité.|Versteckter Ordner: Hier bewahren Programme eigene Dateien auf. Sie können sie öffnen, kopieren, umbenennen, verschieben oder in den Papierkorb legen. 🔒 kennzeichnet, was aus Sicherheitsgründen verborgen bleibt.|Скрытая папка: здесь программы хранят свои файлы. Их можно открывать, копировать, переименовывать, перемещать и класть в Корзину. 🔒 отмечает то, что скрыто в целях безопасности.|隐藏文件夹：程序在此保存自己的文件。您可以打开、复制、重命名、移动它们，或将其移到回收站。🔒 表示出于安全原因保持隐藏的内容。|隠しフォルダー: プログラムが自分のファイルを保存しています。開く、コピー、名前の変更、移動、ゴミ箱への移動ができます。🔒 はセキュリティのため非表示のものです。|숨김 폴더: 프로그램이 자체 파일을 보관하는 곳입니다. 열기, 복사, 이름 바꾸기, 이동, 휴지통으로 이동을 할 수 있습니다. 🔒는 보안을 위해 숨겨진 항목입니다.
Rename “{a}” to “{b}”?|¿Cambiar el nombre de «{a}» a «{b}»?|Renomear “{a}” para “{b}”?|Renommer « {a} » en « {b} » ?|„{a}“ in „{b}“ umbenennen?|Переименовать «{a}» в «{b}»?|将“{a}”重命名为“{b}”？|「{a}」の名前を「{b}」に変更しますか?|“{a}”의 이름을 “{b}”(으)로 바꾸시겠습니까?
Move {a} to “{b}”?|¿Mover {a} a «{b}»?|Mover {a} para “{b}”?|Déplacer {a} vers « {b} » ?|{a} nach „{b}“ verschieben?|Переместить {a} в «{b}»?|将{a}移动到“{b}”？|{a}を「{b}」に移動しますか?|{a}을(를) “{b}”(으)로 이동하시겠습니까?
Move {a} to the Trash?|¿Mover {a} a la Papelera?|Mover {a} para a Lixeira?|Mettre {a} à la Corbeille ?|{a} in den Papierkorb verschieben?|Переместить {a} в Корзину?|将{a}移到回收站？|{a}をゴミ箱に移動しますか?|{a}을(를) 휴지통으로 이동하시겠습니까?
“{n}”|«{n}»|“{n}”|« {n} »|„{n}“|«{n}»|“{n}”|「{n}」|“{n}”
{n} hidden items|{n} elementos ocultos|{n} itens ocultos|{n} éléments cachés|{n} versteckte Elemente|скрытые объекты ({n})|{n} 个隐藏项目|{n} 個の隠し項目|숨김 항목 {n}개
{n} items, some of them hidden,|{n} elementos, algunos ocultos,|{n} itens, alguns ocultos,|{n} éléments, dont certains cachés,|{n} Elemente, einige davon versteckt,|объекты ({n}), среди них скрытые,|{n} 个项目（其中有隐藏项目）|{n} 個の項目 (隠し項目を含む)|항목 {n}개(숨김 항목 포함)
This belongs to {p}. It may lose its settings, or what it keeps there.|Esto pertenece a {p}. Puede perder su configuración o lo que guarda ahí.|Isto pertence a {p}. Ele pode perder as configurações ou o que guarda ali.|Ceci appartient à {p}, qui pourrait perdre ses réglages ou ce qu’il y conserve.|Das gehört zu {p}. Einstellungen oder dort Gespeichertes können verloren gehen.|Это принадлежит {p}. Могут пропасть настройки или то, что там хранится.|这属于 {p}。它可能会丢失设置或保存在那里的内容。|これは {p} のものです。設定や、そこに保存した内容が失われることがあります。|이 항목은 {p}의 것입니다. 설정이나 그곳에 보관한 내용이 없어질 수 있습니다.
Programs keep their own files under names that begin with a dot. Which program this belongs to is not known here; it may lose its settings.|Los programas guardan sus archivos con nombres que empiezan por un punto. Aquí no se sabe a qué programa pertenece esto; puede perder su configuración.|Os programas guardam seus arquivos com nomes que começam com um ponto. Aqui não se sabe a que programa isto pertence; ele pode perder as configurações.|Les programmes gardent leurs fichiers sous des noms commençant par un point. On ne sait pas ici à quel programme ceci appartient ; il pourrait perdre ses réglages.|Programme bewahren eigene Dateien unter Namen auf, die mit einem Punkt beginnen. Zu welchem Programm dies gehört, ist hier nicht bekannt; es kann seine Einstellungen verlieren.|Программы хранят свои файлы под именами, которые начинаются с точки. Какой программе это принадлежит, здесь неизвестно; она может потерять настройки.|程序用以点开头的名称保存自己的文件。此处不知道它属于哪个程序；该程序可能会丢失设置。|プログラムは、ドットで始まる名前で自分のファイルを保存します。どのプログラムのものかはここではわかりません。設定が失われることがあります。|프로그램은 점으로 시작하는 이름으로 자체 파일을 보관합니다. 어느 프로그램의 것인지는 여기서 알 수 없으며, 설정이 없어질 수 있습니다.
Undo puts it back.|Deshacer lo devuelve a su sitio.|Desfazer coloca de volta.|Annuler le remet en place.|Rückgängig macht es ungeschehen.|«Отменить» вернёт как было.|撤销可恢复原状。|元に戻すで戻せます。|실행 취소로 되돌릴 수 있습니다.
Move|Mover|Mover|Déplacer|Verschieben|Переместить|移动|移動|이동
Move to Trash|Mover a la Papelera|Mover para a Lixeira|Mettre à la Corbeille|In den Papierkorb|В Корзину|移到回收站|ゴミ箱に移動|휴지통으로 이동
Renamed to “{b}”.|Nombre cambiado a «{b}».|Renomeado para “{b}”.|Renommé en « {b} ».|In „{b}“ umbenannt.|Переименовано в «{b}».|已重命名为“{b}”。|名前を「{b}」に変更しました。|이름을 “{b}”(으)로 바꿨습니다.
{n} moved to the Trash.|{n} movidos a la Papelera.|{n} movidos para a Lixeira.|{n} mis à la Corbeille.|{n} in den Papierkorb verschoben.|Перемещено в Корзину: {n}.|已将 {n} 个移到回收站。|{n} 個をゴミ箱に移動しました。|{n}개를 휴지통으로 이동했습니다.
Hidden files are renamed one at a time.|Los archivos ocultos se renombran de uno en uno.|Os arquivos ocultos são renomeados um de cada vez.|Les fichiers cachés se renomment un par un.|Versteckte Dateien werden einzeln umbenannt.|Скрытые файлы переименовываются по одному.|隐藏文件需逐个重命名。|隠しファイルの名前は 1 つずつ変更します。|숨김 파일은 하나씩 이름을 바꿉니다.
Copy hidden files to another folder first: this is not done with them where they are.|Copie antes los archivos ocultos a otra carpeta: esto no se hace con ellos donde están.|Copie antes os arquivos ocultos para outra pasta: isto não é feito com eles onde estão.|Copiez d’abord les fichiers cachés dans un autre dossier : cela ne se fait pas là où ils sont.|Kopieren Sie versteckte Dateien zuerst in einen anderen Ordner: An ihrem Platz geht das nicht.|Сначала скопируйте скрытые файлы в другую папку: на их месте это не делается.|请先将隐藏文件复制到其他文件夹：无法在原处执行此操作。|先に隠しファイルを別のフォルダーにコピーしてください。元の場所ではこの操作はできません。|먼저 숨김 파일을 다른 폴더에 복사하세요. 원래 위치에서는 할 수 없습니다.
Copied, not moved: hidden files are moved only within your home folder.|Copiado, no movido: los archivos ocultos solo se mueven dentro de su carpeta personal.|Copiado, não movido: arquivos ocultos só são movidos dentro da sua pasta pessoal.|Copié et non déplacé : les fichiers cachés ne se déplacent que dans votre dossier personnel.|Kopiert, nicht verschoben: Versteckte Dateien werden nur innerhalb Ihres persönlichen Ordners verschoben.|Скопировано, а не перемещено: скрытые файлы перемещаются только внутри вашей домашней папки.|已复制而非移动：隐藏文件只能在您的主文件夹内移动。|移動ではなくコピーしました。隠しファイルの移動はホームフォルダー内だけです。|이동하지 않고 복사했습니다. 숨김 파일은 홈 폴더 안에서만 이동합니다.
Names that begin with a dot begin with _ there.|Los nombres que empiezan por un punto empiezan allí por _.|Os nomes que começam com um ponto começam com _ lá.|Les noms commençant par un point y commencent par _.|Namen mit einem Punkt am Anfang beginnen dort mit _.|Имена, которые начинаются с точки, начинаются там с _.|以点开头的名称在那里以 _ 开头。|ドットで始まる名前は、そこでは _ で始まります。|점으로 시작하는 이름은 그곳에서 _로 시작합니다.
not all hidden files were looked at|no se revisaron todos los archivos ocultos|nem todos os arquivos ocultos foram vistos|tous les fichiers cachés n’ont pas été examinés|nicht alle versteckten Dateien wurden durchsucht|просмотрены не все скрытые файлы|并未查看所有隐藏文件|すべての隠しファイルは調べていません|숨김 파일을 모두 살펴보지는 않았습니다
Open its folder|Abrir su carpeta|Abrir a pasta dele|Ouvrir son dossier|Seinen Ordner öffnen|Открыть его папку|打开所在文件夹|フォルダーを開く|폴더 열기
hidden|oculto|oculto|caché|versteckt|скрытый|隐藏|隠し|숨김
Rename|Cambiar nombre|Renomear|Renommer|Umbenennen|Переименовать|重命名|名前の変更|이름 바꾸기
Programs keep passwords and keys in that folder, so it stays where it is.|Los programas guardan contraseñas y claves en esa carpeta, así que se queda donde está.|Os programas guardam senhas e chaves nessa pasta, então ela fica onde está.|Des programmes gardent des mots de passe et des clés dans ce dossier : il reste où il est.|Programme bewahren in diesem Ordner Passwörter und Schlüssel auf, daher bleibt er, wo er ist.|Программы хранят в этой папке пароли и ключи, поэтому она остаётся на месте.|程序在该文件夹中保存密码和密钥，因此它保持原位。|そのフォルダーにはプログラムのパスワードや鍵があるため、移動できません。|프로그램이 그 폴더에 암호와 키를 보관하므로 그대로 둡니다.
Passwords or keys are in that folder, so it stays where it is.|En esa carpeta hay contraseñas o claves, así que se queda donde está.|Há senhas ou chaves nessa pasta, então ela fica onde está.|Des mots de passe ou des clés sont dans ce dossier : il reste où il est.|In diesem Ordner sind Passwörter oder Schlüssel, daher bleibt er, wo er ist.|В этой папке есть пароли или ключи, поэтому она остаётся на месте.|该文件夹中有密码或密钥，因此它保持原位。|そのフォルダーにはパスワードまたは鍵があるため、移動できません。|그 폴더에 암호나 키가 있으므로 그대로 둡니다.
The Trash is in that folder, so it stays where it is.|La Papelera está en esa carpeta, así que se queda donde está.|A Lixeira está nessa pasta, então ela fica onde está.|La Corbeille est dans ce dossier : il reste où il est.|Der Papierkorb ist in diesem Ordner, daher bleibt er, wo er ist.|В этой папке находится Корзина, поэтому она остаётся на месте.|回收站在该文件夹中，因此它保持原位。|そのフォルダーにはゴミ箱があるため、移動できません。|그 폴더에 휴지통이 있으므로 그대로 둡니다.
Rudolf OS keeps recovered files there, so it stays where it is.|Rudolf OS guarda ahí los archivos recuperados, así que se queda donde está.|O Rudolf OS guarda ali os arquivos recuperados, então fica onde está.|Rudolf OS y garde les fichiers récupérés : il reste où il est.|Rudolf OS bewahrt dort wiederhergestellte Dateien auf, daher bleibt es, wo es ist.|Rudolf OS хранит там восстановленные файлы, поэтому это остаётся на месте.|Rudolf OS 在那里保存恢复的文件，因此它保持原位。|Rudolf OS が復元したファイルを保存しているため、移動できません。|Rudolf OS가 복구한 파일을 그곳에 보관하므로 그대로 둡니다.
Wine’s C: drive is in that folder, so it stays where it is.|La unidad C: de Wine está en esa carpeta, así que se queda donde está.|A unidade C: do Wine está nessa pasta, então ela fica onde está.|Le lecteur C: de Wine est dans ce dossier : il reste où il est.|Das Laufwerk C: von Wine ist in diesem Ordner, daher bleibt er, wo er ist.|В этой папке находится диск C: программы Wine, поэтому она остаётся на месте.|Wine 的 C: 驱动器在该文件夹中，因此它保持原位。|そのフォルダーには Wine の C: ドライブがあるため、移動できません。|Wine의 C: 드라이브가 그 폴더에 있으므로 그대로 둡니다.
A part of that folder cannot be looked at, so it stays where it is.|No se puede ver una parte de esa carpeta, así que se queda donde está.|Uma parte dessa pasta não pode ser vista, então ela fica onde está.|Une partie de ce dossier ne peut pas être examinée : il reste où il est.|Ein Teil dieses Ordners ist nicht einsehbar, daher bleibt er, wo er ist.|Часть этой папки нельзя просмотреть, поэтому она остаётся на месте.|该文件夹的一部分无法查看，因此它保持原位。|そのフォルダーの一部を調べられないため、移動できません。|그 폴더의 일부를 살펴볼 수 없으므로 그대로 둡니다.
It changed while it was being looked at: try again.|Cambió mientras se revisaba: inténtelo de nuevo.|Mudou enquanto era verificado: tente de novo.|Il a changé pendant sa vérification : réessayez.|Es hat sich während der Prüfung geändert: Versuchen Sie es noch einmal.|Изменилось во время проверки: попробуйте ещё раз.|检查时内容发生了变化：请重试。|確認中に変更されました。もう一度お試しください。|확인하는 동안 변경되었습니다. 다시 시도하세요.
A link to another place: it is not opened or copied.|Un enlace a otro lugar: no se abre ni se copia.|Um link para outro lugar: não é aberto nem copiado.|Un lien vers un autre emplacement : il n’est ni ouvert ni copié.|Ein Link zu einem anderen Ort: Er wird nicht geöffnet oder kopiert.|Ссылка на другое место: она не открывается и не копируется.|指向其他位置的链接：不会打开或复制。|別の場所へのリンクです。開いたりコピーしたりはしません。|다른 위치로 연결되는 링크입니다. 열거나 복사하지 않습니다.
It cannot be read.|No se puede leer.|Não pode ser lido.|Lecture impossible.|Nicht lesbar.|Не читается.|无法读取。|読み取れません。|읽을 수 없습니다.
Something with that name is already there.|Ya hay algo con ese nombre.|Já existe algo com esse nome.|Il y a déjà quelque chose de ce nom.|Dort gibt es schon etwas mit diesem Namen.|Там уже есть что-то с таким именем.|那里已有同名的内容。|同じ名前のものが既にあります。|그 이름의 항목이 이미 있습니다.`;
HID_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
{const st=document.createElement('style');st.textContent='.xp25 tr.xhid td,.xp25 .xg>.xhid{opacity:.62}.xp25 tr.xhid.s td,.xp25 .xg>.xhid.s{opacity:.8}.hidq p{margin:6px 0}';document.head.appendChild(st)}
/* ---------- whether, and where */
const HIDW=new Set();let HIDG=1;   /* (the windows; the number of the last change: a list older than it is asked for again) */
const hidK=()=>'bd95xhid:'+uid(),hidCan=()=>typeof fwHomeRoot=='function'&&!!RD&&!!USER&&USER.r!='guest'&&!!fwHomeRoot();
const hidOn=()=>hidCan()&&ld(hidK(),false)===true;
/* P (a path on the disk) is hidden in the account's own home: a request to look at it says all=1 (winec165.js disk165Q) */
const hidUnder=p=>{const h=hidCan()?fwHomeRoot():'';return!!h&&p.startsWith(h+'/')&&p.slice(h.length).includes('/.')};
const hidRel=p=>{const h=fwHomeRoot();return!h?null:p==h?'':p.startsWith(h+'/')?p.slice(h.length+1):null};
/* where a link leads (it.to, as it really is on the disk: the home may be named by its other path there), and how that is shown */
const hidTo=i=>{const t=String(i.to||''),h=typeof WINEC=='object'&&WINEC.uid===uid()?WINEC.home:'',r=fwHomeRoot();return h&&r&&(t==h||t.startsWith(h+'/'))?r+t.slice(h.length):t};
const hidLead=i=>{const t=hidTo(i),r=hidRel(t);return r==null?t:pShow(homePath())+(r?'/'+r:'')};
/* a request that changes a hidden file: '' or why not. The only place of the page (with the Trash's) that sends hid=1 */
async function hidPost(from,to){try{if(typeof HD=='object')await HD.chain}catch(e){}const r=await trdReq('fs/move?from='+encodeURIComponent(from)+'&to='+encodeURIComponent(to)+'&hid=1',1);return r.j.ok?'':T_(trdSay(r.j.error))}
/* would rudolfd let it go: '' or its reason (GET fs/trash looks through it as a move does, and changes nothing) */
async function hidStays(path){const r=await trdReq('fs/trash?path='+encodeURIComponent(path)+'&hid=1');return r.j.ok?'':T_(trdSay(r.j.error))}
/* ---------- whose is it: the folders and files that are known, by their place in the home; what is not in the list is not guessed */
const HID_PROG=Object.fromEntries(`.mozilla=Firefox;.cache/mozilla=Firefox;.thunderbird=Thunderbird;.cache/thunderbird=Thunderbird;.config/google-chrome=Google Chrome;.cache/google-chrome=Google Chrome;.config/chromium=Chromium;.cache/chromium=Chromium;.config/Code=Visual Studio Code;.vscode=Visual Studio Code;.config/libreoffice=LibreOffice;.wine=Wine;.cache/wine=Wine;.steam=Steam;.steampath=Steam;.steampid=Steam;.local/share/Steam=Steam;.config/discord=Discord;.config/spotify=Spotify;.cache/spotify=Spotify;.config/Slack=Slack;.config/Signal=Signal;.config/GIMP=GIMP;.cache/gimp=GIMP;.config/inkscape=Inkscape;.config/vlc=VLC;.local/share/vlc=VLC;.cache/vlc=VLC;.config/obs-studio=OBS Studio;.config/audacity=Audacity;.config/blender=Blender;.config/htop=htop;.config/mpv=mpv;.gitconfig=Git;.config/git=Git;.npm=npm;.npmrc=npm;.node-gyp=npm;.cargo=Rust;.rustup=Rust;.java=Java;.gradle=Gradle;.m2=Maven;.minecraft=Minecraft;.python_history=Python;.cache/pip=Python;.bashrc=Bash;.bash_history=Bash;.bash_profile=Bash;.bash_logout=Bash;.bash_aliases=Bash;.zshrc=Zsh;.zsh_history=Zsh;.vim=Vim;.vimrc=Vim;.viminfo=Vim;.config/nvim=Neovim;.nanorc=nano;.config/pulse=PulseAudio;.config/gtk-3.0=GTK;.config/gtk-4.0=GTK;.gtkrc-2.0=GTK;.zoom=Zoom;.ollama=Ollama;.claude=Claude Code;.config/transmission=Transmission;.config/filezilla=FileZilla;.var=Flatpak`.split(';').map(x=>x.split('='))),
 HID_FLAT={'org.mozilla.firefox':'Firefox','org.mozilla.Thunderbird':'Thunderbird','com.google.Chrome':'Google Chrome','org.chromium.Chromium':'Chromium','org.libreoffice.LibreOffice':'LibreOffice','com.valvesoftware.Steam':'Steam','org.gimp.GIMP':'GIMP','org.videolan.VLC':'VLC','com.spotify.Client':'Spotify','com.discordapp.Discord':'Discord','org.audacityteam.Audacity':'Audacity','com.obsproject.Studio':'OBS Studio','org.kde.krita':'Krita','org.inkscape.Inkscape':'Inkscape','org.blender.Blender':'Blender'};
/* rel: its place in the home. A program's name, or '' */
function hidWhose(rel){const p=String(rel).split('/'),has=Object.prototype.hasOwnProperty;if(p.includes('.git')||p.at(-1)=='.gitignore'||p.at(-1)=='.gitattributes')return'Git';
 if(p[0]=='.var'&&p[1]=='app'&&p[2])return has.call(HID_FLAT,p[2])?HID_FLAT[p[2]]:p[2];
 for(let i=Math.min(3,p.length);i;i--){const k=p.slice(0,i).join('/');if(has.call(HID_PROG,k))return HID_PROG[k]}return''}
/* the question: h, then whose it is and that Undo helps (rels: null for a link, of which only itself goes). true: go on */
function hidAsk(h,rels,yes){return new Promise(res=>{const ln=rels.includes(null),W=[...new Set(rels.filter(x=>x!=null).map(hidWhose))],P=W.filter(Boolean),o=document.createElement('div');o.className='rmodal';
 o.innerHTML=ttUi`<div class='rmbox hidq' role='dialog' aria-modal='true'><h3></h3><p class='hidp'></p><p class='hidn'></p><p class='hidl'></p><p class='hidu'></p><div class='rmrow'><button class='c'></button><button class='pri y'></button></div></div>`;
 const q=s=>o.querySelector(s),box=q('.rmbox');q('h3').textContent=h;box.setAttribute('aria-label',h);q('.hidp').textContent=P.length?xlT('This belongs to {p}. It may lose its settings, or what it keeps there.',{p:P.slice(0,4).join(', ')+(P.length>4?'…':'')}):'';
 q('.hidn').textContent=W.includes('')?T_('Programs keep their own files under names that begin with a dot. Which program this belongs to is not known here; it may lose its settings.'):'';q('.hidl').textContent=ln?T_('Only the link goes to the Trash. What it leads to stays where it is.'):'';q('.hidu').textContent=T_('Undo puts it back.');
 o.querySelectorAll('p').forEach(p=>{if(!p.textContent)p.remove()});q('.c').textContent=T_('Cancel');q('.y').textContent=yes;
 const end=v=>{o.remove();res(v)};q('.c').onclick=()=>end(false);q('.y').onclick=()=>end(true);
 o.onkeydown=e=>{if(e.repeat&&e.key!='Tab'){e.preventDefault();e.stopPropagation()}else if(e.key=='Escape'){e.preventDefault();e.stopPropagation();end(false)}else if(e.key=='Tab'){e.preventDefault();(document.activeElement===q('.y')?q('.c'):q('.y')).focus()}else e.stopPropagation()};
 document.body.appendChild(o);q('.y').focus()})}
/* hidden files changed here: every list of them is asked for again (the native desktop's other windows too), and the folders of the page's tree
   that a name came into or left (dirs, on the disk) are read again as after any program's change */
const HIDB=typeof BroadcastChannel=='function'?new BroadcastChannel('rudolf-hidden'):null,hidFresh=()=>{HIDG++;try{EXPL.forEach(f=>f())}catch(e){}};
if(HIDB)HIDB.onmessage=e=>{if(e.data=='changed'&&hidCan())hidFresh()};
function hidChanged(dirs){for(const d of new Set(dirs)){const r=hidRel(d);if(r!=null&&!hidUnder(d+'/x')&&typeof fwHome=='function')fwHome(0,r)}hidFresh();try{HIDB&&HIDB.postMessage('changed')}catch(e){}}
/* ---------- a move of hidden files (xfer61.js xfRun gives it here: a paste, a drop, in File Explorer or on the desktop) */
const hidAll=(n,mix)=>mix?xlT('{n} items, some of them hidden,',{n}):xlT('{n} hidden items',{n}),hidWhat=(L,more)=>L.length+(more||0)==1?xlT('“{n}”',{n:L[0].name}):hidAll(L.length+(more||0),more);
async function hidXfer(srcs,dest,cx){const say=cx.say||(()=>{}),res={out:[],done:0,failed:[],ok:false,stopped:false};
 const to=dest.s=='C'?fwCPath(dest.p):dest.remote&&dest.remote.hid?dest.path:'';
 if(!to){cx.note=T_('Copied, not moved: hidden files are moved only within your home folder.');return xfRun(srcs,dest,'copy',cx)}
 if(srcs.some(s=>s.to)){say(T_('A link stays where it is and keeps its name. Open it to work with what it leads to.'),true);res.stopped=true;return res}
 const full=s=>xfRJoin(s.base,s.name),L=srcs.filter(s=>s.s=='R'&&s.base!=to&&hidUnder(full(s)));if(!L.length)return res;const label=dest.s=='C'?pName(dest.p):to.split('/').pop();
 if(L.some(s=>(to+'/').startsWith(full(s)+'/'))){say('A folder cannot be moved or copied into itself.',true);res.stopped=true;return res}
 if(L.length==1){const w=await hidStays(full(L[0]));if(w){say(xlT('Not done: {w}',{w}),true);res.stopped=true;return res}}
 if(!await hidAsk(xlT('Move {a} to “{b}”?',{a:hidWhat(L),b:label}),L.map(s=>hidRel(full(s))||s.name),T_('Move'))){res.stopped=true;cx.back&&cx.back();return res}
 const done=[],bad=[];for(const s of L){const a=full(s),b=xfRJoin(to,s.name),w=await hidPost(a,b);if(w)bad.push(s.name+': '+w);else{done.push({from:a,to:b});if(dest.s=='C')res.out.push([...dest.p,s.name])}}
 if(done.length){cx.undo&&cx.undo({t:'hid',items:done});if(FC.op=='cut'){FC.op=null;FC.items=[];FC.r=null;fcPut()}}
 res.done=done.length;res.ok=!bad.length;try{cx.result&&cx.result(Object.assign(res,{msg:''}))}catch(e){}hidChanged([to,...L.map(s=>s.base)]);
 say(bad.length?xlT('Not done: {w}',{w:bad.join('; ')}):xlT('{n} moved',{n:done.length})+'.',!!bad.length);return res}
/* onto a drive: rudolfd puts no hidden name on one, so the dot becomes _, as for a file of the page's (xfRName), and it is said */
const hidOut=n=>String(n).replace(/^\.+/,'_')||'_',hidOutTo=(srcs,cx)=>{for(const s of srcs)if(s.s=='R'&&(s.as||s.name)[0]=='.')s.as=hidOut(s.as||s.name);cx.note=[cx.note,T_('Names that begin with a dot begin with _ there.')].filter(Boolean).join(' ')};
/* a link copied: what it leads to, under the link's name (rudolfd copies no link). true: a folder would go into itself */
const hidLinks=(srcs,dest)=>{const d=(dest.s=='C'?fwCPath(dest.p):dest.path||'')+'/';if(srcs.some(s=>s.s=='R'&&s.to&&s.dir&&d.startsWith(s.to+'/')))return true;for(const s of srcs)if(s.s=='R'&&s.to){s.ln=s.name;if(!s.as)s.as=s.name;s.base=xfRParent(s.to);s.name=s.to.split('/').pop()}return false};
/* copied into a folder of the home that has a hidden name like it (the page's tree does not know of it): a name of its own */
async function hidFree(srcs,p){const N=s=>s.as||s.name,L=srcs.filter(s=>s.s=='R'&&(s.name[0]=='.'||s.ln)),d=L.length&&hidCan()?fwCPath(p):'';if(!d)return;let T;try{T=new Set((await rd('fs/list?path='+encodeURIComponent(d)+'&all=1')).items.map(i=>i.name))}catch(e){return}
 for(const s of L){const a=N(s);let n=a;for(let i=1;T.has(n);i++)n=a+' - Copy'+(i>1?' '+i:'');if(n!=a)s.as=n;T.add(n)}}
/* ---------- File Explorer's window */
function hidKit(W,A){const {P,say}=A,on=()=>!A.pick&&hidOn();
 const key=pn=>pn.remote||pn.special?'':fwCPath(pn.path);
 const lost=i=>i.bad=='secret'?T_(typeof DISK165_SECRET=='string'?DISK165_SECRET:''):i.bad=='link'?T_('A link to another place: it is not opened or copied.'):T_('It cannot be read.');
 /* the folder on the screen listed, one level: once, then again after a change (HIDG) */
 function need(pn){const p=on()?key(pn):'';if(!p){pn.hid=pn.hidq=null;return}const h=pn.hid;if(h&&h.path!=p)pn.hid=null;
  const g=HIDG;if(h&&h.path==p&&h.g==g||pn.hidq&&pn.hidq.p==p&&pn.hidq.g==g)return;const q=pn.hidq={p,g};
  if(typeof winePlace=='function')winePlace();   /* (the home's other path, for hidTo) */
  rd('fs/list?path='+encodeURIComponent(p)+'&all=1').then(r=>({L:(r.items||[]).filter(i=>i&&typeof i.name=='string'&&(i.name[0]=='.'||i.bad||i.to))}),e=>({L:null,err:String(e.message||e)})).then(({L,err})=>{
   if(pn.hidq!==q)return;pn.hidq=null;if(!W.el.isConnected||!on()||key(pn)!=p){pn.hid=null;return}
   const was=pn.hid&&pn.hid.path==p?pn.hid:null,put=()=>{if(!W.el.isConnected||key(pn)!=p||g!=HIDG)return;
    /* (never under a name being typed or a press of the mouse) */
    if(fwTyping()||W.__fw&&Date.now()-(W.__fw.down||0)<450)return void setTimeout(put,450);
    const same=was&&L&&!was.err&&fwSig(L)==fwSig(was.L);if(same){was.g=g;return}
    const by=new Map();if(L)for(const i of L)by.set(i.name,i);pn.hid={path:p,g,L:L||[],by,err:err||'',v:++hidKit.v};
    pn.sel=new Set([...pn.sel].filter(k=>{const n=k.slice(k.lastIndexOf('/')+1);return n[0]!='.'||by.has(n)||node(k.split('/'))!=null}));A.draw()};put()})}
 /* I has a row of its own: not one the page's tree has already (what cannot be read but has an ordinary name is there; the home's own folders are
    named otherwise in the tree) */
 const mine=(pn,i,d)=>{const n=i.name,l=i.to||i.bad=='link',m=!l&&hidRel(pn.hid.path)===''&&typeof hdParts=='function'?hdParts(n)[0]:n;return!Object.prototype.hasOwnProperty.call(d,m)};
 /* the rows of the folder with the hidden ones among them, in the same order (files25.js names) */
 const v=pn=>!pn.remote&&!pn.special&&pn.hid&&on()?pn.hid.v:0;
 function mix(pn,rows){if(!v(pn)||!pn.hid.L.length)return rows;const d=node(pn.path)||{},f=pn.filt&&!pn.deep?pn.filt.toLowerCase():'',H=[];
  for(const i of pn.hid.L){if(!mine(pn,i,d)||f&&!i.name.toLowerCase().includes(f))continue;const dv=i.dir?HID_DIR:'';H.push({p:[...pn.path,i.name],n:i.name,v:dv,hid:i,size:i.size||0,mtime:i.mtime||0})}
  const ff=xfoldFirst(),K=r=>pn.sk=='name'?r.n.toLowerCase():pn.sk=='type'?fType(r.n,r.v):pn.sk=='date'?(r.hid?r.mtime:(fileMeta(r.p)||{}).m||0):r.hid?(r.hid.dir?sizeOf(HID_DIR):r.size):sizeOf(r.v);
  const mk=r=>({r,k:K(r),d:isDir(r.v)}),cmp=(a,b)=>ff&&a.d!=b.d?(a.d?-1:1):(a.k<b.k?-1:a.k>b.k?1:0)*pn.sd||(a.r.n<b.r.n?-1:a.r.n>b.r.n?1:0);
  const a=rows.map(mk),b=H.map(mk).sort(cmp),o=[];let i=0,j=0;while(i<a.length||j<b.length)o.push(j>=b.length||i<a.length&&cmp(a[i],b[j])<=0?a[i++].r:b[j++].r);return o}
 /* above the files: why they could not be listed; inside a hidden folder, what it is */
 const note=(box,t,cls,at)=>{const b=document.createElement('div');b.className='xpart '+cls;b.setAttribute('role','note');b.style.cssText='padding:6px 8px;font-size:12px;border-bottom:1px solid #0001';b.textContent=t;at?at.after(b):box.prepend(b)};
 function bar(pn,box,at){if(pn.remote){if(pn.remote.hid)note(box,T_('Hidden folder: programs keep their own files here. You can open, copy, rename or move them, or put them in the Trash. 🔒 marks what stays hidden for security.'),'hidbar',at)}
  else if(v(pn)&&pn.hid.err)note(box,'⚠️ '+xlT('The hidden files of this folder could not be listed: {w}',{w:pn.hid.err}),'hiderr')}
 /* ---- what is selected of them */
 const dirOf_=pn=>pn.remote?pn.remote.path:pn.hid?pn.hid.path:'';
 const picked=pn=>{if(pn.remote)return pn.remote.hid?(pn.rItems||[]).filter(i=>pn.sel.has('R:'+i.name)):[];if(!v(pn)||pn.filt&&pn.deep)return[];const at=pkey(pn.path)+'/',d=node(pn.path)||{},o=[];for(const k of pn.sel)if(k.startsWith(at)){const i=pn.hid.by.get(k.slice(at.length));if(i&&mine(pn,i,d))o.push(i)}return o};
 const cur=pn=>picked(pn).filter(i=>!i.bad),place=(pn,i)=>xfRJoin(dirOf_(pn),i.name),rel=(pn,i)=>hidRel(place(pn,i))||i.name;
 const rem=(pn,path)=>{const top=path||dirOf_(pn),r=hidRel(top)||'';return{dev:'hid',hid:1,root:top,path:top,label:r.split('/').pop()||'Home',ro:true,from:pn.remote?pn.remote.from:pn.path.slice()}};
 /* the clipboard and a drag: as a drive's items, the rest of the selection (tree) beside them */
 const clip=(pn,L)=>({r:{dev:'hid',hid:1,root:dirOf_(pn),path:dirOf_(pn),label:pn.remote?pn.remote.label:pName(pn.path),ro:false},items:L.map(i=>({name:i.name,dir:!!i.dir,size:i.size||0,mtime:i.mtime||0,to:i.to?hidTo(i):undefined})),tree:pn.remote?[]:A.paths(pn)});
 function drag(pn){const L=cur(pn);if(!L.length)return;FC.drag=null;FC.dragR=clip(pn,L)}
 /* a hidden row (in the home's own folder): dimmed, locked when rudolfd says so, opened, dragged, its menu */
 function row(pn,el,r){const i=r.hid,tr=el.tagName=='TR';el.classList.add('xhid');el.dataset.hid=i.bad||'1';delete el.dataset.dir;
  if(FC.op=='cut'&&FC.r&&FC.r.r&&FC.r.r.hid&&FC.r.r.path==pn.hid.path&&FC.r.items.some(x=>x.name==i.name))el.classList.add('cut');
  el.ondragover=e=>{e.preventDefault();e.stopPropagation();try{e.dataTransfer.dropEffect='none'}catch(x){}};
  if(i.bad){el.title=lost(i);(tr?el.firstChild:el).append(i.bad=='secret'?' 🔒':' ⛔');if(tr){el.cells[1].textContent='';el.cells[3].textContent=''}el.draggable=false;el.ondragstart=null;el.ondblclick=e=>{e.stopPropagation();say(lost(i),true)};
   el.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[[lost(i),()=>{},false,{icon:'🔒'}]],{title:i.name})};return}
  if(i.to){el.title=xlT('Leads to {p}',{p:hidLead(i)});(tr?el.firstChild:el).append(' 🔗');el.setAttribute('aria-description',el.title)}else el.setAttribute('aria-description',T_('hidden'));el.ondblclick=e=>{e.stopPropagation();open(pn,i)};
  el.ondragstart=e=>{const k=el.dataset.k;if(!pn.sel.has(k)){pn.sel=new Set([k]);pn.anchor=k;A.mark(pn)}e.dataTransfer.setData('text/plain','bd95');e.dataTransfer.effectAllowed='copyMove';drag(pn)};el.ondragend=()=>{setTimeout(()=>{FC.dragR=null},100)}}
 /* opened: a folder as a place on the disk; a file as a drive's is, copied into Downloads and opened there (under a name that shows) */
 const as=i=>Object.assign({},i,{as:i.name.replace(/^\.+/,'')||i.name});
 /* a link opened: the place it leads to, as itself. A folder of the home as any folder of it, a hidden one as a hidden one, another place to look at */
 async function follow(pn,i){const to=hidTo(i),r=hidRel(to),L=r?r.split('/'):[],k=L.findIndex(x=>x[0]=='.'),home=homePath();
  if(r!=null&&k<0){const p=r?home.concat(hdParts(r)):home,d=i.dir?p:p.slice(0,-1),f=typeof hdReach=='function'&&hdNeeds(d)?await hdReach(d):d;if(!W.el.isConnected)return;
   if(f&&node(p)!=null)return i.dir?A.go(pn,p):openPath(p)}
  if(!i.dir)return bring(pn,i);
  if(r!=null&&k>=0){const from=home.concat(k?hdParts(L.slice(0,k).join('/')):[]),top=[fwHomeRoot(),...L.slice(0,k+1)].join('/');return A.openRemote(pn,Object.assign(rem({path:from},top),{path:to,label:L.at(-1)}))}
  A.openRemote(pn,{dev:'all-link',all:'link',root:to,path:to,label:i.name,ro:true})}
 const bring=(pn,i)=>A.bring(pn.remote?pn:{remote:rem(pn)},[as(i)]).then(p=>{if(p[0])openPath(p[0])});
 function open(pn,i){if(i.bad)return say(lost(i),true);if(i.to)return follow(pn,i);if(i.dir)return A.openRemote(pn,rem(pn,place(pn,i)));return bring(pn,i)}
 function enter(pn,props){const L=picked(pn);if(L.length!=1||pn.sel.size!=1)return L.length>0;if(props)prop(pn,L[0]);else open(pn,L[0]);return true}
 const prop=(pn,i)=>i.bad?say(lost(i),true):A.props(pn.remote?pn:{remote:rem(pn)},i);
 /* ---- the commands, from the keys, the toolbar and the menu alike. true: hidden files are selected, so it is done here */
 function run(op){const pn=P(),all=picked(pn);if(!all.length)return false;const L=all.filter(i=>!i.bad);if(!L.length){say(lost(all[0]),true);return true}
  if((op=='cut'||op=='rename')&&L.some(i=>i.to)){say(T_('A link stays where it is and keeps its name. Open it to work with what it leads to.'),true);return true}
  if(op=='cut'||op=='copy'){FC.op=op;FC.items=[];FC.r=clip(pn,L);fcPut();EXPL.forEach(f=>f());say(L.length+FC.r.tree.length+' item(s) '+(op=='cut'?'cut':'copied')+' — open a folder and press Paste.');return true}
  if(op=='rename'){if(L.length+(pn.remote?0:A.paths(pn).length)>1)say(T_('Hidden files are renamed one at a time.'),true);else rename(pn,L[0]);return true}
  if(op=='trash'){trash(pn,L,pn.remote?[]:A.paths(pn));return true}
  say(T_('Copy hidden files to another folder first: this is not done with them where they are.'),true);return true}
 async function rename(pn,i){const at=place(pn,i),w=await hidStays(at);if(w)return say(xlT('Not done: {w}',{w}),true);if(!W.el.isConnected||!cur(pn).includes(i))return;
  const el=A.row(pn,pn.remote?'R:'+i.name:pkey([...pn.path,i.name]));if(!el)return;const cell=el.tagName=='TR'?el.firstChild:el,inp=document.createElement('input');inp.value=i.name;inp.style.cssText='width:calc(100% - 8px);box-sizing:border-box';cell.textContent='';cell.appendChild(inp);inp.focus();inp.setSelectionRange(1,i.name.length);
  let done=0;const fin=async ok=>{if(done)return;done=1;const nv=inp.value.trim();A.draw();if(!ok||nv==i.name)return;
   if(!validName(nv))return say('Names cannot be empty or contain \\ / : * ? " < > |',true);
   /* (a file that shows from now on under another type: the rule of every other file's name) */
   if(!i.dir&&nv[0]!='.'&&ext(nv)!=ext(i.name)&&window.__sys&&secNameBlocked(nv))return say(secNameBlocked(nv),true);
   if(!pn.remote&&(nv in(node(pn.path)||{})||xlTwin(pn.path,nv)))return say(T_('Something with that name is already there.'),true);
   if(!await hidAsk(xlT('Rename “{a}” to “{b}”?',{a:i.name,b:nv}),[rel(pn,i)],T_('Rename')))return A.back();
   const d=dirOf_(pn),to=xfRJoin(d,nv),e=await hidPost(at,to);if(e){say(xlT('Not done: {w}',{w:e}),true);return A.back()}
   A.undo({t:'hid',items:[{from:at,to}]});pn.sel=new Set();hidChanged([d]);said(pn,xlT('Renamed to “{b}”.',{b:nv}))};
  /* (prevented: the same Enter would press the question's own button) */
  inp.onkeydown=e=>{e.stopPropagation();if(e.key=='Enter'){e.preventDefault();fin(1)}else if(e.key=='Escape'){e.preventDefault();fin(0)}};inp.onblur=()=>fin(1);inp.onclick=inp.ondblclick=inp.onpointerdown=e=>e.stopPropagation()}
 /* (what was said is kept over the redraw that the change brings) */
 const said=(pn,t,bad)=>{say(t,bad);if(pn.remote)W.__rHold={at:pn.remote.path,t:Date.now()+6000}};
 async function trash(pn,L,tree){const d=dirOf_(pn);if(L.length==1){const w=await hidStays(place(pn,L[0]));if(w)return said(pn,xlT('Not done: {w}',{w}),true)}
  if(!await hidAsk(xlT('Move {a} to the Trash?',{a:hidWhat(L,tree.length)}),L.map(i=>i.to?null:rel(pn,i)),T_('Move to Trash')))return A.back();
  let n=0;const bad=[];if(tree.length){if(tree.some(p=>isProt(p)||!fsCanWrite(p)))bad.push('System items cannot be deleted.');else{const b=TR.length,r=trashPut(tree);if(r<0)bad.push('The Trash is full. Empty it first.');else{A.undo({t:'trash',ents:TR.slice(b)});n+=tree.length}}}
  const r=await trdPut(d,L,1);if(r.ents.length)A.undo({t:'rtrash',ents:r.ents});n+=r.ents.length;bad.push(...r.bad.map(x=>T_(x)),...r.final.map(i=>i.name+': '+r.why));
  pn.sel=new Set();hidChanged([d]);said(pn,bad.length?xlT('Not done: {w}',{w:bad.join('; ')}):xlT('{n} moved to the Trash.',{n}),!!bad.length);if(n&&!bad.length)sfx('notify')}
 /* dropped on the sidebar's Trash */
 function dropTrash(rr){const pn=P();return trash({remote:Object.assign({},rr.r),sel:new Set()},rr.items,(rr.tree||[]).filter(p=>node(p)!=null)).then(()=>pn)}
 async function undo(op){const bad=[],dirs=[];for(const m of op.items.slice().reverse()){const w=await hidPost(m.to,m.from);if(w)bad.push(m.to.split('/').pop()+': '+w);dirs.push(xfRParent(m.to),xfRParent(m.from))}
  hidChanged(dirs);say(bad.length?'Not put back: '+bad.join('; '):T_('Undone.'),!!bad.length)}
 /* the menu of hidden files (one or several, in the home's folder or in a hidden one) */
 function ctx(x,y){const pn=P(),all=picked(pn);if(!all.length)return false;const one=all.length==1&&pn.sel.size==1?all[0]:null,n=pn.sel.size;
  cmenu(x,y,[['Open',()=>open(pn,one),!!one,{icon:'↗',key:'Enter'}],one&&one.dir&&!one.to&&!one.bad?taItem({d:place(pn,one)}):null,'-',['Cut',()=>run('cut'),true,{key:'Ctrl+X'}],['Copy',()=>run('copy'),true,{key:'Ctrl+C'}],'-',[T_('Rename'),()=>run('rename'),!!one,{key:'F2'}],[T_('Move to Trash'),()=>run('trash'),true,{key:'Del'}],'-',['Properties',()=>prop(pn,one),!!one,{key:'Alt+Enter'}]],{title:one?one.name:n+' items'});return true}
 /* ---- the switch */
 function toggle(){if(A.pick||!hidCan())return;const o=!hidOn();svj(hidK(),o);if(!o)A.tabs().forEach(t=>t.panes.forEach(pn=>{if(pn.remote&&pn.remote.hid)A.go(pn,pn.remote.from)}));EXPL.forEach(f=>f());say(T_(o?'Hidden files are shown. Ctrl+H hides them again.':'Hidden files are not shown.'))}
 const item=()=>A.pick||!hidCan()?null:[T_('Show hidden files'),toggle,true,{check:hidOn(),key:'Ctrl+H'}];
 /* up from the first hidden folder: the folder of the home it is in, with it selected */
 function up(pn){const r=pn.remote;if(!r||!r.hid||r.path!=r.root)return false;const n=r.path.split('/').pop();A.go(pn,r.from);pn.sel=new Set([pkey([...pn.path,n])]);A.draw();return true}
 const where=pn=>{const r=pn.remote,p=pShow(r.from),a=hidRel(r.root)||'',n=a.split('/').pop();return p+(p.includes('\\')?'\\':'/')+n+r.path.slice(r.root.length)};
 /* an address with a hidden folder in it, typed: opened when it is shown. true: taken */
 function addr(t){if(!on())return false;const s=t.replace(/\\/g,'/').split('/').filter(Boolean),i=s.findIndex(x=>x[0]=='.'&&x!='.'&&x!='..');if(i<0||s.includes('..'))return false;const pn=P(),b=i?resolve(s.slice(0,i).join('/'),fsTop()):pn.path;
  (async()=>{const p=typeof hdReach=='function'&&hdNeeds(b)?await hdReach(b):b,d=p&&isDir(node(p))?fwCPath(p):'';if(!d)return say('That folder does not exist.',true);const top=xfRJoin(d,s[i]),full=[top,...s.slice(i+1)].join('/');
   try{await rd('fs/list?path='+encodeURIComponent(full)+'&all=1')}catch(e){return say(hidUnder(full)&&/not a place/.test(e.message)?T_(DISK165_SECRET):'That folder does not exist.',true)}
   A.openRemote(pn,Object.assign(rem({path:p},top),{path:full,from:p.slice()}))})();return true}
 /* the search, only while they are shown: this folder, then the home, by name (rudolfd's fs/search?all=1 names only what is hidden) */
 async function search(pn,ds,add,pass){if(!on())return;const home=homePath(),seen=new Set();
  for(const p of pkey(pn.path)==pkey(home)?[home]:[pn.path,home]){const d=fwCPath(p);if(!d||ds.st!='run'||pn.ds!==ds)continue;let j;try{j=await rd('fs/search?path='+encodeURIComponent(d)+'&q='+encodeURIComponent(pn.filt)+'&all=1')}catch(e){ds.hidpart=1;continue}
   if(j.truncated)ds.hidpart=1;
   for(const it of j.items||[]){const full=d+'/'+it.p,s=(hidRel(full)||'').split('/'),i=s.findIndex(x=>x[0]=='.'),n=s.at(-1);if(i<0||seen.has(full)||!pass(null,it.dir?{}:'',it.mtime,n))continue;seen.add(full);
    const from=homePath().concat(i?hdParts(s.slice(0,i).join('/')):[]),top=[fwHomeRoot(),...s.slice(0,i+1)].join('/'),at=it.dir?full:xfRParent(full);
    const to=pp=>!it.dir&&i==s.length-1?(A.go(pp,from),pp.sel=new Set([pkey([...from,n])]),A.draw()):A.openRemote(pp,{dev:'hid',hid:1,root:top,path:at,label:at.split('/').pop(),ro:true,from});
    if(!add({p:['\u2301hid',...s],n,v:it.dir?{}:'',sub:pShow(from)+'/'+s.slice(i,-1).concat('').join('/'),drive:{dev:'hid',rel:s.join('/'),dir:it.dir,go:to},size:it.size,mtime:it.mtime}))return}}}
 /* a window used again: what an app did to its hidden files meanwhile (fs/watch does not tell of them); at most every 5 s */
 let used=Date.now();const use=()=>{if(!on()||Date.now()-used<5000)return;used=Date.now();for(const pn of A.tabs()[A.ti()].panes){if(pn.hid)pn.hid.g=0;need(pn);if(pn.remote&&pn.remote.hid&&W.__fw)fwRead(W,pn)}};W.el.addEventListener('focusin',use);W.el.addEventListener('pointerdown',use);
 const K={need,mix,v,bar,row,drag,picked,run,enter,ctx,item,toggle,up,where,addr,search,undo,dropTrash,as,stale:()=>{P().hid&&(P().hid.g=0)},
  /* (fs/watch: the folder at P, on the disk, changed) */
  told:p=>{for(const t of A.tabs())for(const pn of t.panes)if(pn.hid&&pn.hid.path==p){pn.hid.g=0;pn.hidq=null;if(A.tabs()[A.ti()]===t)need(pn)}}};
 HIDW.add([W,K]);return K}
hidKit.v=0;const HID_DIR=Object.freeze({});
/* fswatch64.js: a folder of the home changed */
function hidTold(p){for(const x of HIDW)if(x[0].el.isConnected)x[1].told(p);else HIDW.delete(x)}
/* another window of the native desktop turned them on or off */
addEventListener('storage',e=>{if(USER&&e.key==hidK())try{EXPL.forEach(f=>f())}catch(x){}});
