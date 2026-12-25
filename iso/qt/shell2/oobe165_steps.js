// 1.6.5 (docs/plan-1.6.5.md Part 9, item 2): the steps of the check of the setup's second half (desktop/oobe65.js), run in the real desktop
// page: by oobe165_t.js in Chromium (the baseline) and by iso/qt/webkit/oobe165_ci.py on Lite. __oobe165() walks a new computer from
// the setup's first page through the first sign-in and its "Protect your account", taken and skipped, and answers
// {checks: [[name, true or false, what was seen]]}. What is typed goes through the boxes as a keyboard's does.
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
 /* ---- the first half: as before, its last page saying what comes ---- */
 await until(()=>O('.nx'));const st=[O('.oostep').textContent];nx();await wait(100);st.push(O('.oostep').textContent);
 ok('1. a page turned: its heading has the focus, for the keyboard and the screen reader',document.activeElement==O('h2'),document.activeElement.tagName);
 nx();await until(()=>O('.p1'));typ(O('.nm'),'Ann');typ(O('.p1'),PW);typ(O('.p2'),PW);nx();await until(()=>h2()=='Privacy');nx();await wait(100);
 ok('2. six steps in all, the last page before the sign-in saying that the rest can be skipped',st.join()=='Step 1 of 6,Step 2 of 6'&&O('.oostep').textContent=='Step 5 of 6'&&h2()=='Almost done'&&/you can skip it/.test(O('.oob').textContent)&&O('.nx').textContent=='Next',[st,h2(),O('.oob').textContent]);
 ok('3. nothing is owed before the account is made',kept()==null,kept());
 nx();await until(()=>!$q('#oobe'));const id=ACCTS[0].id;
 ok('4. the account made: the sign-in screen, and the place kept is the account and the step, nothing else',up()&&kept()==JSON.stringify({id,step:'protect'})&&!!localStorage.getItem('bd95setup'),kept());
 /* ---- after the first sign-in ---- */
 ok('5. signing in goes on with the setup',await sign('Ann',PW)&&await until(()=>h2()=='Protect your account'),$q('#le').textContent);
 await until(()=>O('.oowr'));ok('6. step 6 of 6, over the desktop, its heading focused; Skip',O('.oostep').textContent=='Step 6 of 6'&&document.activeElement==O('h2')&&O('.nx').textContent=='Skip'&&$q('#oobe').getAttribute('aria-modal')=='true',[O('.oostep').textContent,O('.nx').textContent]);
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
 ok('18. the right ones: on, said beside it, its button gone, and Finish in place of Skip, focused',!!USER.otp&&O('.oowb').hidden&&O('.nx').textContent=='Finish'&&document.activeElement==O('.nx'),[!!USER.otp,O('.nx').textContent]);
 ok('19. the secret is kept sealed, and nothing of it or the password beside the setup\'s place',kept()==JSON.stringify({id,step:'protect'})&&!JSON.stringify(localStorage).includes(PW)&&!JSON.stringify(localStorage).includes(otpB32(sec)),kept());
 nx();await wait(200);ok('20. Finish: the desktop, nothing owed',!$q('#oobe')&&kept()==null&&!up());
 await out();const s=await sign('Ann',PW,async()=>otpCode(sec,Math.floor(Date.now()/30000)+1));ok('21. the next sign-in asks for the code, and shows no setup',s===true&&!$q('#oobe'),s);
 /* ---- skipped, and another account ---- */
 await out();delete ACCTS[0].otp;ACCTS.push(await acctNew('Ben','ben-1234','user'));saveUser();
 oo65Owe(id);await sign('Ann',PW);await until(()=>O('.oowr'));nx();await wait(150);ok('22. Skip: the desktop, nothing owed and nothing set up',!$q('#oobe')&&kept()==null&&!USER.otp);
 await out();oo65Owe(id);await sign('Ben','ben-1234');await wait(200);ok('23. another account signing in ends it: the computer is in use',!$q('#oobe')&&kept()==null,kept());
 await out();localStorage.setItem('bd95oobe2','"junk"');const j1=await sign('Ann',PW);await wait(200);ok('24. a place that cannot be read is dropped; the sign-in is as ever',j1&&!$q('#oobe')&&kept()==null,kept());
 await out();svj('bd95oobe2',{id,step:'a step of a later version'});await sign('Ann',PW);ok('25. a step this version does not have: the first one',!!(await until(()=>h2()=='Protect your account')));O('.nx').click();
 return{checks:C}}`;
module.exports = {STEPS, N: 25};
