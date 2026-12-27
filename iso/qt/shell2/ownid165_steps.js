// 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, step 3): "Use my own ID" (desktop/ownid165.js): the steps taken in the desktop page, the same in
// Chromium (ownid165_t.js), on Lite (iso/qt/webkit/ownid165_ci.py) and on Native (iso/qt/native/ownid165_t.js), against the same stand-in
// for rudolfd (iso/qt/host/fixtures/oauth_rd.py). Oracle is not opened: browser() is watched for the address. A module: STEPS is the page's code.
//   await __own165t() -> {checks: [[name, ok, detail]...]} (12)      await __own165pic(service, lang) -> its window, for a picture: its box
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),SEC='zq-not-'+'a-real-secret',G='123456789012-zqown0.apps.googleusercontent.com',M='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',OPENED=[];
 const T=async o=>(await(await fetch('/api/test/oauth',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const W=()=>wins.find(w=>w.__own165&&w.el.isConnected),q=s=>W().body.querySelector('.own165'+s),msg=()=>q('m').textContent,shut=()=>wins.filter(w=>w.__own165).forEach(w=>w.close());
 const open=async s=>{shut();const n=(await T()).calls.length;__ownid165(s);await until(async()=>(await T()).calls.length>n);await wait(120)};
 const type=(s,v)=>{q(s).value=v;q(s).dispatchEvent(new Event('input',{bubbles:true}))};
 const posts=async()=>(await T()).calls.filter(c=>c[0]=='POST');
 if(!window.__own165br){window.__own165br=browser;browser=function(u){if(typeof u=='string'&&/google|microsoft|dropbox/.test(u)){OPENED.push(u);return}return window.__own165br.apply(this,arguments)}}
 window.__own165pic=async(s,l)=>{S.lang=l||'en';setLang(S.lang);await T({reset:true});await open(s);await wait(300);const r=W().el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__own165t=async()=>{const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);let r,x=[];try{
  await T({reset:true});
  for(const [s,back,sec] of [['google','',true],['microsoft','http://localhost:905/signin/microsoft',false],['dropbox','http://localhost:905/signin/dropbox',false]]){await open(s);
   if(W().body.querySelectorAll('li').length!=4||!!q('s')!=sec||(q('a')?q('a').value:'')!=back||(q('a')&&!q('a').readOnly)||!q('x').hidden)x.push(s);q('o').click()}
  ok('1. each service has its guide in four steps; only Google a box for a secret; the return address to copy where the form asks for one; nothing to forget yet',!x.length,x);
  ok('2. "Open the page in Oracle" opens that service\'s page and no other',OPENED.join(' ')=='https://console.cloud.google.com/auth/overview/personal https://entra.microsoft.com/ https://www.dropbox.com/developers/console/apps',OPENED);
  await open('google');q('k').click();r=msg();const f1=document.activeElement==q('i');type('i',G);q('k').click();
  ok('3. nothing typed, then no secret: said, the box to fill has the keyboard, and rudolfd is not asked',/^Type the ID first/.test(r)&&f1&&/^Type the client secret/.test(msg())&&document.activeElement==q('s')&&!(await posts()).length,[r,msg()]);
  type('i',SEC);type('s','x-x-x-x-x');q('k').click();r=await until(()=>/^That is not a client ID of Google/.test(msg())&&q('m').classList.contains('bad'));
  ok('4. a wrong ID: said what Google\'s looks like',r&&document.activeElement==q('i')&&!q('i').disabled,msg());
  type('i','  '+G+' ');type('s',SEC);q('k').click();r=await until(()=>/^Kept\./.test(msg()));const p=(await posts()).pop();
  ok('5. the right one: sent once in the request\'s body, a line each, never in its address; kept; it can be forgotten now',r&&p&&p[1]=='oauth/own'&&p[2]=='service=google'&&p[3]==G+'\n'+SEC&&!q('x').hidden,[msg(),p&&p.slice(0,3)]);
  const left=()=>[...document.querySelectorAll('input,textarea')].some(i=>i.value.includes(SEC))||document.documentElement.outerHTML.includes(SEC)||Object.entries(localStorage).some(([k,v])=>(k+v).includes(SEC));
  ok('6. the secret is nowhere in the page after that: no box, no element, not its storage',!left(),q('s').value.length);
  await open('google');await until(()=>q('i').value);ok('7. opened again: the ID that is kept is shown, its box for the secret empty',q('i').value==G&&!q('s').value&&!q('x').hidden,q('i').value);
  await T({used:2});q('x').click();r=await until(()=>/^Your own ID is forgotten\./.test(msg()));ok('8. forgotten (an empty body): said, and that the sign-ins made with it go on',r&&(await posts()).pop()[3]===''&&/go on working until you disconnect them/.test(msg())&&q('x').hidden&&!q('i').value,msg());
  await T({own:{microsoft:''}});await open('microsoft');r=await until(()=>/kept on another computer/.test(msg()));ok('9. one that does not open here (another computer\'s): said, and it can be forgotten',r&&!q('x').hidden&&!q('i').value,msg());
  await T({fail:'keyring'});type('i',M);q('k').click();r=await until(()=>/could not be kept in this account/.test(msg()));ok('10. not kept: said so, never that it is, and what was typed stays',r&&q('i').value==M&&!/^Kept/.test(msg()),msg());
  await T({who:'nobody'});await open('dropbox');r=await until(()=>/^Sign in to an account/.test(msg()));ok('11. nobody signed in at rudolfd: said',r,msg());
  await T({reset:true});x=[];const was=S.lang||'en',en={};for(const s of ['google','microsoft','dropbox']){await open(s);en[s]=[...W().body.querySelectorAll('p,li,label>span:first-child:not(.notr),button')].map(e=>e.textContent)}
  for(const l of ['es','pt','fr','de','ru','zh','ja','ko'])for(const s of ['google','microsoft','dropbox']){S.lang=l;setLang(l);await open(s);const t=[...W().body.querySelectorAll('p,li,label>span:first-child:not(.notr),button')].map(e=>e.textContent),b=W().body.querySelector('.own165b'),f=W().body.querySelector('.own165f');
   t.forEach((v,i)=>{if(v&&v==en[s][i])x.push(l+' '+s+': '+v.slice(0,60))});if(b.scrollWidth>b.clientWidth||f.scrollWidth>f.clientWidth||f.getBoundingClientRect().bottom>W().body.getBoundingClientRect().bottom+1||f.getBoundingClientRect().bottom>innerHeight||b.clientHeight<200)x.push(l+' '+s+': cut')}
  S.lang=was;setLang(was);shut();ok('12. in each of the eight other languages every word of it is that language\'s, and nothing is cut off, its buttons on the screen',!x.length,x);
 }catch(e){ok('the steps ran',0,String(e&&e.stack||e))}return{checks:C}};
})();`;
module.exports = {STEPS};
