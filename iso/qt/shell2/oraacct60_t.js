// 1.6.0 (plan-1.6.0 Part 21): Oracle's websites per account by its ID (not its name), Guest's in memory and cleared at
// its sign-out, a deleted account's forgotten, everyone's pre-1.6.0 websites forgotten once with a notice to the accounts
// that had them, and "Reopen my tabs next time". A stand-in shell records what the desktop asks of it.
//   node oraacct60_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8146, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8146/'); await p.waitForFunction(() => typeof rtPart == 'function' && typeof acctNew == 'function' && IDB && IDB.db, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    window.M=[];SHELL={postMessage:m=>M.push(m)};SHELL_CAPS=['tabs'];
    window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);return true};
    window.OUT=async()=>{fsFlush();await homeChain;userLogout();await homeChain;USER=null};
    delete SYSC.web160;delete SYSC.web160had;
    ACCTS.length=0;ACCTS.push({n:'boss',h:await pwMake('b1'),r:'admin'});saveUser();return 1})()`);
  await q("IN('boss','b1')"); await q("(async()=>{ACCTS.push(await acctNew('kid','k1','user'));saveUser()})()");
  const ids = await q("ACCTS.map(a=>a.id)");
  ok('1. the partition is the account\'s ID, not its name', await q("rtPart()") == 'a' + ids[0].replace(/[^a-z0-9]/gi, '') && !/u(boss|kid)$/.test(await q("rtPart()")), await q("rtPart()"));
  await wait(3600);
  const cl = await q("M.filter(m=>m.op=='clear').map(m=>m.part)");
  const olds = await q("['boss','kid','guest'].map(rtPartOld)");
  ok('2. once: every account\'s pre-1.6.0 websites forgotten (boss, kid, guest)', olds.every(x => cl.includes(x)), {cl, olds});
  const n1 = await q("NC.filter(n=>/kept separately for each account/.test((n.t||'')+' '+(n.b||''))).length");
  ok('3. ...and the account that had them is told once', n1 == 1, await q("NC.slice(0,3)"));
  await q("M.length=0;OUT()"); await q("IN('boss','b1')"); await wait(3600);
  ok('4. not again at the next sign-in', !(await q("M.some(m=>m.op=='clear')")) && await q("NC.filter(n=>/kept separately/.test((n.t||'')+' '+(n.b||''))).length") <= 1);
  // a new account made after the update: no notice
  await q("(async()=>{ACCTS.push(await acctNew('new','n1','user'));saveUser();await OUT()})()"); await q("IN('new','n1')"); await wait(3600);
  ok('5. an account made after the update is not told', await q("NC.filter(n=>/kept separately/.test((n.t||'')+' '+(n.b||''))).length") == 0);
  // Guest
  await q("OUT()"); await q("(()=>{USER={n:'Guest',r:'guest'};return 1})()");
  const g1 = await q("rtPart()"); const g1b = await q("rtPart()");
  await q("M.length=0;userLogout();USER=null"); const gcl = await q("M.filter(m=>m.op=='clear').map(m=>m.part)");
  await q("USER={n:'Guest',r:'guest'}"); const g2 = await q("rtPart()"); await q("userLogout();USER=null");
  ok('6. Guest: in memory (priv-), the same through its session, cleared at sign-out, new the next time', /^priv-g/.test(g1) && g1 == g1b && gcl.includes(g1) && g2 != g1, {g1, g2, gcl});
  // a deleted account's websites
  await q("IN('boss','b1')"); await q("M.length=0");
  const kidPart = 'a' + ids[1].replace(/[^a-z0-9]/gi, '');
  await q(`(()=>{const a=ACCTS.find(x=>x.n=='kid');rtForget(a);return 1})()`);
  ok('7. a deleted account\'s websites forgotten', await q("M.filter(m=>m.op=='clear').map(m=>m.part)").then(l => l.includes(kidPart)), await q("M"));
  // reopen tabs
  await q("S.oreopen=true;persistS()");
  await q("browser('https://example.com/a')"); await wait(400);
  await q("(()=>{const W=wins.filter(o=>/Oracle/.test(o.title||o.el.textContent)).pop();W.oNewTab('https://example.org/b')})()"); await wait(400);
  await q("(()=>{const W=wins.filter(o=>/Oracle/.test(o.title||o.el.textContent)).pop();W.close?W.close():W.el.querySelector('.x,.close').click()})()"); await wait(500);
  const kept = await q("S.otabs");
  ok('8. closing Oracle keeps its tabs when "Reopen my tabs next time" is on', Array.isArray(kept) && kept.includes('https://example.com/a') && kept.includes('https://example.org/b'), kept);
  await q("M.length=0;browser()"); await wait(600);
  const opened = await q("M.filter(m=>m.op=='open').map(m=>m.url)");
  ok('9. ...and the next Oracle window opens them', opened.includes('https://example.com/a') && opened.includes('https://example.org/b'), opened);
  const menu = await q("__oracleMenu({url:''}).map(x=>x[0])");
  ok('10. Oracle\'s ☰ menu: ✓ Reopen my tabs next time', menu.includes('✓ Reopen my tabs next time'), menu);
  await q("M.length=0;browser(null,{priv:1})"); await wait(500);
  ok('11. a private window does not reopen them', !(await q("M.filter(m=>m.op=='open').map(m=>m.url)")).includes('https://example.com/a'));
  // the native desktop (1.6.0, the owner's native rule): an account deleted in a WebKit window, Oracle's Chromium told
  await q("(async()=>{ACCTS.push(await acctNew('gone','g1','user'));saveUser();return 1})()");
  const goneId = await q("ACCTS.find(a=>a.n=='gone').id"), gonePart = 'a' + goneId.replace(/[^a-z0-9]/gi, '');
  await q("window.NM=[];window.__S0=SHELL;SHELL=null;window.webkit={messageHandlers:{rudolfNative:{postMessage:m=>NM.push(m)}}};M.length=0;rtForget(ACCTS.find(a=>a.n=='gone'));1"); await wait(300);
  const lst = await q("JSON.parse(localStorage.getItem('bd95webclear')||'[]')");
  ok('12. native: an account deleted in a window of its own: its websites listed for Oracle (by ID and the old name-key) and Oracle told', lst.includes(gonePart) && lst.includes(await q("rtPartOld('gone')")) && await q("NM.some(m=>m.op=='webclear')") && !(await q("M.length")), {lst, nm: await q("NM")});
  await q("delete window.webkit;SHELL=__S0;M.length=0;1");
  const n12 = await q("__oaWebClearIn()");
  const cl12 = await q("M.filter(m=>m.op=='clear').map(m=>m.part)");
  ok('13. ...Oracle\'s page (its Chromium) clears them, and the list is emptied', n12 == 2 && cl12.includes(gonePart) && await q("localStorage.getItem('bd95webclear')") === null, {n12, cl12});
  ok('14. ...nothing again the next time', await q("__oaWebClearIn()") == 0);
  await q("(()=>{USER={n:'Guest',r:'guest'};window.__rtGuest=null;return 1})()"); const gp = await q("rtPart()");
  await q("window.SAVED=0;const o=window.__oraSave;window.__oraSave=()=>{SAVED++;o&&o()};M.length=0;1");
  await q("__oaLogout()");
  ok('15. native sign-out (rudolf-launch "logout"): Oracle\'s tabs saved, Guest\'s websites cleared', await q("SAVED") == 1 && (await q("M.filter(m=>m.op=='clear').map(m=>m.part)")).includes(gp) && await q("window.__rtGuest") === null, {gp, M: await q("M")});
  await q("USER=null;1");
  const src = f => fs.readFileSync(path.join(__dirname, '../../sys', f), 'utf8');
  const nat = src('rudolf-native.c'), lch = src('rudolf-launch.c');
  ok('16. the native shell: signing out tells Oracle (only Oracle, not the Tor windows) "logout"; a window\'s "webclear" passed on', /oracle_only\("logout\\n"\)/.test(nat) && /op, "webclear"\)\) oracle_only\("webclear\\n"\)/.test(nat));
  ok('17. rudolf-launch: "webclear" and "logout" run in every desktop page; Chromium closes after "logout"', /__oaWebClearIn&&__oaWebClearIn\(\)/.test(lch) && /__oaLogout&&__oaLogout\(\)/.test(lch) && /o_close_at = 0; o_nq = 0; send_cmd\("Browser.close"/.test(lch));
  // Part 22 item 5: Settings › Oracle › "Keep my websites encrypted with my account"
  await q(`(()=>{window.__H0=oweHasRD;window.__E0=OWE_ENG;window.ENG='std';oweHasRD=()=>true;OWE_ENG=()=>ENG;window.OWC={on:null,open:true,web:'/persist/oracle/x'};window.OWP=[];
    window.__rd0=rd;rd=async(p,o)=>{if(p.startsWith('desktop/owenc?'))return Object.assign({ok:true},OWC);if(p=='desktop/owenc'){const b=JSON.parse(o.body);OWP.push(b);if(b.on===false&&b.p!='pw1'){throw new Error('The password is incorrect.')}OWC.on=b.on;return{ok:true}}return __rd0(p,o)};
    USER=ACCTS.find(a=>a.n=='bob')||ACCTS[0];USER.disk=true;return 1})()`);
  const panel = async () => { await q("(()=>{document.querySelectorAll('.owetest').forEach(x=>x.remove());const c=document.createElement('div');c.className='owetest';document.body.appendChild(c);signinPanel(c);return 1})()"); await wait(400);
    return q("(()=>{const c=document.querySelector('.owetest .owec');return c?{on:c.checked,dis:c.disabled,msg:document.querySelector('.owetest .owem').textContent,note:document.querySelector('.owetest .owen').textContent}:null})()") };
  let pv = await panel();
  ok('18. Settings › Oracle on Standard: "Keep my websites encrypted with my account", off by default (the owner), said plainly that off is not encrypted', pv && !pv.on && !pv.dis && /not encrypted/.test(pv.msg) && !/later update/.test(pv.note), pv);
  await q("ENG='native';1"); pv = await panel();
  ok('19. ...on Native: on by default, said what on means (locked when you sign out)', pv && pv.on && /locked when you sign out/.test(pv.msg) && !/later update/.test(pv.note), pv);
  await q("window.__askT=askText;askText=async()=> 'wrong';document.querySelector('.owetest .owec').click();1"); await wait(500);
  ok('20. turning it off asks for the password: a wrong one is refused, it stays on', (await q("OWP.length==1&&OWP[0].on===false&&OWP[0].p=='wrong'&&OWC.on===null")) && (await q("document.querySelector('.owetest .owec').checked")), await q('OWP'));
  await q("askText=async()=> 'pw1';document.querySelector('.owetest .owec').click();1"); await wait(500);
  ok('21. ...the right one turns it off (kept by rudolfd, in the account\'s encrypted folder)', await q("OWC.on===false&&!document.querySelector('.owetest .owec').checked"), await q('OWP'));
  await q("askText=async()=>{window.__asked=1;return null};document.querySelector('.owetest .owec').click();1"); await wait(500);
  ok('22. ...turning it on again needs no password', await q("OWC.on===true&&!window.__asked&&OWP[OWP.length-1].p===undefined"), await q('OWP'));
  await q("OWC.open=false;1"); pv = await panel();
  ok('23. an account whose files are not open on the disk: greyed, with why', pv && pv.dis && /not open on this computer/.test(pv.msg), pv);
  // Lite: rudolf-webkit told where this account's websites go, and to let them go at sign-out
  await q("ENG='lite';OWC={on:null,open:true,web:'/persist/oracle/uBob'};M.length=0;USER=ACCTS.find(a=>a.n=='bob')||ACCTS[0];1");
  await q("oweLite()"); await wait(200);
  const wd = await q("M.filter(m=>m.op=='webdir')");
  ok('26. Lite (on by default): rudolf-webkit told the account\'s encrypted folder for its websites', wd.length == 1 && wd[0].dir == '/persist/oracle/uBob' && wd[0].part == (await q('rtPart()')), wd);
  await q("OWC.on=false;M.length=0;oweLite()"); await wait(200);
  ok('27. ...turned off: the shared way ("")', (await q("M.filter(m=>m.op=='webdir').map(m=>m.dir)")).join() === '', await q('M'));
  await q("M.length=0;try{homeUnload()}catch(e){};1"); await wait(100);
  ok('28. ...signing out: its context let go before the folders are locked', (await q("M.filter(m=>m.op=='drop').map(m=>m.part)")).includes(await q('rtPart()')), await q('M'));
  await q("ENG='std';M.length=0;oweLite()"); await wait(100);
  ok('29. Standard: nothing told (Oracle is the shell\'s there)', !(await q("M.filter(m=>m.op=='webdir'||m.op=='drop').length")));
  const srcW = fs.readFileSync(path.join(__dirname, '../../sys/rudolf-webkit.c'), 'utf8'), srcU = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd-users.inc'), 'utf8');
  ok('30. rudolf-webkit: "webdir" only under /persist/oracle/ (no ..), the context made there; "drop" closes the account\'s tabs and context; a removed account\'s folder deleted', /if \(!root\) root = "\/persist\/oracle\/"/.test(srcW) && /!strstr\(dir, "\.\."\)/.test(srcW) && /g_build_filename\(wd, "webkit", NULL\)/.test(srcW) && /oweb_remove\(e\[i\]\.id\)/.test(srcU));
  // Standard turned on: Oracle in a Chromium of its own (rudolfd's orawin)
  await q(`(()=>{window.RDP=[];const r0=rd;rd=async(p,o)=>{if(p.startsWith('orawin/')){RDP.push([p,o&&o.body?JSON.parse(o.body):null]);return{ok:true}}return r0(p,o)};
    ENG='std';window.__FK0=typeof FKRAW=='undefined'?undefined:FKRAW;try{FKRAW=new Uint8Array(32).fill(7).buffer}catch(e){};OWE_ST={ok:true,open:true,on:false};window.__nW=wins.length;return 1})()`);
  await q("browser('https://example.org/');1"); await wait(300);
  ok('31. Standard, off (the default): Oracle opens inside the desktop as today, nothing asked of rudolfd', (await q("RDP.length")) == 0 && (await q("wins.length")) > (await q("__nW")), await q('RDP'));
  await q("try{wins[wins.length-1].close()}catch(e){};OWE_ST.on=true;RDP.length=0;window.__nW=wins.length;browser('https://example.org/a',{priv:true});1"); await wait(400);
  const rp = await q('RDP');
  ok('32. ...turned on: the desktop gives rudolfd the account (orawin/session, its file key) and asks for an Oracle window of its own with the site, private kept', rp.length == 2 && rp[0][0] == 'orawin/session' && rp[0][1].id && /^[0-9a-f]{64}$/.test(rp[0][1].fk || '') && /^orawin\/open\?url=https%3A%2F%2Fexample\.org%2Fa&priv=1$/.test(rp[1][0]) && (await q('wins.length')) == (await q('__nW')), rp);
  await q("RDP.length=0;HD.chain=Promise.resolve();try{homeUnload()}catch(e){};1"); await wait(400);
  ok('33. ...signing out: orawin/close before the folders are locked', (await q("RDP.map(x=>x[0])")).includes('orawin/close'), await q('RDP'));
  // 1.6.3 (plan-1.6.3 Part 5, step 3): with the shell, turned on keeps Oracle's tabs in the page once rudolfd has mounted the
  // account's encrypted folder over its partition (oracle/inpage), asked before any tab of the account; its own window otherwise
  await q(`(()=>{window.MNT={answer:'ok',delay:300,at:0};const r1=rd;rd=async(p,o)=>{if(p.startsWith('oracle/inpage')){RDP.push([p,null]);await new Promise(r=>setTimeout(r,MNT.delay));MNT.at=M.length;
      if(MNT.answer!='ok')throw new Error(MNT.answer);return{ok:true,message:'mounted'}}return r1(p,o)};
    OWE_IN=null;OWE_WHY='';RDP.length=0;M.length=0;window.__nW=wins.length;oweAsk({ok:true,open:true,on:true});browser('https://example.org/b');return 1})()`);
  const early = await q("({w:wins.length-__nW,open:M.filter(m=>m.op=='open').length,rdp:RDP.map(x=>x[0])})"); await wait(700);
  const late = await q("({w:wins.length-__nW,opens:M.map((m,i)=>[m.op,i]).filter(x=>x[0]=='open').map(x=>x[1]),at:MNT.at,rdp:RDP.map(x=>x[0]),inp:OWE_IN})");
  ok('35. Standard with the shell, turned on: an Oracle window waits while rudolfd mounts the account\'s folder (no tab of it before)', early.w == 0 && early.open == 0 && early.rdp.length == 1 && /^oracle\/inpage\?acct=/.test(early.rdp[0]), early);
  ok('36. ...mounted: Oracle opens in the page, as with it off (no window of its own), its first tab after the mount', late.inp === true && late.w == 1 && late.opens.length > 0 && late.opens.every(i => i >= late.at) && !late.rdp.some(x => /^orawin\//.test(x)), late);
  ok('37. ...and Settings says its tabs stay in the desktop', /tabs stay in the desktop/.test(await q('oweStdText()')), await q('oweStdText()'));
  await q("try{wins[wins.length-1].close()}catch(e){};MNT.answer='the desktop\\'s browser already has this account\\'s websites open from before';MNT.delay=50;OWE_IN=null;RDP.length=0;M.length=0;window.__nW=wins.length;oweAsk({ok:true,open:true,on:true}).then(()=>browser('https://example.org/c'));1"); await wait(500);
  const fb = await q("({w:wins.length-__nW,rdp:RDP.map(x=>x[0]),inp:OWE_IN,why:OWE_WHY,txt:oweStdText()})");
  ok('38. ...not mounted: Oracle opens in its own window as before (orawin), and Settings says why', fb.inp === false && fb.w == 0 && fb.rdp.includes('orawin/session') && fb.rdp.some(x => /^orawin\/open/.test(x)) && /window of its own/.test(fb.txt) && /already has this account/.test(fb.txt), fb);
  await q("OWE_ST={ok:true,open:true,on:true};OWE_IN=true;HD.chain=Promise.resolve();try{homeUnload()}catch(e){};1");
  ok('39. ...signing out forgets it (the next sign-in asks again; rudolfd takes the mount away at home/lock)', (await q('OWE_IN')) === null && (await q('OWE_ST')) === null);
  await q("OWE_ST={ok:true,open:true,on:true};window.__s0=SHELL_CAPS;SHELL_CAPS=[];OWE_IN=null;RDP.length=0;oweAsk(OWE_ST);1"); await wait(200);
  ok('40. ...without the shell (the desktop page alone): nothing asked, its own window as before', (await q('OWE_IN')) === false && !(await q("RDP.some(x=>/^oracle\\/inpage/.test(x[0]))")), await q('RDP'));
  await q("SHELL_CAPS=__s0;OWE_IN=null;1");
  const srcWM = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd-webmount.inc'), 'utf8');
  ok('41. rudolfd: the mount only for the account signed in now with the setting on, and taken away at sign-out before the key', /if \(!owm_session\(acct, id, sizeof id\)\)/.test(srcWM) && /owenc_get\(id\) != 1/.test(srcWM) && /owm_umount\(acct, &held\); if \(held\) owm_restart\(acct\)/.test(fs.readFileSync(path.join(__dirname, '../../sys/rudolfd-home.inc'), 'utf8')));
  await q("try{FKRAW=__FK0}catch(e){};OWE_ST=null;1");
  const srcO = fs.readFileSync(path.join(__dirname, '../../../desktop/oneapp59.js'), 'utf8'), srcDI = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd-desktop.inc'), 'utf8');
  ok('34. its page signs in from orawin/session (#enc=1); rudolfd starts it only for an account that turned it on (not the default), its profile in the encrypted folder', /ONEAPP\.q\.get\('enc'\)=='1'\)\{try\{s=await rd\('orawin\/session'\)/.test(srcO) && /owenc_get\(acct\) != 1\) return -2/.test(srcDI) && /"%s\/chromium", wp/.test(srcDI) && /orawin_tell\("logout\\n"\)/.test(srcDI));
  await q("askText=__askT;rd=__rd0;oweHasRD=__H0;OWE_ENG=__E0;USER=null;document.querySelectorAll('.owetest').forEach(x=>x.remove());1");
  const srcN = fs.readFileSync(path.join(__dirname, '../../sys/rudolf-native.c'), 'utf8'), srcD = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd-desktop.inc'), 'utf8');
  ok('24. Native: Oracle\'s profile in rudolfd\'s "web" folder; the old shared-profile partitions removed once; sign-out waits for Oracle to close', /oracle_web_profile\(L, n\)/.test(srcN) && /--user-data-dir=%s", prof/.test(srcN) && /if \(fresh\) oracle_old_parts_rm/.test(srcN) && /while \(OR_RUN && g_get_monotonic_time\(\) < until\)/.test(srcN));
  ok('25. rudolfd: "web" given only when the account did not turn it off; turning off checks the password and is logged', (srcD.match(/owenc_get\(s\.id\) != 0/g) || []).length == 2 && /turned off keeping websites encrypted/.test(srcD) && /dpw_check\(h, pw\) == 0; snprintf\(nm/.test(srcD));
  ok('no page error', !errs.length, errs);
  await b.close(); srv.close(); const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
