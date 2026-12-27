/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 7): a name that is there already: replace, skip or keep both, within the account's own files
   (File Explorer's Paste and drags, the desktop's). Every copy and move kept both without a word ("A - Copy.txt"), so a folder could not be
   brought up to date. Now what is there already is asked about, once, before anything is copied or moved:
   - two files: Replace, Skip, Keep both, side by side with their size and date, the newer one marked, and said when they are the same byte for
     byte; two folders: Merge (then the files that are in both, as files), Skip, Keep both; "Do this for all N". Esc or the window closed: nothing
     is done. A copy into its own folder asks nothing, as before. A file never replaces a folder, nor a folder a file; nor is anything replaced
     that this account may not change, or that is in another account's folder (its Trash is not this one's).
   - PEOPLE'S FILES. The order of steps is the plan's (item 7 g), so that the old file is safe wherever it stops:
     a home on the disk (rpDisk): the new file is copied to .Trash/new-STAMP/n and its SHA-256 compared with the source's (a move: the file is
     whole where it is); the page looks once more that both are what the question showed; the old one is written into the Trash's record and that
     is waited for; it is renamed into .Trash/STAMP/NAME; the new one is renamed to the name, and if it cannot be, the old one is renamed back.
     None of these requests carries replace=1: rudolfd refuses each where the name is taken. They run in the save's own order (HD.chain), so no
     save and no re-read of the page's sees a half-way state.
     a home the browser keeps (rpMem): the Trash's record first, waited for, then the name.
   - Undo (rpUndo) puts the new file into the Trash (a copy) or back where it came from (a move), then the old one out of the Trash to its place.
   rpXfer(items, dest, mode, cx) gives null when no name is there already: the caller (files25.js xfer, deskxfer61.js dkXferC) goes on exactly
   as before. Names of files are other people's words: every one goes into the page as text.
   Also here, for the Native desktop, where each window is a page of its own: the Trash's record is put together with what the other windows
   wrote into it (trSave), or a file put in the Trash in one window was lost from its list when another window saved its older copy. */
