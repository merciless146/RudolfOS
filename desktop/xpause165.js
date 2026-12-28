/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 8): a long copy paused. "Pause" beside Cancel in the progress window (xfer61.js xfJob), then "Go on":
   - It stops after the piece in hand: 8 MB of a large file on its way to a drive, what was read of one on its way into the home, the file where rudolfd copies
     a file as one. What was copied is kept, and the time left starts anew. Nothing is held open meanwhile: no request, no file on the drive, no lock on the save, so
     other transfers go on, and a drive can be taken out safely. Going on, a large file is read from where it stopped (Range).
   - What a pause makes likelier than a transfer that only runs: hours go by, and people and programs do things meanwhile. So, once one was paused:
     a file that was in the middle is compared by its SHA-256 with its source when it is whole; a name taken meanwhile is not written over; a move's original
     that changed meanwhile, or got something new in it, stays; and Cancel takes away only what the transfer itself put there, and only as it put it.
   - Two transfers never write to one name (xpClaim): the first paused, its half file is not in any list, and the second took the same name.
   - Pause is greyed while there is one step that cannot be stopped halfway: what is there being counted, a large file copied or compared by rudolfd in one
     request, the originals of a move taken away.
   Sleep, sign-out, shutting down and a drive taken out do to a paused transfer what they do to a running one; the window says so. Names of files are text. */
const XP_ROWS=`Pause|Pausar|Pausar|Pause|Anhalten|Пауза|暂停|一時停止|일시 중지
Go on|Continuar|Continuar|Continuer|Fortsetzen|Продолжить|继续|続行|계속
Paused: {w}|En pausa: {w}|Em pausa: {w}|En pause : {w}|Angehalten: {w}|Пауза: {w}|已暂停：{w}|一時停止中: {w}|일시 중지됨: {w}
Pausing…|Pausando…|Pausando…|Mise en pause…|Wird angehalten…|Приостановка…|正在暂停…|一時停止しています…|일시 중지하는 중…
What was copied is kept. Signing out or shutting down stops the transfer.|Lo copiado se conserva. Cerrar sesión o apagar detiene la transferencia.|O que foi copiado é mantido. Sair da conta ou desligar interrompe a transferência.|Ce qui est copié est gardé. Se déconnecter ou éteindre arrête le transfert.|Kopiertes bleibt erhalten. Abmelden oder Herunterfahren beendet den Vorgang.|Скопированное сохранено. Выход или выключение прервёт передачу.|已复制的内容会保留。注销或关机会停止传输。|コピー済みの分は残ります。サインアウトや電源オフで転送は中止されます。|복사된 내용은 유지됩니다. 로그아웃하거나 종료하면 전송이 중지됩니다.
This step cannot be paused.|Este paso no se puede pausar.|Esta etapa não pode ser pausada.|Cette étape ne peut pas être mise en pause.|Dieser Schritt lässt sich nicht anhalten.|Этот шаг нельзя приостановить.|此步骤无法暂停。|この処理は一時停止できません。|이 단계는 일시 중지할 수 없습니다.
a file of that name came there meanwhile|entretanto apareció allí un archivo con ese nombre|entretanto surgiu lá um arquivo com esse nome|un fichier de ce nom y est apparu entre-temps|inzwischen gibt es dort eine Datei dieses Namens|за это время там появился файл с таким именем|其间那里出现了同名文件|その間に同じ名前のファイルができました|그사이 같은 이름의 파일이 생김
it changed while the transfer was paused|cambió mientras la transferencia estaba en pausa|mudou enquanto a transferência estava em pausa|il a changé pendant la pause|sie wurde während der Pause geändert|он изменился во время паузы|在暂停期间已更改|一時停止中に変更されました|일시 중지된 동안 변경됨
Changed while the transfer was paused, so the original was kept: {w}|Cambió durante la pausa, así que se conservó el original: {w}|Mudou durante a pausa, então o original foi mantido: {w}|Modifié pendant la pause, l’original a donc été gardé : {w}|Während der Pause geändert, daher blieb das Original: {w}|Изменено во время паузы, поэтому оригинал оставлен: {w}|暂停期间有更改，因此保留了原件：{w}|一時停止中に変更されたため、元のものを残しました: {w}|일시 중지된 동안 변경되어 원본을 그대로 두었습니다: {w}
Changed or added while the transfer was paused, so it was left there: {w}|Cambió o se añadió durante la pausa, así que se dejó allí: {w}|Mudou ou foi adicionado durante a pausa, então ficou lá: {w}|Modifié ou ajouté pendant la pause, donc laissé sur place : {w}|Während der Pause geändert oder hinzugefügt, daher dort gelassen: {w}|Изменено или добавлено во время паузы, поэтому оставлено там: {w}|暂停期间更改或添加，因此留在原处：{w}|一時停止中に変更または追加されたため、そこに残しました: {w}|일시 중지된 동안 변경되거나 추가되어 그대로 두었습니다: {w}`;
XP_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
{const st=document.createElement('style');st.textContent=`.xfw .xfh{opacity:.8;font-size:12px;line-height:1.3}html body .win .body.xfw .xfp[aria-disabled=true]{opacity:.42;cursor:default}html body .win .body.xfw .xfp[aria-disabled=true]:hover{filter:none}`;document.head.appendChild(st)}
/* ---------- a job that can be paused (xfJob) ----------
   gate(): waited for where a transfer may stop: at once when it is not paused; true when it was. before(), when the transfer has one, is waited for first (what was
   copied is written). held: how often it stopped. busy(f): a step that cannot be paused */
