// 1.6.5 (docs/plan-1.6.5.md Part 16, item 14): a text message is sent once, and "Not sent" is said only when that is known (desktop/messages60.js).
// The steps taken in the desktop page, the same in Chromium (smsonce165_t.js), on Lite (iso/qt/webkit/smsonce165_ci.py) and in Messages' window on
// Native (iso/qt/native/smsonce165_t.js). Here rudolfd's mobile requests are answered in the page itself, as rudolfd-mobile.inc answers them (that side,
// with the real mmcli: iso/qt/host/smsonce165_t.sh): a modem that answers late, never, or with a refusal. Never a real message. A module: STEPS is
// the page's code, as a string.
//   await __sms165() -> {checks: [[name, ok, detail]...]};  await __sms165show() -> the window with a message of each kind, for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(25)}return null};
 const Z={keys:{},list:[],sent:[],posts:[],gets:0,mode:'sent',next:0,saved:[],nosave:0,hold:null};window.__smsz=Z;
 const real=rd,err=(m,s)=>Object.assign(new Error(m),s?{status:s}:{});
 rd=async function(p,o){const[a,qs]=String(p).split('?'),q=new URLSearchParams(qs||''),post=!!(o&&(o.method=='POST'||o.body!=null));
  if(a=='mobile/status')return{ok:true,running:true,modems:[{id:0,sim:true,locked:'',state:'connected'}],notes:[]};
  if(a=='mobile/sms/preview')return{ok:true,on:false};
  if(a=='mobile/sms')return{ok:true,messages:Z.list};
  if(a=='mobile/sms/delete'){Z.list=Z.list.filter(x=>x.id!=+q.get('sms'));return{ok:true}}
  if(a=='mobile/sms/send'){const k=q.get('key');if(!post){Z.gets++;if(Z.mode=='away')throw err('Failed to fetch');return Object.assign({ok:true},Z.keys[k]||{state:'none'})}
   const b=JSON.parse(o.body);Z.posts.push({k,b,kept:Z.saved.length?Z.saved[Z.saved.length-1].includes(k):false});if(k&&Z.keys[k])return Object.assign({ok:true},Z.keys[k]);
   if(Z.mode=='bad')throw err('id=MODEM',400);const id=Z.next++,m=Z.mode;
   if(m=='failed'){Z.keys[k]={state:'failed',modem:0,id,error:'The message was not sent: Cannot send SMS: not registered'};return Object.assign({ok:true},Z.keys[k])}
   Z.sent.push(b.text);Z.keys[k]={state:m=='away'?'sending':m,modem:0,id};
   if(Z.hold)await Z.hold;if(m=='away')throw err('Failed to fetch');return Object.assign({ok:true},Z.keys[k])}
  if(a=='home/write'&&/messages\.json/.test(qs)){if(Z.nosave)throw err('write failed (drive full?)',500);Z.saved.push(String(o.body));return{ok:true}}
  if(a=='home/read'&&/messages\.json/.test(qs)){if(!Z.saved.length)throw err('not found',404);const t=Z.saved[Z.saved.length-1];return{arrayBuffer:async()=>new TextEncoder().encode(t).buffer}}
  return real(p,o)};
 const si=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(String(k).startsWith('bd95msg:')){if(Z.nosave)throw err('QuotaExceededError');Z.saved.push(String(v))}return si.call(this,k,v)};
 const notes=[],n0=notify;notify=function(t,b){notes.push(String(b));return n0.apply(this,arguments)};
 const Q=s=>MSG.W.body.querySelector(s),last=()=>[...MSG.W.body.querySelectorAll('.msgo')].pop(),st=()=>last().querySelector('.msgst').textContent,N='+15550001111',conv=()=>MSG.db.convs[N]||[];
 const kept=()=>JSON.parse(Z.saved[Z.saved.length-1]).convs[N];
 const type=async t=>{const a=Q('.msgt');a.value=t;a.dispatchEvent(new Event('input',{bubbles:true}));Q('.msgs').click()};
 const idle=()=>until(()=>!Q('.msgs').disabled);
 window.__sms165=async()=>{const C=[],ok=(n,c,d)=>C.push([n,!!c,d===undefined?'':JSON.stringify(d).slice(0,700)]);let g=null;
  const open=async()=>{if(!(MSG.W&&MSG.W.el.isConnected)){messagesApp();await until(()=>MSG.db&&!MSG.busy)}msgOpen(N)};await open();
  Z.hold=new Promise(r=>g=r);await type('one');await until(()=>Z.posts.length);const k0=Z.posts[0].k;
  ok('1. Send: kept with its key, as Sending, before rudolfd is asked',/^[0-9a-f]{32}$/.test(k0)&&Z.posts[0].kept&&kept().length==1&&kept()[0].state=='sending'&&st()=='Sending…',{k0,s:Z.saved});
  Q('.msgs').click();Q('.msgs').click();await wait(150);g();Z.hold=null;await idle();
  ok('2. Send pressed again meanwhile sends nothing more; then Sent, and the box is empty',Z.posts.length==1&&st()=='Sent'&&Q('.msgt').value==''&&kept()[0].state=='sent',{p:Z.posts.length,s:st()});
  Z.mode='sending';await type('two');await idle();const s1=st();Z.keys[Z.posts[1].k].state='sent';await msgSync();
  ok('3. an answer that comes late: Sending, never Not sent, then Sent; the box does not offer it for a second Send',s1=='Sending…'&&st()=='Sent'&&Z.posts.length==2&&Q('.msgt').value==''&&kept()[1].state=='sent',{s1,s:st()});
  Z.mode='sending';await type('three');await idle();Z.keys[Z.posts[2].k].state='unknown';await msgSync();const b3=[...last().querySelectorAll('button')].map(b=>b.textContent).join();
  ok('4. no answer: This may have been sent, with Send again and Leave it',st()=='This may have been sent'&&b3=='Send again,Leave it'&&!/Not sent/.test(last().textContent)&&kept()[2].state=='unknown',{s:st(),b3});
  Z.list=[{id:Z.keys[Z.posts[2].k].id,sms:{content:{number:N,text:'three'},properties:{state:'sent','pdu-type':'submit','delivery-state':'--'}}}];await msgSync();
  ok('5. the modem\'s own list says it was sent: Sent, kept, and the buttons go',st()=='Sent'&&!last().querySelector('button')&&kept()[2].state=='sent',{s:st()});
  Z.list=[];Z.mode='unknown';await type('four');await idle();last().querySelector('.msglv').click();await until(()=>kept()[3].left);
  ok('6. Leave it: it says the same, asks no more, and nothing was sent',st()=='This may have been sent'&&!last().querySelector('button')&&Z.posts.length==4,{s:st(),p:Z.posts.length});
  await type('five');await idle();Z.keys[Z.posts[4].k].state='sent';last().querySelector('.msgre').click();await until(()=>st()=='Sent');await wait(200);
  ok('7. Send again asks first: it had been sent, so nothing is sent',st()=='Sent'&&Z.posts.length==5&&conv().length==5,{s:st(),p:Z.posts.length});
  await type('six');await idle();Z.mode='sent';const B=last().querySelector('.msgre');B.click();B.click();await until(()=>conv().length==7&&st()=='Sent');await wait(200);const s6=Z.sent.filter(t=>t=='six').length;
  ok('8. Send again, pressed twice: one more message, with a key of its own; the first says it may have been sent',s6==2&&Z.posts.length==7&&Z.posts[6].k!=Z.posts[5].k&&conv()[5].state=='unknown'&&conv()[5].left==1&&!MSG.W.body.querySelector('.msgre'),{s6,p:Z.posts.length,c:conv().slice(5)});
  Z.mode='failed';notes.length=0;await type('seven');await idle();
  ok('9. the modem said no: Not sent, with its reason; the text stays in the box',st()=='Not sent'&&/not registered/.test(notes.join())&&Q('.msgt').value=='seven'&&!last().querySelector('button'),{s:st(),notes});
  Z.mode='bad';await type('eight');await idle();ok('10. refused before the modem was asked: Not sent',st()=='Not sent',st());
  Z.mode='away';notes.length=0;await type('nine');await idle();const s9=st();Z.mode='sent';await msgSync();const s9b=st();Z.keys[Z.posts[Z.posts.length-1].k].state='sent';await msgSync();
  ok('11. rudolfd goes away while it is asked: Sending, then what rudolfd says; no error said',s9=='Sending…'&&s9b=='Sending…'&&st()=='Sent'&&!notes.length,{s9,s9b,s:st(),notes});
  Z.nosave=1;notes.length=0;const p0=Z.posts.length;await type('ten');await idle();Z.nosave=0;
  ok('12. it cannot be saved first: Not sent, and rudolfd was not asked',st()=='Not sent'&&Z.posts.length==p0&&/could not be saved first/.test(notes.join()),{s:st(),notes});
  const C0=MSG.db.convs[N];C0.push({dir:'out',text:'left behind',time:Date.now()-120000,state:'sending',modem:0,key:'0123456789abcdef'},{dir:'out',text:'an older one',time:Date.now()-119000,state:'sending',modem:0},{dir:'out',text:'just now',time:Date.now(),state:'sending',modem:0,key:'fedcba9876543210'});await msgSave();
  MSG.db=null;const p1=Z.posts.length;await msgSync();const t=conv().slice(-3).map(e=>e.state).join();
  ok('13. left at Sending by a restart: looked up when Messages opens, and not known; one of this moment is waited for',t=='unknown,unknown,sending'&&Z.posts.length==p1,t);
  Z.list=[{id:1,sms:{content:{number:'+15550002222',text:'again one'},properties:{state:'sent','pdu-type':'submit','delivery-state':'completed-received'}}}];
  const c14=MSG.db.convs['+15550002222']=[{dir:'out',text:'an older text',time:1000,state:'sent',modem:0,sms:1},{dir:'out',text:'again one',time:Date.now(),state:'sent',modem:0,sms:1,key:'aaaaaaaaaaaaaaaa'}];await msgSync();
  ok('14. the modem counts from 0 again after a start: a report goes to the message it is for',c14[0].state=='sent'&&c14[1].state=='delivered',c14);
  const J=msgJoin({convs:{x:[{dir:'out',text:'a',time:1,state:'sent',key:'k1'}]}},{convs:{x:[{dir:'out',text:'a',time:1,state:'unknown',key:'k1',left:1},{dir:'out',text:'a',time:1,state:'sending',key:'k2'}]}}).convs.x;
  ok('15. two windows: what one settled is not put back, and two sends of one text stay two',J.length==2&&J.find(e=>e.key=='k1').state=='sent'&&J.find(e=>e.key=='k2').state=='sending',J);
  const miss=[];for(const r of MSG_ROWS.split('\n')){const w=r.split('|');if(w.length!=9||w.some(x=>!x.trim()))miss.push(r)}
  for(const w of [...Object.values(MSG_ST),'Send again','Leave it','If it was sent, the other person gets it twice.'])for(const l of ['es','pt','fr','de','ru','zh','ja','ko'])if(!(I18N[l]||{})[w])miss.push(l+': '+w);
  await __sms165show();setLang('de');await wait(150);const de=[...MSG.W.body.querySelectorAll('.msgst')].map(e=>e.textContent).join(),bu=[...MSG.W.body.querySelectorAll('.msgq button')].map(e=>e.textContent).join(),own=[...MSG.W.body.querySelectorAll('.msgo .msgx')].map(e=>e.textContent).join(),pv=Q('.msgsn').textContent;setLang('en');await wait(150);
  ok('16. in every language; a person\'s own words are never translated',!miss.length&&/Gesendet/.test(de)&&/Wurde möglicherweise gesendet/.test(de)&&/Nicht gesendet/.test(de)&&bu=='Erneut senden,So lassen'&&/Sent/.test(own)&&!/Gesendet/.test(own)&&!/gesendet/i.test(pv),{miss,de,bu,own,pv});
  const r=e=>e.getBoundingClientRect(),bd=r(MSG.W.body),l=r(Q('.msgl')),m=r(Q('.msgr')),t0=r(Q('.msgt')),sb=r(Q('.msgs'));
  ok('17. the list beside the conversation, and the box to write in and Send inside the window',l.right<=m.left+1&&Math.abs(l.top-m.top)<2&&t0.bottom<=bd.bottom+1&&sb.bottom<=bd.bottom+1&&sb.right<=bd.right+1,[bd,l,m,t0,sb].map(x=>[x.left,x.top,x.right,x.bottom].map(Math.round)));
  return{checks:C}};
 window.__sms165show=async()=>{if(!(MSG.W&&MSG.W.el.isConnected)){messagesApp();await until(()=>MSG.db&&!MSG.busy)}Z.mode='sent';Z.list=[];const t=Date.now()-600000,k=n=>{const x='show'+n.repeat(12);Z.keys[x]={state:n=='u'?'unknown':'sending',modem:0,id:90};return x};
  MSG.db.convs={};MSG.db.convs[N]=[{dir:'in',text:'Are you coming tonight?',time:t},{dir:'out',text:'Yes, at eight.',time:t+1000,state:'delivered',modem:0,key:k('a')},{dir:'out',text:'I will bring the cake',time:t+2000,state:'failed',modem:0,key:k('b'),why:'not registered'},{dir:'out',text:'I will bring the cake',time:t+3000,state:'unknown',modem:0,key:k('u')},{dir:'out',text:'And juice',time:t+4000,state:'unknown',left:1,modem:0,key:k('v')},{dir:'out',text:'Sent',time:t+5000,state:'sent',modem:0,key:k('c')}];
  msgOpen(N);await wait(200);return 1};
 return 1})()`;
module.exports = {STEPS};