const RP_ROWS=`A name is there already|Ya existe ese nombre|O nome já existe|Ce nom existe déjà|Name bereits vorhanden|Такое имя уже есть|名称已存在|同じ名前があります|같은 이름이 있습니다
“{n}” is already in {f}|«{n}» ya está en {f}|“{n}” já está em {f}|« {n} » est déjà dans {f}|„{n}“ ist bereits in {f}|«{n}» уже есть в {f}|“{n}”已在 {f} 中|「{n}」は {f} に既にあります|“{n}”이(가) 이미 {f}에 있습니다
The one you are copying|El que está copiando|O que você está copiando|Celui que vous copiez|Was Sie kopieren|Копируемый|您正在复制的|コピーするもの|복사하는 항목
The one you are moving|El que está moviendo|O que você está movendo|Celui que vous déplacez|Was Sie verschieben|Перемещаемый|您正在移动的|移動するもの|이동하는 항목
The one that is there|El que ya está allí|O que já está lá|Celui qui s’y trouve|Was dort schon ist|Уже имеющийся|已在那里的|既にあるもの|이미 있는 항목
Newer|Más reciente|Mais recente|Plus récent|Neuer|Новее|较新|新しい|더 최신
Replace|Reemplazar|Substituir|Remplacer|Ersetzen|Заменить|替换|置き換える|바꾸기
Skip|Omitir|Pular|Passer|Überspringen|Пропустить|跳过|スキップ|건너뛰기
Keep both|Conservar ambos|Manter ambos|Garder les deux|Beide behalten|Оставить оба|两者都保留|両方残す|둘 다 유지
Merge|Combinar|Mesclar|Fusionner|Zusammenführen|Объединить|合并|統合する|병합
Do this for all {n}|Hacer esto con los {n}|Fazer isto com todos os {n}|Faire de même pour les {n}|Für alle {n} so|Так же для всех: {n}|对全部 {n} 个执行此操作|{n} 個すべてに適用|{n}개 모두에 적용
These two files are the same.|Los dos archivos son iguales.|Os dois arquivos são iguais.|Ces deux fichiers sont identiques.|Beide Dateien sind gleich.|Эти два файла одинаковы.|这两个文件完全相同。|2 つのファイルは同じ内容です。|두 파일의 내용이 같습니다.
The old file goes to the Trash. Undo brings it back.|El archivo antiguo va a la Papelera. Deshacer lo recupera.|O arquivo antigo vai para a Lixeira. Desfazer o traz de volta.|L’ancien fichier va à la Corbeille. Annuler le ramène.|Die alte Datei kommt in den Papierkorb. Rückgängig holt sie zurück.|Старый файл попадёт в Корзину. «Отменить» вернёт его.|旧文件会移到回收站。撤销可将其恢复。|古いファイルはゴミ箱に入ります。元に戻すで復元できます。|이전 파일은 휴지통으로 이동합니다. 실행 취소로 되돌릴 수 있습니다.
Merge puts the two folders together. You are asked about files that are in both.|Combinar une las dos carpetas. Se le preguntará por los archivos que estén en ambas.|Mesclar junta as duas pastas. Você decide sobre os arquivos que estão nas duas.|Fusionner réunit les deux dossiers. Vous choisirez pour les fichiers présents dans les deux.|Zusammenführen vereint beide Ordner. Für Dateien, die in beiden sind, werden Sie gefragt.|«Объединить» сложит обе папки. О файлах, которые есть в обеих, будет вопрос.|合并会将两个文件夹合在一起。两边都有的文件会再询问您。|統合すると 2 つのフォルダーが 1 つになります。両方にあるファイルは確認します。|병합하면 두 폴더가 하나로 합쳐집니다. 양쪽에 있는 파일은 다시 묻습니다.
A file cannot replace a folder, nor a folder a file.|Un archivo no puede reemplazar una carpeta, ni al revés.|Um arquivo não pode substituir uma pasta, nem o contrário.|Un fichier ne peut pas remplacer un dossier, ni l’inverse.|Eine Datei kann keinen Ordner ersetzen und umgekehrt.|Файл не может заменить папку, а папка — файл.|文件不能替换文件夹，文件夹也不能替换文件。|ファイルとフォルダーは互いに置き換えられません。|파일과 폴더는 서로 바꿀 수 없습니다.
One of these folders is inside the other.|Una de las carpetas está dentro de la otra.|Uma das pastas está dentro da outra.|L’un des dossiers est dans l’autre.|Einer der Ordner liegt im anderen.|Одна из папок находится в другой.|其中一个文件夹在另一个里面。|一方のフォルダーがもう一方の中にあります。|한 폴더가 다른 폴더 안에 있습니다.
This folder is too large to be merged here.|Esta carpeta es demasiado grande para combinarla aquí.|Esta pasta é grande demais para ser mesclada aqui.|Ce dossier est trop grand pour être fusionné ici.|Dieser Ordner ist zu groß, um ihn hier zusammenzuführen.|Эта папка слишком велика, чтобы объединить её здесь.|此文件夹太大，无法在此合并。|このフォルダーは大きすぎて、ここでは統合できません。|이 폴더는 너무 커서 여기서 병합할 수 없습니다.
What is there cannot be replaced from this account.|Desde esta cuenta no se puede reemplazar.|Não pode ser substituído a partir desta conta.|Ce compte ne peut pas le remplacer.|Von diesem Konto aus nicht ersetzbar.|Из этой учётной записи заменить нельзя.|此账户不能替换它。|このアカウントからは置き換えられません。|이 계정에서는 바꿀 수 없습니다.
Reading the folders…|Leyendo las carpetas…|Lendo as pastas…|Lecture des dossiers…|Ordner werden gelesen…|Чтение папок…|正在读取文件夹…|フォルダーを読み込み中…|폴더를 읽는 중…
{n} copied|{n} copiados|{n} copiados|{n} copiés|{n} kopiert|Скопировано: {n}|已复制 {n} 个|{n} 個をコピー|{n}개 복사됨
{n} moved|{n} movidos|{n} movidos|{n} déplacés|{n} verschoben|Перемещено: {n}|已移动 {n} 个|{n} 個を移動|{n}개 이동됨
{n} replaced, the old ones are in the Trash|{n} reemplazados; los antiguos están en la Papelera|{n} substituídos; os antigos estão na Lixeira|{n} remplacés, les anciens sont dans la Corbeille|{n} ersetzt, die alten sind im Papierkorb|Заменено: {n}, старые в Корзине|已替换 {n} 个，旧文件在回收站中|{n} 個を置き換え、古いものはゴミ箱にあります|{n}개 바뀜, 이전 항목은 휴지통에 있음
{n} skipped|{n} omitidos|{n} pulados|{n} ignorés|{n} übersprungen|Пропущено: {n}|已跳过 {n} 个|{n} 個をスキップ|{n}개 건너뜀
Nothing was copied or moved.|No se copió ni movió nada.|Nada foi copiado nem movido.|Rien n’a été copié ni déplacé.|Es wurde nichts kopiert oder verschoben.|Ничего не скопировано и не перемещено.|没有复制或移动任何内容。|何もコピーも移動もされませんでした。|복사하거나 이동한 항목이 없습니다.
Stopped. What was not reached is as it was.|Detenido. Lo que faltaba sigue como estaba.|Parado. O que faltava está como estava.|Arrêté. Le reste est inchangé.|Angehalten. Der Rest ist unverändert.|Остановлено. Остальное не изменилось.|已停止。其余内容保持原样。|停止しました。残りは元のままです。|중지했습니다. 나머지는 그대로입니다.
Not replaced, the old file is as it was: {w}|No reemplazado, el archivo antiguo sigue igual: {w}|Não substituído, o arquivo antigo está como estava: {w}|Non remplacé, l’ancien fichier est inchangé : {w}|Nicht ersetzt, die alte Datei ist unverändert: {w}|Не заменено, старый файл не изменился: {w}|未替换，旧文件保持原样：{w}|置き換えていません。古いファイルは元のままです: {w}|바꾸지 않음, 이전 파일은 그대로입니다: {w}
Not done: {w}|No hecho: {w}|Não feito: {w}|Non effectué : {w}|Nicht erledigt: {w}|Не сделано: {w}|未完成：{w}|未完了: {w}|완료되지 않음: {w}
The old file goes to the Trash.|El archivo antiguo va a la Papelera.|O arquivo antigo vai para a Lixeira.|L’ancien fichier va à la Corbeille.|Die alte Datei kommt in den Papierkorb.|Старый файл попадёт в Корзину.|旧文件会移到回收站。|古いファイルはゴミ箱に入ります。|이전 파일은 휴지통으로 이동합니다.
Undone.|Deshecho.|Desfeito.|Annulé.|Rückgängig gemacht.|Отменено.|已撤销。|元に戻しました。|실행을 취소했습니다.
one of the two changed meanwhile|uno de los dos cambió entretanto|um dos dois mudou entretanto|l’un des deux a changé entre-temps|eine der beiden hat sich inzwischen geändert|один из двух за это время изменился|其中一个在此期间已更改|その間にどちらかが変更されました|그사이 둘 중 하나가 변경됨
it is not saved on the disk yet|aún no está guardado en el disco|ainda não está gravado no disco|il n’est pas encore enregistré sur le disque|sie ist noch nicht auf der Platte gespeichert|он ещё не сохранён на диске|尚未保存到磁盘|まだディスクに保存されていません|아직 디스크에 저장되지 않음
it arrived changed|llegó alterado|chegou alterado|il est arrivé modifié|sie kam verändert an|он пришёл изменённым|到达时内容已改变|届いた内容が変わっています|도착한 내용이 다름
the disk is full|el disco está lleno|o disco está cheio|le disque est plein|die Platte ist voll|диск заполнен|磁盘已满|ディスクがいっぱいです|디스크가 가득 참
the Trash could not be written|no se pudo escribir en la Papelera|não foi possível gravar na Lixeira|la Corbeille n’a pas pu être écrite|der Papierkorb war nicht beschreibbar|не удалось записать в Корзину|无法写入回收站|ゴミ箱に書き込めませんでした|휴지통에 쓸 수 없음
the system did not answer|el sistema no respondió|o sistema não respondeu|le système n’a pas répondu|das System hat nicht geantwortet|система не ответила|系统没有响应|システムが応答しませんでした|시스템이 응답하지 않음
it could not be read from the disk|no se pudo leer del disco|não foi possível ler do disco|il n’a pas pu être lu sur le disque|sie konnte nicht von der Platte gelesen werden|его не удалось прочитать с диска|无法从磁盘读取|ディスクから読み込めませんでした|디스크에서 읽을 수 없음
its folder is not there any more|su carpeta ya no está|a pasta dele não existe mais|son dossier n’existe plus|der Ordner ist nicht mehr da|его папки больше нет|其文件夹已不存在|フォルダーがもうありません|폴더가 더 이상 없음
its old place is taken|su lugar anterior está ocupado|o lugar anterior está ocupado|son ancienne place est prise|der alte Platz ist belegt|прежнее место занято|原位置已被占用|元の場所は使われています|원래 위치가 사용 중임
it is not in the Trash any more|ya no está en la Papelera|não está mais na Lixeira|il n’est plus dans la Corbeille|sie ist nicht mehr im Papierkorb|его больше нет в Корзине|已不在回收站中|もうゴミ箱にありません|더 이상 휴지통에 없음
the old file is in the Trash|el archivo antiguo está en la Papelera|o arquivo antigo está na Lixeira|l’ancien fichier est dans la Corbeille|die alte Datei ist im Papierkorb|старый файл в Корзине|旧文件在回收站中|古いファイルはゴミ箱にあります|이전 파일은 휴지통에 있음
the old file is where it was, or in the Trash|el archivo antiguo está donde estaba o en la Papelera|o arquivo antigo está onde estava ou na Lixeira|l’ancien fichier est à sa place ou dans la Corbeille|die alte Datei ist am alten Platz oder im Papierkorb|старый файл на своём месте или в Корзине|旧文件在原处或在回收站中|古いファイルは元の場所かゴミ箱にあります|이전 파일은 원래 자리나 휴지통에 있음
{n} of the new files changed since they were copied. Put the old ones back anyway? The new ones go to the Trash.|{n} de los archivos nuevos cambiaron desde que se copiaron. ¿Recuperar los antiguos de todos modos? Los nuevos irán a la Papelera.|{n} dos arquivos novos mudaram desde a cópia. Trazer os antigos de volta mesmo assim? Os novos vão para a Lixeira.|{n} des nouveaux fichiers ont changé depuis la copie. Remettre quand même les anciens ? Les nouveaux iront à la Corbeille.|{n} der neuen Dateien wurden seit dem Kopieren geändert. Die alten trotzdem zurückholen? Die neuen kommen in den Papierkorb.|Новых файлов изменено после копирования: {n}. Всё равно вернуть старые? Новые попадут в Корзину.|有 {n} 个新文件在复制后被更改。仍要恢复旧文件吗？新文件会移到回收站。|新しいファイルのうち {n} 個がコピー後に変更されています。それでも古いものに戻しますか？新しいものはゴミ箱に入ります。|새 파일 {n}개가 복사 후 변경되었습니다. 그래도 이전 파일로 되돌릴까요? 새 파일은 휴지통으로 이동합니다.
Put the old ones back|Recuperar los antiguos|Trazer os antigos|Remettre les anciens|Alte zurückholen|Вернуть старые|恢复旧文件|古いものに戻す|이전 파일로 되돌리기
Nothing was undone.|No se deshizo nada.|Nada foi desfeito.|Rien n’a été annulé.|Nichts wurde rückgängig gemacht.|Ничего не отменено.|未撤销任何内容。|何も元に戻していません。|실행 취소한 항목이 없습니다.
Hidden files were not moved. They are still in the old folder: {w}|Los archivos ocultos no se movieron. Siguen en la carpeta antigua: {w}|Os arquivos ocultos não foram movidos. Continuam na pasta antiga: {w}|Les fichiers cachés n’ont pas été déplacés. Ils sont toujours dans l’ancien dossier : {w}|Versteckte Dateien wurden nicht verschoben. Sie sind noch im alten Ordner: {w}|Скрытые файлы не перемещены. Они остались в старой папке: {w}|隐藏文件未移动，仍在旧文件夹中：{w}|隠しファイルは移動していません。元のフォルダーに残っています: {w}|숨김 파일은 이동하지 않았습니다. 이전 폴더에 그대로 있습니다: {w}
Undone. The old files are back.|Deshecho. Los archivos antiguos han vuelto.|Desfeito. Os arquivos antigos voltaram.|Annulé. Les anciens fichiers sont de retour.|Rückgängig gemacht. Die alten Dateien sind wieder da.|Отменено. Старые файлы возвращены.|已撤销。旧文件已恢复。|元に戻しました。古いファイルが戻りました。|실행을 취소했습니다. 이전 파일이 돌아왔습니다.
Not undone, the old one is not in the Trash any more: {w}|No deshecho, el antiguo ya no está en la Papelera: {w}|Não desfeito, o antigo não está mais na Lixeira: {w}|Non annulé, l’ancien n’est plus dans la Corbeille : {w}|Nicht rückgängig gemacht, die alte ist nicht mehr im Papierkorb: {w}|Не отменено, старого уже нет в Корзине: {w}|未撤销，旧文件已不在回收站中：{w}|元に戻せません。古いものはもうゴミ箱にありません: {w}|취소하지 못함, 이전 항목이 더 이상 휴지통에 없습니다: {w}
There is no Trash here: the old file is gone for good.|Aquí no hay Papelera: el archivo antiguo se pierde para siempre.|Não há Lixeira aqui: o arquivo antigo é perdido para sempre.|Il n’y a pas de Corbeille ici : l’ancien fichier est perdu définitivement.|Hier gibt es keinen Papierkorb: Die alte Datei ist endgültig weg.|Здесь нет Корзины: старый файл пропадёт навсегда.|此处没有回收站：旧文件将永久消失。|ここにゴミ箱はありません。古いファイルは完全に消えます。|여기에는 휴지통이 없습니다. 이전 파일은 영구히 사라집니다.
{n} replaced, the old ones are gone for good|{n} reemplazados; los antiguos se perdieron para siempre|{n} substituídos; os antigos foram perdidos para sempre|{n} remplacés, les anciens sont perdus définitivement|{n} ersetzt, die alten sind endgültig weg|Заменено: {n}, старые удалены навсегда|已替换 {n} 个，旧文件已永久消失|{n} 個を置き換え、古いものは完全に消えました|{n}개 바뀜, 이전 항목은 영구히 사라짐
it is the same file|es el mismo archivo|é o mesmo arquivo|c’est le même fichier|es ist dieselbe Datei|это тот же самый файл|这是同一个文件|同じファイルです|같은 파일임
it could not be checked|no se pudo comprobar|não foi possível conferir|il n’a pas pu être vérifié|sie konnte nicht geprüft werden|его не удалось проверить|无法校验|確認できませんでした|확인할 수 없음
it did not arrive whole|no llegó completo|não chegou inteiro|il n’est pas arrivé entier|sie kam nicht vollständig an|он пришёл не целиком|未完整到达|完全には届きませんでした|온전히 도착하지 않음
it is larger than {n} MB|ocupa más de {n} MB|tem mais de {n} MB|il dépasse {n} Mo|sie ist größer als {n} MB|он больше {n} МБ|它大于 {n} MB|{n} MB を超えています|{n}MB보다 큼
The old file is still there: {w}|El archivo antiguo sigue ahí: {w}|O arquivo antigo ainda está lá: {w}|L’ancien fichier est toujours là : {w}|Die alte Datei ist noch da: {w}|Старый файл всё ещё там: {w}|旧文件仍在那里：{w}|古いファイルはまだそこにあります: {w}|이전 파일이 아직 그곳에 있습니다: {w}
the old file is named {w} now|el antiguo se llama ahora {w}|o antigo agora se chama {w}|l’ancien s’appelle maintenant {w}|die alte heißt jetzt {w}|старый файл теперь называется {w}|旧文件现名为 {w}|古いファイルの名前は今 {w} です|이전 파일의 이름은 이제 {w}
Nothing was moved. The originals are where they were.|No se movió nada. Los originales están donde estaban.|Nada foi movido. Os originais estão onde estavam.|Rien n’a été déplacé. Les originaux sont où ils étaient.|Es wurde nichts verschoben. Die Originale sind, wo sie waren.|Ничего не перемещено. Оригиналы на своих местах.|未移动任何内容。原文件仍在原处。|何も移動していません。元のファイルは元の場所にあります。|아무것도 이동하지 않았습니다. 원본은 원래 자리에 있습니다.
the original could not be removed|no se pudo quitar el original|não foi possível remover o original|l’original n’a pas pu être retiré|das Original ließ sich nicht entfernen|оригинал не удалось убрать|无法移除原文件|元のファイルを取り除けませんでした|원본을 없앨 수 없음
it has more than 20,000 files and folders. Copy the folders in it one after the other.|tiene más de 20.000 archivos y carpetas. Copie sus carpetas una tras otra.|tem mais de 20.000 arquivos e pastas. Copie as pastas dela uma após a outra.|il contient plus de 20 000 fichiers et dossiers. Copiez ses dossiers l’un après l’autre.|er enthält mehr als 20.000 Dateien und Ordner. Kopieren Sie die Ordner darin nacheinander.|в ней больше 20 000 файлов и папок. Скопируйте вложенные папки по очереди.|其中有超过 20,000 个文件和文件夹。请逐个复制里面的文件夹。|20,000 を超えるファイルとフォルダーがあります。中のフォルダーを順にコピーしてください。|파일과 폴더가 20,000개를 넘습니다. 안의 폴더를 하나씩 복사하세요.`;
RP_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
/* ---------- the Trash's record, kept with the other windows' (Native) ---------- */
/* An entry is known by when, what and from where. base: the entries this page last read or wrote; own: those it put there itself (their value
   changes when the save moves the file: home56.js hdTrashRepoint). A save takes the stored record, takes out what this page took out, adds
   what it added, and keeps what the others did meanwhile. RPT.q: true once the last save is stored. */
