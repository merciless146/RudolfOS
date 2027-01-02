/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 4, items 1 and 3, and Part 5, item 4): the pages of full-disk encryption =====
   Built by Claude in Freebuff's place (the owner, 2026-12-07), on rudolfd's requests of Part 4, step 2 (iso/sys/rudolfd-fde.inc):
   - Update and recovery › Install Rudolf OS on this computer: "Encrypt the whole disk", off by default, with what it protects and
     what it costs under it. Ticked, a drive's "Install here…" opens this file's window instead of the plain one: the drive's
     erasing said, the passphrase twice (8 characters at least), the administrator (elevate(…,{fresh:'install'}), as every
     install), Bring your files' offer, then POST install?…&encrypt=1 with {"k"} in the body (never in the address). When the job
     ends: the recovery key (POST install/recovery-key) shown, "write it down, keep it off this computer", then typed back
     (POST install/recovery-test?disk=) before the last page; "Show it again" until then (rudolfd keeps it in memory until it has
     been typed back once, or the computer restarts). The window does not close while the job runs, and asks before it closes with
     the key not checked.
   - Security Settings › Drive encryption (Part 5, item 4's one place, after Data encryption): what is encrypted and with what
     (GET crypt/status): Rudolf OS's partition, on or off; each account's folder (its own key, always); on, "Change the
     passphrase…" (POST crypt/passphrase {"k","new"}, through the fresh prompt: an administrator's) and "Check the recovery key…"
     (POST crypt/test-recovery {"k"}; nothing changed). An administrator's buttons, greyed for a standard account.
     (Part 4, item 5) Under them, "Unlock with the TPM and a PIN" (crypt/status's "tpm"): Set a PIN… / Change the PIN… / Set the PIN
     again… (POST crypt/tpm-pin {"k","pin"}) and Stop using the PIN… (POST crypt/tpm-off {"k"}), each through the fresh prompt.
   The keys are cleared from their fields once sent. Native Settings draws the same rows (settings_upd.c, settings_sec.c fde_sec)
   and opens these same windows in a page of one action ("storgo fdeinst DISK [IMAGE]", "storgo fdepass", "storgo fderec", "storgo
   fdepin set|change|again", "storgo fdepinoff").
   Tests: iso/qt/shell2/fde164pg_t.js, iso/qt/shell2/tpmpin164pg_t.js (and iso/qt/webkit/tpmpin164_ci.py on Lite); native: iso/qt/native/settings_t.js. ===== */
window.__fde64=1;
const FDE_WHAT="Everything Rudolf OS keeps on the disk is encrypted: its saved data, settings, logs, caches and temporary files, and every account's folder, which keeps its own key as well.";
const FDE_COST="It costs a passphrase at every start, before anything else. If both the passphrase and the recovery key are lost, nobody can read the files again.";
const FDE_MIN=8;
/* (1.6.5, docs/plan-1.6.5.md Part 9, item 4) the encrypted install and its recovery key in the setup's languages too: the question of a live
   start (keep29.js) leads here. {d}: the drive; T_ gives a sentence with one, TRX the others */
const FDE_ROWS=`Install Rudolf OS, encrypted|Instalar Rudolf OS cifrado|Instalar o Rudolf OS criptografado|Installer Rudolf OS, chiffré|Rudolf OS verschlüsselt installieren|Установить Rudolf OS с шифрованием|加密安装 Rudolf OS|Rudolf OS を暗号化してインストール|Rudolf OS 암호화 설치
All partitions and files on {d} will be destroyed and replaced by Rudolf OS, encrypted.|Todas las particiones y archivos de {d} se destruirán y se sustituirán por Rudolf OS, cifrado.|Todas as partições e arquivos em {d} serão destruídos e substituídos pelo Rudolf OS, criptografado.|Toutes les partitions et tous les fichiers de {d} seront détruits et remplacés par Rudolf OS, chiffré.|Alle Partitionen und Dateien auf {d} werden zerstört und durch das verschlüsselte Rudolf OS ersetzt.|Все разделы и файлы на {d} будут уничтожены и заменены зашифрованной Rudolf OS.|{d} 上的所有分区和文件都将被销毁，并替换为加密的 Rudolf OS。|{d} のすべてのパーティションとファイルは破棄され、暗号化された Rudolf OS に置き換えられます。|{d}의 모든 파티션과 파일이 삭제되고 암호화된 Rudolf OS로 바뀝니다.
Passphrase|Frase de contraseña|Frase secreta|Phrase secrète|Passphrase|Парольная фраза|密码短语|パスフレーズ|암호 문구
Again|Otra vez|De novo|Encore une fois|Noch einmal|Ещё раз|再次输入|もう一度|다시 입력
At least 8 characters. A sentence of a few words is easy to remember and hard to guess.|Al menos 8 caracteres. Una frase de unas pocas palabras es fácil de recordar y difícil de adivinar.|Pelo menos 8 caracteres. Uma frase de poucas palavras é fácil de lembrar e difícil de adivinhar.|Au moins 8 caractères. Une phrase de quelques mots est facile à retenir et difficile à deviner.|Mindestens 8 Zeichen. Ein Satz aus ein paar Wörtern ist leicht zu merken und schwer zu erraten.|Не менее 8 символов. Фразу из нескольких слов легко запомнить и трудно угадать.|至少 8 个字符。由几个词组成的句子容易记住，也难以猜到。|8 文字以上。いくつかの単語からなる文は覚えやすく、推測されにくいものです。|8자 이상. 몇 단어로 된 문장은 기억하기 쉽고 추측하기 어렵습니다.
Erase and install, encrypted|Borrar e instalar, cifrado|Apagar e instalar, criptografado|Effacer et installer, chiffré|Löschen und verschlüsselt installieren|Стереть и установить с шифрованием|清除并加密安装|消去して暗号化インストール|지우고 암호화하여 설치
Cancel|Cancelar|Cancelar|Annuler|Abbrechen|Отмена|取消|キャンセル|취소
Close|Cerrar|Fechar|Fermer|Schließen|Закрыть|关闭|閉じる|닫기
Later|Más tarde|Mais tarde|Plus tard|Später|Позже|稍后|後で|나중에
Restart now|Reiniciar ahora|Reiniciar agora|Redémarrer maintenant|Jetzt neu starten|Перезапустить сейчас|立即重启|今すぐ再起動|지금 다시 시작
The passphrase is too short: at least 8 characters.|La frase de contraseña es demasiado corta: al menos 8 caracteres.|A frase secreta é curta demais: pelo menos 8 caracteres.|La phrase secrète est trop courte : au moins 8 caractères.|Die Passphrase ist zu kurz: mindestens 8 Zeichen.|Парольная фраза слишком короткая: не менее 8 символов.|密码短语太短：至少 8 个字符。|パスフレーズが短すぎます。8 文字以上にしてください。|암호 문구가 너무 짧습니다. 8자 이상이어야 합니다.
The passphrase is one line.|La frase de contraseña ocupa una sola línea.|A frase secreta ocupa uma só linha.|La phrase secrète tient sur une seule ligne.|Die Passphrase besteht aus einer Zeile.|Парольная фраза должна быть в одну строку.|密码短语只能有一行。|パスフレーズは 1 行です。|암호 문구는 한 줄이어야 합니다.
The two passphrases are not the same.|Las dos frases de contraseña no son iguales.|As duas frases secretas não são iguais.|Les deux phrases secrètes ne sont pas identiques.|Die beiden Passphrasen stimmen nicht überein.|Парольные фразы не совпадают.|两次输入的密码短语不一致。|2 つのパスフレーズが一致しません。|두 암호 문구가 서로 다릅니다.
Your recovery key|Tu clave de recuperación|A sua chave de recuperação|Votre clé de récupération|Ihr Wiederherstellungsschlüssel|Ваш ключ восстановления|你的恢复密钥|回復キー|복구 키
Rudolf OS is on {d}, encrypted. Write this key down now and keep it somewhere other than this computer: it opens the disk if the passphrase is forgotten.|Rudolf OS está en {d}, cifrado. Anota ahora esta clave y guárdala en un lugar que no sea este equipo: abre el disco si se olvida la frase de contraseña.|O Rudolf OS está em {d}, criptografado. Anote esta chave agora e guarde-a em outro lugar que não este computador: ela abre o disco se a frase secreta for esquecida.|Rudolf OS est sur {d}, chiffré. Notez cette clé maintenant et gardez-la ailleurs que sur cet ordinateur : elle ouvre le disque si la phrase secrète est oubliée.|Rudolf OS ist verschlüsselt auf {d}. Schreiben Sie diesen Schlüssel jetzt auf und bewahren Sie ihn nicht auf diesem Computer auf: Er öffnet die Festplatte, wenn die Passphrase vergessen wurde.|Rudolf OS установлена на {d} и зашифрована. Запишите этот ключ сейчас и храните его не на этом компьютере: он откроет диск, если парольная фраза забыта.|Rudolf OS 已加密安装在 {d} 上。请立即写下此密钥，并保存在这台电脑以外的地方：忘记密码短语时，可用它打开磁盘。|Rudolf OS は暗号化されて {d} にあります。今すぐこのキーを書き留め、このコンピューター以外の場所に保管してください。パスフレーズを忘れたときにディスクを開けます。|Rudolf OS가 암호화되어 {d}에 있습니다. 지금 이 키를 적어 이 컴퓨터가 아닌 곳에 보관하세요. 암호 문구를 잊었을 때 디스크를 열 수 있습니다.
Rudolf OS is beside the other systems on {d}, its partition encrypted. Write this key down now and keep it somewhere other than this computer: it opens Rudolf OS's partition if the passphrase is forgotten.|Rudolf OS está junto a los otros sistemas en {d}, con su partición cifrada. Anota ahora esta clave y guárdala en un lugar que no sea este equipo: abre la partición de Rudolf OS si se olvida la frase de contraseña.|O Rudolf OS está ao lado dos outros sistemas em {d}, com a sua partição criptografada. Anote esta chave agora e guarde-a em outro lugar que não este computador: ela abre a partição do Rudolf OS se a frase secreta for esquecida.|Rudolf OS est à côté des autres systèmes sur {d}, sa partition chiffrée. Notez cette clé maintenant et gardez-la ailleurs que sur cet ordinateur : elle ouvre la partition de Rudolf OS si la phrase secrète est oubliée.|Rudolf OS liegt neben den anderen Systemen auf {d}, seine Partition ist verschlüsselt. Schreiben Sie diesen Schlüssel jetzt auf und bewahren Sie ihn nicht auf diesem Computer auf: Er öffnet die Partition von Rudolf OS, wenn die Passphrase vergessen wurde.|Rudolf OS установлена рядом с другими системами на {d}, её раздел зашифрован. Запишите этот ключ сейчас и храните его не на этом компьютере: он откроет раздел Rudolf OS, если парольная фраза забыта.|Rudolf OS 已与 {d} 上的其他系统并存，其分区已加密。请立即写下此密钥，并保存在这台电脑以外的地方：忘记密码短语时，可用它打开 Rudolf OS 的分区。|Rudolf OS は {d} の他のシステムと並んでインストールされ、そのパーティションは暗号化されています。今すぐこのキーを書き留め、このコンピューター以外の場所に保管してください。パスフレーズを忘れたときに Rudolf OS のパーティションを開けます。|Rudolf OS가 {d}의 다른 시스템과 나란히 설치되었고 해당 파티션은 암호화되었습니다. 지금 이 키를 적어 이 컴퓨터가 아닌 곳에 보관하세요. 암호 문구를 잊었을 때 Rudolf OS의 파티션을 열 수 있습니다.
The recovery key could not be read.|No se pudo leer la clave de recuperación.|Não foi possível ler a chave de recuperação.|La clé de récupération n'a pas pu être lue.|Der Wiederherstellungsschlüssel konnte nicht gelesen werden.|Не удалось прочитать ключ восстановления.|无法读取恢复密钥。|回復キーを読み取れませんでした。|복구 키를 읽을 수 없습니다.
If both the passphrase and this key are lost, nobody can read the files again. Do not keep it in a file on this computer.|Si se pierden la frase de contraseña y esta clave, nadie podrá volver a leer los archivos. No la guardes en un archivo de este equipo.|Se a frase secreta e esta chave se perderem, ninguém poderá ler os arquivos de novo. Não a guarde em um arquivo neste computador.|Si la phrase secrète et cette clé sont toutes deux perdues, plus personne ne pourra lire les fichiers. Ne la gardez pas dans un fichier sur cet ordinateur.|Gehen die Passphrase und dieser Schlüssel beide verloren, kann niemand die Dateien je wieder lesen. Bewahren Sie ihn nicht in einer Datei auf diesem Computer auf.|Если потеряны и парольная фраза, и этот ключ, прочитать файлы больше не сможет никто. Не храните его в файле на этом компьютере.|如果密码短语和此密钥都丢失，任何人都无法再读取这些文件。不要把它保存在这台电脑上的文件中。|パスフレーズとこのキーの両方を失うと、ファイルは誰にも読めなくなります。このコンピューター上のファイルには保存しないでください。|암호 문구와 이 키를 모두 잃어버리면 아무도 파일을 다시 읽을 수 없습니다. 이 컴퓨터의 파일에 보관하지 마세요.
I have written it down|La he anotado|Já anotei|Je l'ai notée|Ich habe ihn aufgeschrieben|Я записал его|我已写下|書き留めました|적어 두었습니다
Check the recovery key|Comprobar la clave de recuperación|Verificar a chave de recuperação|Vérifier la clé de récupération|Wiederherstellungsschlüssel prüfen|Проверка ключа восстановления|检查恢复密钥|回復キーの確認|복구 키 확인
Type the recovery key you wrote down, to check it before you restart.|Escribe la clave de recuperación que anotaste, para comprobarla antes de reiniciar.|Digite a chave de recuperação que você anotou, para verificá-la antes de reiniciar.|Saisissez la clé de récupération que vous avez notée, pour la vérifier avant de redémarrer.|Geben Sie den aufgeschriebenen Wiederherstellungsschlüssel ein, um ihn vor dem Neustart zu prüfen.|Введите записанный ключ восстановления, чтобы проверить его перед перезапуском.|输入你写下的恢复密钥，以便在重启前进行检查。|再起動する前に確認するため、書き留めた回復キーを入力してください。|다시 시작하기 전에 확인할 수 있도록 적어 둔 복구 키를 입력하세요.
Recovery key|Clave de recuperación|Chave de recuperação|Clé de récupération|Wiederherstellungsschlüssel|Ключ восстановления|恢复密钥|回復キー|복구 키
Type the recovery key.|Escribe la clave de recuperación.|Digite a chave de recuperação.|Saisissez la clé de récupération.|Geben Sie den Wiederherstellungsschlüssel ein.|Введите ключ восстановления.|请输入恢复密钥。|回復キーを入力してください。|복구 키를 입력하세요.
Show it again|Mostrarla otra vez|Mostrar de novo|L'afficher à nouveau|Noch einmal anzeigen|Показать ещё раз|再次显示|もう一度表示|다시 표시
Check|Comprobar|Verificar|Vérifier|Prüfen|Проверить|检查|確認|확인
That is not the recovery key shown: check what you wrote down, or show it again.|Esa no es la clave de recuperación mostrada: revisa lo que anotaste o muéstrala otra vez.|Essa não é a chave de recuperação mostrada: confira o que anotou ou mostre-a de novo.|Ce n'est pas la clé de récupération affichée : vérifiez ce que vous avez noté, ou affichez-la à nouveau.|Das ist nicht der angezeigte Wiederherstellungsschlüssel: Prüfen Sie Ihre Notiz oder lassen Sie ihn noch einmal anzeigen.|Это не тот ключ восстановления, который был показан: проверьте запись или покажите его ещё раз.|这不是所显示的恢复密钥：请检查你写下的内容，或再次显示。|表示された回復キーと違います。書き留めた内容を確認するか、もう一度表示してください。|표시된 복구 키가 아닙니다. 적어 둔 내용을 확인하거나 다시 표시하세요.
Rudolf OS is installed|Rudolf OS está instalado|O Rudolf OS está instalado|Rudolf OS est installé|Rudolf OS ist installiert|Rudolf OS установлена|Rudolf OS 已安装|Rudolf OS がインストールされました|Rudolf OS가 설치되었습니다
The recovery key opens the disk.|La clave de recuperación abre el disco.|A chave de recuperação abre o disco.|La clé de récupération ouvre le disque.|Der Wiederherstellungsschlüssel öffnet die Festplatte.|Ключ восстановления открывает диск.|恢复密钥可以打开磁盘。|回復キーでディスクを開けます。|복구 키로 디스크가 열립니다.
Remove the disc or USB drive, then restart the computer to start Rudolf OS from {d}. Its passphrase is asked at every start.|Retira el disco o la memoria USB y reinicia el equipo para arrancar Rudolf OS desde {d}. Su frase de contraseña se pide en cada arranque.|Remova o disco ou pendrive e reinicie o computador para iniciar o Rudolf OS de {d}. A frase secreta é pedida em cada início.|Retirez le disque ou la clé USB, puis redémarrez l'ordinateur pour lancer Rudolf OS depuis {d}. Sa phrase secrète est demandée à chaque démarrage.|Entfernen Sie die Disc oder den USB-Stick und starten Sie den Computer neu, um Rudolf OS von {d} zu starten. Die Passphrase wird bei jedem Start verlangt.|Извлеките диск или флешку и перезапустите компьютер, чтобы запустить Rudolf OS с {d}. Парольная фраза запрашивается при каждом запуске.|取出光盘或 U 盘，然后重启电脑，从 {d} 启动 Rudolf OS。每次启动都会要求输入密码短语。|ディスクまたは USB メモリを取り外し、コンピューターを再起動すると {d} から Rudolf OS が起動します。起動のたびにパスフレーズが求められます。|디스크나 USB 드라이브를 제거한 다음 컴퓨터를 다시 시작하면 {d}에서 Rudolf OS가 시작됩니다. 시작할 때마다 암호 문구를 묻습니다.`;
FDE_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
const fdeT=(s,d)=>T_(s).replace('{d}',()=>d);
/* (an element with its class and text) */
function fdeEl(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
/* (a password field in an .r2 row) */
function fdeField(lbl,cls,type){const r=fdeEl('div','r2'),l=fdeEl('label',null,lbl),d=fdeEl('div'),i=fdeEl('input',cls);i.type=type||'password';i.autocomplete='off';i.spellcheck=false;i.setAttribute('aria-label',lbl);i.style.width='16em';d.append(i);r.append(l,d);return [r,i]}
const fdeBar=()=>{const b=fdeEl('div','fdebar');b.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px';return b};
const fdeBtn=(t,cls,f)=>{const b=fdeEl('button',cls,t);b.onclick=f;return b};
const fdeWipe=(...ii)=>ii.forEach(i=>{if(i)i.value=''});
const fdeKeyNorm=k=>String(k||'').trim();

/* ---------- Update and recovery: the choice ---------- */
function fdeInstRow(c){
 const x=c.querySelector('.updx')||c,h=[...x.querySelectorAll('h4.sh4')].find(e=>e.textContent=='Install Rudolf OS on this computer');
 if(!h||x.querySelector('.fde64i'))return;const p=h.nextElementSibling&&h.nextElementSibling.tagName=='P'?h.nextElementSibling:h;
 const box=fdeEl('div','fde64i');
 box.innerHTML=ttUi`<div class='r2'><label>Encryption</label><div><label class='ck'><input type='checkbox' class='fdeck'> Encrypt the whole disk</label><div class='msg fdew'></div></div></div>`;
 box.querySelector('.fdew').textContent=FDE_WHAT+' '+FDE_COST;
 p.after(box)}
/* (settings25.js's Install here…: the encrypted install instead of the plain one) */
const fdeWanted=q=>{try{const b=q('.fdeck');return !!(b&&b.checked)}catch(e){return false}};

/* ---------- the encrypted install's window ---------- */
async function fdeInstall(name,img,onDone){
 if(!RD||!/^[a-z0-9]{2,16}$/.test(String(name||'')))return null;
 let k=null;try{k=((await rd('disks')).disks||[]).find(d=>d.name==name)}catch(e){}
 if(!k)return notify('Install here',`${name} is not plugged in.`,{kind:'error'}),null;
 const W=win('Install Rudolf OS, encrypted','💽',580,560),b=W.body;b.style.padding='14px';b.classList.add('fde64w');
 const S={stage:'ask',checked:false};
 W.onclose=()=>{if(W._ok)return;
  if(S.stage=='job'){notify('Install Rudolf OS, encrypted','The installation is running. This window shows the recovery key when it ends.',{kind:'error'});return false}
  if((S.stage=='key'||S.stage=='type')&&!S.checked){sdlg(W,'The recovery key is not checked',"Without it, a forgotten passphrase means nobody can read the files on "+name+". It can be shown again until this computer restarts.",[['Keep it open'],['Close anyway',()=>{W._ok=1;W.close()},1]]);return false}};
 const jl=fdeEl('pre','fdejob');jl.style.cssText='display:none;white-space:pre-wrap;word-break:break-word;font-size:12px;max-height:180px;overflow:auto;background:#0f172a;color:#e2e8f0;padding:8px;border-radius:6px';
 /* 1. the drive, what it costs, the passphrase twice */
 const t=fdeEl('p','fdeerase');t.append(fdeEl('b',null,fdeT('All partitions and files on {d} will be destroyed and replaced by Rudolf OS, encrypted.',`${name} (${k.model||'disk'}, ${fmtB(k.bytes)})`)));
 const w1=fdeEl('p','msg',FDE_WHAT),w2=fdeEl('p','msg',FDE_COST);
 const [r1,p1]=fdeField('Passphrase','fdep1'),[r2,p2]=fdeField('Again','fdep2');
 const nt=fdeEl('div','msg',`At least ${FDE_MIN} characters. A sentence of a few words is easy to remember and hard to guess.`);
 const m=fdeEl('div','msg fdem');m.style.color='#dc2626';
 const bar=fdeBar(),cancel=fdeBtn('Cancel',null,()=>W.close()),go=fdeBtn('Erase and install, encrypted','pri fdego',null);bar.append(cancel,go);
 b.append(t,w1,w2,r1,r2,nt,m,jl,bar);setTimeout(()=>{try{p1.focus()}catch(e){}},50);
 [p1,p2].forEach(i=>i.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()}));
 go.onclick=async()=>{m.textContent='';const a=p1.value,a2=p2.value;
  if(a.length<FDE_MIN){m.textContent=`The passphrase is too short: at least ${FDE_MIN} characters.`;return p1.focus()}
  if(/[\r\n]/.test(a)){m.textContent='The passphrase is one line.';return p1.focus()}
  if(a!==a2){m.textContent='The two passphrases are not the same.';p2.value='';return p2.focus()}
  if(!await elevate(`Install Rudolf OS on ${name} (${k.model||''}, ${fmtB(k.bytes)}). EVERYTHING on this disk will be erased.`,{fresh:'install'}))return;
  if(typeof bringStep=='function'&&!await bringStep(k))return;
  const sha=img&&typeof imgSha=='function'?imgSha(img):'';
  go.disabled=true;cancel.disabled=true;p1.disabled=p2.disabled=true;S.stage='job';
  try{await rd(`install?disk=${name}&confirm=${name}&encrypt=1`+(img?'&image='+encodeURIComponent(img)+(sha?'&sha='+sha:''):''),{method:'POST',body:JSON.stringify({k:a})})}
  catch(e){fdeWipe(p1,p2);S.stage='ask';go.disabled=cancel.disabled=p1.disabled=p2.disabled=false;m.textContent=e.message;notify('Installation failed',e.message,{kind:'error'});return}
  fdeWipe(p1,p2);
  const j=await new Promise(res=>{jl.style.display='block';const iv=setInterval(async()=>{try{const j=await rd('job');jl.textContent=j.log||'';jl.scrollTop=jl.scrollHeight;if(!j.running&&j.status>=0){clearInterval(iv);res(j)}}catch(e){}},1000)});
  if(j.status!=0){S.stage='failed';const why=typeof instLast=='function'?instLast(j.log):'See the messages above.';m.textContent=why;cancel.textContent='Close';cancel.disabled=false;go.remove();
   notify('Installation failed',why,{kind:'error'});return}
  const warn=(/^STARTUP-WARNING: (.*)$/m.exec(j.log||'')||[])[1]||'';
  showKey(warn)};
 /* 2. the recovery key, shown, and 3. typed back once, checked against the new disk's own keyslot (fdeKeySteps, below) */
 const page=(...els)=>{b.replaceChildren(...els)};
 const showKey=warn=>fdeKeySteps(b,S,`install/recovery-test?disk=${name}`,fdeT('Rudolf OS is on {d}, encrypted. Write this key down now and keep it somewhere other than this computer: it opens the disk if the passphrase is forgotten.',name),()=>done(warn));
 /* 4. the last page: as the plain install's */
 function done(warn){S.stage='done';W._ok=1;
  const h=fdeEl('h3',null,warn?'Installed, but not ready to start everywhere':'Rudolf OS is installed');h.style.margin='0 0 8px';
  const s=fdeEl('p','fdeok','✓ '+T_('The recovery key opens the disk.'));
  const s2=fdeEl('p',null,warn||fdeT('Remove the disc or USB drive, then restart the computer to start Rudolf OS from {d}. Its passphrase is asked at every start.',name));
  const bb=fdeBar();
  if(warn){bb.append(fdeBtn('Close',null,()=>W.close()));notify('Rudolf OS is installed, with a warning','Its start-up files are older than its system: see Update and recovery.',{kind:'error'})}
  else{bb.append(fdeBtn('Later',null,()=>W.close()),fdeBtn('Restart now','pri',()=>{try{fsFlush()}catch(e){}setTimeout(()=>rdPost('power?action=reboot').catch(()=>{}),800)}));notify('Rudolf OS is installed','Remove the disc or USB drive, then restart.',{kind:'info'})}
  page(h,s,s2,bb);try{onDone&&onDone(!!warn)}catch(e){}}
 return W}

/* The recovery key of an encrypted install, shown in the install's window (B, its body), then typed back once (POST TEST with
   {"k"}, against the new drive's own keyslot), with "Show it again" until then: Install here's (above) and Install beside's
   (beside63.js, 1.6.4 Part 5, item 3). S.stage is "key" or "type" until it is checked (S.checked), so the window can ask before it
   closes; LAST draws the last page. The key is never kept by the page: the field is cleared once sent. */
async function fdeKeySteps(b,S,test,intro,last){
 const page=(...els)=>{b.replaceChildren(...els)};
 async function showKey(){S.stage='key';let key='';
  try{key=(await rd('install/recovery-key',{method:'POST'})).key||''}catch(e){key=''}
  const h=fdeEl('h3',null,'Your recovery key');h.style.margin='0 0 8px';
  const s=fdeEl('p',null,intro);
  const kd=fdeEl('div','fdekey',key||'The recovery key could not be read.');kd.style.cssText='font:600 18px/1.6 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em;padding:10px 12px;margin:6px 0 10px;border:1px solid var(--bd,#cbd5e1);border-radius:6px;user-select:all;word-break:break-all';
  const s2=fdeEl('p','msg','If both the passphrase and this key are lost, nobody can read the files again. Do not keep it in a file on this computer.');
  const bb=fdeBar(),nx=fdeBtn('I have written it down','pri fdenext',()=>typeKey());if(!key)nx.disabled=true;bb.append(nx);
  page(h,s,kd,s2,bb);key='';setTimeout(()=>{try{nx.focus()}catch(e){}},50)}
 function typeKey(){S.stage='type';
  const h=fdeEl('h3',null,'Check the recovery key');h.style.margin='0 0 8px';
  const s=fdeEl('p',null,'Type the recovery key you wrote down, to check it before you restart.');
  const [r,i]=fdeField('Recovery key','fderk','text');i.style.width='100%';i.style.fontFamily='ui-monospace,Menlo,Consolas,monospace';
  const em=fdeEl('div','msg fdem');em.style.color='#dc2626';
  const bb=fdeBar(),again=fdeBtn('Show it again','fdeagain',()=>{fdeWipe(i);showKey()}),ck=fdeBtn('Check','pri fdecheck',null);bb.append(again,ck);
  i.addEventListener('keydown',e=>{if(e.key=='Enter')ck.click()});
  ck.onclick=async()=>{em.textContent='';const v=fdeKeyNorm(i.value);if(!v){em.textContent='Type the recovery key.';return i.focus()}
   ck.disabled=again.disabled=true;
   try{await rd(test,{method:'POST',body:JSON.stringify({k:v})});fdeWipe(i);S.checked=true;last()}
   catch(e){ck.disabled=again.disabled=false;em.textContent=/does not open/i.test(e.message)?'That is not the recovery key shown: check what you wrote down, or show it again.':e.message;i.focus()}};
  page(h,s,r,em,bb);setTimeout(()=>{try{i.focus()}catch(e){}},50)}
 return showKey()}

/* ---------- Security Settings › Drive encryption ---------- */
async function fdeState(){if(!RD)return null;try{const j=await rd('crypt/status');return typeof j.encrypted=='boolean'?j:null}catch(e){return null}}
function fdeSecRow(c){
 if(!RD||c.querySelector('.fde64'))return;
 const box=fdeEl('div','fde64');
 box.innerHTML=ttUi`<h4 class='sh4'>Drive encryption</h4><p class='msg fdet' style='margin:2px 0 6px'></p><div class='fdel' style='font-size:13px;margin-bottom:6px'></div><div class='rmrow' style='justify-content:flex-start;gap:6px'></div>`;
 const v=c.querySelector('.v50'),fw=c.querySelector('.fw50'),at=v||fw;if(at&&at.nextSibling)c.insertBefore(box,at.nextSibling);else c.appendChild(box);
 const t=box.querySelector('.fdet'),ll=box.querySelector('.fdel'),row=box.querySelector('.rmrow');
 const line=(s,grey)=>{const d=fdeEl('div',null,s);if(grey)d.style.color='#6b7280';ll.appendChild(d)};
 const draw=async()=>{row.replaceChildren();ll.replaceChildren();const s=await fdeState();{const o=box.querySelector('.fdetpm');if(o)o.remove()}
  if(!s){t.textContent='Not available.';return}
  if(s.encrypted){t.textContent="On: Rudolf OS's partition is encrypted. Its passphrase is asked at every start; the recovery key opens it too.";
   line(`🔒 Rudolf OS's partition${s.part?' ('+s.part+')':''}: encrypted (LUKS2)`);line("🔒 Each account's folder: encrypted with its own password's key as well");
   line('Not encrypted: the start-up files, which are signed and checked instead.',1);
   const adm=isAdmin(),b1=fdeBtn('Change the passphrase…','fdepass',()=>fdePassDlg()),b2=fdeBtn('Check the recovery key…','fderec',()=>fdeRecDlg());b1.disabled=b2.disabled=!adm;row.append(b1,b2);
   if(!adm)row.append(fdeEl('span','msg',' An administrator can change these.'));
   fdeTpmRows(box,s.tpm,adm)}
  else{t.textContent="Off: Rudolf OS's partition is not encrypted. Each account's folder is still encrypted with its own password's key.";
   line("○ Rudolf OS's partition: not encrypted");line("🔒 Each account's folder: encrypted with its own password's key");
   line('The whole disk can be encrypted only when Rudolf OS is installed: Update and recovery › Install Rudolf OS on this computer, with Encrypt the whole disk.',1)}};
 box.__draw=draw;draw()}
/* (1.6.4 Part 4, item 5: the TPM with a PIN; built by Claude in Freebuff's place on rudolfd's crypt/status "tpm", crypt/tpm-pin and
   crypt/tpm-off) Under the passphrase's buttons, when crypt/status's tpm says a chip answers (or a PIN is set): what it does, its state
   and its buttons. An administrator's buttons, greyed for a standard account. */
const FDE_PIN=/^[0-9]{6,12}$/;
function fdeTpmRows(box,t,adm){
 const old=box.querySelector('.fdetpm');if(old)old.remove();
 if(!t||typeof t!='object'||!(t.chip||t.pin))return;
 const d=fdeEl('div','fdetpm');d.style.marginTop='12px';
 const h=fdeEl('div','fdetpmh','Unlock with the TPM and a PIN');h.style.cssText='font-size:13px;font-weight:600';
 const ll=fdeEl('div','fdetpml');ll.style.cssText='font-size:13px';
 const line=(s,grey)=>{const e=fdeEl('div',null,s);if(grey)e.style.color='#6b7280';ll.appendChild(e)};
 const row=fdeEl('div','rmrow fdetpmb');row.style.cssText='justify-content:flex-start;gap:6px';
 const btn=(l,cls,f)=>{const b=fdeBtn(l,cls,f);b.disabled=!adm;row.append(b)};
 const st=String(t.state||'none');
 if(!t.pin){line('Off: the passphrase is asked at every start.');
  line("On, the TPM opens the disk at start-up with a PIN of 6 to 12 digits, while Secure Boot's settings and keys stay as they were when the PIN was set. The passphrase and the recovery key still open it.",1);
  btn('Set a PIN…','fdepin',()=>fdePinDlg('set'))}
 else if(st=='changed'){line('Secure Boot changed since the PIN was set: the PIN is not used until it is set again. The passphrase opens the disk meanwhile.');
  btn('Set the PIN again…','fdepin',()=>fdePinDlg('again'));btn('Stop using the PIN…','fdepinoff',()=>fdePinOffDlg())}
 else if(st=='locked'){line('The TPM is not taking PINs for a while, after too many wrong ones. The passphrase opens the disk meanwhile.');
  btn('Stop using the PIN…','fdepinoff',()=>fdePinOffDlg())}
 else if(st=='nochip'||!t.chip){line('The TPM does not answer, so the PIN cannot be used. The passphrase opens the disk.');
  btn('Stop using the PIN…','fdepinoff',()=>fdePinOffDlg())}
 else if(st=='unbound'){line("On, but not tied to Secure Boot: this computer's TPM holds no SHA-256 measurement of it, so the PIN opens the disk whatever Secure Boot is set to.");
  line("The passphrase and the recovery key still open the disk. If the firmware's settings have SHA-256 for the TPM, turn it on and set the PIN again.",1);
  btn('Stop using the PIN…','fdepinoff',()=>fdePinOffDlg())}
 else{line('On: the PIN is asked at every start. The passphrase and the recovery key still open the disk.');
  if(typeof t.left=='number'&&t.left>=0)line(`Wrong PINs the TPM still takes before it stops for a while: ${t.left}.`,1);
  btn('Change the PIN…','fdepin',()=>fdePinDlg('change'));btn('Stop using the PIN…','fdepinoff',()=>fdePinOffDlg())}
 d.append(h,ll,row);box.appendChild(d)}
const fdeRedraw=()=>document.querySelectorAll('.fde64').forEach(b=>{try{b.__draw&&b.__draw()}catch(e){}});
/* Set a PIN… / Set the PIN again… / Change the PIN… (the current passphrase or the recovery key, the PIN twice) */
function fdePinDlg(mode){
 if(!RD||!isAdmin())return notify('Drive encryption','An administrator can set the PIN.',{kind:'error'}),null;
 const ti=mode=='again'?'Set the PIN again':mode=='change'?'Change the PIN':'Set a PIN';
 const W=win(ti,'🔢',480,420),b=W.body;b.style.padding='14px';b.classList.add('fde64n');
 const s=fdeEl('p',null,mode=='again'?"Secure Boot changed since the PIN was set. Setting it again seals it to Secure Boot as it is now: the TPM opens the disk with the PIN only while that stays the same.":"The TPM opens Rudolf OS's partition at start-up with this PIN, only while Secure Boot's settings and keys stay as they are now. The passphrase and the recovery key still open it.");
 const [r0,c0]=fdeField('Passphrase or recovery key','fdecur'),[r1,n1]=fdeField('PIN','fdepin1'),[r2,n2]=fdeField('Again','fdepin2');
 [n1,n2].forEach(i=>{i.inputMode='numeric';i.maxLength=12});
 const nt=fdeEl('div','msg','6 to 12 digits. After a few wrong PINs the TPM stops taking them for a while.'),m=fdeEl('div','msg fdem');m.style.color='#dc2626';
 const bar=fdeBar(),cl=fdeBtn('Close',null,()=>W.close()),go=fdeBtn(mode=='set'?'Set the PIN':mode=='again'?'Set it again':'Change','pri fdego',null);bar.append(cl,go);
 b.append(s,r0,r1,r2,nt,m,bar);W.onclose=()=>{fdeWipe(c0,n1,n2)};setTimeout(()=>{try{c0.focus()}catch(e){}},50);
 [c0,n1,n2].forEach(i=>i.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()}));
 go.onclick=async()=>{m.textContent='';const cur=fdeKeyNorm(c0.value),a=n1.value;
  if(!cur){m.textContent='Type the current passphrase, or the recovery key.';return c0.focus()}
  if(!FDE_PIN.test(a)){m.textContent='A PIN is 6 to 12 digits.';return n1.focus()}
  if(a!==n2.value){m.textContent='The two PINs are not the same.';n2.value='';return n2.focus()}
  if(!await elevate("Unlock Rudolf OS's encrypted drive with the TPM and a PIN",{fresh:'crypt/tpm-pin'}))return;
  go.disabled=true;m.style.color='';m.textContent='Sealing the PIN in the TPM…';
  try{await rd('crypt/tpm-pin',{method:'POST',body:JSON.stringify({k:cur,pin:a})});fdeWipe(c0,n1,n2);
   notify('Drive encryption','The PIN is set: it is asked at every start. The passphrase and the recovery key still open the disk.',{kind:'info'});try{logEvt('sys',`${USER.n} set the TPM's PIN of Rudolf OS's encrypted drive`)}catch(e){}W.close();fdeRedraw()}
  catch(e){go.disabled=false;m.style.color='#dc2626';fdeWipe(c0);m.textContent=/does not open/i.test(e.message)?'That passphrase or recovery key does not open the disk. Nothing was changed.':e.message;c0.focus()}};
 return W}
/* Stop using the PIN… (the passphrase or the recovery key) */
function fdePinOffDlg(){
 if(!RD||!isAdmin())return notify('Drive encryption','An administrator can stop using the PIN.',{kind:'error'}),null;
 const W=win('Stop using the PIN','🔢',480,300),b=W.body;b.style.padding='14px';b.classList.add('fde64o');
 const s=fdeEl('p',null,"The PIN is taken out of Rudolf OS's partition: the passphrase is asked at every start again. The recovery key still opens it.");
 const [r0,c0]=fdeField('Passphrase or recovery key','fdecur');
 const m=fdeEl('div','msg fdem');m.style.color='#dc2626';
 const bar=fdeBar(),cl=fdeBtn('Close',null,()=>W.close()),go=fdeBtn('Stop using the PIN','pri fdego',null);bar.append(cl,go);
 b.append(s,r0,m,bar);W.onclose=()=>{fdeWipe(c0)};setTimeout(()=>{try{c0.focus()}catch(e){}},50);
 c0.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()});
 go.onclick=async()=>{m.textContent='';const cur=fdeKeyNorm(c0.value);
  if(!cur){m.textContent='Type the passphrase, or the recovery key.';return c0.focus()}
  if(!await elevate("Stop unlocking Rudolf OS's encrypted drive with the TPM and a PIN",{fresh:'crypt/tpm-off'}))return;
  go.disabled=true;
  try{await rd('crypt/tpm-off',{method:'POST',body:JSON.stringify({k:cur})});fdeWipe(c0);
   notify('Drive encryption','The PIN is no longer used: the passphrase is asked at every start.',{kind:'info'});try{logEvt('sys',`${USER.n} stopped using the TPM's PIN of Rudolf OS's encrypted drive`)}catch(e){}W.close();fdeRedraw()}
  catch(e){go.disabled=false;fdeWipe(c0);m.textContent=/does not open/i.test(e.message)?'That passphrase or recovery key does not open the disk. Nothing was changed.':e.message;c0.focus()}};
 return W}
