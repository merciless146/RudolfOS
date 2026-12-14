// 1.6.4 (the owner's report of 2026-12-14, track P): the steps pin164_t.js (Chromium) and iso/qt/webkit/pin164_ci.py (Lite) take in the
// desktop page, the same on both: an app taken off the taskbar is put back from its desktop icon's menu, its Properties, the Start menu,
// its window's taskbar button and File Explorer's Desktop folder; each time the menu's item and Properties' button say the same, the
// pinned list keeps the other apps' order, and each account keeps its own list. A module: STEPS is the page's code, as a string.
//   (in the page) await __pin164('a', 'a1', 'b', 'b1') -> {checks: [[name, ok, detail]...]}
const STEPS = String.raw`window.__pin164=async function(A,PA,B,PB){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,600)]);
 const IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);await wait(800)};
 const shut=()=>{try{cmenuClose()}catch(e){}document.querySelectorAll('.ctx').forEach(c=>c.remove())};
 const rows=()=>CMENU?[...CMENU.el.querySelectorAll('.cmi')].map(x=>x.querySelector('span').textContent):[];
 const ctx=async el=>{shut();if(!el)return [];const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+Math.min(10,r.width/2),clientY:r.top+Math.min(10,r.height/2)}));await wait(150);return rows()};
 const pick=async l=>{const it=CMENU&&[...CMENU.el.querySelectorAll('.cmi')].find(x=>x.querySelector('span').textContent==l);if(!it){shut();return false}it.click();await wait(250);return true};
 const K='settings',pins=()=>pinList(),btn=k=>document.querySelector('#pins button.pin[data-k="'+k+'"]');
 const icon=k=>deskIconFor(k),li=k=>document.querySelector('#menu li[data-a="'+k+'"]')||document.querySelector('#menu li[data-v25="'+k+'"]');
 const pinRow=r=>r.find(x=>x=='Pin to taskbar'||x=='Unpin from taskbar')||null;
 const want=on=>on?'Unpin from taskbar':'Pin to taskbar';
 /* Properties' own button (appprops56.js: General's buttons) */
 let PW=null;const props=()=>{if(PW&&PW.el&&PW.el.isConnected)PW.close();PW=appProps(K);return PW};
 const pbtn=()=>{const W=PW&&PW.el&&PW.el.isConnected?PW:props();return [...W.body.querySelectorAll('button')].find(b=>/^(Un)?[Pp]in (from|to) taskbar$/.test(b.textContent))};
 const agree=async(n,on)=>{const d=pinRow(await ctx(icon(K)));shut();const p=(pbtn()||{}).textContent;const s=pinRow(await ctx(li(K)));shut();
  ok(n+': the desktop icon\'s menu, Properties and the Start menu all say '+want(on)+'; the taskbar '+(on?'has':'lacks')+' its button',d==want(on)&&p==want(on)&&s==want(on)&&!!btn(K)==on&&pins().includes(K)==on,{desk:d,props:p,start:s,btn:!!btn(K),pins:pins()})};
 const others=(a,b)=>JSON.stringify(a.filter(k=>k!=K))==JSON.stringify(b.filter(k=>k!=K));
 await IN(A,PA);
 for(const k of [K,'browser'])if(!deskHasApp(k))deskAdd(k);await wait(300);
 const P0=pins();ok('0. '+A+'\'s pinned apps include Settings, its desktop icon is there',P0.includes(K)&&!!icon(K)&&!!btn(K),{P0,icon:!!icon(K)});
 /* 1. unpinned from its taskbar button */
 {const r=await ctx(btn(K));ok('1. the pinned button\'s menu offers Unpin from taskbar',r.includes('Unpin from taskbar'),r);await pick('Unpin from taskbar');await agree('1b',false)}
 /* 2. pinned again from the desktop icon's menu, the item after Remove from desktop */
 {const r=await ctx(icon(K)),i=r.indexOf('Remove from desktop');
  ok('2. the desktop icon\'s menu: Open, Remove from desktop, Pin to taskbar, then Arrange icons by name, Desktop icons…, Properties',JSON.stringify(r)==JSON.stringify(['Open','Remove from desktop','Pin to taskbar','Arrange icons by name','Desktop icons…','Properties'])&&r[i+1]=='Pin to taskbar',r);
  await pick('Pin to taskbar');await agree('2b',true);ok('2c. the pinned order kept (Settings back in its place at the end, the others as they were)',JSON.stringify(pins())==JSON.stringify(P0.filter(k=>k!=K).concat(K))&&others(pins(),P0),{P0,now:pins()})}
 /* 3. Properties' button, both ways; the menu follows it */
 {props();const b=pbtn();ok('3. Properties says Unpin from taskbar',b&&b.textContent=='Unpin from taskbar',b&&b.textContent);b.click();await wait(250);await agree('3b',false);
  pbtn().click();await wait(250);await agree('3c',true);PW.close();PW=null}
 /* 4. off from the desktop icon, back from the Start menu */
 {await ctx(icon(K));await pick('Unpin from taskbar');await agree('4',false);
  const r=await ctx(li(K));ok('4b. the Start menu item\'s menu offers Pin to taskbar',r.includes('Pin to taskbar'),r);await pick('Pin to taskbar');await agree('4c',true)}
 /* 5. a running window's taskbar button, both ways */
 {launch(K);await wait(800);const W=wins.find(o=>o.app==K);const tb=W&&W.tb;
  let r=await ctx(tb);ok('5. its window\'s taskbar button offers Unpin from taskbar',r.includes('Unpin from taskbar'),r);await pick('Unpin from taskbar');await agree('5b',false);
  r=await ctx(tb);ok('5c. and then Pin to taskbar',r.includes('Pin to taskbar'),r);await pick('Pin to taskbar');await agree('5d',true);W&&W.close();await wait(200)}
 /* 6. File Explorer's Desktop folder: the shortcut's menu, the same item */
 {const n0=wins.length;explorer(homePath('DESKTOP'));await wait(1200);const W=wins.at(-1),name=icon(K).querySelector('span').textContent.trim();
  const l=W&&[...W.el.querySelectorAll('.xlnk')].find(x=>((x.tagName=='TR'?x.firstChild:x).textContent||'').trim().endsWith(name));
  let r=await ctx(l);ok('6. File Explorer\'s Desktop folder: Settings\' shortcut offers Unpin from taskbar after Remove from desktop',JSON.stringify(r)==JSON.stringify(['Open','Remove from desktop','Unpin from taskbar']),{r,found:!!l,n0});
  await pick('Unpin from taskbar');await agree('6b',false);r=await ctx(l);await pick('Pin to taskbar');await agree('6c',true);W&&W.close();await wait(200)}
 /* 7. another app (Oracle, in the middle) off and on: the others' order kept */
 {const before=pins();await ctx(icon('browser'));await pick(want(before.includes('browser')));await ctx(icon('browser'));await pick(want(pins().includes('browser')));
  const now=pins();ok('7. Oracle off and on again from its desktop icon: it goes to the end, the others keep their order',now.includes('browser')==before.includes('browser')&&JSON.stringify(now.filter(k=>k!='browser'))==JSON.stringify(before.filter(k=>k!='browser')),{before,now})}
 /* 8. each account its own list */
 {await ctx(icon(K));await pick('Unpin from taskbar');const PA1=pins();
  await IN(B,PB);if(!deskHasApp(K))deskAdd(K);await wait(300);const PB0=pins();
  ok('8. '+B+' has Settings pinned still (her own list): her desktop icon says Unpin from taskbar',PB0.includes(K)&&pinRow(await ctx(icon(K)))=='Unpin from taskbar',{PA1,PB0});
  await pick('Unpin from taskbar');await ctx(icon(K));await pick('Pin to taskbar');const PB1=pins();
  await IN(A,PA);if(!deskHasApp(K))deskAdd(K);await wait(300);const PA2=pins(),dA=pinRow(await ctx(icon(K)));shut();const pA=(pbtn()||{}).textContent;
  ok('8b. back as '+A+': Settings still off her taskbar, her desktop icon and Properties say Pin to taskbar',!PA2.includes(K)&&JSON.stringify(PA2)==JSON.stringify(PA1)&&dA=='Pin to taskbar'&&pA=='Pin to taskbar',{PA1,PA2,PB1,dA,pA});
  shut();PW&&PW.close();PW=null}
 shut();return {checks:C}}`;
module.exports = {STEPS};
