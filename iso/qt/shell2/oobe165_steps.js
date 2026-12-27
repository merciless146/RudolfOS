// 1.6.5 (docs/plan-1.6.5.md Part 9, items 2, 7 and 3): the steps of the check of the setup's second half (desktop/oobe65.js), run in the real desktop
// page: by oobe165_t.js in Chromium (the baseline) and by iso/qt/webkit/oobe165_ci.py on Lite. __oobe165() walks a new computer from
// the setup's first page through the first sign-in and its "Protect your account", "Updates" and "An everyday account", taken and skipped, and answers
// {checks: [[name, true or false, what was seen]]}. What is typed goes through the boxes as a keyboard's does. The page has a stand-in rudolfd; what it says of updates (sys/...) is answered here.
const STEPS = String.raw`
window.__oobe165=async()=>{
 const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?'':d).slice(0,600)]),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms=15000)=>{for(let t=0;t<ms;t+=50){let v=null;try{v=f()}catch(e){}if(v)return v;await wait(50)}return null};
 const $q=s=>document.querySelector(s),O=s=>$q('#oobe '+s),nx=()=>O('.nx').click(),h2=()=>(O('h2')||{}).textContent,kept=()=>localStorage.getItem('bd95oobe2');
 const typ=(el,t)=>{el.focus();for(const ch of t){const n=el.value.length;try{el.setSelectionRange(n,n)}catch(e){}
   el.dispatchEvent(new InputEvent('beforeinput',{inputType:'insertText',data:ch,bubbles:true}));el.value+=ch;try{el.setSelectionRange(el.value.length,el.value.length)}catch(e){}el.dispatchEvent(new InputEvent('input',{inputType:'insertText',data:ch,bubbles:true}))}};
 const L=$q('#login'),PW='mkptgxwa',up=()=>getComputedStyle(L).display!='none';
 const sign=async(n,p,code)=>{lu.value=n;LP.clear();typ(lp,p);$q('#lg').click();if(code){const c=await until(()=>$q('.otpdlg .otpc'));if(!c)return'no code asked';c.value=await code();$q('.otpdlg .y').click()}return !!(await until(()=>USER&&USER.n==n&&!up(),20000))};
 const out=async()=>{A.logoff();await until(up,8000);await wait(300)};
 /* the updates' side of rudolfd: {st: sys/status, log: what was asked} */
 const SU={st:{ok:true,persistent:true,canUpdate:true,booted:'a',current:{version:'1.6.5'},state:{},slots:{},url:'https://x.example/stable',auto:true,beta:false,toStable:false,checked:0},log:[],no:''};
 {const f0=window.fetch;window.fetch=function(u,o){const m=/\/api\/sys\/([^?]*)(\?[^#]*)?/.exec(String(u&&u.url||u));if(!m)return f0.apply(this,arguments);const w=m[1],a=new URLSearchParams(m[2]||'');let c=200,j={ok:true,message:'ok'};
   if(w=='status'){if(!SU.st)c=404;j=SU.st||{ok:false,error:'this Rudolf OS has no system updates'}}else{SU.log.push([w+(m[2]||''),o&&o.method||'GET',o&&o.body||'']);if(SU.no){c=403;j={ok:false,error:SU.no}}else if(w=='set')SU.st.auto=a.get('v')=='1';else if(w=='beta'){SU.st.beta=a.get('on')=='1';SU.st.toStable=!SU.st.beta}}
   return Promise.resolve(new Response(JSON.stringify(j),{status:c,headers:{'content-type':'application/json'}}))}}
 /* ---- the first half: as before, its last page saying what comes ---- */
 await until(()=>O('.nx'));const st=[O('.oostep').textContent];nx();await wait(100);st.push(O('.oostep').textContent);
 ok('1. a page turned: its heading has the focus, for the keyboard and the screen reader',document.activeElement==O('h2'),document.activeElement.tagName);
 nx();await until(()=>O('.p1'));typ(O('.nm'),'Ann');typ(O('.p1'),PW);typ(O('.p2'),PW);nx();await until(()=>h2()=='Privacy');nx();await wait(100);
 ok('2. eight steps in all, the last page before the sign-in saying that the rest can be skipped',st.join()=='Step 1 of 8,Step 2 of 8'&&O('.oostep').textContent=='Step 5 of 8'&&h2()=='Almost done'&&/you can skip it/.test(O('.oob').textContent)&&O('.nx').textContent=='Next',[st,h2(),O('.oob').textContent]);
 ok('3. nothing is owed before the account is made',kept()==null,kept());
 nx();await until(()=>!$q('#oobe'));const id=ACCTS[0].id;
 ok('4. the account made: the sign-in screen, and the place kept is the account and the step, nothing else',up()&&kept()==JSON.stringify({id,step:'protect'})&&!!localStorage.getItem('bd95setup'),kept());
 /* ---- after the first sign-in ---- */
 ok('5. signing in goes on with the setup',await sign('Ann',PW)&&await until(()=>h2()=='Protect your account'),$q('#le').textContent);
 await until(()=>O('.oowr'));ok('6. step 6 of 8, over the desktop, its heading focused; Skip',O('.oostep').textContent=='Step 6 of 8'&&document.activeElement==O('h2')&&O('.nx').textContent=='Skip'&&$q('#oobe').getAttribute('aria-modal')=='true',[O('.oostep').textContent,O('.nx').textContent]);
 const ks=()=>[...document.querySelectorAll('#oobe .oowr')].filter(r=>!r.hidden).map(r=>r.dataset.k).join();
 ok('7. no key and no reader named by rudolfd: only the authenticator app is offered, nothing the computer cannot do',ks()=='app'&&O('.ooask').hidden,ks());
 ok('8. its button is named with what it sets up',(O('.oowb').getAttribute('aria-describedby')||'').split(' ').every(i=>document.getElementById(i)&&document.getElementById(i).textContent));
 /* the keyboard stays in it */
 const key=(k,o)=>(document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:k,code:k,bubbles:true,cancelable:true},o)));
 O('.nx').focus();key('Tab');const a1=document.activeElement==O('.oowb');key('Tab',{shiftKey:true});const a2=document.activeElement==O('.nx');document.activeElement.blur();key('Tab');const a3=document.activeElement==O('h2');
 ok('9. Tab goes round the step and comes back to it, never to the desktop under it',a1&&a2&&a3,[a1,a2,a3]);
 const n0=wins.length;O('h2').focus();key('F1');key('e',{metaKey:true,code:'KeyE'});key('Meta');document.activeElement.dispatchEvent(new KeyboardEvent('keyup',{key:'Meta',bubbles:true}));await wait(200);
 ok('10. shortcuts open nothing under it',wins.length==n0&&$q('#menu').style.display!='flex',[wins.length,n0]);
 /* skipped for now: a restart (here: signed out and in) comes back to it */
 await out();ok('11. signed out: the setup is off the sign-in screen, its place kept',!$q('#oobe')&&!!kept(),kept());
 {const g=[...document.querySelectorAll('#login button')].find(b=>b.textContent.trim()=='Guest');if(g){g.click();await until(()=>USER&&USER.r=='guest'&&!up());await wait(300);ok('12. Guest is not asked, and does not end it',!$q('#oobe')&&!!kept());await out()}else ok('12. Guest is not asked, and does not end it',0,'no Guest button')}
 await sign('Ann',PW);ok('13. the account signs in again: back at the same step',!!(await until(()=>h2()=='Protect your account')&&await until(()=>O('.oowr'))));
 /* every word in every language */
 const words=['Protect your account','Authenticator app','Set up…','Skip'],bad=[];const txt=()=>[...document.querySelectorAll('#oobe .oostep,#oobe h2,#oobe p,#oobe b,#oobe button')].filter(e=>!e.closest('[hidden]')||e.classList.contains('ooask')).map(e=>e.textContent.trim());const en=txt();
 for(const [l] of LANGS.filter(x=>x[0]!='en')){S.lang=l;a11yApply();await wait(60);const t=txt();t.forEach((x,i)=>{if(i&&x==en[i]||!x)bad.push(l+': '+x)});if(t.length!=en.length)bad.push(l+' '+t.length)}
 S.lang='en';a11yApply();await wait(60);ok('14. every word of it in each of the wizard\'s '+LANGS.length+' languages, and back',!bad.length&&txt().slice(1).join()==en.slice(1).join(),bad);
 /* ---- the authenticator app, by Settings' own code ---- */
 O('.oowb').click();const D=()=>$q('.otpset');await until(D);ok('15. Set up… opens Settings\' own dialog, over the setup',+getComputedStyle(D()).zIndex>+getComputedStyle($q('#oobe')).zIndex&&!!D().querySelector('.otpqrs'),getComputedStyle(D()).zIndex);
 const bd=[],dt=()=>[...D().querySelectorAll('h3,li,button,.otpqr')].map(e=>e.textContent.trim()).concat([...D().querySelectorAll('input')].map(e=>e.placeholder));const de=dt();
 for(const [l] of LANGS.filter(x=>x[0]!='en')){S.lang=l;a11yApply();await wait(60);dt().forEach((x,i)=>{if(x&&(x==de[i]||/the key below|setup key|In the app|sometimes/.test(x)))bd.push(l+': '+x)})}S.lang='en';a11yApply();await wait(60);
 ok('16. ...its words in each language too',!bd.length,bd);
 const b32=s=>{const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let b=0,v=0,o=[];for(const c of s.replace(/\s/g,'')){v=v<<5|A.indexOf(c);b+=5;if(b>=8){o.push(v>>>(b-8)&255);b-=8}v&=65535}return new Uint8Array(o)};
 const sec=b32(D().querySelector('.otpk').textContent),code=()=>otpCode(sec,Math.floor(Date.now()/30000)),wrong=async()=>String((+(await code())+500001)%1e6).padStart(6,'0');
 const f=(c,p)=>{D().querySelector('.otpc').value=c;D().querySelector('.otpp').value=p;D().querySelector('.y').click()},say=()=>D()?D().querySelector('.otpm').textContent:'closed';
 f(await code(),'not this one');await until(say);const w1=say();D().querySelector('.otpm').textContent='';f(await wrong(),PW);await until(say);const w2=say();
 ok('17. a wrong password and a wrong code are refused, nothing set up',w1=='Wrong password.'&&/not right/.test(w2)&&!USER.otp,[w1,w2]);
 f(await code(),PW);await until(()=>!D());await until(()=>O('.oows')&&O('.oows').textContent=='On');
 ok('18. the right ones: on, said beside it, its button gone, and Next in place of Skip, focused',!!USER.otp&&O('.oowb').hidden&&O('.nx').textContent=='Next'&&document.activeElement==O('.nx'),[!!USER.otp,O('.nx').textContent]);
 ok('19. the secret is kept sealed, and nothing of it or the password beside the setup\'s place',kept()==JSON.stringify({id,step:'protect'})&&!JSON.stringify(localStorage).includes(PW)&&!JSON.stringify(localStorage).includes(otpB32(sec)),kept());
 /* ---- a standard account for every day ---- */
 const F=()=>['.nm','.p1','.p2','.op'].map(O),fill=v=>{F().forEach((el,k)=>{if(v[k]==null)return;el.focus();el.select();el.dispatchEvent(new InputEvent('beforeinput',{inputType:'deleteContentBackward',bubbles:true}));el.value='';el.dispatchEvent(new InputEvent('input',{inputType:'deleteContentBackward',bubbles:true}));if(v[k])typ(el,v[k])})},bt=()=>[...document.querySelectorAll('#oobe .rmrow button')].map(b=>b.textContent).join();

 /* ---- updates: Settings' own two choices ---- */
 nx();await until(()=>O('.ooup')&&!O('.ooup').hidden);const au=()=>O('.ooau'),be=()=>O('.oobt'),adm=()=>$q('.rmodal .ep'),bm=()=>O('#oobem').textContent,asked=()=>SU.log.filter(x=>/^(set|beta)/.test(x[0])),PU=JSON.stringify({id,step:'updates'});
 ok('U1. on to Updates: step 7 of 8, its heading focused, Next; its place kept; as the computer has them: automatic on, beta versions off',h2()=='Updates'&&O('.oostep').textContent=='Step 7 of 8'&&document.activeElement==O('h2')&&bt()=='Back,Next'&&kept()==PU&&au().checked&&!be().checked&&O('.ooaum').hidden&&/early releases for testing/.test(bm()),[h2(),bt(),kept(),au().checked,be().checked]);
 ok('U2. each box is in a label of its own words, and what it means is read with it',[au(),be()].every(e=>e.closest('label').textContent.trim()&&document.getElementById(e.getAttribute('aria-describedby'))));
 const answer=async(pw,yes=1)=>{await until(adm);if(yes)typ(adm(),pw);$q('.rmodal '+(yes?'.ey':'.en')).click()};
 be().focus();be().click();await until(adm);const over=+getComputedStyle($q('.rmodal')).zIndex>+getComputedStyle($q('#oobe')).zIndex,u3=be().checked,why=$q('.rmodal .rmr').textContent;
 const bu=[],gu=()=>[...document.querySelectorAll('#oobe .oostep,#oobe h2,#oobe p,#oobe label,#oobe button,.rmodal h3,.rmodal p,.rmodal label,.rmodal button')].map(e=>e.textContent.trim()),eu=gu();
 for(const [l] of LANGS.filter(x=>x[0]!='en')){S.lang=l;a11yApply();await wait(60);gu().forEach((x,i)=>{if(i&&eu[i]&&x==eu[i]&&!(x=='Updates'&&l=='de'))bu.push(l+': '+x)})}S.lang='en';a11yApply();await wait(60);
 ok('U3. every word of it and of the administrator\'s prompt in each language, what is hidden too',!bu.length&&gu().join()==eu.join(),bu);
 await answer('',0);await wait(100);ok('U4. beta versions: the administrator\'s prompt, over the setup; not allowed there: still off, nothing asked of rudolfd, the keyboard back on the box',over&&!u3&&/beta versions/.test(why)&&!be().checked&&!asked().length&&document.activeElement==be(),[over,u3,why,asked()]);
 be().click();await answer('not this one');await until(()=>/Wrong/.test($q('.rmodal .rmmsg').textContent));const u5=asked().length;await answer(PW);await until(()=>be().checked);await until(()=>SU.log.some(x=>x[0]=='check'));
 ok('U5. a wrong password is refused; the right one: on, sent for rudolfd to check itself, updates looked for, what it means said',!u5&&asked().length==1&&asked()[0][0]=='beta?on=1'&&asked()[0][1]=='POST'&&asked()[0][2]==JSON.stringify({n:'Ann',p:PW})&&/can have problems/.test(bm())&&SU.log.filter(x=>x[0]=='check').length==1&&document.activeElement==be(),[u5,asked().map(x=>x[0]),bm()]);
 SU.no='an administrator\'s name and password are needed';SU.log.length=0;window.__elevTrust=0;be().click();await answer(PW);await until(()=>asked().length);await wait(200);ok('U6. rudolfd refuses: shown as it still is, nothing looked for',be().checked&&!SU.log.some(x=>x[0]=='check'),SU.log.map(x=>x[0]));SU.no='';
 SU.log.length=0;window.__elevTrust=0;be().click();await answer(PW);await until(()=>!be().checked);window.__elevTrust=0;au().click();await answer(PW);await until(()=>!au().checked);
 ok('U7. beta versions off again, and automatic updates off: each asked for and sent, and said that nothing is looked for by itself',asked().map(x=>x[0]).join()=='beta?on=0,set?k=auto&v=0'&&/latest stable release/.test(bm())&&!O('.ooaum').hidden,[asked().map(x=>x[0]),bm()]);
 {const b=[],g=()=>[O('.ooaum').textContent,bm()],e=g();for(const [l] of LANGS.filter(x=>x[0]!='en')){S.lang=l;a11yApply();await wait(60);g().forEach((x,i)=>{if(x==e[i])b.push(l+': '+x)})}S.lang='en';a11yApply();await wait(60);
 window.__elevTrust=0;au().click();await answer(PW);await until(()=>au().checked);const back=O('.ooaum').hidden&&!b.length;
 const was=SU.st;SU.st=Object.assign({},was,{canUpdate:false});oo65Show(USER,'updates');await until(()=>O('.oono')&&!O('.oono').hidden);const n1=O('.ooup').hidden&&bt()=='Back,Next';SU.st=null;oo65Show(USER,'updates');await until(()=>O('.oono')&&!O('.oono').hidden);const n2=O('.ooup').hidden;SU.st=was;await until(()=>!O('.ooup').hidden,6000);
 ok('U8. on again; a system that takes no updates says so in place of the boxes, and one that answers late gets them',back&&n1&&n2&&!O('.ooup').hidden,[back,b,n1,n2])}
 ok('U9. the password is not kept',kept()==PU&&!JSON.stringify(localStorage).includes(PW),kept());
 const P2='every day 1';nx();await until(()=>O('.op'));
 ok('20. on to an account for every day: step 8 of 8, its heading focused, Skip; its place kept',h2()=='An everyday account'&&O('.oostep').textContent=='Step 8 of 8'&&document.activeElement==O('h2')&&bt()=='Back,Skip'&&kept()==JSON.stringify({id,step:'daily'}),[h2(),bt(),kept()]);
 ok('21. every box has its name',F().every(e=>O('label[for="'+e.id+'"]')&&O('label[for="'+e.id+'"]').textContent));
 O('.nm').focus();O('.nm').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await wait(80);const e0=h2();
 fill(['User']);const b1=bt();fill(['']);const b2=bt();ok('22. Enter in an empty box does nothing; something typed: Create account, Skip beside it; emptied: Skip alone',e0=='An everyday account'&&b1=='Back,Skip,Create account'&&b2=='Back,Skip',[e0,b1,b2]);
 const er=()=>O('.err')&&O('.err').textContent,tr=async v=>{fill(v);nx();return await until(()=>er()&&!O('.nx').disabled&&er(),9000)},w=[];
 for(const v of [['',P2,P2,PW],['ann',P2,P2,PW],['User','seven77','seven77',PW],['User',P2,'every day 2',PW],['User',P2,P2,'not this one'],['User',P2,P2,'']])w.push(await tr(v));
 ok('23. no name, a name in use, 7 characters, two that differ, a wrong password of one\'s own and none: each said, nothing made',w.map(x=>/Enter a name/.test(x)?1:/already uses/.test(x)?2:/at least 8/.test(x)?3:/do not match/.test(x)?4:/own password is not right/.test(x)?5:0).join()=='1,2,3,4,5,5'&&ACCTS.length==1&&document.activeElement==O('.op'),[w,ACCTS.length]);
 const lang=async(keep)=>{const g=()=>[...document.querySelectorAll('#oobe h2,#oobe p,#oobe b,#oobe label,#oobe button,#oobe .err,#oobe .pwhint')].map(e=>e.textContent.trim()),en=g(),bad=[];
  for(const [l] of LANGS.filter(x=>x[0]!='en')){S.lang=l;a11yApply();await wait(60);g().forEach((x,i)=>{if(en[i]&&(keep.includes(en[i])?x!=en[i]:x==en[i]&&!(en[i]=='Name'&&l=='de')))bad.push(l+': '+x)})}S.lang='en';a11yApply();await wait(60);if(g().join()!=en.join())bad.push('en');return bad};
 {const b=await lang([]);ok('24. every word of it in each language, what it says when it refuses too',!b.length,b)}
 await out();const s1=await sign('Ann',PW,async()=>otpCode(sec,Math.floor(Date.now()/30000)+1));await until(()=>O('.op'));
 ok('25. signed out and in (the code asked for): the same step, its boxes empty, nothing typed kept',s1===true&&h2()=='An everyday account'&&F().every(e=>!e.value)&&!JSON.stringify(localStorage).includes(P2)&&!JSON.stringify(localStorage).includes('User"'),[s1,h2()]);
 delete USER.otp;saveUser();svj('bd95kbl:'+id,['de','us']);fill(['User',P2,P2,PW]);O('.op').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await until(()=>O('.oown'),15000);
 {const d=ACCTS[1]||{};ok('26. made, a standard account with keys and a file key of its own, the administrator still first; the keyboard it was typed with; no password kept',ACCTS.length==2&&d.n=='User'&&d.r=='user'&&d.id&&d.id!=id&&!!d.fk&&!d.priv&&await pwCheck(d,P2)&&!(await pwCheck(d,PW))&&USER.id==id&&USER.r=='admin'&&ld('bd95kbl:'+d.id,[]).join()=='de,us'&&!JSON.stringify(localStorage).includes(P2)&&!JSON.stringify(localStorage).includes(PW),ACCTS.map(x=>[x.n,x.r]));
 ok('27. said, with its name; Finish, focused',O('.oown').textContent=='User'&&bt()=='Back,Finish'&&document.activeElement==O('.nx')&&!O('.op'),bt());
 const b=await lang(['User']);ok('28. ...in each language, the name left as it is',!b.length,b);
 await out();await sign('Ann',PW);await until(()=>O('.oown'));ok('29. a restart now comes back to it: made, not asked for again',(O('.oown')||{}).textContent=='User'&&ACCTS.length==2);
 nx();await until(up,9000);await until(()=>lu.value=='User',3000);ok('30. Finish: nothing owed, the sign-in screen with the new account\'s name, first from now on',!$q('#oobe')&&kept()==null&&!SESSION&&lu.value=='User'&&JSON.parse(localStorage.getItem('bd95user')).accts.map(x=>x.n).join()=='User,Ann',[lu.value,kept()]);
 const s2=await sign('User',P2);await wait(300);ok('31. it signs in: a standard account, no setup',s2===true&&!isAdmin()&&USER.id==d.id&&!$q('#oobe'),s2);
 await out();const s3=await sign('Ann',PW);ok('32. and the administrator as before',s3===true&&isAdmin()&&!!FKRAW&&!$q('#oobe'),s3)}
 /* ---- skipped, and another account ---- */
 await out();ACCTS=ACCTS.filter(x=>x.id==id);saveUser();
 oo65Owe(id);await sign('Ann',PW);await until(()=>O('.oowr'));nx();await until(()=>h2()=='Updates');nx();await until(()=>O('.op'));fill(['Half']);O('.sk').click();await wait(300);ok('33. all skipped, a name half typed: the desktop, still signed in, nothing owed and nothing made',!$q('#oobe')&&kept()==null&&!USER.otp&&ACCTS.length==1&&!up()&&!!SESSION);
 await out();ACCTS.push(await acctNew('Ben','ben-1234','user'));saveUser();
oo65Owe(id);await sign('Ben','ben-1234');await wait(200);ok('34. another account signing in ends it: the computer is in use',!$q('#oobe')&&kept()==null,kept());
 await out();localStorage.setItem('bd95oobe2','"junk"');const j1=await sign('Ann',PW);await wait(200);ok('35. a place that cannot be read is dropped; the sign-in is as ever',j1&&!$q('#oobe')&&kept()==null,kept());
 await out();svj('bd95oobe2',{id,step:'a step of a later version'});await sign('Ann',PW);ok('36. a step this version does not have: the first one',!!(await until(()=>h2()=='Protect your account')));oo65Done();oo65Close();
 return{checks:C}}`;
module.exports = {STEPS, N: 45};