const RPT={base:null,own:new Set(),q:Promise.resolve(true)};
const trKey=e=>e?[e.t,e.n,(e.from||[]).join('/')].join('\u0000'):'';
function trBase(){RPT.base=new Set((TR||[]).map(trKey));RPT.own=new Set()}
function trMerge(st){const cur=new Map(TR.map(e=>[trKey(e),e])),out=[],in_=new Set();for(const k of cur.keys())if(!RPT.base.has(k))RPT.own.add(k);
 for(const e of st){const k=trKey(e),m=cur.get(k);if(!m){if(!RPT.base.has(k)){out.push(e);in_.add(k)}continue}   /* (this page took it out; or another window put it in) */
  if(!RPT.own.has(k)){m.v=e.v;if(e.dk)m.dk=e.dk}out.push(m);in_.add(k)}
 for(const[k,e]of cur)if(!in_.has(k)&&!RPT.base.has(k))out.push(e);
 TR.splice(0,TR.length,...out);RPT.base=new Set(TR.map(trKey))}
{const _ts=trSave;trSave=function(){
 if(!(USER&&USER.r!='guest'&&IDB&&IDB.db)){RPT.q=Promise.resolve(true);return _ts.apply(this,arguments)}
 const id=uid(),k='trash:'+id;
 if(typeof ONEAPP!='undefined'&&ONEAPP&&RPT.base)RPT.q=RPT.q.catch(()=>{}).then(()=>oaLock('rudolf-trash:'+id,async()=>{const st=await kvGet(k);if(!USER||uid()!==id)return false;if(Array.isArray(st))trMerge(st);
   const r=await kvPutNow(k,TR);try{trBadge();TRW.forEach(f=>f())}catch(e){}return r}));
 else RPT.q=kvPutNow(k,TR);
 if(typeof hdOn=='function'&&hdOn()){const q=RPT.q;HD.chain=HD.chain.then(()=>q).catch(()=>{})}   /* (a window closing waits for the save's order: oneapp59.js) */
 trBadge();TRW.forEach(f=>f());return true}}