/* Change the passphrase… (the current passphrase or the recovery key, the new one twice) */
function fdePassDlg(){
 if(!RD||!isAdmin())return notify('Drive encryption','An administrator can change the passphrase.',{kind:'error'}),null;
 const W=win('Change the passphrase','🔒',480,380),b=W.body;b.style.padding='14px';b.classList.add('fde64p');
 const s=fdeEl('p',null,"The passphrase asked at every start, before Rudolf OS starts. The recovery key is kept: it still opens the disk.");
 const [r0,c0]=fdeField('Passphrase or recovery key','fdecur'),[r1,n1]=fdeField('New passphrase','fden1'),[r2,n2]=fdeField('Again','fden2');
 const nt=fdeEl('div','msg',`At least ${FDE_MIN} characters.`),m=fdeEl('div','msg fdem');m.style.color='#dc2626';
 const bar=fdeBar(),cl=fdeBtn('Close',null,()=>W.close()),go=fdeBtn('Change','pri fdego',null);bar.append(cl,go);
 b.append(s,r0,r1,r2,nt,m,bar);W.onclose=()=>{fdeWipe(c0,n1,n2)};setTimeout(()=>{try{c0.focus()}catch(e){}},50);
 [c0,n1,n2].forEach(i=>i.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()}));
 go.onclick=async()=>{m.textContent='';const cur=fdeKeyNorm(c0.value),a=n1.value;
  if(!cur){m.textContent='Type the current passphrase, or the recovery key.';return c0.focus()}
  if(a.length<FDE_MIN){m.textContent=`The new passphrase is too short: at least ${FDE_MIN} characters.`;return n1.focus()}
  if(/[\r\n]/.test(a)){m.textContent='The passphrase is one line.';return n1.focus()}
  if(a!==n2.value){m.textContent='The two new passphrases are not the same.';n2.value='';return n2.focus()}
  if(!await elevate("Change the passphrase of Rudolf OS's encrypted drive",{fresh:'crypt/passphrase'}))return;
  go.disabled=true;
  try{await rd('crypt/passphrase',{method:'POST',body:JSON.stringify({k:cur,new:a})});fdeWipe(c0,n1,n2);
   notify('Drive encryption','The passphrase is changed. The recovery key still opens the disk.',{kind:'info'});try{logEvt('sys',`${USER.n} changed the passphrase of Rudolf OS's encrypted drive`)}catch(e){}W.close()}
  catch(e){go.disabled=false;fdeWipe(c0);m.textContent=/does not open/i.test(e.message)?'That passphrase or recovery key does not open the disk. Nothing was changed.':e.message;c0.focus()}};
 return W}