function xpJob(j){let L=[];const wake=()=>{const l=L;L=[];l.forEach(f=>f())};j.paused=j.still=false;j.held=0;j.one=0;j.bt=j.t0;j.bb=0;j.before=null;j.onStill=null;j.ac.signal.addEventListener('abort',wake);
 j.pause=v=>{v=!!v;if(j.end||j.cancel||v==j.paused||v&&(j.one>0||!j.N))return;j.paused=v;if(!v){const s=j.still;j.still=false;j.bt=Date.now();j.bb=j.bytes;wake();if(s&&j.onStill)j.onStill(false)}j.draw()};
 j.gate=async()=>{let w=false;while(j.paused&&!j.cancel){if(!w){w=true;j.held++;if(j.before)try{await j.before()}catch(e){console.warn('pause',e)}if(!j.paused||j.cancel)break;if(!j.still){j.still=true;j.draw();if(j.onStill)j.onStill(true)}}await new Promise(r=>L.push(r))}return w};
 j.busy=async f=>{j.one++;j.draw();try{return await f()}finally{j.one--;j.draw()}};return j}
/* its button and its words, in the progress window's body B (made there by xfJob; drawn by j.draw) */
function xpDraw(j,W){const q=s=>W.body.querySelector(s),b=q('.xfp'),h=q('.xfh'),set=(e,t)=>{if(e.textContent!==t)e.textContent=t};if(!b)return;
 const on=j.pausable&&!j.end&&!j.cancel,no=!j.paused&&(j.one>0||!j.N);b.hidden=!on;h.hidden=!on||!j.paused;if(!on)return;
 set(b,T_(j.paused?'Go on':'Pause'));if(no)b.setAttribute('aria-disabled','true');else b.removeAttribute('aria-disabled');b.title=no?T_('This step cannot be paused.'):'';
 set(h,T_('What was copied is kept. Signing out or shutting down stops the transfer.'));
 const t=j.still?xlT('Paused: {w}',{w:j.title}):j.title;set(q('.xft'),t);if(j.said!==t){j.said=t;W.setTitle(t)}if(j.paused&&!j.still)set(q('.xfn'),T_('Pausing…'))}
/* ---------- one name, one transfer ----------
   P, a path a file is about to be written to on a drive: a function that gives the name free again, or null when another transfer writes there (in another window
   too: each is a page of its own on the native desktop). A and a are one name: FAT and NTFS see no difference */
const XPW=new Set();
async function xpClaim(p){const k=String(p).toLowerCase();if(XPW.has(k))return null;XPW.add(k);let off=null;
 if(navigator.locks&&navigator.locks.request){const got=await new Promise(r=>{try{navigator.locks.request('rudolf-xfer:'+k,{ifAvailable:true},l=>l?new Promise(d=>{off=d;r(true)}):r(false)).catch(()=>r(true))}catch(e){r(true)}});if(!got){XPW.delete(k);return null}}
 return()=>{XPW.delete(k);if(off)off()}}
