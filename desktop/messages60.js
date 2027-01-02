/* ===== Rudolf OS 1.6.0 (docs/plan-1.6.0.md Part 6): Messages, text messages (SMS) through the cellular modem =====
   Conversations by number, read and send, delivery reports (Sent, Delivered), long messages and any language (the
   modem splits them into parts: the count shown while typing), notifications for new messages (rudolfd's mobile/notes,
   the same on the native desktop; with the desktop locked, the sender and "New message" only, unless an administrator
   allowed the text). The modem keeps a message only until it is copied into the signed-in account's folder
   (.rudolf/messages.json, in the encrypted folder when "Encrypt my data" is on; the page's own storage for an account
   that is not on the drive), then it is deleted from the modem. MMS (pictures) is left out. */
const MSGF='.rudolf/messages.json';
let MSG={db:null,acct:'',busy:0,W:null,cur:null,t:0};
/* the number as one conversation: spaces, dashes and brackets out */
const msgNum=n=>String(n||'').replace(/[\s()\-]/g,'');
/* GSM-7 or UCS-2, and the parts a text takes (160/153, 70/67) */
const MSG_G7=/^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà\^{}\\\[~\]|€]*$/;
function msgParts(t){const n=[...String(t||'')].length,g=MSG_G7.test(t||'');return{n,g,parts:!n?0:g?(n<=160?1:Math.ceil(n/153)):(n<=70?1:Math.ceil(n/67))}}
async function msgLoad(){const a=typeof uid=='function'?uid():'';if(MSG.db&&MSG.acct==a)return MSG.db;let d=null;
 if(typeof hdOn=='function'&&hdOn()){try{d=JSON.parse(new TextDecoder().decode(await hdRead(MSGF)))}catch(e){d=null}}else{try{d=ld('bd95msg:'+a,null)}catch(e){}}
 MSG.db=d&&d.convs?d:{v:1,convs:{}};MSG.acct=a;return MSG.db}
/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 8): on Native every app's window is a page with its own MSG.db, read once, and every page
   copies the modem's new messages in (mobile/notes' 💬, then deletes them from the modem): a save wrote the whole of this page's
   copy, so a window holding an older one dropped a message another had copied in (gone from the modem too) or sent, and put back
   "unread" and "sent" over "delivered". A save now joins the kept conversations first: no message is ever left out (none is
   deleted anywhere), read stays read, and a message's state only goes forward. */
const MSG_RANK={sending:0,unknown:1,sent:2,failed:3,delivered:4};
const msgSame=(a,b)=>a.key&&b.key?a.key==b.key:a.dir==b.dir&&a.text==b.text&&(a.dir=='in'?Math.abs((+a.time||0)-(+b.time||0))<2000:a.time==b.time&&String(a.modem||'')==String(b.modem||''));
function msgJoin(db,kept){if(!kept||!kept.convs||typeof kept.convs!='object'||Array.isArray(kept.convs))return db;
 for(const num of Object.keys(kept.convs)){const K=kept.convs[num];if(!Array.isArray(K))continue;const C=db.convs[num]||(db.convs[num]=[]);let add=0;
  for(const k of K){if(!k||typeof k!='object')continue;const e=C.find(x=>msgSame(x,k));
   if(!e){C.push(Object.assign({},k));add=1;continue}
   if(!k.unread)delete e.unread;if(k.sms!=null&&e.sms==null)e.sms=k.sms;if(k.left)e.left=1;
   if(k.state&&(MSG_RANK[k.state]||0)>(MSG_RANK[e.state]||0)){e.state=k.state;if(k.why)e.why=k.why;else delete e.why}}
  if(add)C.sort((a,b)=>(+a.time||0)-(+b.time||0))}
 return db}
/* (whose messages and whose home are settled before the wait: another account signing in while the kept ones are read gets none of them) */
async function msgSave(){const disk=typeof hdOn=='function'&&hdOn(),db=MSG.db,a=MSG.acct,home=disk?HD.acct:'',q=disk?hdQ():'';let kept=null;
 if(typeof uid=='function'&&uid()!=a)throw new Error('Another account is signed in: the messages were not saved.');
 try{kept=disk?JSON.parse(new TextDecoder().decode(await hdRead(MSGF,home))):ld('bd95msg:'+a,null)}catch(e){kept=null}
 msgJoin(db,kept);const b=JSON.stringify(db);
 if(disk)await rd('home/write?'+q+'&path='+encodeURIComponent(MSGF)+'&mkdirs=1',{method:'POST',body:b});else if(svj('bd95msg:'+a,db)===false)throw new Error('The messages could not be saved.')}
