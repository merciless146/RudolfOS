// 1.6.4 (docs/plan-1.6.4.md Part 20, item 3): Properties › Permissions (desktop/fsperm64.js): the steps taken in the desktop page, the same in
// Chromium (fsperm164_t.js), on Lite (iso/qt/webkit/fsperm164_ci.py) and in File Explorer's window on Native (iso/qt/native/fsperm164_t.js),
// against the same stand-in for rudolfd's fs/perm (iso/qt/host/fixtures/fsperm_rd.py). A module: STEPS is the page's code, as a string.
//   (in the page, signed in as the administrator ME, whose password is PW) await __perm164(ME, PW, OTHER) -> {checks: [[name, ok, detail]...]}
//   await __perm164show(NAME) -> the Permissions tab of that file open, for a picture: its window's box
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),D='/media/st1';
 const T=async o=>(await(await fetch('/api/test/fsperm',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=f()}catch(e){}if(r)return r;await wait(40)}return null};
 let X=null;const ACC=n=>ACCTS.find(a=>a.n==n);
 window.__perm164files=async(me,other)=>{const a=ACC(me).id,b=ACC(other).id,m=1001,o=1002;await T({kind:1,uid:m,acct:a,accts:[[m,a],[o,b]],refuse:null,files:{
  '/media/st1':{uid:0,gid:0,dir:1},[D+'/mine.txt']:{uid:m,gid:m,mode:0o644},[D+'/folder']:{uid:m,gid:1000,mode:0o2750,dir:1},[D+'/theirs.txt']:{uid:o,gid:o,mode:0o640},[D+'/root.txt']:{uid:0,gid:0,mode:0o4755},
  [D+'/twice.txt']:{uid:o,gid:o,mode:0o644,links:2},[D+'/pipe']:{uid:m,gid:m,mode:0o644,kind:'fifo'},[D+'/fat.txt']:{fs:'vfat'},[D+'/share.txt']:{fs:'cifs'},[D+'/ro.txt']:{uid:m,gid:m,ro:1},'/usr/share/sys.txt':{uid:0,gid:0}}})};
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());X.openRemote({dev:'st1',root:D,path:D,label:'STICK'});
  await until(()=>X.body.querySelector('tr[data-k="R:mine.txt"]'));return X};
 const shut=()=>wins.filter(w=>w!==X&&/^Properties/.test(w.el.querySelector('.t').textContent)).forEach(w=>w.close());
 /* Properties of a file of the drive, by its row's menu (Native draws that menu itself, above the window: there Alt+Enter, and its menu in Native's own test), then its tab Permissions */
 /* (the row waited for: a redraw of the drive's folder says "Loading…" for a moment, and the row was looked for just then) */
 const open=async n=>{shut();await exp();const r=await until(()=>X.body.querySelector('tr[data-k="R:'+n+'"]'));r.click();const b=r.getBoundingClientRect();
  if(typeof oaNative=='function'&&oaNative())X.body.querySelector('.xc').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',altKey:true,bubbles:true,cancelable:true}));
  else{r.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:b.left+30,clientY:b.top+5}));(await until(()=>[...document.querySelectorAll('.ctx .cmi')].find(x=>x.querySelector('span').textContent=='Properties'))).click()}
  const W=await until(()=>wins.find(w=>w!==X&&/^Properties/.test(w.el.querySelector('.t').textContent)&&w.body.querySelector('[role=tab]')));
  W.body.querySelectorAll('[role=tab]')[1].click();await until(()=>W.body.querySelector('.pmbtns'));return W};
 const look=W=>{const q=s=>W.body.querySelector('.pmpane '+s),sel=s=>q(s)&&q(s).selectedOptions[0].textContent;return{boxes:[...W.body.querySelectorAll('.pmgrid input')].map(c=>c.checked?1:0).join(''),dis:[...W.body.querySelectorAll('.pmpane input,.pmpane select')].filter(c=>c.disabled).length,
  n:W.body.querySelectorAll('.pmpane input,.pmpane select').length,owner:sel('.pmo'),group:sel('.pmg'),why:(q('.pmwhy')||{}).textContent||'',msg:(q('.pmmsg')||{}).textContent||'',apply:q('.pma')?!q('.pma').disabled:null,may:[...W.body.querySelectorAll('.pmpane .ptab tr')].map(r=>r.textContent).find(t=>/^You may/.test(t))||''}};
 const box=(W,l)=>W.body.querySelector('.pmgrid input[aria-label="'+l+'"]'),choose=(W,c,t)=>{const s=W.body.querySelector(c),o=[...s.options].find(x=>x.textContent==t);s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}))};
 const apply=async W=>{W.body.querySelector('.pma').click();await until(()=>document.querySelector('body>.rmodal .ep')||!/^(Saving|$)/.test(look(W).msg));return look(W)};
 const prompt=()=>document.querySelector('body>.rmodal .ep'),type=(i,t)=>{i.focus();i.setSelectionRange(0,i.value.length);i.dispatchEvent(new InputEvent('beforeinput',{inputType:'insertText',data:t}));i.value=t;i.dispatchEvent(new InputEvent('input',{inputType:'insertText',data:t}))};
 const last=async()=>(await T()).calls.filter(c=>c[0]=='POST').at(-1);
 window.__perm164show=async n=>{const W=await open(n);await until(()=>W.body.querySelector('.pmgrid input,.pmwhy'));await wait(200);const r=W.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__perm164=async function(ME,PW,OTHER){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);
  await T({admin:[ME,PW]});await __perm164files(ME,OTHER);let W=await open('mine.txt'),s=look(W);
  {const t=[...W.body.querySelectorAll('[role=tab]')],g=W.body.querySelector('.appane');ok('1. Properties has the tabs General (as before: name, where, size, Close) and Permissions',t.map(x=>x.textContent).join()=='General,Permissions'&&t[1].getAttribute('aria-selected')=='true'&&/mine\.txt/.test(g.textContent)&&/Location/.test(g.textContent)&&/2(\.0)? KB/.test(g.textContent)&&/Close/.test(g.textContent)&&g.style.display=='none',g.textContent)}
  ok('2. the account\'s own file: its owner and group, rw- r-- r--, what it may do; nothing to apply yet',s.boxes=='110100100'&&s.owner==ME+' (you)'&&s.group==ME+'’s group'&&s.may=='You mayread it and change it'&&s.dis==0&&s.n==11&&s.apply===false&&!s.why,s);
  box(W,'Group: write').click();const a0=look(W).apply;s=await apply(W);let c=await last();
  ok('3. the group given write: only that sent, no administrator asked, and what rudolfd answered shown',a0===true&&JSON.stringify(c)==JSON.stringify(['POST',D+'/mine.txt',{mode:'0664'}])&&s.boxes=='110110100'&&s.msg=='Saved.'&&s.apply===false&&!prompt(),{s,c});
  box(W,'Group: write').click();box(W,'Group: write').click();ok('4. a box ticked and unticked again: nothing to apply',look(W).apply===false,look(W));
  choose(W,'.pmg','Every account');const a1=look(W);s=await apply(W);c=await last();ok('5. a group the account is in (every account): no administrator asked',a1.msg==''&&JSON.stringify(c[2])=='{"group":"rudolf"}'&&s.group=='Every account'&&s.msg=='Saved.',{a1,s,c});
  choose(W,'.pmo',OTHER);const a2=look(W);await apply(W);ok('6. another owner: said before that an administrator is asked; Apply opens the administrator\'s prompt',/An administrator is asked/.test(a2.msg)&&!!prompt()&&/owner, group or permissions of “mine\.txt”/.test(document.querySelector('body>.rmodal .rmr').textContent),a2);
  document.querySelector('body>.rmodal .en').click();await until(()=>/Nothing was changed/.test(look(W).msg));s=look(W);ok('7. ...Cancel: nothing changed, the choice still there to apply',s.owner==OTHER&&s.apply===true&&/did not allow it/.test(s.msg),s);
  await apply(W);type(prompt(),'not it');document.querySelector('body>.rmodal .ey').click();await until(()=>document.querySelector('body>.rmodal .rmmsg').textContent);ok('8. ...a wrong password is said in the prompt, which stays',!!prompt()&&document.querySelector('body>.rmodal .rmmsg').textContent=='Wrong password.');
  await T({refuse:[429,'Too many failed attempts. Please wait 30 seconds and try again.']});type(prompt(),PW);document.querySelector('body>.rmodal .ey').click();await until(()=>/^Not changed/.test(look(W).msg),15000);s=look(W);
  ok('9. ...rudolfd refuses (too many attempts): its words, the choice kept, nothing changed',s.msg=='Not changed: Too many failed attempts. Please wait 30 seconds and try again.'&&s.owner==OTHER&&s.apply===true&&!prompt(),s);
  await T({refuse:null});await apply(W);type(prompt(),PW);document.querySelector('body>.rmodal .ey').click();await until(()=>/^Saved/.test(look(W).msg),15000);s=look(W);c=await last();
  ok('10. ...allowed: the same change with the name and password, the new owner shown; now an administrator\'s to change',JSON.stringify(c[2])==JSON.stringify({owner:'acct1002',n:ME,p:PW})&&s.owner==OTHER&&s.msg=='Saved.',{s,c:c&&Object.keys(c[2])});
  W=await open('folder');s=look(W);const nt=W.body.querySelector('.pmpane .apnote').textContent;ok('11. a folder: Open in place of Run, and that only this folder changes',/Read\s*Write\s*Open/.test(W.body.querySelector('.pmgrid').textContent)&&/Only this folder changes/.test(nt)&&s.boxes=='111101000'&&/see what is in it, change what is in it and open it/.test(s.may),s);
  box(W,'Everyone: open').click();s=await apply(W);c=await last();ok('12. ...changed: its set-group mark kept by rudolfd, only the mode sent',JSON.stringify(c[2])=='{"mode":"0751"}'&&s.boxes=='111101001'&&(await T()).files[D+'/folder'].mode==0o2751,{s,c});
  W=await open('root.txt');s=look(W);ok('13. the system\'s file on the drive: the boxes live, its mark to run as its owner said',s.owner=='The system (root)'&&s.dis==0&&/run as its owner/.test(W.body.querySelector('.pmpane').textContent),s);
  box(W,'Everyone: read').click();const a3=look(W);await apply(W);const pr=!!prompt();if(pr)document.querySelector('body>.rmodal .en').click();ok('14. ...an administrator is asked for any change of it',/An administrator is asked/.test(a3.msg)&&pr,a3);
  for(const [n,f,w] of [['15. a FAT drive','fat.txt',/^This drive has no permissions of its own \(FAT, exFAT and NTFS have none\)/],['16. a network share','share.txt',/^A network share keeps its permissions on the computer it is on/]]){W=await open(f);s=look(W);ok(n+': says so and offers nothing',w.test(s.why)&&s.n==0&&s.apply===null,s)}
  for(const [n,f,w] of [['17. a file with a second name (a hard link), another\'s','twice.txt',/second name somewhere else/],['18. a pipe','pipe',/^Only a file's or a folder's permissions can be changed\.$/],['19. a read-only drive','ro.txt',/^This drive is read only\.$/]]){W=await open(f);s=look(W);ok(n+': shown greyed, with rudolfd\'s reason',w.test(s.why)&&s.n==11&&s.dis==11&&s.apply===false,s)}
  await T({kind:2,uid:1000,acct:''});W=await open('theirs.txt');s=look(W);ok('20. a Guest: shown greyed, "Guest cannot change permissions."',s.why=='Guest cannot change permissions.'&&s.dis==11&&s.apply===false,s);
  await T({kind:1,uid:1002,acct:ACC(OTHER).id});W=await open('theirs.txt');s=look(W);ok('21. a standard account, its own file: live',s.dis==0&&!s.why,s);
  W=await open('mine.txt');await T({kind:1,uid:1001,acct:ACC(ME).id});
  {shut();const P=wins.length,V=win('Properties','ℹ️',460,440);V.body.textContent='';permTabs(V,{path:'/persist/etc/rudolf/token',name:'token'});V.body.querySelectorAll('[role=tab]')[1].click();await until(()=>V.body.querySelector('.pmr'));s=look(V);ok('22. a place never shown: rudolfd\'s refusal, nothing else, Try again',s.why=='Not a place this account can reach.'&&s.n==0,s);
   V.close();const U=win('Properties','ℹ️',460,440);permTabs(U,{path:'/usr/share/sys.txt',name:'sys.txt'});U.body.querySelectorAll('[role=tab]')[1].click();await until(()=>U.body.querySelector('.pmgrid'));s=look(U);ok('23. the system\'s folders: read only, with the reason',/part of the system/.test(s.why)&&s.dis==11,s);U.close()}
  shut();return{checks:C}}})();1`;
module.exports = {STEPS};
