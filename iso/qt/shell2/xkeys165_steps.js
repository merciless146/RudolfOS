// 1.6.5 (docs/plan-1.6.5.md Part 18, item 5 b and c; docs/plan-1.6.4.md, track A2 item 14): File Explorer by the keyboard (desktop/xkeys165.js):
// moving, ranges, moving without choosing, a name's first letters, the window's own keys, the places at the left, and the keyboard kept over every
// redraw (it was lost at each one, so after a folder was opened no key did anything). Every key is sent to whatever has the keyboard then, never to
// the list by name. The steps taken in the desktop page, the same in Chromium (xkeys165_t.js), on Lite (iso/qt/webkit/xkeys165_ci.py) and in File
// Explorer's window on Native (iso/qt/native/xkeys165_t.js), against xlist165's stand-in (iso/qt/host/fixtures/xlist_rd.py).
//   await __xk165() -> {checks: [[name, ok, detail]...], ms}  (40 checks)
//   await __xk165show() -> Documents in the details view, a range chosen and the keys at a row that is not: for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const N = 20000;
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0))),GB=1073741824,N=${N};
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const T=async o=>(await(await fetch('/api/test/xlist',{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)})).json());
 let X=null;
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());await wait(600);return X};
 const Q=s=>X.body.querySelector(s),pane=()=>{const t=X.__ph.tabs()[tabAt()];return t.panes[t.act]},tabAt=()=>Math.max(0,[...X.body.querySelectorAll('.xtab')].findIndex(t=>t.classList.contains('on')));
 const stat=()=>Q('.stat').textContent,A=()=>document.activeElement||document.body,inList=()=>!!A().classList&&A().classList.contains('xc')&&X.el.contains(A()),where=()=>A().tagName+'.'+A().className;
 const key=(k,o)=>{const e=new KeyboardEvent('keydown',Object.assign({key:k,code:/^[a-z]$/i.test(k)?'Key'+k.toUpperCase():k,bubbles:true,cancelable:true},o||{}));A().dispatchEvent(e);return e};
 const C1={ctrlKey:true},S1={shiftKey:true},CS={ctrlKey:true,shiftKey:true};
 const last=k=>String(k).replace(/^R:/,'').split('/').at(-1),sel=()=>[...pane().sel].map(last),one=()=>pane().sel.size==1?sel()[0]:pane().sel.size+' chosen';
 const cur=()=>{const b=A(),i=b.getAttribute&&b.getAttribute('aria-activedescendant'),e=i&&document.getElementById(i);return e&&b.contains(e)?e:null},curN=()=>{const e=cur();return e?last(e.dataset.k):null};
 const go=async p=>{X.openPath(p);await until(()=>!/not read yet|Reading/.test(stat())&&pkey(pane().path)==pkey(p));await wait(120);const b=Q('.xpanes').children[X.__ph.tabs()[tabAt()].act];b.focus()};
 const seen=()=>{const e=cur(),b=A();if(!e)return false;const r=e.getBoundingClientRect(),q=b.getBoundingClientRect(),h=b.querySelector('thead th');return r.top>=(h?h.getBoundingClientRect().bottom:q.top)-1&&r.bottom<=q.bottom+1};
 const names=()=>Object.keys(node(pane().path));
 const DOC=()=>homePath('DOCUMENTS'),DR='/media/sdb1';
 const it=(n,d)=>({name:n,dir:!!d,size:d?0:2048,mtime:1.75e12});
 window.__xk165win=()=>X;
 window.__xk165files=()=>T({reset:true,drives:{[DR]:{items:[it('Trip',1),it('album.txt'),it('beach.jpg'),it('boat.jpg'),Object.assign(it('keys.kdbx'),{bad:'secret'}),it('zebra.txt')],free:3*GB,total:8*GB},[DR+'/Trip']:{items:[it('one.txt'),it('two.txt')],free:3*GB,total:8*GB}}});
 window.__xk165show=async()=>{await exp();while(X.__ph.tabs().length>1)X.body.querySelector('.xtab button').click();pane().view='list';await go(DOC());key('Home');key('ArrowDown',S1);key('ArrowDown',S1);key('End',C1);await wait(200);const r=X.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__xk165=async function(){const C=[],ms={},ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);let a,b;try{
  await exp();pane().view='list';await go(homePath());key('Escape');
  const H=[];key('Home');for(let i=0;i<30;i++){const n=one();if(H.at(-1)==n)break;H.push(n);key('ArrowDown')}
  ok('1. the arrows: from the first item to the last, one at a time, and the list keeps the keyboard',H.length==names().length&&inList(),{H,w:where()});
  key('Home');a=one();key('End');b=one();ok('2. Home and End: the first and the last',a==H[0]&&b==H.at(-1),{a,b});
  key('Home');key('ArrowDown');a=one();key('Enter');await until(()=>pkey(pane().path)==pkey(DOC()));await wait(200);b={w:where(),l:inList()};key('ArrowDown');b.first=one();
  ok('3. Enter opens a folder and the next key goes to its list (the keyboard was lost at every redraw)',a=='DOCUMENTS'&&b.l&&!/chosen/.test(b.first),{a,b});
  key('ArrowUp',{altKey:true});await wait(150);a=pkey(pane().path)==pkey(homePath())&&inList();key('ArrowDown');b=one();key('ArrowLeft',{altKey:true});await wait(150);const c3=pkey(pane().path)==pkey(DOC());key('Backspace');await wait(150);
  ok('4. Alt+Up, Alt+Left and Backspace, with the keyboard still in the list; going on from the folder left',a&&c3&&pkey(pane().path)==pkey(homePath())&&inList()&&b==H[2],{a,b,c3,w:where()});
  key('Home');key('ArrowDown');key('ArrowDown',S1);key('ArrowDown',S1);a=sel().join();key('ArrowUp',S1);key('ArrowUp',S1);key('ArrowUp',S1);b=sel().join();
  ok('5. Shift with the arrows: a range from where it began, and back over it to the other side',a==H.slice(1,4).join()&&b==H.slice(0,2).join(),{a,b});
  key('Home');key('ArrowDown');key('End',S1);a=sel().join();key('Home',S1);b=sel().join();ok('6. Shift+End and Shift+Home',a==H.slice(1).join()&&b==H.slice(0,2).join(),{a,b});
  key('Home');key('ArrowDown',C1);key('ArrowDown',C1);a=[one(),curN(),cur()&&cur().classList.contains('xcur'),cur()&&cur().getAttribute('aria-selected')];key(' ',C1);b=[sel().join(),cur().getAttribute('aria-selected')];key(' ',C1);
  ok('7. Ctrl with the arrows moves without choosing, and Ctrl+Space adds the item to the choice and takes it away again',a[0]==H[0]&&a[1]==H[2]&&a[2]&&a[3]=='false'&&b[0]==[H[0],H[2]].join()&&b[1]=='true'&&one()==H[0],{a,b,c:sel()});
  key(' ',C1);key('ArrowDown',C1);key('ArrowDown',C1);key('ArrowDown',CS);key('ArrowDown',CS);a=sel().sort().join();b=[H[0],H[2],H[4],H[5],H[6]].filter(Boolean).sort().join();key('Escape');
  ok('8. Ctrl+Shift with the arrows adds a range to what is chosen; Escape lets go of all',a.includes(H[0])&&a.includes(H[2])&&a.includes(H[5])&&a.includes(H[6])&&!a.includes(H[1])&&pane().sel.size===0,{a,b});
  await go(DOC());key('Escape');const D=node(DOC());['Apple pie.txt','apple tart.txt','Banana.txt','Bread.txt','Émile.txt','Йод.txt','Иней.txt','東京.txt','Zoo'].forEach(n=>D[n]=n=='Zoo'?{}:'x');X.__ph.draw();await wait(100);
  const typ=async(w,gap)=>{for(const ch of w){key(ch);if(gap)await wait(gap)}},fresh=()=>wait(1050);
  await typ('b');a=one();await typ('r');b=one();await fresh();ok('9. a name\'s first letters: b, then r within a second',a.startsWith('Ba')&&b=='Bread.txt',{a,b});
  key('Home');await typ('apple t');a=one();await fresh();ok('10. ...with a space in them, whatever the case',a=='apple tart.txt',a);
  key('Escape');key('Home',C1);await typ('a');a=[one()];await typ('a');a.push(one());await typ('a');a.push(one());await fresh();ok('11. the same letter again: the next name that begins so, and round again',new Set(a).size>=2&&a.every(n=>/^a/i.test(n)),a);
  await typ('e');a=one();await fresh();await typ('й');b=one();await fresh();await typ('東');const c11=one();await fresh();ok('12. e finds Émile; й finds Йод, not Иней; 東 finds 東京',a=='Émile.txt'&&b=='Йод.txt'&&c11=='東京.txt',{a,b,c11});
  await typ('qqqx');a=one();ok('13. letters no name begins with: the choice stays',a=='東京.txt',a);await fresh();
  key('End');key('ArrowDown');a=curN();key('Home');b=cur();ok('14. a screen reader is told the row the keys are at, whether it is chosen, and its number of how many',b&&b.getAttribute('role')=='row'&&b.getAttribute('aria-selected')=='true'&&b.getAttribute('aria-rowindex')=='1'&&A().getAttribute('role')=='grid'&&A().getAttribute('aria-rowcount')==String(names().length)&&A().getAttribute('aria-multiselectable')=='true'&&a,{a,b:b&&b.outerHTML.slice(0,300)});
  EXPL.forEach(f=>f());await wait(60);a=inList()&&!!cur();key('ArrowDown');ok('15. a redraw nobody asked for (another window\'s change): the keyboard and its place kept',a&&one()!=='0 chosen',{w:where()});
  pane().view='icons';X.__ph.draw();await wait(120);key('Home');const g=()=>getComputedStyle(Q('.xg')).gridTemplateColumns.split(' ').length,cols=g(),L=[...X.body.querySelectorAll('.xg>div[data-k]')].map(e=>last(e.dataset.k));
  key('ArrowRight');a=[one()];key('ArrowDown');a.push(one());key('ArrowLeft');a.push(one());key('ArrowUp');a.push(one());
  ok('16. the icon view: Right and Left by one, Down and Up by a row',cols>2&&L.length>cols+1&&a.join()==[L[1],L[1+cols]||L.at(-1),L[cols],L[0]].join(),{a,cols,L});
  key('Home');for(let i=0;i<9;i++)key('ArrowDown');a=one();for(let i=0;i<9;i++)key('ArrowUp');b=cur();
  ok('17. ...down to the last row and back; said as the items of a list',Math.floor(L.indexOf(a)/cols)==Math.floor((L.length-1)/cols)&&L.indexOf(one())<cols&&b.getAttribute('role')=='option'&&A().getAttribute('role')=='listbox'&&b.getAttribute('aria-setsize')==String(L.length),{a,b:one()});
  key('Home');key('ArrowDown',S1);ok('18. ...and a range by a row',pane().sel.size==cols+1,pane().sel.size);
  await go(homePath('DESKTOP'));node(homePath('DESKTOP'))['f1.txt']='x';node(homePath('DESKTOP'))['f2.txt']='x';X.__ph.draw();await wait(120);key('Home');a=[one()];key('ArrowUp');a.push(one());key('ArrowRight');a.push(one());key('PageUp');a.push(one());
  ok('19. on the Desktop, whose shortcuts come first: the keys go over the files',a.join()=='f1.txt,f1.txt,f2.txt,f1.txt',a);delete node(homePath('DESKTOP'))['f1.txt'];delete node(homePath('DESKTOP'))['f2.txt'];
  pane().view='list';
  {const B={};for(let i=0;i<N;i++)B['F'+String(i).padStart(5,'0')+'.TXT']='x';B['Zz last.txt']='x';D.XK165=B;await go([...DOC(),'XK165']);key('Home');await wait(100);
   const time=async(k,o,n)=>{let t=0,m=0;for(let i=0;i<n;i++){const t0=performance.now();key(k,o);const d=performance.now()-t0;t+=d;m=Math.max(m,d);await frame()}return[Math.round(t/n*10)/10,Math.round(m)]};
   ms.arrow=await time('ArrowDown',{},20);a=[one(),seen()];ms.page=await time('PageDown',{},5);const p=pane().sel.size==1?+one().slice(1,6):0;a.push(p,seen());
   ok('20. a folder of 20,001 items: twenty rows down, then five pages, always in view',a[0]=='F00020.TXT'&&a[1]&&p>20+5*4&&p<20+5*60&&a[3],a);
   key('End');await frame();a=[one(),seen()];key('PageUp');await frame();a.push(one(),seen());key('Home');await frame();a.push(one(),seen());
   ok('21. ...End, Page Up and Home',a[0]=='Zz last.txt'&&a[1]&&/^F199/.test(a[2])&&a[3]&&a[4]=='F00000.TXT'&&a[5],a);
   for(let i=0;i<40;i++)key('ArrowDown');await frame();for(let i=0;i<30;i++)key('ArrowUp');await frame();ok('22. ...going up, a row is never left under the headings',one()=='F00010.TXT'&&seen(),[one(),seen()]);
   {const t0=performance.now();key('End',S1);ms.range=Math.round(performance.now()-t0)}a=pane().sel.size;await frame();{const t0=performance.now();key('Escape');key('z');ms.letter=Math.round(performance.now()-t0)}await frame();
   ok('23. ...a range of 19,991 and a name\'s first letter, which is in the page only then, each in under 250 ms',a==N+1-10&&one()=='Zz last.txt'&&seen()&&ms.range<250&&ms.letter<250,{a,o:one(),ms});
   ok('24. ...an arrow key takes under 30 ms',ms.arrow[0]<30,ms);await fresh();key('Home',C1);await frame();key('ArrowDown',C1);await frame();a=[one(),curN(),cur()&&cur().getAttribute('aria-rowindex')];
   ok('25. ...moved without choosing, far from what is chosen',a[0]=='Zz last.txt'&&a[1]=='F00001.TXT'&&a[2]=='2',a);await go(DOC());delete D.XK165;X.__ph.draw()}
  recentAdd([...DOC(),'Banana.txt']);recentAdd([...DOC(),'Zoo']);recentAdd([...DOC(),'Bread.txt']);[...X.body.querySelectorAll('.xsi')].find(e=>e.dataset.lab=='Recent').click();await wait(200);Q('.xc').focus();key('End');a=[one()];key('Home');a.push(one());key('End',S1);a.push(pane().sel.size);key('Escape');key('b');a.push(one());await fresh();
  key('n',CS);await wait(80);ok('26. Recent: the same keys; Ctrl+Shift+N says no folder can be made there',a[2]>=2&&a[0]!=a[1]&&/^b/i.test(a[3])&&/cannot be made/.test(stat()),{a,s:stat()});
  await go(DOC());Q('.sr').value='b';Q('.sr').dispatchEvent(new Event('input',{bubbles:true}));Q('.deep').checked=true;Q('.deep').dispatchEvent(new Event('change'));await until(()=>/found/.test((Q('.xsrch')||{}).textContent||'')&&!/Searching/.test(Q('.xsrch').textContent));await wait(250);Q('.xc').focus();key('Home');a=[one()];key('End');a.push(one());key('ArrowUp');a.push(one());
  ok('27. what a search found: the same',a[0]&&a[1]!=a[0]&&a[2]!=a[1]&&!/chosen/.test(a.join()),a);Q('.deep').checked=false;Q('.deep').dispatchEvent(new Event('change'));Q('.sr').value='';Q('.sr').dispatchEvent(new Event('input',{bubbles:true}));await wait(300);
  X.openRemote({dev:'sdb1',root:DR,path:DR,label:'STICK'});await until(()=>/STICK/.test(stat()));await wait(80);Q('.xc').focus();a=[];key('Home');a.push(one());key('ArrowDown');a.push(one());key('b');a.push(one());key('b');a.push(one());key('ArrowDown');a.push(one());key('ArrowUp',S1);a.push(sel().join());
  ok('28. a USB stick: the arrows (over the locked file), letters, a range',a.join('|')=='Trip|album.txt|beach.jpg|boat.jpg|zebra.txt|boat.jpg,zebra.txt',a);await fresh();
  key('Home');key('Enter');await until(()=>/^2 items/.test(stat()));a=[inList()];key('End');a.push(one());key('ArrowUp',{altKey:true});await until(()=>/^6 items/.test(stat()));a.push(inList());key('End');a.push(one());ok('29. ...into a folder and up again with Alt+Up, the keyboard with it',a.join('|')=='true|two.txt|true|zebra.txt',a);
  X.openRemote({dev:'sdb1',root:DR,path:DR,label:'STICK',ro:true});await until(()=>/STICK/.test(stat()));await wait(80);Q('.xc').focus();key('n',CS);await wait(60);a=stat();Q('.xrb .rup').focus();b=key(' ').defaultPrevented;ok('30. ...nothing can be made on one that is read only: said; Space on a button above the list is the button\'s',/cannot be made/.test(a)&&!b,{a,b});
  await go(DOC());const n0=names().length;key('n',CS);await wait(150);a={box:A().tagName,v:A().value,n:names().length-n0};for(const[k,o]of [['Home'],['End',S1],['a'],['a',C1],['l',C1],['ArrowUp'],['PageDown'],[' '],['F6']])key(k,o);a.after=[A().tagName,A().value,pane().sel.size];
  A().value='Made here';key('Enter');await wait(150);b={there:'Made here' in node(DOC()),l:inList()};key('ArrowDown');b.next=one();
  ok('31. Ctrl+Shift+N: a new folder, its name to type; while it is typed no key acts on the list; Enter, and the keyboard is back in the list',a.box=='INPUT'&&a.n==1&&/^New folder/.test(a.v)&&a.after[0]=='INPUT'&&a.after[1]==a.v&&a.after[2]==1&&b.there&&b.l&&b.next!='Made here',{a,b});
  key('l',C1);a=[A()===Q('.ad'),A().selectionStart===0&&A().selectionEnd===A().value.length,A().value];A().value='nonsense';key('Escape');a.push(inList(),Q('.ad').value);key('F4');a.push(A()===Q('.ad'));key('Escape');key('d',{altKey:true});a.push(A()===Q('.ad'));key('Escape');
  ok('32. Ctrl+L, F4 and Alt+D: the address, all of it chosen; Escape puts it back and goes to the list',a[0]&&a[1]&&a[3]&&a[4]==a[2]&&a[5]&&a[6]&&inList(),a);
  key('f',C1);a=[A()===Q('.sr')];Q('.xc').focus();
  key('F6');a.push(A().classList.contains('xsi')&&A().dataset.lab);key('Home');a.push(A().classList.contains('xsh')&&A().parentNode.dataset.sec);key('ArrowDown');a.push(A().dataset.lab);key('ArrowDown');key('ArrowDown');a.push(A().dataset.lab);key('Enter');await wait(200);a.push(pName(pane().path),inList());key('F6');a.push(A().dataset.lab);key('ArrowDown');X.xNetApi.side();await wait(60);a.push(A().dataset.lab);key('F6');a.push(inList());
  ok('33. F6: the places at the left, at the one open; Down and Enter open another, and the keyboard is in its list; a redraw of the places keeps it there; F6 again: back',a.slice(0,1)[0]&&a[1]=='Documents'&&a[2]=='Home'&&a[3]=='Ann'&&a[4]=='Documents'&&a[5]=='Documents'&&a[6]&&a[7]=='Documents'&&a[8]=='Pictures'&&a[9],a);
  const tb=()=>X.__ph.tabs().length;key('t',C1);await wait(80);await go(homePath('MUSIC'));a=[tb(),tabAt(),inList()];key('Tab',C1);await wait(80);a.push(tabAt(),pName(pane().path),inList());key('Tab',C1);await wait(60);a.push(tabAt());key('Tab',CS);await wait(60);a.push(tabAt());key('Tab',C1);await wait(60);key('w',C1);await wait(80);a.push(tb(),inList());
  ok('34. Ctrl+T, Ctrl+Tab and Ctrl+Shift+Tab round the tabs, Ctrl+W; the keyboard in the list each time',a.join('|')=='2|1|true|0|Documents|true|1|0|1|true',a);
  key('Home');key('Delete');await wait(80);a=[!!Q('.dlg'),A().tagName];key('ArrowDown');key('t',C1);a.push(tb());[...X.body.querySelectorAll('.dlg button')].find(x=>x.textContent=='Cancel').click();await wait(60);a.push(inList());
  ok('35. a question (Delete) has the keyboard, and the list has it again after Cancel',a[0]&&a[1]=='BUTTON'&&a[2]==1&&a[3],a);
  key('F3');await wait(120);a=[Q('.xpanes').children.length];key('End');const t=X.__ph.tabs()[0];a.push(t.panes[1].sel.size,t.panes[0].sel.size);Q('.xpanes').children[0].focus();await wait(60);key('Home');a.push(t.act,t.panes[0].sel.size);key('F3');await wait(80);
  ok('36. two folders side by side (F3): the keys act in the one that has the keyboard',a.join()=='2,1,1,0,1'||a.join()=='2,1,0,0,1',a);
  {const res=explorerPick({mode:'open',types:[['Text',['TXT']],['All files',['*']]]});await wait(700);const W=[...wins].reverse().find(w=>w.__xpk),x0=X;if(W){X=W;await go(DOC());key('End');a=[one()];key('Home');key('End',S1);a.push(pane().sel.size);await typ('bre');a.push(one());const q=names().join();key('Delete');key('F2');key('x',C1);key('n',CS);key('t',C1);a.push(!X.body.querySelector('.dlg')&&!X.body.querySelector('.xc input')&&names().join()==q&&X.__ph.tabs().length==1);await fresh();key('l',C1);a.push(A()===Q('.ad'));key('Escape');a.push(X.el.isConnected&&inList());key('Escape');await wait(100);a.push(!W.el.isConnected);X=x0}
   ok('37. a chooser of one file: End, letters and Ctrl+L; Shift chooses one all the same; no key changes a file; Escape closes it',W&&!/chosen/.test(a[0])&&a[1]==1&&a[2]=='Bread.txt'&&a[3]&&a[4]&&a[5]&&a[6],a);if(W&&W.el.isConnected)W.close();await Promise.race([res,wait(10)])}
  Q('.xc').focus();await go(DOC());key('Home');a=one();const w0=wins.length;key('Enter',{altKey:true});await wait(200);b=wins.length-w0;if(b>0)wins.at(-1).close();Q('.xc').focus();key('a',C1);const c38=pane().sel.size;key('ArrowRight');ok('38. the keys there were: Alt+Enter, Ctrl+A; Right in the details view is left to the list\'s own scrolling',b==1&&c38==names().length&&pane().sel.size==c38,{a,b,c38});
  {const was=S.lang,bad=[];for(const l of ['es','pt','fr','de','ru','zh','ja','ko']){S.lang=l;setLang(l);for(const w of ['selected','not selected','A new folder cannot be made here.'])if(T_(w)==w)bad.push([l,w])}S.lang=was;setLang(was||'en');X.__ph.draw();ok('39. what is said, in every language of the desktop',!bad.length,bad)}
  {const d=node(DOC());['Apple pie.txt','apple tart.txt','Banana.txt','Bread.txt','Émile.txt','Йод.txt','Иней.txt','東京.txt','Zoo','Made here'].forEach(n=>delete d[n]);X.__ph.draw()}
  a=Q('.xc').outerHTML.match(/ id="([^"]+)"/g)||[];ok('40. every row has a name of its own for the screen reader',a.length>2&&new Set(a).size==a.length,a.slice(0,5));
 }catch(e){ok('the steps ran without an error',0,String(e&&e.stack||e))}return{checks:C,ms}};
})();`;
module.exports = {STEPS, N, COUNT: 40};