/* ---------- what happened meanwhile ---------- */
/* P of a drive is still a name nothing has; else, or when that cannot be known, an error: fs/write would go over it */
async function xpFree(p){let a=await rrThere(p);if(a===null){const l=await xfRList(xfRParent(p));if(l)a=l.some(i=>i.name==p.split('/').pop())}
 if(a!==false)throw new Error(T_(a?'a file of that name came there meanwhile':'the system did not answer'))}
/* before a pause: what the transfer JOBS (xfRun's) put into the home is written there, and how it looks is kept (f.lk); how the originals in the home look (f.sw) */
async function xpBefore(jobs,toC){if(toC){fsSave();await rpSettle();for(const it of jobs)for(const f of it.files)if(f.at&&!f.lk)f.lk=rpLook(f.at)}
 for(const it of jobs)if(it.s.s=='C'&&!it.renamed)for(const f of it.files)if(!f.sw)f.sw=node(f.cp)===f.v?rpLook(f.cp):{v:f.v,ver:null}}
const xpCount=v=>{let n=0;for(const k in v){n++;if(isDir(v[k]))n+=xpCount(v[k])}return n};
/* is the original of IT still what was copied: every file of it, and nothing more in it */
async function xpStill(it){const s=it.s;if(s.s=='C'){const v=node(s.p);if(v==null)return true;if(isDir(v)!=!!it.dir)return false;return it.files.every(f=>!f.sw||rpStill(f.cp,f.sw))&&(!it.dir||xpCount(v)==it.files.length+it.dirs.length)}
 if(s.s!='R')return true;const at=xfRJoin(s.base,s.name),same=(i,f)=>!i||(+i.size||0)==f.size&&(+i.mtime||0)==(f.mtime||0);
 if(!it.dir){const l=await xfRList(s.base);return!!l&&same(l.find(i=>i.name==s.name),it.files[0])}
 let t;try{t=await xfTree(at)}catch(e){return false}const m=new Map(t.filter(i=>!i.dir).map(i=>[xfRJoin(at,i.p),i]));return m.size<=it.files.length&&it.files.every(f=>same(m.get(f.src),f))}
/* a move that was paused, then stopped: only what it put there goes, and only as it put it. → the names of what stays */
async function xpBack(jobs,dest){const left=[];
 for(const it of jobs.slice().reverse()){if(it.renamed||!it.on)continue;const top=it.dir?[...it.dirs].sort((a,b)=>b.length-a.length).map(d=>[it.top,...d]).concat([[it.top]]):[];
  if(dest.s=='C'){for(const f of it.files){if(!f.at)continue;const P=dirOf(f.at),k=f.at.at(-1);if(!isDir(P)||!rpOwn(P,k))continue;if(!f.lk||rpStill(f.at,f.lk))delete P[k];else left.push(pName(f.at))}
   if(top.length){fsSave();await rpSettle()}
   for(const d of top){const p=[...it.to,...d],v=node(p);if(!isDir(v))continue;if(!Object.keys(v).length&&!(typeof hdUnread=='function'&&hdUnread(v))&&await rpBare(p)){delete dirOf(p)[p.at(-1)];if(d.length>1||it.dirs.length){fsSave();await rpSettle()}}else if(d.length==1)left.push(it.top)}continue}
  const at=xfRJoin(it.to,it.top);let m=null;try{m=it.dir?new Map((await xfTree(at)).map(i=>[xfRJoin(at,i.p),i])):new Map(((await xfRList(it.to))||[]).map(i=>[xfRJoin(it.to,i.name),i]))}catch(e){}
  /* (f.z: when it was whole. A file changed since has a later time than that; one copied has its source's, or where a place keeps none, one before it) */
  for(const f of it.files){if(!f.out)continue;const i=m&&m.get(f.out);if(m&&!i)continue;
   if(i&&(+i.size||0)==f.size&&(Math.abs((+i.mtime||0)-f.mtime)<=2000||(+i.mtime||0)<=f.z+2000)&&await rrRm(f.out))continue;left.push(f.out.split('/').pop())}
  for(const d of top)if(!await rrRm(xfRJoin(it.to,d.join('/')))&&d.length==1)left.push(it.top)}
 return[...new Set(left)]}