/* ---------- what is there already ---------- */
/* (the home's own folders are named otherwise in the page: a folder "Documents" put into the home is DOCUMENTS there, and both were one on the disk) */
const rpKey=(dir,n)=>xlTwin(dir,n)?HD_TOPR[n]:n,rpFree=(dir,o,n)=>rpKey(dir,n)===n?uniq(o,n):uniq(Object.assign({[n]:1},o),n);
const rpOwn=(o,k)=>isDir(o)&&Object.prototype.hasOwnProperty.call(o,k);
const rpC=p=>pCanon(p);
const rpEq=(a,b)=>pkey(rpC(a))==pkey(rpC(b));
const rpIn=(a,b)=>under(rpC(a),rpC(b));   /* (b is a, or below it) */
/* how a pair is replaced: 'disk', 'mem', or null (never: the question offers the rest) */
function rpWay(s,d){if(isProt(d)||!fsCanWrite(rpC(d))||rpC(d).length<3&&!CHOME&&PROT.includes(pkey(d)))return null;
 if(typeof hdOn!='function'||!hdOn())return'mem';return hdHomeParts(rpC(s))&&hdHomeParts(rpC(d))?'disk':null}
/* a file as the question showed it: its value, and its version on the disk (opened meanwhile, a small file is a value where it was a reference) */
const rpVer=p=>{const h=typeof hdOn=='function'&&hdOn()?hdHomeParts(rpC(p)):null,s=h&&HD.snap.get(hdRel(h));return s&&!s.d&&s.v===node(p)?s.ver||null:null};
const rpLook=p=>({v:node(p),ver:rpVer(p)});
const rpStill=(p,w)=>{const v=node(p);return typeof v=='string'&&(v===w.v||!!w.ver&&rpVer(p)===w.ver)};
/* everything of the page's own written (the comparison made now, the writes waited for) */
/* nothing is left in a folder of the home on the disk, hidden files and links counted (not known: taken as something) */
async function rpBare(p){const h=typeof hdOn=='function'&&hdOn()?hdHomeParts(rpC(p)):null;if(!h)return true;
 try{const j=await rd('fs/list?all=1&path='+encodeURIComponent(HD_ROOT+HD.acct+'/'+hdRel(h)));if(Array.isArray(j.items))return!j.items.length&&!j.more}catch(e){}
 try{const j=await rd('home/list?acct='+encodeURIComponent(HD.acct)+'&path='+encodeURIComponent(hdRel(h)));return Array.isArray(j.items)&&!j.items.length&&!j.more}catch(e){return false}}
async function rpSettle(){if(typeof hdOn!='function'||!hdOn())return;for(let i=0;i<3;i++){if(fsDirty){clearTimeout(fsTimer);fsFlush()}const c=HD.chain;await c;if(!fsDirty&&HD.chain===c)return}}
async function rpRead(p){return typeof hdNeeds!='function'||!hdNeeds(rpC(p))||await hdOpen(rpC(p))}
const rpPart=p=>typeof HD=='object'&&HD.part&&HD.part.has(node(p));
/* a pair for the question */
function rpPair(s,d){const a=node(s),b=node(d),k=isDir(a)&&isDir(b)?'dir':!isDir(a)&&!isDir(b)?'file':'mix',x={s,d,k,way:rpWay(s,d),no:''};
 if(k=='mix')x.no='A file cannot replace a folder, nor a folder a file.';else if(!x.way)x.no='What is there cannot be replaced from this account.';
 else if(k=='dir'&&(rpIn(s,d)||rpIn(d,s)))x.no='One of these folders is inside the other.';else if(k=='dir'&&(rpPart(s)||rpPart(d)))x.no='This folder is too large to be merged here.';
 x.g=k+(x.no?'!':'');if(k=='file'){x.sw=rpLook(s);x.dw=rpLook(d)}return x}
/* two folders to be merged, looked through: plain (what only the new one has), files (in both), dirs (merged, to be taken away after a move) */
async function rpWalk(s,d,o){if(!await rpRead(s)||!await rpRead(d))throw new Error(pName(s)+': '+T_('it could not be read from the disk'));
 if(rpPart(s)||rpPart(d))throw new Error(pName(s)+': '+T_('This folder is too large to be merged here.'));
 o.dirs.push({s,d});const a=node(s),b=node(d);
 for(const k of Object.keys(a)){const s2=[...s,k],d2=[...d,k];if(!rpOwn(b,k)){o.plain.push({s:s2,d});continue}
  const x=rpPair(s2,d2);if(x.k=='dir'&&!x.no)await rpWalk(s2,d2,o);else o.ask.push(x)}}