/* Check the recovery key… (nothing changed) */
function fdeRecDlg(){
 if(!RD||!isAdmin())return notify('Drive encryption','An administrator can check the recovery key.',{kind:'error'}),null;
 const W=win('Check the recovery key','🔑',480,280),b=W.body;b.style.padding='14px';b.classList.add('fde64r');
 const s=fdeEl('p',null,"Type the recovery key you wrote down. Nothing is changed: this only checks that it opens Rudolf OS's partition.");
 const [r,i]=fdeField('Recovery key','fderk','text');i.style.width='100%';i.style.fontFamily='ui-monospace,Menlo,Consolas,monospace';
 const m=fdeEl('div','msg fdem'),bar=fdeBar(),cl=fdeBtn('Close',null,()=>W.close()),go=fdeBtn('Check','pri fdego',null);bar.append(cl,go);
 b.append(s,r,m,bar);W.onclose=()=>{fdeWipe(i)};setTimeout(()=>{try{i.focus()}catch(e){}},50);
 i.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()});
 go.onclick=async()=>{m.textContent='';m.style.color='#dc2626';const v=fdeKeyNorm(i.value);if(!v){m.textContent='Type the recovery key.';return i.focus()}
  go.disabled=true;
  try{await rd('crypt/test-recovery',{method:'POST',body:JSON.stringify({k:v})});fdeWipe(i);m.style.color='#16a34a';m.textContent="✓ It opens Rudolf OS's partition. Keep it where it is, away from this computer."}
  catch(e){m.textContent=/does not open/i.test(e.message)?'✗ That key does not open it. Check what you wrote down.':e.message}
  go.disabled=false};
 return W}

if(typeof updPanel=='function')updPanel=__after(updPanel,function(c){if(typeof RD=='undefined'||!RD)return;try{fdeInstRow(c)}catch(e){console.warn('fde64',e)}},'fde64.js');
if(typeof secPanelS=='function')secPanelS=__after(secPanelS,function(c,W){try{fdeSecRow(c)}catch(e){console.warn('fde64',e)}},'fde64.js');
