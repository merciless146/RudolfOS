// 1.6.5 (docs/plan-1.6.5.md Part 9, item 1): the steps of the check of a new password's 8 characters, run in the real desktop page: by
// pwlen165_t.js in Chromium (the baseline) and by iso/qt/webkit/pwlen165_ci.py on Lite. __pwlen165() walks the setup from its first
// page and answers {checks: [[name, true or false, what was seen]]}. What is typed goes through the boxes as a keyboard's does
// (beforeinput, input), so the boxes' own masking is what is read.
const STEPS = String.raw`
window.__pwlen165=async()=>{
 const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?'':d).slice(0,600)]),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms=15000)=>{for(let t=0;t<ms;t+=50){let v=null;try{v=f()}catch(e){}if(v)return v;await wait(50)}return null};
 const $q=s=>document.querySelector(s);
 const typ=(el,t)=>{el.focus();for(const ch of [...new Intl.Segmenter('en',{granularity:'grapheme'}).segment(t)].map(x=>x.segment)){const n=el.value.length;try{el.setSelectionRange(n,n)}catch(e){}
   el.dispatchEvent(new InputEvent('beforeinput',{inputType:'insertText',data:ch,bubbles:true}));el.value+=ch;try{el.setSelectionRange(el.value.length,el.value.length)}catch(e){}el.dispatchEvent(new InputEvent('input',{inputType:'insertText',data:ch,bubbles:true}))}};
 const clear=el=>{el.focus();el.setSelectionRange(0,el.value.length);el.dispatchEvent(new InputEvent('beforeinput',{inputType:'deleteContentBackward',bubbles:true}));el.value='';el.dispatchEvent(new InputEvent('input',{inputType:'deleteContentBackward',bubbles:true}))};
 const O=s=>$q('#oobe '+s),nx=()=>O('.nx').click(),h2=()=>(O('h2')||{}).textContent;
 const SHORT='Use a password of at least 8 characters.';
 /* ---- the setup ---- */
 await until(()=>O('.nx'));nx();await wait(100);nx();await until(()=>O('.p1'));typ(O('.nm'),'Ann');
 const boxes=async(a,b)=>{clear(O('.p1'));clear(O('.p2'));typ(O('.p1'),a);typ(O('.p2'),b===undefined?a:b);nx();await wait(900);return O('.err')?O('.err').textContent:h2()};
 ok('1. the setup: nothing typed, no hint; what a forgotten password means is said',O('.pwhint').hidden&&/Nobody can look up a forgotten password/.test(O('.oolost').textContent));
 let e=await boxes('mkptgxw');ok('2. the setup: 7 characters refused, said how many',e==SHORT&&O('.pwhint').textContent=='Too short: at least 8 characters.',[e,O('.pwhint').textContent]);
 e=await boxes('e\u0301'.repeat(7));ok('3. ...7 letters with their accents typed apart are 7 (14 code points)',e==SHORT,e);
 e=await boxes('\u{1F469}\u200D\u{1F4BB}'.repeat(7));ok('4. ...7 emoji of three parts are 7 (35 code units)',e==SHORT,e);
 e=await boxes('mkptgxwa','mkptgxwb');ok('5. ...8 that do not match: refused as before',e=='The passwords do not match.',e);
 const say=[];for(const w of ['abcdefg','abcdefgh','Summer26','horse battery','correct horse battery']){clear(O('.p1'));typ(O('.p1'),w);await wait(30);say.push(O('.pwhint').dataset.h+O('.pwhint').textContent.split(/[:.]/)[0])}
 clear(O('.p1'));ok('6. the hint in words as it is typed, nothing when the box is empty',say.join('|')=='0Too short|1Weak|2Fair|3Good|4Strong'&&O('.pwhint').hidden,say);
 const tr=[];for(const [l] of LANGS.filter(x=>x[0]!='en')){S.lang=l;a11yApply();await wait(30);for(const w of ['abcdefg','abcdefgh','Summer26','horse battery','correct horse battery']){clear(O('.p1'));typ(O('.p1'),w);await until(()=>!PW_SAY.includes(O('.pwhint').textContent),1000);if(PW_SAY.includes(O('.pwhint').textContent))tr.push(l+' '+O('.pwhint').textContent)}
   clear(O('.p1'));clear(O('.p2'));typ(O('.p1'),'abcdefg');nx();await until(()=>O('.err').textContent&&O('.err').textContent!=SHORT,1500);for(const s of ['.err','.oolost'])if(/password|character|Nobody/i.test(O(s).textContent)||!O(s).textContent)tr.push(l+' '+O(s).textContent)}
 S.lang='en';a11yApply();await wait(100);ok('7. every word of it in each of the wizard\'s languages ('+(LANGS.length-1)+')',!tr.length,tr);
 ok('8. every box named for the screen reader by its own label; the hint its description; an error announced',['oonm','oop1','oop2'].every(i=>$q('label[for='+i+']')&&accName($q('#'+i)))&&O('.err').getAttribute('role')=='alert'&&(typ(O('.p1'),'x'),O('.p1').getAttribute('aria-describedby')==O('.pwhint').id),[accName($q('#oop1'))]);
 e=await boxes('mkptgxwa');ok('9. 8 characters: taken, on to Privacy',e=='Privacy',e);nx();await wait(200);const kept=localStorage.getItem('bd95oobe')||'';nx();await until(()=>!$q('#oobe'));
 ok('10. ...the account made with it, the password kept nowhere',ACCTS[0].n=='Ann'&&await pwCheck(ACCTS[0],'mkptgxwa')&&!/mkptgxwa/.test(kept+JSON.stringify(localStorage)),[ACCTS.map(a=>a.n),kept]);
 /* ---- nobody is locked out: accounts with a password from before the rule ---- */
 const sign=async(n,p)=>{const L=$q('#login');lu.value=n;LP.clear();typ(lp,p);$q('#lg').click();await until(()=>USER&&USER.n==n&&getComputedStyle(L).display=='none',20000);return !!(USER&&USER.n==n&&getComputedStyle(L).display=='none')};
 const out=async()=>{userLogout();await until(()=>getComputedStyle($q('#login')).display!='none',8000);await wait(600)};
 ok('11. it signs in with the new password',await sign('Ann','mkptgxwa'),$q('#le').textContent);await out();
 ACCTS.length=0;ACCTS.push({n:'Four',h:await pwMake('abcd'),r:'admin',id:'uFour1'},{n:'One',h:await pwMake('k'),r:'user',id:'uOne1'},{n:'Older',h:await hsh('wxyz'),r:'user',id:'uOlder1'});saveUser();const before=JSON.stringify(ACCTS.map(a=>a.h));
 const asked=()=>[...document.querySelectorAll('.rmodal,.ntoast')].map(x=>x.textContent).filter(t=>/password|characters/i.test(t));
 let s=await sign('Four','abcd');await wait(1200);ok('12. an administrator whose password has 4 characters signs in, and is asked nothing about it',s&&!asked().length,[$q('#le').textContent,asked()]);
 lockScreen();await until(()=>$q('#lockov .lkp'));typ($q('#lockov .lkp'),'abcd');$q('#lockov .lku').click();await until(()=>!$q('#lockov'));ok('13. ...unlocks the lock screen',!$q('#lockov'));
 {const w=elevate('A change');await until(()=>$q('.rmodal .ep'));typ($q('.rmodal .ep'),'abcd');$q('.rmodal .ey').click();ok('14. ...and answers the administrator\'s prompt',await w===true)}
 await out();s=await sign('One','k');ok('15. a standard account\'s of 1 character signs in',s,$q('#le').textContent);await out();
 s=await sign('Older','wxyz');ok('16. one of 4 in the page\'s oldest form signs in, and moves to the present form as it did',s&&ACCTS[2].h.startsWith('p2$')&&await pwCheck(ACCTS[2],'wxyz'),ACCTS[2].h.slice(0,4));await out();
 ok('17. none of the others changed by any of it',JSON.stringify(ACCTS.map(a=>a.h).slice(0,2))==JSON.stringify(JSON.parse(before).slice(0,2)));
 {const g={n:'Guest',r:'guest',h:''};ok('18. Guest, which has no password, is as before',await pwCheck(g,'')===true&&await pwCheck(g,'x')===true)}
 /* ---- User Settings ---- */
 await sign('Four','abcd');settings('usr');await until(()=>$q('#np1'));const box=i=>$q('#'+i),um=()=>box('um').textContent;
 const apply=async o=>{for(const i of ['op','np1','np2','cp1','cp2'])clear(box(i));box('cn').value=o.cn||'';for(const i of ['op','np1','np2','cp1','cp2'])if(o[i])typ(box(i),o[i]);await wait(50);
   const f=[...document.querySelectorAll('.sfoot button')].find(b=>b.textContent=='Apply');box('np1').dispatchEvent(new Event('input',{bubbles:true}));if(f.disabled)f.disabled=false;f.click();await wait(200);const c=[...document.querySelectorAll('.sdlg button,.rmodal button')].find(b=>/^(Apply|Confirm|OK)$/.test(b.textContent));if(c)c.click();await wait(900);return $q('#um')?um():''};
 let m=await apply({op:'abcd',np1:'seven77',np2:'seven77'});ok('19. User Settings, your own new password: 7 refused, the old one stays',m==SHORT&&await pwCheck(USER,'abcd'),m);
 m=await apply({op:'abcd',cn:'Kid',cp1:'seven77',cp2:'seven77'});ok('20. ...a new account\'s: 7 refused, no account made',m==SHORT&&ACCTS.length==3,[m,ACCTS.length]);
 clear(box('np1'));typ(box('np1'),'seven77');ok('21. ...the hint under the box in its own column',!$q('#np1-h').hidden&&Math.abs($q('#np1-h').getBoundingClientRect().left-box('np1').getBoundingClientRect().left)<2,$q('#np1-h').textContent);
 m=await apply({op:'abcd',np1:'eight888',np2:'eight888'});ok('22. ...8 taken: the new one opens, the old one no more',/Password updated/.test(m||'')&&await pwCheck(USER,'eight888')&&!await pwCheck(USER,'abcd'),m);
 m=await apply({op:'eight888',cn:'Kid',cp1:'kid-1234',cp2:'kid-1234'});await until(()=>ACCTS.length==4,3000);ok('23. ...and an account of 8 made',ACCTS.length==4&&await pwCheck(ACCTS[3],'kid-1234'),m);
 /* ---- an administrator's reset ---- */
 {const o=ACCTS.find(a=>a.n=='One'),h0=o.h;acResetDlg(o,()=>{});const d=await until(()=>$q('.rmodal .y')&&$q('.rmodal'));const b=x=>d.querySelector(x);typ(b('.p1'),'seven77');typ(b('.p2'),'seven77');b('.y').click();await wait(300);const t=b('.rmmsg').textContent;
  clear(b('.p1'));clear(b('.p2'));typ(b('.p1'),'one-1234');typ(b('.p2'),'one-1234');const same=o.h==h0;b('.y').click();window.__elevTrust=Date.now();const ep=await until(()=>$q('.rmodal .ep')||(!document.body.contains(d)&&'no'),4000);if(ep&&ep!='no'){typ(ep,'eight888');$q('.rmodal .ey').click()}await until(()=>o.h!=h0,5000);
  ok('24. Reset password: 7 refused, 8 taken',t==SHORT&&same&&await pwCheck(o,'one-1234'),[t,same])}
 return{checks:C}}`;
module.exports = {STEPS};
