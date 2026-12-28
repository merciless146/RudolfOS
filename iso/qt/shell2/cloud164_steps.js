// 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): cloud storage in File Explorer (desktop/cloud64.js): the steps taken in the desktop page, the
// same in Chromium (cloud164_t.js), on Lite (iso/qt/webkit/cloud164_ci.py) and in File Explorer's window on Native
// (iso/qt/native/cloud164_t.js), against the same stand-in for rudolfd's cloud requests (iso/qt/host/fixtures/cloud_rd.py). rudolfd's
// events are handed to the page's own dispatcher (evDispatch: what events/wait and Native's shell both call). Oracle is not opened by
// the steps: browser() is watched for the address it is given (each engine's Oracle is its own; the native one is the shell's). A module:
// STEPS is the page's code, as a string.
//   await __cl164() -> {checks: [[name, ok, detail]...]}  (18 checks)
//   await __cl164show() -> File Explorer at a cloud that is open, its files listed: its box, for a picture
//   await __cl164add() -> the Add a cloud window, a WebDAV folder typed in: its box, for a picture
// (no // comments in the page's code: Native's test gives it as one line. The right-click menu is the page's own here: on Native the
// shell draws it, OA.noCtx)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),HC='/media/cloud-Home-cloud',NAS='/media/cloud-NAS',ID1='a1b2c3d4e5f60718',ID2='0f1e2d3c4b5a6978';
 const T=async o=>(await(await fetch('/api/test/cloud',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 let X=null;const OPENED=[];
 window.__cl164files=()=>T({reset:true,who:'account',busy:[],full:false,granted:false,expired:false,
  clouds:[{id:ID1,kind:'nextcloud',name:'Home cloud',server:'https://cloud.example.org/',url:'https://cloud.example.org/remote.php/dav/files/ann/',user:'ann'},
   {id:ID2,kind:'webdav',name:'NAS',server:'https://nas.example.net/dav/',url:'https://nas.example.net/dav/',user:'ann'}],
  servers:{'https://dav.example.com/files/':{password:'right horse'}},nextcloud:{'https://plain.example.com/':'notnextcloud'},
  files:{[HC+'/Documents']:{dir:1},[HC+'/Photos']:{dir:1},[HC+'/notes.txt']:{size:40},[HC+'/Documents/plan.odt']:{size:9000}}});
 const ev=o=>evDispatch('cloud '+JSON.stringify(o));
 const side=()=>[...X.body.querySelectorAll('.xsi[data-cloud],.xsi[data-cloudadd]')].map(d=>d.dataset.lab+(d.querySelector('.xej')?'⏏':''));
 const sideOf=id=>X.body.querySelector('.xsi[data-cloud="'+id+'"]'),addCloud=()=>{let L=null;const cm=cmenu;cmenu=(x,y,i)=>{L=i;return null};try{X.body.querySelector('.xmore').click()}finally{cmenu=cm}L.find(r=>r&&r[0]=='Add a cloud…')[1]()};   /* (1.6.5: from the ⋯ menu, once there is a cloud) */
 const ready=()=>!!X.body.querySelector('.xc table')&&!/Loading…/.test(X.body.querySelector('.xc').textContent);
 const rows=()=>[...X.body.querySelectorAll('.xc tr[data-k^="R:"]')].map(r=>r.dataset.k.slice(2)).sort().join();
 const empty=()=>(X.body.querySelector('.xc .xempty')||{}).textContent||'',stat=()=>X.body.querySelector('.stat').textContent,ad=()=>X.body.querySelector('.ad').value;
 const btn=c=>{const b=X.body.querySelector('.xrb '+c);return!!b&&b.style.display!='none'};
 const calls=async w=>(await T()).calls.filter(c=>c[1]==w);
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());await clLoad();await until(()=>sideOf(ID1));return X};
 const addW=()=>wins.find(w=>w.__cla&&w.el.isConnected),aq=s=>addW().body.querySelector(s),amsg=()=>aq('.clmsg').textContent;
 const kind=k=>{const r=aq('input[value='+k+']');r.checked=true;r.onchange()};
 const type=(s,v)=>{const i=aq(s);i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))};
 if(!window.__cl164br&&typeof browser=='function'){window.__cl164br=browser;browser=function(u){if(typeof u=='string'&&/\/login\/v2\/flow\//.test(u)){OPENED.push(u);return}return window.__cl164br.apply(this,arguments)}}
 window.__cl164win=()=>X;
 window.__cl164show=async()=>{try{cmenuClose()}catch(e){}await __cl164files();await T({set:{[ID1]:{state:'ready',total:1e12,free:6e11}}});await clLoad();await exp();sideOf(ID1).click();await until(()=>ad()==HC&&ready()&&rows()=='Documents,Photos,notes.txt');await wait(300);
  const r=X.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__cl164add=async()=>{wins.filter(w=>w.__cla).forEach(w=>w.close());clAddWin();kind('webdav');type('.clurl','https://dav.example.com/files/');type('.cluser','ann');type('.clpw','x');await wait(300);
  const r=addW().el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__cl164=async function(){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);try{
  await __cl164files();await exp();let s=side();
  ok('1. File Explorer\'s sidebar has Cloud: the account\'s two clouds by name; nothing opened by itself',s.join('|')=='Home cloud|NAS'&&[...X.body.querySelectorAll('.xsh')].some(h=>h.textContent=='Cloud')&&!(await calls('cloud/open')).length,s);
  sideOf(ID1).click();let r=await until(()=>ad()==HC&&/^Connecting/.test(empty()));
  ok('2. a click opens it (POST cloud/open) and shows its folder at once: "Connecting to Home cloud…" until rudolfd says it is ready',r&&(await calls('cloud/open')).length==1&&empty()=='Connecting to Home cloud…'&&(await until(()=>side()[0]=='Home cloud (connecting…)⏏')),{ad:ad(),empty:empty(),side:side()});
  await T({set:{[ID1]:{state:'ready'}}});ev({a:'state',id:ID1});r=await until(()=>ready()&&rows()=='Documents,Photos,notes.txt');
  ok('3. ready (rudolfd\'s event): its files listed, the sidebar\'s name plain, with ⏏',r&&side()[0]=='Home cloud⏏',{rows:rows(),side:side()});
  ok('4. a cloud that can be written: New folder, Delete and Close offered',btn('.rmk')&&btn('.rdl')&&btn('.rej')&&X.body.querySelector('.xrb .rej').textContent=='⏏ Close',X.body.querySelector('.xrb').textContent);
  X.body.querySelector('tr[data-k="R:notes.txt"]').click();X.body.querySelector('.xrb .rdl').click();const q=await until(()=>(X.body.querySelector('.dlg')||{}).textContent);
  ok('5. Delete in a cloud: final, said with rudolfd\'s reason, asked first',q=='Delete “notes.txt” from Home cloud for good?A cloud has no Trash here: what is deleted is gone for good (a Nextcloud keeps its own Deleted files, on its website). This cannot be undone.CancelDelete for good',q);
  [...X.body.querySelectorAll('.dlg button')].find(b=>b.textContent=='Cancel').click();
  await T({set:{[ID1]:{state:'offline',why:'noanswer'}}});ev({a:'state',id:ID1});r=await until(()=>/does not answer/.test(empty()));
  ok('6. not answering (rudolfd\'s event): the window says so instead of its files; the sidebar too',r&&empty()=='Home cloud does not answer: Rudolf OS tries again by itself.'&&side()[0]=='Home cloud (not answering)⏏'&&ad()==HC,{empty:empty(),side:side()});
  await T({set:{[ID1]:{state:'ready',why:null}}});ev({a:'state',id:ID1});r=await until(()=>ready()&&rows()=='Documents,Photos,notes.txt');
  ok('7. ...answering again: its files again, where it was',!!r&&ad()==HC,rows());
  await T({busy:[ID1]});X.body.querySelector('.xrb .rej').click();r=await until(()=>/^Not closed/.test(stat()));
  ok('8. Close while a file in it is open: rudolfd\'s 409 said, still open',r&&stat()=='Not closed: A file in it is still open.'&&ad()==HC,stat());
  await T({busy:[]});await until(()=>ready()&&X.body.querySelector('.xrb .rej'));X.body.querySelector('.xrb .rej').click();r=await until(()=>ad()!=HC&&/was closed/.test(stat()));
  ok('9. ...closed: the window goes to the home and says so; no ⏏ in the sidebar',r&&stat()=='Home cloud was closed.'&&side()[0]=='Home cloud',{stat:stat(),side:side()});
  sideOf(ID2).click();await until(()=>ad()==NAS);await T({set:{[ID2]:{state:'failed',why:'password'}}});ev({a:'state',id:ID2});r=await until(()=>ad()!=NAS&&/password/.test(stat()));
  ok('10. the server refuses the password while open: the window goes home and says to remove it and add it again; the sidebar says so',r&&stat()=='The password for NAS is not right any more: remove it and add it again.'&&(await until(()=>side()[1]=='NAS (could not be opened)')),{stat:stat(),side:side()});
  await T({full:true});sideOf(ID1).click();r=await until(()=>/Too many/.test(stat()));
  ok('11. too many open already: rudolfd\'s reason said',r&&stat()=='Too many clouds are open: close one first.',stat());await T({full:false});
  addCloud();r=await until(()=>addW());kind('webdav');type('.clurl','http://dav.example.com/files/');type('.cluser','ann');type('.clpw','wrong one');aq('.clgo').click();
  r=await until(()=>/https:\/\//.test(amsg()));
  ok('12. Add a cloud…, a WebDAV folder at a plain http address: rudolfd\'s words, nothing kept',r&&amsg()=='Use an address that starts with https://: a password sent over plain http can be read by anyone on the way.'&&(await calls('cloud/add')).length==1,amsg());
  type('.clurl','https://dav.example.com/files/');type('.clname','Work files');aq('.clgo').click();r=await until(()=>/password is not right/.test(amsg()));
  ok('13. ...a wrong password: rudolfd\'s words; the name and password sent as its body, a line each',r&&amsg()=='The name or password is not right.'&&(await calls('cloud/add')).pop()[3]=='ann\nwrong one',amsg());
  type('.clpw','right horse');aq('.clgo').click();r=await until(()=>!addW()&&side().includes('Work files'));
  const ad1=(await calls('cloud/add')).pop();
  ok('14. ...the right one: added (its address and name in the request), the window closed, the cloud in the sidebar; no password in the page\'s storage',r&&/url=https%3A%2F%2Fdav\.example\.com%2Ffiles%2F&name=Work%20files/.test(ad1[2])&&!/right horse|wrong one/.test(JSON.stringify(Object.entries(localStorage))),{side:side(),q:ad1&&ad1[2]});
  addCloud();await until(()=>addW());kind('nextcloud');type('.clurl','plain.example.com');aq('.clgo').click();r=await until(()=>/not a Nextcloud/.test(amsg()));
  ok('15. Nextcloud at a server that has none: rudolfd\'s words',r&&amsg()=='plain.example.com is not a Nextcloud server (it has no Nextcloud sign-in).',amsg());
  type('.clurl','cloud2.example.org');type('.clname','');aq('.clgo').click();r=await until(()=>OPENED.length&&(calls('cloud/login').then(c=>c.filter(x=>x[0]=='GET').length>=1)));
  const nOpen=OPENED.slice(-1)[0];await T({granted:true});r=r&&await until(()=>!addW()&&side().includes('cloud2.example.org'),9000);
  ok('16. Nextcloud: the sign-in address opened in Oracle, rudolfd asked every 2 s while the window waits, then added and listed',r&&nOpen=='https://cloud2.example.org/index.php/login/v2/flow/abc123',{opened:OPENED,side:side()});
  await T({granted:false,expired:true});addCloud();await until(()=>addW());kind('nextcloud');type('.clurl','https://cloud3.example.org');aq('.clgo').click();r=await until(()=>/too long/.test(amsg()),9000);
  const sa=r&&aq('.clgo').textContent;
  ok('16b. ...a sign-in that took too long: rudolfd\'s words, and Start again',r&&amsg()=='The sign-in took too long: start it again.'&&sa=='Start again',{m:amsg(),b:sa});
  addW().close();await T({expired:false});
  const nc=typeof OA=='object'&&OA?OA.noCtx:undefined;if(typeof OA=='object'&&OA)OA.noCtx=true;const wf=sideOf(CL.list.find(c=>c.name=='Work files').id);wf.oncontextmenu({preventDefault(){},stopPropagation(){},clientX:200,clientY:200});
  const mi=await until(()=>[...document.querySelectorAll('.cmenu .cmi')].find(e=>e.querySelector('span').textContent=='Remove…'));mi&&mi.click();
  const dq=await until(()=>(X.body.querySelector('.dlg')||{}).textContent);if(typeof OA=='object'&&OA)OA.noCtx=nc;
  ok('17. Remove… asks first, then removes it (POST cloud/remove): gone from the sidebar',dq=='Remove Work files from this account?Its files stay on dav.example.com. This computer forgets its sign-in.CancelRemove'&&(([...X.body.querySelectorAll('.dlg button')].find(b=>b.textContent=='Remove').click()),await until(()=>!side().includes('Work files')))&&(await calls('cloud/remove')).length==1,{dq,side:side()});
  }catch(e){ok('the steps went on after '+C.length,0,String(e&&e.stack||e))}return{checks:C}}})();1`;
module.exports = {STEPS};
