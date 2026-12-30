// 1.6.4 (docs/plan-1.6.4.md Part 20, item 5): a Trash for every drive (desktop/trash64.js, files25.js's Delete on a drive): the steps taken in
// the desktop page, the same in Chromium (trash164_t.js), on Lite (iso/qt/webkit/trash164_ci.py) and in File Explorer's window on Native
// (iso/qt/native/trash164_t.js), against the same stand-in for rudolfd's Trash requests (iso/qt/host/fixtures/trash_rd.py). A module: STEPS
// is the page's code, as a string.
//   await __tr164() -> {checks: [[name, ok, detail]...]}  (16 steps)
//   await __tr164show() -> the Trash window with C:\'s item, the home's and two drives': its box, for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),D='/media/st1',H='/home/acct1001';
 const T=async o=>(await(await fetch('/api/test/trash',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 let X=null,TW=null;
 window.__tr164files=()=>T({reset:true,kind:1,home:H,labels:{[D]:'STICK','/media/st2':'CARD'},stuck:[],
  drives:{[D]:'trash','/media/st2':'trash','/media/share':'share','/media/ro':'ro','/media/full':'full'},
  files:{[D+'/a.txt']:{size:10},[D+'/b.txt']:{size:20},[D+'/c.txt']:{size:30},[D+'/sub']:{dir:1},[D+'/sub/x.txt']:{size:4096},[D+'/mnt']:{dir:1,mount:1},
   '/media/share/s.txt':{size:5},'/media/ro/r.txt':{size:5},'/media/full/f.txt':{size:5},'/media/st2/photo.jpg':{size:4}},
  trash:{[H]:{items:[{name:'notes.txt',path:H+'/Documents/notes.txt',size:300,deleted:Date.UTC(2026,11,1,9,0)}],other:1},'/media/st2':{items:[{name:'old.jpg',path:'/media/st2/Camera/old.jpg',size:5000,deleted:Date.UTC(2026,11,2,9,0)}]}}});
 const rows=()=>[...X.body.querySelectorAll('.xc tr[data-k^="R:"]')].map(r=>r.dataset.k.slice(2)).sort().join();
 const ready=()=>!!X.body.querySelector('.xc tbody')&&!/Loading…/.test(X.body.querySelector('.xc').textContent);
 const has=n=>rows().split(',').includes(n),stat=()=>X.body.querySelector('.stat').textContent;
 const go=async(path,label)=>{X.openRemote({dev:path.split('/')[2],root:path,path,label});await until(()=>ready()&&X.body.querySelector('.xc tr[data-k^="R:"]')&&X.body.querySelector('.ad').value==path)};
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());await go(D,'STICK');return X};
 const pick=async ns=>{await until(()=>ready()&&ns.every(n=>X.body.querySelector('tr[data-k="R:'+n+'"]')));X.body.querySelector('tr[data-k="R:'+ns[0]+'"]').click();for(const n of ns.slice(1))X.body.querySelector('tr[data-k="R:'+n+'"]').dispatchEvent(new MouseEvent('click',{bubbles:true,ctrlKey:true}));await wait(50)};
 const dlgOf=W=>W.body.querySelector('.dlg'),ask=W=>until(()=>dlgOf(W)),txt=W=>(dlgOf(W)||{}).textContent||'';
 const press=(W,t)=>{const b=[...dlgOf(W).querySelectorAll('button')].find(b=>b.textContent==t);b.click();return!!b};
 const calls=async w=>(await T()).calls.filter(c=>c[1]==w);
 const del=async()=>{await until(()=>ready()&&X.body.querySelector('.xrb .rdl'));X.body.querySelector('.xrb .rdl').click()};
 const trw=async()=>{if(TW&&TW.el.isConnected)TW.close();TW=trash();await until(()=>trdMine()&&TW.body.querySelector('.tr-row'));await wait(100);return TW};
 const trows=()=>[...TW.body.querySelectorAll('.tl>.tr-row,.tl>.trh,.tl>.trnote')].map(r=>r.classList.contains('trh')?'#'+r.firstChild.textContent:r.classList.contains('trnote')?'!':r.querySelector('b').textContent+'@'+r.querySelector('i').textContent);
 const trow=n=>[...TW.body.querySelectorAll('.tl>.tr-row')].find(r=>r.querySelector('b').textContent==n);
 window.__tr164show=async()=>{await __tr164files();TR.length=0;TR.push({n:'LETTER.TXT',from:homePath('DOCUMENTS'),v:'Dear Rudolf',t:Date.UTC(2026,11,3,9,0)});trSave();
  await trdLoad();await trw();TW.el.style.left='60px';TW.el.style.top='40px';await wait(300);const r=TW.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__tr164win=()=>TW;
 window.__tr164=async function(){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);
  await __tr164files();TR.length=0;trSave();await exp();await go(D,'STICK');
  await pick(['a.txt']);await del();await ask(X);const q1=txt(X),g=(await calls('fs/trash'))[0];
  ok('1. Delete on a drive with a Trash: rudolfd asked first (GET fs/trash), then "Move to the Trash?", as C:\\ asks',/^Move “a\.txt” to the Trash\?You can restore it from the Trash, or press Undo\./.test(q1)&&g&&g[0]=='GET'&&/path=%2Fmedia%2Fst1%2Fa\.txt/.test(g[2]),{q1,g});
  press(X,'Move to Trash');let r=await until(()=>ready()&&!has('a.txt')&&/^Moved/.test(stat()),5000);
  ok('2. ...moved (POST fs/trash): gone from the drive, said so, and in the Trash\'s list',r&&stat()=='Moved 1 item to the Trash.'&&(await calls('fs/trash')).some(c=>c[0]=='POST')&&await until(()=>TRD.items.some(x=>x.path==D+'/a.txt')),{stat:stat(),items:TRD.items});
  X.body.querySelector('.xc').dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));r=await until(()=>ready()&&has('a.txt'),5000);
  ok('3. Ctrl+Z puts it back (POST fs/trash-restore), from the drive\'s Trash',r&&(await calls('fs/trash-restore')).length==1&&await until(()=>!TRD.items.some(x=>x.path==D+'/a.txt')),{rows:rows(),stat:stat()});
  await pick(['b.txt','sub']);await del();await ask(X);const q2=txt(X);press(X,'Move to Trash');r=await until(()=>ready()&&!has('b.txt')&&!has('sub')&&/^Moved/.test(stat()),5000);
  ok('4. two items, a folder with its files: asked once, both moved',/^Move 2 items to the Trash\?/.test(q2)&&r&&stat()=='Moved 2 items to the Trash.',{q2,stat:stat()});
  await pick(['c.txt','mnt']);await del();await ask(X);press(X,'Move to Trash');await until(()=>/for good/.test(txt(X))&&ready()&&!has('c.txt'),5000);const q3=txt(X);
  ok('5. another drive mounted inside the folder: the rest moved, then that one asked about once, with rudolfd\'s reason',!has('c.txt')&&has('mnt')&&q3=='Delete “mnt” from STICK for good?This is another drive inside this folder, without a Trash: what is deleted is gone for good. This cannot be undone.CancelDelete for good',q3);
  press(X,'Cancel');await wait(200);await until(ready);ok('6. ...Cancel: it stays',has('mnt')&&!(await calls('fs/delete')).length);
  await go('/media/share','SHARE');await pick(['s.txt']);await del();await ask(X);const q4=txt(X);
  ok('7. a network share has no Trash: Delete is final, said with rudolfd\'s words and asked first',q4=='Delete “s.txt” from SHARE for good?A network share has no Trash: what is deleted is gone for good. This cannot be undone.CancelDelete for good'&&!(await calls('fs/trash')).some(c=>c[0]=='POST'&&/share/.test(c[2])),q4);
  press(X,'Delete for good');r=await until(()=>ready()&&/^Deleted 1 item/.test(stat())&&!has('s.txt'),8000);ok('8. ...Delete for good: deleted (fs/delete), said so',r&&(await calls('fs/delete')).some(c=>/s\.txt/.test(c[2]))&&!has('s.txt'),{stat:stat()});
  await go('/media/ro','OLD DISK');await pick(['r.txt']);await del();r=await until(()=>/read only/.test(stat()),5000);
  ok('9. a read-only drive: "nothing on it can be deleted" said, nothing asked',r&&stat()=='This drive is read only: nothing on it can be deleted.'&&!dlgOf(X)&&has('r.txt'),{stat:stat()});
  await go('/media/full','FULL');await pick(['f.txt']);await del();await ask(X);press(X,'Move to Trash');await until(()=>/for good/.test(txt(X)),5000);const q5=txt(X);press(X,'Cancel');await until(()=>ready()&&has('f.txt'));   // (the folder is read again after the refusal, and has no rows meanwhile)
  ok('10. a drive that fills up: the move refused, then asked once whether to delete it for good',/^Delete “f\.txt” from FULL for good\?This drive is full, so nothing more can be kept in its Trash/.test(q5)&&has('f.txt'),q5);
  TR.push({n:'LETTER.TXT',from:homePath('DOCUMENTS'),v:'Dear Rudolf',t:Date.now()});trSave();await trw();const L1=trows();
  ok('11. the Trash window: C:\\\'s item, then each Trash under its drive\'s name (the home\'s, STICK\'s, CARD\'s), where each was; the Linux app\'s hidden one counted',
   L1.join('|')==['#Rudolf OS (C:)','LETTER.TXT@'+homePath('DOCUMENTS').join('\\'),'#Your home folder','notes.txt@Your home folder\\Documents','!','#STICK','c.txt@STICK','b.txt@STICK','sub@STICK','#CARD','old.jpg@CARD\\Camera'].join('|')&&/1 item a Linux app deleted/.test(TW.body.querySelector('.trnote').textContent),L1);
  const st0=TW.body.querySelector('.st').textContent;ok('12. ...its status line counts every one',/^7 item\(s\)/.test(st0),st0);
  trow('b.txt').click();TW.body.querySelector('.rs').click();r=await until(()=>!trow('b.txt'),5000);await go(D,'STICK');
  ok('13. Restore of a drive\'s item: back where it was (POST fs/trash-restore), gone from the list',r&&has('b.txt')&&(await calls('fs/trash-restore')).at(-1)[2]=='trash=%2Fmedia%2Fst1&name=b.txt',{rows:rows()});
  await T({files:{[D+'/c.txt']:{size:1}}});trow('c.txt').click();TW.body.querySelector('.rs').click();r=await until(()=>/^Not restored/.test(TW.body.querySelector('.st').textContent),5000);
  ok('14. ...something of that name there already: rudolfd\'s words, the item kept',r&&TW.body.querySelector('.st').textContent=='Not restored: “c.txt”: Something with that name is already there.'&&!!trow('c.txt'),TW.body.querySelector('.st').textContent);
  trow('sub').click();TW.body.querySelector('.df').click();await ask(TW);press(TW,'Delete');r=await until(()=>!trow('sub'),5000);
  ok('15. Delete forever of one drive item: asked, then that one emptied (POST fs/trash-empty?trash=&name=)',r&&(await calls('fs/trash-empty')).at(-1)[2]=='trash=%2Fmedia%2Fst1&name=sub',await calls('fs/trash-empty'));
  TW.body.querySelector('.tl').dispatchEvent(new KeyboardEvent('keydown',{key:'a',ctrlKey:true,bubbles:true}));const all=TW.body.querySelectorAll('.tl>.tr-row.s').length;
  await T({stuck:['old.jpg']});TW.body.querySelector('.em').click();await ask(TW);const q6=txt(TW);press(TW,'Delete');r=await until(()=>/^Not all deleted/.test(TW.body.querySelector('.st').textContent),5000);
  ok('16. Ctrl+A selects every row; Empty Trash counts them all (the hidden one too); an item rudolfd could not delete said, and still listed',all==4&&/^Empty the Trash\?5 item\(s\) will be deleted permanently\./.test(q6)&&r&&TW.body.querySelector('.st').textContent=='Not all deleted: 1 item could not be deleted.'&&trows().join('|')=='#CARD|old.jpg@CARD\\Camera'&&!TR.length,{all,q6,st:TW.body.querySelector('.st').textContent,rows:trows()});
  const ic=document.querySelector('.ic.tr'),full=ic?ic.classList.contains('full'):null;
  await T({stuck:[]});TW.body.querySelector('.em').click();await ask(TW);press(TW,'Delete');r=await until(()=>/The Trash is empty/.test(TW.body.querySelector('.tl').textContent),5000);
  ok('17. ...emptied again: the window empty; the desktop\'s Trash full while a drive\'s held something, empty now',r&&(ic?full===true&&!ic.classList.contains('full'):true)&&(await calls('fs/trash-empty')).at(-1)[2]=='',{full,ic:!!ic});
  await T({kind:2});await go(D,'STICK');await pick(['a.txt']);await del();await ask(X);const q7=txt(X);press(X,'Cancel');
  ok('18. Guest: no Trash, Delete is final and asked first, in rudolfd\'s words',q7=='Delete “a.txt” from STICK for good?Guest has no Trash: what is deleted is gone for good. This cannot be undone.CancelDelete for good',q7);
  await T({kind:1});TW.close();TW=null;return{checks:C}}})();1`;
module.exports = {STEPS};