/* ---------- the question ---------- */
/* asks about each of L in turn in one window; each gets .a: 'rep' (Merge for folders), 'skip' or 'both'. false: Cancel, Esc, the window closed */
let RPQN=0;
/* what the question shows of one side: of a path of the page; a drive's comes with the pair (x.si, x.di: xsdrv165.js) */
const rpInfo=p=>{const v=node(p),d=isDir(v);return{n:pName(p),key:p.at(-1),t:pShow(p),v,dir:d,m:(fileMeta(p)||{}).m||0,size:d?0:Math.max(0,sizeOf(v)),cnt:d&&!(typeof hdUnread=='function'&&hdUnread(v))?Object.keys(v).length:null}};
/* (a long name keeps its start and its end in the heading, or the words after it were cut off; whole in the hover text) */
const rpShort=n=>{const a=[...String(n)];return a.length>64?a.slice(0,42).join('')+'…'+a.slice(-18).join(''):String(n)};
function rpAsk(L,o){return new Promise(res=>{
 let i=0,over=false;const id='rpq'+(++RPQN);const W=win(T_('A name is there already'),'🗂️',Math.min(560,innerWidth-16),o.h||330);W.body.classList.add('rpq');W.el.setAttribute('role','dialog');W.el.setAttribute('aria-labelledby',id+'h');W.el.setAttribute('aria-describedby',id+'m');
 try{const one=typeof ONEAPP!='undefined'&&ONEAPP,f=o.W&&o.W.el.isConnected&&!one?o.W.el:null,D=one?null:W.el.parentNode,zf=parseFloat(document.documentElement.style.zoom)||1,dw=D?D.clientWidth:innerWidth/zf,dh=D?D.clientHeight:innerHeight/zf,   /* (Native: this window's page, not the screen #desk is as large as) */
  w=Math.min(W.el.offsetWidth,dw),h=Math.min(W.el.offsetHeight,dh);if(one){W.el.style.width=Math.min(560,dw-8)+'px';W.el.style.height=Math.min(o.h||330,dh-8)+'px'}
  const x=f?f.offsetLeft+(f.offsetWidth-w)/2:(dw-w)/2,y=f?f.offsetTop+(f.offsetHeight-h)/2:(dh-h)/2;W.el.style.left=Math.max(0,Math.min(dw-w-4,Math.round(x)))+'px';W.el.style.top=Math.max(0,Math.min(dh-h-4,Math.round(y)))+'px'}catch(e){}
 W.body.innerHTML=ttUi`<h3 id='${id}h' class='rpqh oown'></h3><div class='rpqs'><section class='rpqc'></section><section class='rpqc'></section></div><p class='rpqm' id='${id}m' role='status' aria-live='polite'></p><label class='ck rpqa'><input type='checkbox'> <span></span></label><div class='rmrow rpqb'><button class='rpr'></button><button class='rps'></button><button class='rpk'></button><button class='rpx'></button></div>`;
 const q=s=>W.body.querySelector(s),R=q('.rpr'),B={rep:R,skip:q('.rps'),both:q('.rpk')},all=q('.rpqa input');
 const end=v=>{if(over)return;over=true;res(v);if(W.el.isConnected)W.close()};W.onclose=()=>end(false);
 const card=(el,cap,I,newer)=>{const v=I.v,n=I.n,m=I.m;el.replaceChildren();const add=(t,c,s)=>{const e=document.createElement(t);if(c)e.className=c;if(s!=null)e.textContent=s;el.appendChild(e);return e};
  add('b','rpqt',cap);
  if(typeof v=='string'&&/^data:image\/(png|jpe?g|gif|webp|bmp)/i.test(v)){const im=add('img','rpqi');im.alt='';im.src=v}else add('span','rpqi',I.dir?'📁':fIcon(I.key,v==null?'':v)).setAttribute('aria-hidden','true');
  const nm=add('div','rpqn oown',n);nm.title=I.t;
  if(I.dir){if(I.cnt!=null)add('div','rpqd',I.cnt==1?T_('1 item'):xlT('{n} items',{n:I.cnt}))}else add('div','rpqd',fmtB(I.size));
  const dt=add('div','rpqd',m?new Date(m).toLocaleString(LOC()):'');if(newer){const t=add('span','rpqw',T_('Newer'));dt.append(' ');dt.appendChild(t)}};
 function draw(){const x=L[i],n=L.slice(i).filter(y=>y.g==x.g).length,cs=q('.rpqs').children,si=x.si||rpInfo(x.s),di=x.di||rpInfo(x.d),tol=x.si?2000:0/* (FAT keeps a time to two seconds) */,ms=si.m,md=di.m,nd=md>ms+tol,file=x.k=='file';
  q('.rpqh').textContent=xlT('“{n}” is already in {f}',{n:rpShort(di.n),f:rpShort(x.inn||pName(x.d.slice(0,-1),'C:'))});q('.rpqh').title=di.t;
  card(cs[0],T_(o.move?'The one you are moving':'The one you are copying'),si,file&&ms&&md&&ms>md+tol);card(cs[1],T_('The one that is there'),di,file&&ms&&md&&nd);
  R.hidden=!!x.no;R.textContent=T_(x.k=='dir'?'Merge':'Replace');B.skip.textContent=T_('Skip');B.both.textContent=T_('Keep both');q('.rpx').textContent=T_('Cancel');
  const say=(...t)=>{q('.rpqm').textContent=t.filter(Boolean).map(s=>T_(s)).join(' ')},base=x.no||(x.k=='dir'?'Merge puts the two folders together. You are asked about files that are in both.':x.way=='final'?'There is no Trash here: the old file is gone for good.':o.undo?'The old file goes to the Trash. Undo brings it back.':'The old file goes to the Trash.');say(base);
  all.checked=false;q('.rpqa').hidden=n<2;q('.rpqa span').textContent=xlT('Do this for all {n}',{n});
  /* Enter: Replace or Merge; Keep both when what is there is the newer one, when it would be gone for good, or nothing can be replaced; Skip when
     the two are the same */
  const def=x.no||file&&(nd||x.way=='final')?B.both:R;const pri=b=>{Object.values(B).forEach(y=>y.classList.toggle('pri',y===b));b.focus()};pri(def);
  if(file)rpAlike(x).then(s=>{if(s&&!over&&L[i]===x){const f=document.activeElement===def;say('These two files are the same.',base);if(f)pri(B.skip)}}).catch(()=>{})}
 const pick=a=>{const x=L[i];x.a=a;if(all.checked)L.slice(i).forEach(y=>{if(y.g==x.g)y.a=a});while(i<L.length&&L[i].a)i++;if(i>=L.length)return end(true);draw()};
 for(const a in B)B[a].onclick=()=>pick(a);q('.rpx').onclick=()=>end(false);
 W.el.addEventListener('keydown',e=>{e.stopPropagation();if(e.key=='Escape'){e.preventDefault();end(false)}});
 draw()})}
/* the same byte for byte: known at once for what the page holds; for files on the disk of one size, up to 1 GB, by their SHA-256 */
async function rpAlike(x){if(x.alike)return x.alike();const a=node(x.s),b=node(x.d);if(typeof a!='string'||typeof b!='string')return false;if(a===b&&!isDlRef(a))return true;if(!isDlRef(a)&&!isDlRef(b))return false;
 if(x.way!='disk'||sizeOf(a)!==sizeOf(b)||sizeOf(a)>1073741824)return false;await rpSettle();const [h,g]=await Promise.all([rpHash(hdRel(hdHomeParts(rpC(x.s)))),rpHash(hdRel(hdHomeParts(rpC(x.d))))]);return!!h&&h===g}
