/* 1.6.5 (docs/plan-1.6.5.md Part 10, item 1): the services inside Debian in Task Manager's System tab, below Rudolf OS's own: what was started since
   Debian started and what starts with it, each with its state, Stop and Restart (or Start). rudolfd asks Debian (debian/services) and never
   starts it for this; with no service there is nothing to see here. One of Debian's root's needs an administrator, whom rudolfd asks for by itself
   (elevate, fresh: debian/service), as the Terminal wants sudo; one of the person's own (systemctl --user) needs nobody.
   A service's name and description are its package's words: text (textContent), never HTML. Native's: iso/sys/apps/taskmgr-debsvc.inc, which
   shows the same and takes its words from DSV_ROWS (mktaskmgr.py). Tests: iso/qt/shell2/debsvc165_t.js, iso/qt/native/debsvc165_t.sh.
   (English|es|pt|fr|de|ru|zh|ja|ko; {S}: the service) */
const DSV_ROWS=`Services in Debian|Servicios en Debian|Serviços no Debian|Services dans Debian|Dienste in Debian|Службы в Debian|Debian 中的服务|Debian のサービス|Debian의 서비스
Running|En ejecución|Em execução|En cours d’exécution|Läuft|Работает|正在运行|実行中|실행 중
Not running|Detenido|Parado|Arrêté|Läuft nicht|Не работает|未运行|停止中|실행 안 함
Starting|Iniciándose|Iniciando|Démarrage|Startet|Запускается|正在启动|開始しています|시작하는 중
Stopping|Deteniéndose|Parando|Arrêt en cours|Wird beendet|Останавливается|正在停止|停止しています|중지하는 중
Failed|Error|Falhou|Échec|Fehlgeschlagen|Сбой|失败|失敗|실패
Finished|Terminado|Concluído|Terminé|Fertig|Завершено|已完成|完了|완료
Waiting for its time|En espera de su hora|À espera da hora|En attente de son heure|Wartet auf seine Zeit|Ждёт своего времени|等待预定时间|予定の時刻を待っています|예정된 시간을 기다리는 중
Restart|Reiniciar|Reiniciar|Redémarrer|Neu starten|Перезапустить|重新启动|再起動|다시 시작
starts with Debian|se inicia con Debian|inicia com o Debian|démarre avec Debian|startet mit Debian|запускается с Debian|随 Debian 启动|Debian と同時に開始|Debian과 함께 시작
yours|suyo|seu|à vous|Ihrer|ваша|您的|あなたの|내 서비스
Stop “{S}” in Debian?|¿Detener «{S}» en Debian?|Parar “{S}” no Debian?|Arrêter « {S} » dans Debian ?|„{S}“ in Debian beenden?|Остановить «{S}» в Debian?|要停止 Debian 中的“{S}”吗？|Debian の「{S}」を停止しますか？|Debian의 “{S}”을(를) 중지할까요?
Start “{S}” in Debian?|¿Iniciar «{S}» en Debian?|Iniciar “{S}” no Debian?|Démarrer « {S} » dans Debian ?|„{S}“ in Debian starten?|Запустить «{S}» в Debian?|要启动 Debian 中的“{S}”吗？|Debian の「{S}」を開始しますか？|Debian의 “{S}”을(를) 시작할까요?
Restart “{S}” in Debian?|¿Reiniciar «{S}» en Debian?|Reiniciar “{S}” no Debian?|Redémarrer « {S} » dans Debian ?|„{S}“ in Debian neu starten?|Перезапустить «{S}» в Debian?|要重新启动 Debian 中的“{S}”吗？|Debian の「{S}」を再起動しますか？|Debian의 “{S}”을(를) 다시 시작할까요?
It is still stopping: a service may take its time.|Aún se está deteniendo: un servicio puede tardar.|Ainda está parando: um serviço pode demorar.|L’arrêt est encore en cours : un service peut prendre son temps.|Er wird noch beendet: Ein Dienst kann dafür Zeit brauchen.|Она ещё останавливается: службе может понадобиться время.|仍在停止：服务可能需要一些时间。|まだ停止中です。サービスによっては時間がかかります。|아직 중지하는 중입니다. 서비스에 따라 시간이 걸릴 수 있습니다.
That did not work: {S}|No funcionó: {S}|Não funcionou: {S}|Cela n’a pas fonctionné : {S}|Das hat nicht geklappt: {S}|Не получилось: {S}|未成功：{S}|うまくいきませんでした: {S}|작동하지 않았습니다: {S}
Debian did not name all of its services.|Debian no indicó todos sus servicios.|O Debian não indicou todos os seus serviços.|Debian n’a pas indiqué tous ses services.|Debian hat nicht alle seine Dienste genannt.|Debian назвал не все свои службы.|Debian 未列出其所有服务。|Debian はすべてのサービスを示しませんでした。|Debian이 모든 서비스를 알려 주지 않았습니다.`;
DSV_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
const dsvName=s=>s.unit.replace(/\.service$/,'');
const dsvSay=(en,s)=>T_(en).replace('{S}',()=>s);
/* what it does now; on: it can be stopped; busy: it is between two states, and looked at again soon */
const dsvState=s=>s.active=='failed'?['Failed',0]:s.active=='activating'?['Starting',1,1]:s.active=='deactivating'?['Stopping',0,1]:s.active=='active'||s.active=='reloading'?[s.sub=='waiting'?'Waiting for its time':s.sub=='exited'||s.sub=='elapsed'?'Finished':'Running',1]:['Not running',0];
/* BOX, empty: filled when rudolfd answers, and again after each change while it is shown */
async function dsvFill(BOX,n){let j;try{j=await rd('debian/services')}catch(e){return}   /* (no Debian, an older rudolfd, the folder still locked: nothing to show) */
 if(!BOX.isConnected)return;const L=Array.isArray(j.services)?j.services.filter(s=>s&&typeof s.unit=='string'):[];BOX.replaceChildren();if(!L.length&&!j.incomplete)return;
 const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};BOX.append(el('h4','sh4','Services in Debian'));const t=el('table','tmt');let busy=false;
 for(const s of L){const[w,on,b]=dsvState(s),r=t.insertRow(),c=r.insertCell();busy=busy||!!b;r.dataset.unit=s.unit;
  c.append(el('b','',dsvName(s)));const d=r.insertCell();d.style.color='var(--mut)';if(s.desc&&s.desc!=s.unit)d.append(el('span','',s.desc));if(s.own){if(d.firstChild)d.append(' · ');d.append(el('span','','yours'))}
  const q=r.insertCell();q.append(el('span','',w));if(s.enabled){q.append(' · ');q.append(el('span','','starts with Debian'))}
  const k=r.insertCell();k.style.whiteSpace='nowrap';for(const[x,op]of on?[['Stop','stop'],['Restart','restart']]:b?[]:[['Start','restart']]){const bt=el('button','',x);bt.dataset.op=op;bt.onclick=()=>dsvDo(BOX,s,op,x);if(k.firstChild)k.append(' ');k.append(bt)}}
 BOX.append(t);if(j.incomplete)BOX.append(el('div','msg','Debian did not name all of its services.'));
 if(busy&&(n||0)<60)setTimeout(()=>{if(BOX.isConnected)dsvFill(BOX,(n||0)+1)},2000)}
async function dsvDo(BOX,s,op,x){const nm=dsvName(s);if(!s.own&&!await elevate(dsvSay(x+' “{S}” in Debian?',nm),{fresh:'debian/service'}))return;
 BOX.querySelectorAll('button').forEach(b=>b.disabled=true);
 try{const r=await(s.own?rdPost('debian/service-own?do='+op+'&unit='+encodeURIComponent(s.unit)):rdPost('debian/service?do='+op+'&unit='+encodeURIComponent(s.unit)));if(r.message=='busy')notify(nm,T_('It is still stopping: a service may take its time.'),{toast:4000})}
 catch(e){notify(nm,dsvSay('That did not work: {S}',e.message),{kind:'error'})}
 if(BOX.isConnected)dsvFill(BOX)}
/* tm26.js, the System tab: its place */
function dsvBox(B){if(typeof RD=='undefined'||!RD)return;const d=document.createElement('div');d.className='dsv';B.appendChild(d);dsvFill(d)}
