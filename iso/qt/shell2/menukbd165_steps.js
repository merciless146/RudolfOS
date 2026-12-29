// 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 21, track NF's page fault 4): a menu's rows with no key.
// The page's menu (cmenu, base_v24.html) made a <kbd> for every row, so a row with no key drew an empty key's pill (styles25.css kbd:
// its border and grey) and kept its room (32 px) at the right. Now a row has a <kbd> only when it has a key. The steps taken in the
// desktop page, the same in Chromium (menukbd165_t.js) and on Lite (iso/qt/webkit/menukbd165_ci.py); Native's own menus
// (rudolf-native.c cm_draw, librudolf-ui's rui_menu) are compared against Chromium's pictures by same_t.js and ui_t.js. A module:
// STEPS is the page's code, as a string (no // comments in the page's code).
//   await __mk165() -> {checks: [[name, ok, detail]...]}  (COUNT checks). The page must have been loaded with window.RUDOLFD set.
const COUNT = 14;
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||10000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const closeAll=()=>wins.slice().forEach(w=>{try{w.close()}catch(e){}});
 const menu=()=>document.querySelector('.ctx.cmenu');
 const rows=()=>[...(menu()||document.createElement('div')).querySelectorAll('.cmi')];
 const empties=()=>rows().filter(r=>{const k=r.querySelector('kbd');return k&&!k.textContent.trim()}).map(r=>r.querySelector('span').textContent);
 const keyless=()=>rows().filter(r=>!r.querySelector('kbd')).length;
 const right=r=>{const s=r.querySelector('span').getBoundingClientRect(),b=r.getBoundingClientRect();return Math.round(b.right-s.right)};
 window.__mk165=async()=>{const C=[];const ok=(n,c,d)=>C.push([n,!!c,c?undefined:d]);
  try{
   closeAll();cmenuClose();
   const HOSTILE='<img src=x onerror="window.__mk165x=1">';
   cmenu(200,200,[['Open',()=>{},true,{icon:'📂'}],['Copy',()=>{},true,{key:'Ctrl+C'}],'-',['Properties',()=>{},false],[HOSTILE,()=>{},true,{check:true}]]);
   await wait(50);const R=rows();
   ok('a menu of five rows has its four rows (one a line)',R.length==4,R.length);
   ok('the row with a key has its key, in its pill',R[1]&&R[1].querySelector('kbd')&&R[1].querySelector('kbd').textContent=='Ctrl+C',R[1]&&R[1].innerHTML);
   ok('the rows with no key have no key pill (an empty one was drawn)',R.length==4&&[0,2,3].every(i=>!R[i].querySelector('kbd')),R.map(r=>r.innerHTML));
   ok('a name is text, never markup',R[3]&&R[3].querySelector('span').textContent==HOSTILE&&!R[3].querySelector('img')&&!window.__mk165x,R[3]&&R[3].innerHTML);
   ok('a row with no key ends at its padding, not 32 px further in',R.length==4&&[0,2,3].every(i=>right(R[i])<=10.5),R.map(right));
   const w1=menu().offsetWidth;cmenuClose();
   const LONG='Properties of every one of the things chosen here';
   cmenu(200,200,[['Open',()=>{},true,{icon:'📂'}],[LONG,()=>{},false]]);await wait(50);const w2=menu().offsetWidth,sw=rows()[1].querySelector('span').scrollWidth;
   cmenu(200,200,[['Open',()=>{},true,{icon:'📂'}],[LONG,()=>{},false,{key:'Alt+Enter'}]]);await wait(50);const w3=menu().offsetWidth;
   ok('a menu with no key is as wide as its words need, no more (the row\'s 42 px and the box\'s 10 around them)',sw>200&&Math.abs(w2-sw-52)<=2,[w2,sw]);
   ok('a key still makes room for itself',w3>w2,[w2,w3]);
   cmenuClose();cmenu(200,200,[['Open',()=>{},true,{icon:'📂'}],['Copy',()=>{},true,{key:'Ctrl+C'}],'-',['Properties',()=>{},false],['Last',()=>{}]]);await wait(50);
   ok('the keyboard still reaches every row, a greyed one passed over',(()=>{const m=menu();m.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));m.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));m.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));return rows()[3].classList.contains('hi')})(),rows().map(r=>r.className));
   cmenuClose();
   deskMenu(300,300);await until(()=>menu(),3000);
   ok('the desktop\'s menu: no empty key pill',menu()&&!empties().length&&keyless()>0,[!!menu(),empties(),keyless()]);
   cmenuClose();
   const W=await explorer(homePath());await until(()=>W.body.querySelector('.xc'),8000);
   winMenu(W,320,200);await until(()=>menu(),3000);
   ok('a window\'s menu: no empty key pill, and Print still has its key',menu()&&!empties().length&&rows().some(r=>r.querySelector('kbd')&&/Ctrl\+P/.test(r.querySelector('kbd').textContent)),[empties(),rows().map(r=>r.textContent)]);
   cmenuClose();
   const v=W.body.querySelector('.xc'),vr=v.getBoundingClientRect();
   v.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:vr.right-20,clientY:vr.bottom-20,button:2}));await until(()=>menu(),3000);
   ok('File Explorer\'s menu: no empty key pill, its keys kept',menu()&&!empties().length&&rows().length>3,[!!menu(),empties(),rows().map(r=>r.textContent)]);
   const keyed=rows().filter(r=>r.querySelector('kbd')).length;
   ok('File Explorer\'s menu: some rows have keys and some none',keyed>0&&keyless()>0,[keyed,keyless()]);
   cmenuClose();
   if(typeof oaMenuRead=='function'){cmenu(10,10,[['A',()=>{}],['B',()=>{},true,{key:'F2'}]]);await wait(30);let r=null,e=null;try{r=oaMenuRead()}catch(x){e=String(x)}
    ok('the one-app window\'s reading of a menu (Native draws it) gives an empty key for a row with none',r&&r.items[0].key===''&&r.items[1].key=='F2',e||r)}
   else ok('the one-app window\'s reading of a menu (Native draws it) gives an empty key for a row with none',false,'no oaMenuRead');
   cmenuClose();closeAll();
   ok('no menu left open',!menu(),!!menu());
  }catch(e){ok('the steps ran without an error',false,String(e&&e.stack||e))}
  return {checks:C}};
})()`;
module.exports = {STEPS, COUNT};