/* ---------- replaced on the disk ---------- */
const rpHash=async(rel,acct)=>(await rd('home/hash?acct='+encodeURIComponent(acct||HD.acct)+'&path='+encodeURIComponent(rel))).sha256||null;
const rpStamp=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const rpNoAns=e=>!(e&&e.status);   /* (rudolfd did not answer: whether it did what was asked is not known) */
/* is REL there: true, false, or null when rudolfd does not answer (asked three times) */
async function rpThere(acct,rel){for(let k=0;k<3;k++){try{await rd('home/stat?acct='+encodeURIComponent(acct)+'&path='+encodeURIComponent(rel));return true}catch(e){if(!rpNoAns(e))return e.status==404?false:null;await new Promise(r=>setTimeout(r,500))}}return null}
/* FROM renamed to TO (rudolfd refuses a name that is taken): true once it is so, also when only the answer was lost. Throws, with .unsure when it is not known */
async function rpMv(acct,from,to){try{await rdPost('home/rename?acct='+encodeURIComponent(acct)+'&from='+encodeURIComponent(from)+'&to='+encodeURIComponent(to));return true}
 catch(e){if(!rpNoAns(e))throw e;const a=await rpThere(acct,from),b=await rpThere(acct,to);if(a===false&&b===true)return true;throw Object.assign(new Error('the system did not answer'),{unsure:a===null||b===null})}}
async function rpRm(acct,rel){try{await rdPost('home/delete?acct='+encodeURIComponent(acct)+'&path='+encodeURIComponent(rel))}catch(e){}}
async function rpEach(L,n,f){let i=0;const w=async()=>{while(i<L.length){const x=L[i++];await f(x)}};await Promise.all(Array.from({length:n},w))}
/* in the save's own order: what f does is seen by no save and no re-read before it is done */
function rpChain(f){const p=HD.chain.then(f);HD.chain=p.catch(()=>{});return p}
/* entries out of the Trash's record again */
const rpTrDrop=E=>{const s=new Set(E.map(trKey));for(let i=TR.length;i--;)if(s.has(trKey(TR[i])))TR.splice(i,1)};
/* L: [{s, d, sw, dw}], both in the account's home (or {ext: {v}, tmp, d, dw, still}: one that came from a drive and lies whole and checked in
   .Trash/new-STAMP already, xsdrv165.js; still: is its original there now that the old one went? if not, the two were one file); J: the progress window's job. Each of L gets .ok, or .why; done ones .ent (the Trash's entry) */
async function rpDisk(L,move,J){await rpSettle();const gen=HD.gen,acct=HD.acct;return rpChain(async()=>{
 const live=()=>gen===HD.gen&&HD.acct===acct,dir='.Trash/new-'+rpStamp();let n=0,full=false,made=false;const go=[];
 const look=x=>{if(!live())return'signed out';if(!x.ext&&!rpStill(x.s,x.sw)||!rpStill(x.d,x.dw))return'one of the two changed meanwhile';x.sv=x.ext?x.ext.v:node(x.s);x.dv=node(x.d);const a=x.ext?null:HD.snap.get(x.rs),b=HD.snap.get(x.rd);
  return(x.ext||a&&a.v===x.sv)&&b&&b.v===x.dv?'':'it is not saved on the disk yet'};
 /* 1, 2: the new file whole beside, and checked */
 await rpEach(L,4,async x=>{if(J.cancel||full){x.why='stopped';return}x.rs=x.ext?null:hdRel(hdHomeParts(rpC(x.s)));x.rd=hdRel(hdHomeParts(rpC(x.d)));if((x.why=look(x)))return;
  if(move||x.ext){go.push(x);return}
  J.set(pName(x.s));x.tmp=dir+'/'+(++n);made=true;
  try{await rdPost('home/copy?acct='+encodeURIComponent(acct)+'&from='+encodeURIComponent(x.rs)+'&to='+encodeURIComponent(x.tmp));
   const[a,b]=await Promise.all([rpHash(x.rs,acct),rpHash(x.tmp,acct)]);if(!a||a!==b)throw Object.assign(new Error('it arrived changed'),{sum:1});go.push(x)}
  catch(e){x.why=rpNoAns(e)&&!e.sum?'the system did not answer':e.message;if(e.status==507)full=true}});
 /* 3: looked at again; 4: the Trash's record, waited for */
 const ready=J.cancel?[]:go.filter(x=>!(x.why=look(x)));if(J.cancel)go.forEach(x=>{x.why='stopped'});
 if(ready.length){const t=Date.now();ready.forEach(x=>{x.away='.Trash/'+rpStamp()+'/'+x.rd.split('/').pop();x.ent={n:x.d.at(-1),from:x.d.slice(0,-1),v:hdRef(x.away,Math.max(0,sizeOf(x.dv)),acct),t}});
  TR.push(...ready.map(x=>x.ent));trSave();
  if(!await RPT.q){rpTrDrop(ready.map(x=>x.ent));trSave();ready.forEach(x=>{x.why='the Trash could not be written'});ready.length=0}}
 const off=[];
 await rpEach(ready,4,async x=>{
  /* 5: the old one into the Trash */
  if((x.why=look(x))){off.push(x.ent);return}
  try{await rpMv(acct,x.rd,x.away)}catch(e){x.why=e.message;if(e.unsure)x.unsure=true;else off.push(x.ent);return}
  /* 6: the new one to its name; else the old one back */
  try{if(x.still&&await x.still()===false)throw new Error('it is the same file');await rpMv(acct,x.tmp||x.rs,x.rd)}catch(e){x.why=e.message;try{await rpMv(acct,x.away,x.rd);off.push(x.ent)}catch(z){x.inTrash=true}return}
  x.ok=true;const s=HD.snap.get(x.rs),v=isDlRef(x.sv)?hdRef(x.rd,Math.max(0,sizeOf(x.sv)),acct):x.sv,P=dirOf(x.d),k=x.d.at(-1),ver=s?s.ver:null;
  if(!live())return;
  if(isDir(P)&&P[k]===x.dv){P[k]=v;HD.snap.set(x.rd,{v,ver})}else if(!rpOwn(P,k))HD.snap.delete(x.rd);   /* (taken away in the page meanwhile: the re-read brings the new one in) */
  if(move){const S=dirOf(x.s),a=x.s.at(-1);if(isDir(S)&&S[a]===x.sv)delete S[a];HD.snap.delete(x.rs)}
  J.bytes+=Math.max(0,sizeOf(x.sv));J.i++;J.set(pName(x.d))});
 if(off.length){rpTrDrop(off);trSave()}
 if(made)await rpRm(acct,dir);
 return{full}})}
