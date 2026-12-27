// 1.6.5 (docs/plan-1.6.5.md Part 18, item 5 b and c): File Explorer by the keyboard, in Chromium, the baseline: the desktop page as rudolfd serves it
// (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with a password, the account's files on the disk and no C:
// drive. The steps (xkeys165_steps.js) are also Lite's (iso/qt/webkit/xkeys165_ci.py) and Native's (iso/qt/native/xkeys165_t.js); here also with a
// real keyboard (the browser's own keys among them), the mouse and the keys together, the built-in screen reader's words, pictures.
//   node xkeys165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS, COUNT} = require('./xkeys165_steps.js'), PORT = +process.env.XKEYS_PORT || 8747, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xkeys165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
/* Ann's files on the disk, C: gone (core25.js CHOME) */
const onDisk = () => { const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
(async () => {
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); onDisk(); for (const f of ['diskhome', 'xlist']) fs.writeFileSync(path.join(D, f), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  await fetch(BASE + '/api/test/xlist', {method: 'POST', body: '{"reset":true}', headers: {'X-Rudolf-Token': 'tok160same'}});
  const br = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  try {
    const open = async (base, size) => { const ctx = await br.newContext({viewport: size || {width: 1366, height: 768}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '/'); return p };
    const p = await open(BASE);
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof explorer == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter');
    await p.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS); await p.evaluate('__xk165files()');
    const r = await p.evaluate('__xk165()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    console.log('in a folder of 20,001 items, ms (mean, most): ' + JSON.stringify(r.ms));
    ok(`41. the steps ran to their end (${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
    const shot = async n => { if (!OUT) return; fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png')}) };
    const st = () => p.evaluate("(()=>{const X=__xk165win(),t=X.__ph.tabs(),i=Math.max(0,[...X.body.querySelectorAll('.xtab')].findIndex(e=>e.classList.contains('on'))),pn=t[i].panes[t[i].act],a=document.activeElement;return{sel:[...pn.sel].map(k=>k.split('/').at(-1)),at:pName(pn.path),a:a.tagName+'.'+a.className,tabs:t.length,on:i,stat:X.body.querySelector('.stat').textContent}})()");
    // a real keyboard
    await p.evaluate('__xk165show()'); await wait(200); await shot('xkeys-list'); const K = async (...k) => { for (const x of k) await p.keyboard.press(x); await wait(150); return st() };
    let a = await K('Home'), b = await K('Shift+ArrowDown', 'Shift+ArrowDown'), c = await K('Control+End', 'Control+Space');
    ok('42. a real keyboard: Home, Shift+Down twice, Ctrl+End, Ctrl+Space', a.sel.length == 1 && b.sel.length == 3 && c.sel.length == 4, [a, b, c]);
    a = await K('Control+t'); b = await K('Control+Tab'); c = await K('Control+Shift+Tab'); const d = await K('Control+w');
    ok('43. ...Ctrl+T, Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+W: File Explorer\'s tabs, the list with the keyboard', a.tabs == 2 && a.on == 1 && b.on == 0 && c.on == 1 && d.tabs == 1 && d.a == 'DIV.xc', [a, b, c, d]);
    a = await K('F6'); b = await K('F6'); c = await K('Shift+F6'); ok('44. ...F6 to the places and back; Shift+F6 still leaves for the desktop', /xsi/.test(a.a) && b.a == 'DIV.xc' && !/xsi|xc/.test(c.a), [a, b, c]);
    // the mouse, then the keys
    await p.evaluate("__xk165win().body.querySelector('.xc').focus()"); const at = n => p.evaluate(n => { const r = [...__xk165win().body.querySelectorAll('.xc [data-k]')].find(x => x.dataset.n == n).cells[0].getBoundingClientRect(); return [r.left + 60, r.top + r.height / 2] }, n);
    const rows = await p.evaluate("[...__xk165win().body.querySelectorAll('.xc [data-k]')].map(x=>x.dataset.n)"); await p.mouse.click(...await at(rows[1])); a = await K('ArrowDown'); await p.keyboard.down('Control'); await p.mouse.click(...await at(rows[0])); await p.keyboard.up('Control'); b = await K('Shift+ArrowDown');
    ok('45. a click, then Down: on from what was clicked; Ctrl+click, then Shift+Down: the range from there', a.sel.join() == rows[2] && b.sel.join() == rows.slice(0, 2).join(), [rows, a, b]);
    await p.mouse.click(...await at(rows[1]), {button: 'right'}); await wait(150); await p.keyboard.press('Escape'); a = await K('ArrowDown'); ok('46. a menu opened and closed again: the keys go on in the list', a.sel.join() == rows[2] && a.a == 'DIV.xc', a);
    const tt = await p.evaluate("(()=>{const r=__xk165win().el.querySelector('.t').getBoundingClientRect();return[r.left+250,r.top+8]})()"); await p.mouse.click(...tt); await wait(100); a = await K('Home'); await p.evaluate("notepad()"); await wait(500); b = await st(); await p.mouse.click(...tt); await wait(100); c = await K('ArrowDown'); await p.evaluate("wins.filter(w=>w!==__xk165win()).forEach(w=>w.close())");
    ok('46b. the window clicked on its title bar, or brought in front of Notepad by it: its list has the keys', a.sel.join() == rows[0] && /TEXTAREA/.test(b.a) && c.sel.join() == rows[1] && c.a == 'DIV.xc', [a, b, c]);
    await p.evaluate("(()=>{const P=homePath('PICTURES'),D=homePath('DOCUMENTS'),n=Object.keys(node(D)).find(k=>!isDir(node(D)[k]));node(P)[n]='other';window.__xkn=n;__xk165win().openPath(D)})()"); await wait(200);
    await p.evaluate("(()=>{const X=__xk165win();X.body.querySelector('.xc').focus();const t=X.__ph.tabs()[0].panes[0];t.sel=new Set([pkey([...t.path,window.__xkn])]);X.__ph.draw()})()"); await K('Control+c'); await p.evaluate("__xk165win().openPath(homePath('PICTURES'))"); await K('Control+v'); await wait(400); const ask = await p.evaluate("!!document.querySelector('.rpq')"); if (ask) await p.click('.rpq .rps'); await wait(500); b = await K('Home');
    ok('46c. a question in a window of its own (a name that is there already), answered: the list has the keys again', ask && b.a == 'DIV.xc' && b.sel.length == 1, [ask, b]); await p.evaluate("(()=>{const P=node(homePath('PICTURES'));delete P[window.__xkn];__xk165win().openPath(homePath('DOCUMENTS'))})()"); await wait(200); await K('Home', 'ArrowDown', 'ArrowDown');
    a = await K('F2'); await p.keyboard.type('Zebra'); await wait(1100); b = await p.evaluate("document.activeElement.value"); c = await K('Escape'); ok('47. a name typed (F2) with real keys: every letter goes into it, the list stays; Escape, and the list has the keyboard', a.a.startsWith('INPUT') && /^Zebra/.test(b) && c.sel.join() == rows[2] && c.a == 'DIV.xc', [a, b, c]);
    // the built-in screen reader
    a = await p.evaluate("(async()=>{const said=[],o=srSpeak;srSpeak=t=>said.push(t);S.sr=true;const k=(k,o)=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:k,bubbles:true,cancelable:true},o)));k('Home');k('ArrowDown',{ctrlKey:true});k(' ',{ctrlKey:true});k('ArrowDown',{shiftKey:true});S.sr=false;srSpeak=o;return said})()");
    ok('48. the built-in screen reader says the name, whether it is chosen, and how many are', a.length == 4 && !/,/.test(a[0].slice(-10)) && / not selected$/.test(a[1]) && /, selected$/.test(a[2]) && /, 2 selected$/.test(a[3]), a);
    ok('49. Trusted Types is enforced on this page', await p.evaluate("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    const col = await p.evaluate("(()=>{const r=__xk165win().body.querySelector('.xc tr.s');return[getComputedStyle(r.cells[0]).color,getComputedStyle(r.cells[0]).backgroundColor]})()"); ok('50. a chosen row\'s words in the selection\'s own colour', col[0] == 'rgb(255, 255, 255)' && col[1] != col[0], col);
    if (OUT) { await p.evaluate("(()=>{const X=__xk165win();X.el.style.left='0px';X.el.style.width='683px';const t=X.__ph.tabs()[0].panes[0];t.view='icons';X.__ph.draw();X.body.querySelector('.xc').focus()})()"); await K('Home', 'Shift+ArrowRight', 'Control+ArrowRight', 'Control+ArrowRight'); await shot('xkeys-half-icons');
      await p.evaluate("S.dm='dark';applySet();__xk165show()"); await wait(500); await shot('xkeys-dark'); await p.setViewportSize({width: 1920, height: 1080}); await p.evaluate("S.dm='light';applySet();__xk165win().el.style.width='1200px';__xk165show()"); await wait(500); await shot('xkeys-1920') }
    ok('51. no page errors', !errs.length, errs);
  } catch (e) { ok('the test ran', 0, e.stack) }
  await br.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
