// 1.6.5 (docs/plan-1.6.5.md Part 18, item 9): Open in Terminal in File Explorer's right-click menu (desktop/termat165.js). The steps taken in the desktop page,
// the same in Chromium (termat165_t.js), on Lite (iso/qt/webkit/termat165_ci.py) and in File Explorer's window on Native (iso/qt/native/termat165_t.js),
// against a stand-in whose home is real files (iso/qt/host/fixtures/hid_rd.py) and whose Linux terminal keeps the folder it was asked for, byte for byte
// (term_rd.py; the real one, with a real bash: iso/qt/host/termat165_t.sh). A module: STEPS is the page's code, as a string.
//   await __ta165() -> {checks: [[name, ok, detail]...]};  await __ta165show() -> a folder selected, its menu to be opened: its place
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||9000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(25)}return null};
 const P=(u,o)=>fetch('/api/test/'+u,{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o||{})}).then(r=>r.json()),T=o=>P('term',o),F=o=>P('hid',o);
 let X=null;const H=()=>homePath(),DOC=()=>homePath('DOCUMENTS'),ROOT=()=>'/persist/accounts/'+HD.acct;
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());await wait(500);return X};
 const Q=s=>X.body.querySelector(s),pane=()=>{const t=X.__ph.tabs()[0];return t.panes[t.act]},box=()=>Q('.xc');
 const els=()=>[...box().querySelectorAll('[data-k]')],nm=e=>e.dataset.k.replace(/^R:/,'').split('/').pop(),el=n=>els().find(e=>nm(e)==n);
 const quiet=async()=>{for(let i=0;i<4;i++){if(fsDirty)fsFlush();const c=HD.chain;await c;if(HD.chain===c&&!fsDirty)return}};
 const settled=()=>until(()=>!pane().hidq&&!/Reading|Loading/.test(box().textContent)&&(pane().remote||pane().special||!hidOn()||pane().hid&&pane().hid.g==HIDG));
 const go=async p=>{X.openPath(p);await until(()=>!pane().remote&&pkey(pane().path)==pkey(p)&&!hdNeeds(p));await settled();await wait(40)};
 const click=n=>el(n).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})),dbl=n=>el(n).dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));
 const LAB=/^Open in Terminal$/;
 const menu=n=>{const e=n?el(n):box(),r=e.getBoundingClientRect(),was=cmenu;let L=[];cmenu=(x,y,i)=>{L=i.filter(Array.isArray)};try{if(n)click(n);e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+20,clientY:r.top+(n?6:r.height-6)}))}finally{cmenu=was}return L},row=n=>menu(n).find(i=>LAB.test(i[0]));
 const open=async n=>{const k=(await T()).opened.length,i=row(n);if(!i||i[2]===false)return'no such row';i[1]();const r=await until(async()=>{const o=(await T()).opened;return o.length>k&&{v:o[o.length-1],n:o.length-k}},15000);await wait(150);return r?r.n==1?r.v:'opened '+r.n:'nothing asked'};
 window.__ta165x=()=>X;window.__ta165row=row;window.__ta165open=open;window.__ta165go=async p=>{await exp();await go(p)};window.__ta165T=T;
 window.__ta165show=async()=>{await exp();await go(DOC());click('Taxes');await wait(200);const r=el('Taxes').getBoundingClientRect();return[r.left+30,r.top+r.height/2]};
 const ODD=['$(reboot)','; rm -rf','-rf',"it's & <b>x",'Été à 日本','two  spaces'];
 window.__ta165=async function(){const R=[],ok=(n,c,d)=>R.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,900)]);let a,b,c;try{
  await F({reset:true,put:Object.assign({'Documents/.quiet/in/x.txt':'x','.odd $(x)/y.txt':'y'},Object.fromEntries(ODD.map(n=>['Documents/'+n+'/a.txt','a'])))});await T({installed:true,zero:true});await homeLoad();if(!CHOME)chAttach();await debStatus();localStorage.removeItem(hidK());await exp();EXPL.forEach(f=>f());
  await go(H());a=menu().map(i=>i[0]);b=menu('DOCUMENTS').map(i=>i[0]);c=menu('notes at the top.txt').map(i=>i[0]);
  ok('1. the menu of the empty part of a folder has it after New file and New…, of a folder after Open in new tab; a file\'s has none',LAB.test(a[3])&&/^New file/.test(a[1])&&a[2]=='New…'&&LAB.test(b[b.indexOf('Open in new tab')+1])&&!c.some(x=>LAB.test(x)),{a,b,c});
  a=await open('DOCUMENTS');ok('2. of a folder: the Linux terminal is asked to start in it, its name on the disk',a==ROOT()+'/Documents',a);
  a=await open();ok('3. of the empty part: the folder that is shown, here the home itself',a==ROOT(),a);
  await go(DOC());a=[];for(const n of ODD)a.push(await open(n));ok('4. a name a shell would run, cut or draw ('+ODD.length+' of them): the folder, letter for letter',a.join('\n')==ODD.map(n=>ROOT()+'/Documents/'+n).join('\n'),a);
  await go([...DOC(),ODD[0]]);a=await open();ok('5. ...and inside one, of its empty part',a==ROOT()+'/Documents/'+ODD[0],a);
  await go(DOC());(node(DOC()))['Just made']={};fsSave();X.refresh();await until(()=>el('Just made'));a=await open('Just made');b=await F();ok('6. a folder made a moment ago is on the disk before the terminal is asked',a==ROOT()+'/Documents/Just made'&&'Documents/Just made/' in b.files,{a,k:Object.keys(b.files).filter(k=>/Just/.test(k))});
  svj(hidK(),true);await F({put:{'.odd $(x)/y.txt':'y'}});hidChanged([]);await go(DOC());a=await open('.quiet');dbl('.quiet');await until(()=>el('in'));b=await open('in');c=await open();ok('7. a hidden folder, one in it, and its empty part',a==ROOT()+'/Documents/.quiet'&&b==ROOT()+'/Documents/.quiet/in'&&c==ROOT()+'/Documents/.quiet',{a,b,c});
  await go(H());a=await open('.odd $(x)');b=row('.ssh');ok('8. a hidden name with $(...) in it; the folder with the lock has no such row',a==ROOT()+'/.odd $(x)'&&!b,{a,b});localStorage.removeItem(hidK());
  X.openRemote({dev:'sdb1',root:'/media/stick',path:'/media/stick',label:'STICK'});await until(()=>pane().remote&&!/Loading/.test(box().textContent));a=menu().map(i=>i[0]);await F({});X.openRemote({dev:'all-disk',all:'disk',root:'/persist',path:'/persist',label:'This disk',ro:true});await until(()=>pane().remote&&pane().remote.all);await until(()=>el('Games'));b=[...menu(),...menu('Games')].map(i=>i[0]);
  X.openRemote({dev:'wine',root:'/home/acct1001/.wine/drive_c',path:'/home/acct1001/.wine/drive_c',label:'Wine'});await until(()=>pane().remote&&pane().remote.dev=='wine'&&el('Games'));c=[await open(),await open('Games')].join();
  ok('9. a USB stick and This disk, which Debian does not have: no such row; Wine\'s C: drive, which is in the home: there',a.length>2&&!a.some(x=>LAB.test(x))&&b.length>1&&!b.some(x=>LAB.test(x))&&c=='/home/acct1001/.wine/drive_c,/home/acct1001/.wine/drive_c/Games',{a,b,c});
  await go(H());X.body.querySelector('.xc').focus();pane().special='recent';X.refresh();await wait(200);a=menu().map(i=>i[0]);pane().special=null;X.refresh();await settled();ok('10. Recent files are no folder: not there',a.length>2&&!a.some(x=>LAB.test(x)),a);
  }catch(e){ok('the steps ran',0,String(e&&e.stack||e))}return{checks:R}};
})()`;
module.exports = {STEPS, COUNT: 10};