/* ---------- replaced in a home the browser keeps ---------- */
async function rpMem(x,move){let v=x.ext?x.ext.v:node(x.s);const same=()=>x.ext||rpStill(x.s,x.sw);if(!move&&!x.ext)try{v=await dkCopyVal(v,x.d.at(-1))}catch(e){x.why=e.message;return}
 const P=dirOf(x.d),S=x.ext?null:dirOf(x.s),k=x.d.at(-1);if(!same()||!rpStill(x.d,x.dw)){x.why='one of the two changed meanwhile';return}
 const old=P[k];x.ent={n:k,from:x.d.slice(0,-1),v:old,t:Date.now()};TR.push(x.ent);const kept=trSave()&&await RPT.q;
 if(!kept||P[k]!==old||!same()){rpTrDrop([x.ent]);trSave();x.ent=null;x.why=kept?'one of the two changed meanwhile':'the Trash could not be written';return}
 P[k]=v;if(move)delete S[x.s.at(-1)];x.ok=true;fsSave()}
/* ---------- the transfer ---------- */
/* items: paths of the page; dest: a folder's; mode 'copy' or 'cut'; cx: {say, W (the window it was asked in), undo(op), mark(path), placed(names)}.
   null: no name is there already, nothing was done, the caller does it as ever. Else {cancel} or {ok, msg} */
async function rpXfer(items,dest,mode,cx){const move=mode=='cut',say=cx.say;
 /* (Native's hidden page, which does the desktop's own menu there: a question in it would never be seen. Both kept, as before) */
 if(typeof ONEAPP!='undefined'&&ONEAPP&&!OA.main)return null;
 /* (a folder not read yet was taken for empty: what is in it was not seen) */
 if(!await rpRead(dest)){say(pName(dest)+': '+T_('it could not be read from the disk'),true);return{cancel:true}}
 const dd=node(dest),seen=new Set(),L=[];let hit=0;
 for(const s of items){const v=node(s);if(v==null)continue;const nm=s.at(-1),here=rpEq(s.slice(0,-1),dest),c=!here&&rpOwn(dd,rpKey(dest,nm))&&!seen.has(nm);seen.add(nm);if(c)hit++;L.push({s,here,c})}
 if(!hit)return null;
 if(L.some(x=>isDir(node(x.s))&&!x.here&&rpIn(x.s,dest))){say('A folder cannot be moved or copied into itself.',true);return{cancel:true}}
 if(move&&L.some(x=>isProt(x.s)||!fsCanWrite(x.s))){say('System items cannot be moved.',true);return{cancel:true}}
 const none=()=>{say(T_('Nothing was copied or moved.'));return{cancel:true}},who=USER;
 await rpSettle();
 /* 1. what is asked: folders first, then the files (those in both folders of a merge too) */
 const plain=[],ask=[],o={plain,ask,dirs:[]};let skipped=0;
 const pairs=[];for(const x of L){if(!x.c){if(!(x.here&&move))plain.push({s:x.s,d:dest});continue}pairs.push(rpPair(x.s,[...dest,rpKey(dest,x.s.at(-1))]))}
 const D=pairs.filter(x=>x.k=='dir');ask.push(...pairs.filter(x=>x.k!='dir'));
 if(D.length&&!await rpAsk(D,{move,W:cx.W,undo:!!cx.undo}))return none();
 try{const m=D.filter(x=>x.a=='rep');if(m.length)say(T_('Reading the folders…'));for(const x of m)await rpWalk(x.s,x.d,o)}catch(e){say(e.message,true);return{cancel:true}}
 if(ask.length&&!await rpAsk(ask,{move,W:cx.W,undo:!!cx.undo}))return none();
 if(USER!==who||!USER&&who)return{cancel:true};
 const rep=[];for(const x of[...D,...ask]){if(x.a=='skip')skipped++;else if(x.a=='both')plain.push({s:x.s,d:x.d.slice(0,-1)});else if(x.k=='file')rep.push(x)}
 /* 2. what no old file stands in the way of, as any copy or move */
 const J=xfJob(move?'move':'copy',items.length,{route:'To '+pName(dest,'C:')}),bad=[],op={t:'rp',move,plain:[],rep:[],dirs:[]},placed=[];J.N=plain.length+rep.length;J.total=rep.reduce((a,x)=>a+Math.max(0,sizeOf(node(x.s))),0);let i=0,done=0;
 for(const x of plain){if(J.cancel)break;J.set(pName(x.s),i++);const nm0=x.s.at(-1);
  if(!move&&typeof hdAll=='function'&&!await hdAll(rpC(x.s))){bad.push(pName(x.s)+': '+T_('it could not be read from the disk'));continue}
  let v=node(x.s);const P=node(x.d);if(v==null)continue;if(!isDir(P)){bad.push(pName(x.s)+': '+T_('its folder is not there any more'));continue}
  if(!move)try{v=dkHasRef(v)?await dkCopyVal(v,nm0):clone(v)}catch(e){bad.push(pName(x.s)+': '+e.message);continue}
  const nm=rpFree(x.d,P,nm0),to=[...x.d,nm];P[nm]=v;if(move){delete dirOf(x.s)[nm0];try{favMoved(x.s,to)}catch(e){}op.plain.push({from:x.s,to})}else op.plain.push({to});done++;if(rpEq(x.d,dest))placed.push(nm)}
 if(done)fsSave();
 /* 3. the replaced ones, some at a time */
 J.i=i;let swapped=0;
 for(let a=0;a<rep.length&&!J.cancel;){const B=[];let z=0;while(a<rep.length&&B.length<32&&(!B.length||z<64*1048576)){const x=rep[a++];B.push(x);z+=Math.max(0,sizeOf(node(x.s)))}
  let full=false;const dk=B.filter(x=>x.way=='disk');
  if(dk.length)try{full=(await rpDisk(dk,move,J)).full}catch(e){dk.forEach(x=>{if(!x.ok&&!x.why)x.why=e.message})}
  for(const x of B)if(x.way!='disk'){if(J.cancel)break;J.set(pName(x.s));await rpMem(x,move);if(x.ok){J.i++;J.bytes+=Math.max(0,sizeOf(node(x.d)))}}
  for(const x of B){if(x.ok){swapped++;if(move)try{favMoved(x.s,x.d)}catch(e){}op.rep.push({from:x.s,to:x.d,ent:x.ent,way:x.way,w:rpLook(x.d)});if(rpEq(x.d.slice(0,-1),dest))placed.push(x.d.at(-1))}}
  if(full)break}
 /* 4. a folder merged by a move: taken away once nothing is left in it */
 const hid=[];if(move&&o.dirs.length){fsSave();await rpSettle()}
 if(move)for(const x of o.dirs.slice().reverse()){const v=node(x.s),P=dirOf(x.s);if(isDir(v)&&!Object.keys(v).length&&isDir(P)&&!(typeof hdUnread=='function'&&hdUnread(v))){
  if(!await rpBare(x.s)){hid.push(pName(x.s));continue}   /* (what the page does not show, .git and links: the folder stays, with them) */
  delete P[x.s.at(-1)];try{favMoved(x.s,x.d)}catch(e){}op.dirs.push(x.s);fsSave();await rpSettle()}}
 fsSave();await rpSettle();if(rep.some(x=>x.inTrash||x.unsure)&&typeof hdRefresh=='function')try{await hdRefresh()}catch(e){}
 if(cx.mark)op.plain.forEach(x=>{x.mark=cx.mark(x.to)});
 /* 5. said */
 const no=rep.filter(x=>!x.ok&&x.why&&x.why!='stopped'),lost=no.filter(x=>x.inTrash||x.unsure),kept=no.filter(x=>!x.inTrash&&!x.unsure),W=x=>pName(x.d)+': '+T_(x.why),m=[];
 if(done)m.push(xlT(move?'{n} moved':'{n} copied',{n:done}));if(swapped)m.push(xlT('{n} replaced, the old ones are in the Trash',{n:swapped}));if(skipped)m.push(xlT('{n} skipped',{n:skipped}));
 let msg=m.length?m.join(' · ')+'.':'';const plus=t=>{msg+=(msg?' ':'')+t};
 if(J.cancel)plus(T_('Stopped. What was not reached is as it was.'));if(kept.length)plus(xlT('Not replaced, the old file is as it was: {w}',{w:kept.slice(0,3).map(W).join('; ')+(kept.length>3?'…':'')}));
 if(lost.length||bad.length)plus(xlT('Not done: {w}',{w:[...lost.map(x=>W(x)+' ('+T_(x.unsure?'the old file is where it was, or in the Trash':'the old file is in the Trash')+')'),...bad].slice(0,3).join('; ')}));
 if(hid.length)plus(xlT('Hidden files were not moved. They are still in the old folder: {w}',{w:hid.slice(0,3).join(', ')+(hid.length>3?'…':'')}));
 const ok=!J.cancel&&!no.length&&!bad.length;if(!msg)msg=T_('Nothing was copied or moved.');
 if((op.plain.length||op.rep.length)&&cx.undo)cx.undo(op);
 if(move){FC.op=null;FC.items=[];FC.r=null;fcPut()}
 say(msg,!ok);J.finish(ok,msg,[...no.map(W),...bad]);if(ok&&(done||swapped))try{sfx('notify')}catch(e){}
 if(cx.placed)cx.placed(placed);EXPL.forEach(f=>f());return{ok,msg}}