/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 14): a message is sent once, and "Not sent" is said only when that is known. Each has a key of its
   own, made when Send is pressed and kept with it before rudolfd is asked; rudolfd sends a key once and says what became of it, also later
   (GET mobile/sms/send?key=, which starts nothing). An answer that did not come leaves it at "Sending…" while the modem is still asked
   (3 minutes), then "This may have been sent", with Send again and Leave it; the modem's own list (msgSync) can settle it later still.
   (English|es|pt|fr|de|ru|zh|ja|ko) */
const MSG_ROWS=`Sending…|Enviando…|Enviando…|Envoi…|Wird gesendet…|Отправляется…|正在发送…|送信中…|보내는 중…
Sent|Enviado|Enviada|Envoyé|Gesendet|Отправлено|已发送|送信済み|보냄
Delivered|Entregado|Entregue|Distribué|Zugestellt|Доставлено|已送达|配信済み|전달됨
Not sent|No enviado|Não enviada|Non envoyé|Nicht gesendet|Не отправлено|未发送|未送信|보내지 못함
This may have been sent|Puede que se haya enviado|Pode ter sido enviada|Ce message a peut-être été envoyé|Wurde möglicherweise gesendet|Возможно, отправлено|可能已发送|送信された可能性があります|보내졌을 수 있음
Send again|Enviar de nuevo|Enviar novamente|Envoyer à nouveau|Erneut senden|Отправить ещё раз|再次发送|もう一度送信|다시 보내기
Leave it|Dejarlo así|Deixar assim|Laisser ainsi|So lassen|Оставить так|保持不变|このままにする|그대로 두기
If it was sent, the other person gets it twice.|Si se envió, la otra persona lo recibirá dos veces.|Se foi enviada, a outra pessoa a receberá duas vezes.|S’il a été envoyé, l’autre personne le recevra deux fois.|Falls sie gesendet wurde, kommt sie zweimal an.|Если оно было отправлено, получатель увидит его дважды.|如果已经发送，对方会收到两次。|送信されていた場合、相手には2回届きます。|이미 보내졌다면 상대방이 두 번 받게 됩니다.
The message was not sent, because it could not be saved first.|El mensaje no se envió porque no se pudo guardar antes.|A mensagem não foi enviada porque não foi possível salvá-la antes.|Le message n’a pas été envoyé, car il n’a pas pu être enregistré avant.|Die Nachricht wurde nicht gesendet, weil sie vorher nicht gespeichert werden konnte.|Сообщение не отправлено: его не удалось сначала сохранить.|消息未发送，因为无法先保存它。|先に保存できなかったため、メッセージは送信されませんでした。|먼저 저장할 수 없어서 메시지를 보내지 않았습니다.`;
MSG_ROWS.split('\n').forEach(r=>{const c=r.split('|');if(c.length==9)['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
TRX.skip+=',.msgx,.msgsn';   /* (a person's own words, "Sent" too, are never put into another language) */
const msgKey=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
const msgOpenQ=e=>e.dir=='out'&&(e.state=='sending'||e.state=='unknown');
/* what rudolfd says became of it, put into the message; true: something changed. "none": not asked since this start of the computer. The
   message is kept a moment before rudolfd is asked, so that alone says nothing for the first minute and a half (another window's) */
function msgTold(e,j){const was=e.state+'|'+e.sms,age=Math.abs(Date.now()-(+e.time||0));if(j.id!=null){e.sms=j.id;if(j.modem!=null)e.modem=j.modem}
 if(j.state=='sent'||j.state=='failed'){e.state=j.state;if(j.state=='failed')e.why=j.error||'The message was not sent.';else delete e.why}
 else if(j.state=='unknown'||(j.state=='none'&&age>90000)||(j.state=='lost'&&age>200000))e.state='unknown';
 return was!=e.state+'|'+e.sms}
/* the messages whose end is not known yet, asked about: each while it is new, and once more in each window after that */
const MSG_ASKED=new Set();
async function msgAsk(e){let j;try{j=e.key?await rd('mobile/sms/send?key='+e.key):{state:'none'}}catch(x){j={state:'lost'}}return msgOpenQ(e)&&msgTold(e,j)}
async function msgSettle(){let ch=false;for(const c of Object.values(MSG.db.convs))for(const e of c){if(!msgOpenQ(e))continue;
  const k=e.key||e.time,old=Math.abs(Date.now()-(+e.time||0))>600000;if(old&&e.state=='unknown'&&MSG_ASKED.has(k))continue;if(old)MSG_ASKED.add(k);if(await msgAsk(e))ch=true}
 return ch}
/* the modem's messages copied in (then deleted from it); the delivery reports of sent ones followed */
async function msgSync(){if(!RD||MSG.busy)return 0;MSG.busy=1;let n=0;try{await msgLoad();if(await msgSettle())await msgSave();const s=await rd('mobile/status');
 for(const m of (s.modems||[]).filter(x=>x.sim&&(!x.locked||x.locked=='none'))){let L;try{L=(await rd('mobile/sms?id='+m.id)).messages||[]}catch(e){continue}
  const done=[];let ch=false;
  for(const x of L){const c=(x.sms||{}).content||{},p=(x.sms||{}).properties||{},num=msgNum(c.number);if(!num)continue;
   const conv=MSG.db.convs[num]||(MSG.db.convs[num]=[]);
   if(p.state=='received'){const ts=p.timestamp&&p.timestamp!='--'?Date.parse(p.timestamp)||Date.now():Date.now();
    if(!conv.some(e=>e.dir=='in'&&e.text==c.text&&Math.abs(e.time-ts)<2000))conv.push({dir:'in',text:c.text||'',time:ts,unread:1});n++;done.push(x.id)}
   else if(p['pdu-type']=='submit'){/* (the newest with that number and text: the modem service counts from 0 again when it starts) */
    const same=t=>String(t||'').replace(/\s+/g,' ').trim(),e=conv.filter(e=>e.dir=='out'&&e.modem==m.id&&e.sms==x.id&&same(e.text)==same(c.text)).pop();if(e){if(p.state=='sent'&&msgOpenQ(e)){e.state='sent';delete e.why;ch=true}
    if(p['delivery-state']&&/^completed-received/.test(p['delivery-state'])){e.state='delivered';done.push(x.id)}else if(/^(permanent|temporary-fatal)/.test(p['delivery-state']||'')){e.state='failed';done.push(x.id)}}}}
  if(n||ch||done.length){await msgSave();for(const k of done)try{await rd('mobile/sms/delete?id='+m.id+'&sms='+k,{method:'POST'})}catch(e){}}}
 }catch(e){}finally{MSG.busy=0}if(MSG.W&&MSG.W.el.isConnected)msgDraw();return n}
async function msgSend(num,text,again){const s=await rd('mobile/status'),m=(s.modems||[]).find(x=>x.sim&&(!x.locked||x.locked=='none')&&x.state!='failed');
 if(!m)throw new Error('No cellular modem with a SIM card ready: see Settings › Mobile network.');
 await msgLoad();const conv=MSG.db.convs[num]||(MSG.db.convs[num]=[]),e={dir:'out',text,time:Date.now(),state:'sending',modem:m.id,key:msgKey()};if(again)again.left=1;conv.push(e);msgDraw();
 try{await msgSave()}catch(x){e.state='failed';e.why=T_('The message was not sent, because it could not be saved first.');msgDraw();throw new Error(e.why)}
 /* (refused with a 4xx: rudolfd never asked the modem. Anything else, such as no answer at all: not known, and asked about later) */
 let j;try{j=await rd('mobile/sms/send?id='+m.id+'&key='+e.key,{method:'POST',body:JSON.stringify({number:num,text})});if(!j.state)j.state='sent'}
 catch(x){j=x.status>=400&&x.status<500?{state:'failed',error:x.message}:{state:'sending'}}
 if(msgOpenQ(e))msgTold(e,j);try{await msgSave()}catch(x){}msgDraw();if(e.state=='failed')throw new Error(e.why||'The message was not sent.');return e}
/* Send again: what became of the first is asked once more before anything is sent; then it is a message of its own */
async function msgAgain(num,e){if(MSG.again)return;MSG.again=1;try{await msgAsk(e);await msgSave();if(e.left||e.state!='unknown')return;await msgSend(num,e.text,e)}
 catch(x){notify('💬 Messages',x.message,{kind:'error'})}finally{MSG.again=0;msgDraw()}}
function messagesApp(to){if(MSG.W&&MSG.W.el.isConnected){MSG.W.focus();if(to)msgOpen(msgNum(to));return MSG.W}
 const W=win('Messages','💬',760,520);MSG.W=W;W.body.style.cssText+=';display:flex;flex-direction:row;padding:0;overflow:hidden';   /* (1.6.5: a window's body is a column: the two halves lay one below the other, and the box to write in below the window's end) */
 W.body.innerHTML=ttUi`<div class='msgl' style='width:240px;border-right:1px solid #d1d5db;display:flex;flex-direction:column'><div style='padding:8px;display:flex;gap:6px'><input class='msgto' placeholder='Phone number' inputmode='tel' style='flex:1;min-width:0'><button class='msgnew' title='New message'>✏️ New</button></div><div class='msgcl' style='flex:1;overflow:auto'></div><label class='ck' style='padding:6px 8px;font-size:12px'><input type='checkbox' class='msgprev'> Show the text in notices</label></div>
  <div class='msgr' style='flex:1;display:flex;flex-direction:column;min-width:0'><div class='msgh' style='padding:8px 10px;border-bottom:1px solid #d1d5db;font-weight:600'></div><div class='msgb' style='flex:1;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:6px'></div>
  <div class='msgc' style='border-top:1px solid #d1d5db;padding:8px;display:flex;gap:6px;align-items:flex-end'><textarea class='msgt' rows='2' style='flex:1;resize:none' placeholder='Text message'></textarea><div style='display:flex;flex-direction:column;gap:4px;align-items:flex-end'><span class='msgn' style='font-size:11px;color:#6b7280'></span><button class='msgs pri'>Send</button></div></div></div>`;
 const q=s=>W.body.querySelector(s);
 q('.msgto').onkeydown=e=>{if(e.key=='Enter')q('.msgnew').click()};
 q('.msgnew').onclick=()=>{const n=msgNum(q('.msgto').value);if(!n){q('.msgto').focus();return}q('.msgto').value='';if(!/^\+?\d{3,20}$/.test(n)){notify('💬 Messages','That is not a phone number.',{kind:'error'});return}msgOpen(n)};
 const cnt=()=>{const p=msgParts(q('.msgt').value);q('.msgn').textContent=p.n?(p.n+' characters · '+p.parts+(p.parts==1?' message':' parts')+(p.g?'':' (Unicode)')):''};q('.msgt').oninput=cnt;
 q('.msgt').onkeydown=e=>{if(e.key=='Enter'&&!e.shiftKey){e.preventDefault();q('.msgs').click()}};
 q('.msgs').onclick=async()=>{const t=q('.msgt').value;if(!t.trim()||!MSG.cur)return;q('.msgs').disabled=true;try{await msgSend(MSG.cur,t);if(q('.msgt').value==t){q('.msgt').value='';cnt()}}catch(e){notify('💬 Messages',e.message,{kind:'error'})}q('.msgs').disabled=false};
 rd('mobile/sms/preview').then(j=>{q('.msgprev').checked=!!j.on}).catch(()=>{});
 q('.msgprev').onchange=async e=>{const on=e.target.checked;try{if(on){const cr=await elevate('Show the text of new messages in notices, also on the lock screen',{cred:true});if(!cr){e.target.checked=false;return}
   await rd('mobile/sms/preview?on=1',{method:'POST',body:JSON.stringify({n:cr.n,p:cr.p})})}else await rd('mobile/sms/preview?on=0',{method:'POST'})}catch(er){e.target.checked=!on;notify('💬 Messages',er.message,{kind:'error'})}};
 msgLoad().then(()=>{const ks=Object.keys(MSG.db.convs);if(to)msgOpen(msgNum(to));else if(!MSG.cur&&ks.length)msgOpen(msgLast()[0]);msgDraw();msgSync()});
 MSG.t&&clearInterval(MSG.t);MSG.t=setInterval(()=>{if(!W.el.isConnected){clearInterval(MSG.t);MSG.t=0;MSG.W=null;return}msgSync()},10000);
 return W}
const msgLast=()=>Object.keys(MSG.db.convs).sort((a,b)=>{const x=MSG.db.convs[a],y=MSG.db.convs[b];return((y[y.length-1]||{}).time||0)-((x[x.length-1]||{}).time||0)});
function msgOpen(n){MSG.cur=n;const c=MSG.db&&MSG.db.convs[n];if(c&&c.some(e=>e.unread)){c.forEach(e=>delete e.unread);msgSave().catch(()=>{})}msgDraw()}
const msgTime=t=>{const d=new Date(t),n=new Date();return d.toDateString()==n.toDateString()?d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):d.toLocaleDateString([],{month:'short',day:'numeric'})+' '+d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})};
const MSG_ST={sending:'Sending…',sent:'Sent',delivered:'Delivered',failed:'Not sent',unknown:'This may have been sent'};
function msgDraw(){const W=MSG.W;if(!W||!W.el.isConnected||!MSG.db)return;const q=s=>W.body.querySelector(s),L=q('.msgcl');L.replaceChildren();
 const ks=msgLast();if(!ks.length)L.innerHTML=ttUi`<div class='msg' style='padding:10px'>No messages yet. Texts sent to this computer's SIM card show here.</div>`;
 for(const k of ks){const c=MSG.db.convs[k],last=c[c.length-1]||{},u=c.filter(e=>e.unread).length,r=document.createElement('div');r.className='msgci'+(k==MSG.cur?' on':'');r.dataset.n=k;
  r.style.cssText='padding:8px 10px;cursor:pointer;border-bottom:1px solid #e5e7eb'+(k==MSG.cur?';background:rgba(37,99,235,.16)':'');r.innerHTML=ttUi`<div style='display:flex'><b style='flex:1'></b><span style='font-size:11px;color:#6b7280'></span></div><div class='msg msgsn' style='white-space:nowrap;overflow:hidden;text-overflow:ellipsis'></div>`;
  r.querySelector('b').textContent=k+(u?' ('+u+')':'');r.querySelector('span').textContent=last.time?msgTime(last.time):'';r.querySelector('.msg').textContent=(last.dir=='out'?'You: ':'')+(last.text||'');r.onclick=()=>msgOpen(k);L.appendChild(r)}
 q('.msgh').textContent=MSG.cur||'Messages';q('.msgc').style.display=MSG.cur?'':'none';const B=q('.msgb');B.replaceChildren();
 for(const e of (MSG.cur&&MSG.db.convs[MSG.cur])||[]){const b=document.createElement('div');b.className='msgm '+(e.dir=='out'?'msgo':'msgi');
  b.style.cssText='max-width:75%;padding:6px 10px;border-radius:12px;white-space:pre-wrap;word-break:break-word;'+(e.dir=='out'?'align-self:flex-end;background:#2563eb;color:#fff':'align-self:flex-start;background:#e5e7eb;color:#111');
  b.innerHTML=ttUi`<div class='msgx'></div><div class='msgi2' style='font-size:10px;opacity:.75;text-align:right;margin-top:2px'></div>`;b.querySelector('.msgx').textContent=e.text;
  const I=b.querySelector('.msgi2');I.textContent=msgTime(e.time);if(e.dir=='out'){const w=document.createElement('span');w.className='msgst';w.textContent=MSG_ST[e.state]||e.state;I.append(' · ',w)}if(e.why)b.title=e.why;
  if(e.dir=='out'&&e.state=='unknown'&&!e.left){const r=document.createElement('div'),num=MSG.cur;r.className='msgq';r.style.cssText='display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;margin-top:4px';
   for(const[x,c,f]of[['Send again','msgre',()=>msgAgain(num,e)],['Leave it','msglv',()=>{e.left=1;msgDraw();msgSave().catch(()=>{})}]]){const k=document.createElement('button');k.className=c;k.textContent=x;if(c=='msgre')k.title='If it was sent, the other person gets it twice.';k.disabled=!!MSG.again;k.onclick=f;r.appendChild(k)}b.appendChild(r)}
  B.appendChild(b)}
 B.scrollTop=B.scrollHeight}
regApp('messages',{name:'Messages',icon:'💬',kw:'sms text messages phone cellular mobile',open:()=>messagesApp(),re:/^Messages/});
/* (a new message's notice: Messages copies it in at once when open) */
if(RD)addEventListener('rudolf-sms',()=>msgSync());