/* ---------- Undo ---------- */
/* cx: {say, same(path, mark), sure(question) → promise of true or false, again() (the op kept for another Undo)} */
async function rpUndo(op,cx){if(op.t=='rpd')return rpdUndo(op,cx);const say=cx.say,left=[],bad=[];await rpSettle();
 const ent=x=>{const k=trKey(x.ent);return TR.find(e=>trKey(e)==k)};
 const R=op.rep.filter(x=>{if(ent(x))return true;left.push(pName(x.to));return false}),P=op.plain.filter(x=>node(x.to)!=null);
 const ch=[...R.filter(x=>!rpStill(x.to,x.w)&&node(x.to)!=null),...(op.move?[]:P.filter(x=>cx.same&&!cx.same(x.to,x.mark)))];
 if(!op.move&&ch.length&&!await cx.sure(ch.map(x=>x.to))){cx.again();return}
 /* the folders a merge took away, there again */
 const mk=p=>{let d=fs;for(const k of p){if(!isDir(d))return null;if(!rpOwn(d,k))d[k]={};d=d[k]}return isDir(d)?d:null};
 if(op.move)op.dirs.slice().reverse().forEach(p=>mk(p));
 if(op.move){for(const x of P.slice().reverse()){const D=mk(x.from.slice(0,-1)),v=node(x.to);if(!D){bad.push(pName(x.to));continue}const nm=uniq(D,x.from.at(-1));D[nm]=v;delete dirOf(x.to)[x.to.at(-1)];try{favMoved(x.to,[...x.from.slice(0,-1),nm])}catch(e){}}}
 else if(P.length)trashPut(P.map(x=>x.to));
 fsSave();await rpSettle();
 let n=0;for(const x of R){const e=ent(x);if(!e){left.push(pName(x.to));continue}const why=x.way=='disk'?await rpBackDisk(x,e,op.move):await rpBackMem(x,e,op.move);if(why)bad.push(pName(x.to)+': '+T_(why));else{n++;if(op.move)try{favMoved(x.to,x.from)}catch(z){}}}
 fsSave();trSave();EXPL.forEach(f=>f());
 let msg=n?T_('Undone. The old files are back.'):left.length||bad.length?'':T_('Undone.');if(left.length)msg+=(msg?' ':'')+xlT('Not undone, the old one is not in the Trash any more: {w}',{w:left.slice(0,3).join(', ')});if(bad.length)msg+=(msg?' ':'')+xlT('Not done: {w}',{w:bad.slice(0,3).join('; ')});
 say(msg,!!(left.length||bad.length))}
/* one pair back on the disk: the new file away (a copy: into the Trash; a move: where it came from), the old one out of the Trash to its place.
   Every step a rename that refuses a name that is taken; one that fails puts the step before it back */
function rpBackDisk(x,e,move){return rpChain(async()=>{const acct=HD.acct,old=e.v,from=hdRefRel(old);if(!hdOn()||from==null||!from.startsWith('.Trash/'))return'it is not in the Trash any more';
 const rd_=hdRel(hdHomeParts(rpC(x.to))),P=dirOf(x.to),k=x.to.at(-1),v=isDir(P)&&rpOwn(P,k)?P[k]:null,sz=Math.max(0,sizeOf(v||''));if(!isDir(P))return'its folder is not there any more';if(v!=null&&isDir(v))return'its old place is taken';
 let to=null,ne=null,S=null,sn='';
 if(v!=null){if(move){S=dirOf(x.from);sn=x.from.at(-1);if(!isDir(S)||rpOwn(S,sn))return'its old place is taken';to=hdRel(hdHomeParts(rpC(x.from)))}
  else{to='.Trash/'+rpStamp()+'/'+rd_.split('/').pop();ne={n:k,from:x.to.slice(0,-1),v:hdRef(to,sz,acct),t:Date.now()};TR.push(ne);trSave();if(!await RPT.q){rpTrDrop([ne]);trSave();return'the Trash could not be written'}}
  try{await rpMv(acct,rd_,to)}catch(z){if(ne&&!z.unsure){rpTrDrop([ne]);trSave()}return z.message}}
 try{await rpMv(acct,from,rd_)}catch(z){if(to)try{await rpMv(acct,to,rd_);if(ne){rpTrDrop([ne]);trSave()}}catch(y){}return z.message}
 rpTrDrop([e]);trSave();const nv=hdRef(rd_,Math.max(0,(dlRefInfo(old)||{}).s||0),acct);if(P[k]===v||v==null&&!rpOwn(P,k)){P[k]=nv;HD.snap.set(rd_,{v:nv,ver:null})}
 if(move&&v!=null){const s=isDlRef(v)?hdRef(to,sz,acct):v;S[sn]=s;HD.snap.set(to,{v:s,ver:null})}
 await rpRm(acct,from.split('/').slice(0,2).join('/'));return''}).catch(e=>e.message||String(e))}
async function rpBackMem(x,e,move){const P=dirOf(x.to),k=x.to.at(-1);if(!isDir(P))return'its folder is not there any more';const v=rpOwn(P,k)?P[k]:null;if(isDir(v))return'its old place is taken';
 if(v!=null){if(move){const S=dirOf(x.from);if(!isDir(S)||rpOwn(S,x.from.at(-1)))return'its old place is taken';S[x.from.at(-1)]=v}
  else{const ne={n:k,from:x.to.slice(0,-1),v,t:Date.now()};TR.push(ne);trSave();if(!await RPT.q){rpTrDrop([ne]);trSave();return'the Trash could not be written'}}}
 P[k]=e.v;rpTrDrop([e]);trSave();return''}
