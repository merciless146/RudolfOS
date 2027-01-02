// 1.5.7: the desktop's right-click menu has Task Manager, which opens it; Ctrl+Alt+Del and Ctrl+Shift+Esc open it above
// every window and ask for the desktop's processes to go first, until it closes.   node deskmenu57_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8172, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8172/'); await p.waitForFunction(() => typeof deskMenu == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`);
  await wait(800);
  await p.mouse.click(640, 400, {button: 'right'}); await wait(400);
  const items = await q("[...document.querySelectorAll('.cmenu div, .cmenu li, #cmenu div')].map(e=>e.textContent.trim()).filter(Boolean)");
  ok('1. the desktop\'s right-click menu lists Task Manager (with Ctrl+Shift+Esc)', items.some(t => /^📊?\s*Task Manager/.test(t) && /Ctrl\+Shift\+Esc/.test(t)), items);
  await q("(()=>{const e=[...document.querySelectorAll('.cmenu div, .cmenu li, #cmenu div')].find(e=>/Task Manager/.test(e.textContent)&&!e.querySelector('div'));e.click();return 1})()"); await wait(800);
  ok('2. ...and it opens Task Manager', await q("wins.some(w=>/Task Manager/.test(w.el.querySelector('.t').textContent))"));
  // Ctrl+Alt+Del: rudolf-display brings the desktop forward and says "taskmgr" through rudolfd's events
  const p2 = await b.newPage(); const e2 = []; p2.on('pageerror', e => e2.push(e.message));
  await p2.addInitScript(() => { window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0};
    window.__PRI = []; const f0 = window.fetch; window.fetch = (u, o) => { u = String(u); if (u.includes('/api/desktop/priority')) window.__PRI.push(((o && o.method) || 'GET') + ' ' + u.split('/api/')[1]); if (u.includes('/api/')) return Promise.resolve(new Response(JSON.stringify({ok: true, items: [], apps: [], windows: [], events: ''}), {headers: {'content-type': 'application/json'}})); return f0(u, o) } });
  await p2.goto('http://127.0.0.1:8172/'); await p2.waitForFunction(() => typeof evDispatch == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
  await p2.evaluate(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`);
  await wait(800); await p2.evaluate("evDispatch('osd volume 40\\ntaskmgr\\n')"); await wait(800);
  ok('3. Ctrl+Alt+Del (the "taskmgr" event from rudolf-display) opens Task Manager', await p2.evaluate("wins.some(w=>/Task Manager/.test(w.el.querySelector('.t').textContent))"));
  ok('3b. ...above every window (Always on top), with the desktop put first', await p2.evaluate("__tmW.el.classList.contains('ontop')&&__PRI.includes('POST desktop/priority?on=1')"), await p2.evaluate('__PRI'));
  ok('3c. ...opened once, not twice', await p2.evaluate("wins.filter(w=>/Task Manager/.test(w.el.querySelector('.t').textContent)).length==1"));
  await p2.evaluate("launch('explorer')"); await wait(500);
  ok('3d. another window opened afterwards stays under it', await p2.evaluate("(()=>{const o=wins.filter(w=>w!==__tmW);return o.length>0&&o.every(w=>(+w.el.style.zIndex||0)<(+__tmW.el.style.zIndex||0))})()"), await p2.evaluate("wins.map(w=>[w.el.querySelector('.t').textContent,w.el.style.zIndex])"));
  await p2.evaluate("__tmW.close()"); await wait(400);
  ok('3e. closing it gives the desktop its usual share again', await p2.evaluate("__PRI.includes('POST desktop/priority?on=0')"), await p2.evaluate('__PRI'));
  await p2.evaluate("launch('taskmgr')"); await wait(400);
  ok('3f. opened from the Start menu or the right-click menu it is an ordinary window', await p2.evaluate("!__tmW.el.classList.contains('ontop')"));
  await p2.evaluate("__tmW.close()"); await wait(300);
  await p2.keyboard.down('Control'); await p2.keyboard.down('Shift'); await p2.keyboard.press('Escape'); await p2.keyboard.up('Shift'); await p2.keyboard.up('Control'); await wait(500);
  ok('3g. Ctrl+Shift+Esc in the page opens it the same way', await p2.evaluate("!!(__tmW&&wins.includes(__tmW)&&__tmW.el.classList.contains('ontop'))"));
  ok('4. ...and Help\'s keyboard shortcuts list it', await p2.evaluate("HELP.find(h=>h[0]=='keys')[2]().includes('Ctrl+Alt+Del')"));
  ok('no page error (with rudolfd)', !e2.length, e2);
  /* (1.6.5 Part 8, item 1: rudolf-display reads the keys as rdisplay and asks rudolfd over DISP_ASK; the work done for the key moved with
     rudolfd's root side. The checks read the same behaviour where it lives now: the key's guard in rudolf-display.c; the ask's root branch
     and the socket byte in rudolf-display-user.inc; DK_TASKMGR's command in rudolf-dispfile.h; rudolfd's receiving end (the command run and
     "taskmgr" written to events) in rudolfd-keys.inc.) */
  const S = p => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');
  const C = S('sys/rudolf-display.c'), U = S('sys/rudolf-display-user.inc'), F = S('sys/rudolf-dispfile.h'), K = S('sys/rudolfd-keys.inc');
  const KEY = /if \(\(c == KEY_DELETE && mod_ctrl && mod_alt\) \|\| \(c == KEY_ESC && mod_ctrl && shift_down && !mod_alt\)\) \{\s*if \(down\) \{ ask\(DK_TASKMGR\); wm_set\(0\); fit_windows\(\); \}\s*return;\s*\}/;   /* (both keys: the desktop forward and the ask, and the key itself not passed on) */
  const ASK = /static void ask\(int k\)[\s\S]{0,400}if \(k == DK_TASKMGR\) \{ int f = open\(DISP_RUN "\/events", O_WRONLY \| O_APPEND \| O_CREAT \| O_CLOEXEC, 0644\); if \(f >= 0\) \{ dprintf\(f, "taskmgr\\n"\); close\(f\); \} \}/;   /* (root's branch: "taskmgr" to the events) */
  const SEND = /unsigned char b = \(unsigned char\)k;[\s\S]{0,160}sendto\(s, &b, 1/;   /* (rdisplay's byte to rudolfd) */
  const RUN = /static void keys_run\(int k\)[\s\S]{0,500}"\/usr\/lib\/rudolf\/%s", DISP_KEYS\[k\]\.script[\s\S]{0,600}execl\("\/bin\/sh", "sh", sh, DISP_KEYS\[k\]\.a, DISP_KEYS\[k\]\.b[\s\S]{0,700}if \(k == DK_TASKMGR\) snprintf\(ev, sizeof ev, "taskmgr\\n"\)[\s\S]{0,400}RUN "\/events"[\s\S]{0,300}write\(f, ev, strlen\(ev\)\)/;   /* (rudolfd: the command run, and "taskmgr" written to events) */
  const BYTE = /keys_run\(b\[0\]\)/;   /* (rudolfd's receiving end runs the byte sent, after its checks) */
  const en = /enum \{([^}]*DK_TASKMGR[^}]*)\}/.exec(F)[1].split(',').map(x => x.trim());
  const ar = F.slice(F.indexOf('DISP_KEYS[]')); const body = ar.slice(ar.indexOf('{') + 1, ar.indexOf('};'));
  const rows = [...body.matchAll(/\{([^{}]*)\}/g)].map(m => m[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ''));
  const TASK = rows[en.indexOf('DK_TASKMGR') + 1] === '"desktop-priority","on",0';   /* (DK_TASKMGR's own row: row 0 is "nothing") */
  ok('5. rudolf-display: Ctrl+Alt+Del brings the desktop forward, says "taskmgr", and does not pass Delete on',
    /c == KEY_DELETE && mod_ctrl && mod_alt/.test(C) && KEY.test(C) && ASK.test(U) && SEND.test(U) && RUN.test(K) && BYTE.test(K));
  ok('5b. rudolf-display: Ctrl+Shift+Esc too, and both put the desktop first',
    /c == KEY_ESC && mod_ctrl && shift_down && !mod_alt/.test(C) && KEY.test(C) && TASK && SEND.test(U) && RUN.test(K) && BYTE.test(K));
  const D = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd.c'), 'utf8');
  ok('5c. rudolfd: desktop/priority runs desktop-priority on or off', /"desktop\/priority"[\s\S]{0,1200}desktop-priority on[\s\S]{0,100}desktop-priority off/.test(D));
  // 6. 1.6.3's beta: in Chromium mode the right-click menu opened only some of the time. Taking the keyboard from a real tab
  //    (1.6.4 Part 25) made the shell blur and refocus the desktop's view on every menu, and that blur closed the menu.
  //    A stand-in shell does what shell.js does on {tab, op: blur}: the page's window blurs, then gets focus back.
  await q(`(()=>{[...wins].forEach(w=>{try{w.close()}catch(e){}});document.querySelectorAll('.ctx').forEach(c=>c.remove());window.__SB=0;SHELL={postMessage(m){if(m&&m.rudolfShell=='tab'&&m.op=='blur'){__SB++;setTimeout(()=>{dispatchEvent(new Event('blur'));dispatchEvent(new Event('focus'))},3)}}};return 1})()`);
  let open6 = 0; const at = [[200, 150], [900, 200], [300, 600], [1000, 650], [640, 700], [100, 720], [1200, 120], [640, 400]];
  for (const [x, y] of at) { await p.mouse.click(x, y, {button: 'right'}); await wait(250); if (await q("!!document.querySelector('.cmenu')")) open6++; await p.keyboard.press('Escape'); await q("cmenuClose();1"); await wait(100) }
  ok('6. with the shell there, the desktop\'s right-click menu opens and stays open every time, top and bottom (' + open6 + '/' + at.length + ')', open6 == at.length);
  ok('6b. ...and the shell is not asked to blur when no real tab had the keyboard', await q('__SB') == 0, await q('__SB'));
  await q("RT_KB='t1';cmenu(640,400,[['Copy link address',()=>{}]]);1"); await wait(250);   // (as Oracle's menu for a real tab opens it: the tab had the keyboard)
  ok('6c. when a real tab had the keyboard, the shell is asked once, and the blur it makes does not close the menu', await q("__SB==1&&!!document.querySelector('.cmenu')"), await q('[__SB,!!document.querySelector(".cmenu")]'));
  await q("cmenuClose();1"); await wait(1100); await p.mouse.click(640, 400, {button: 'right'}); await wait(250); await q("dispatchEvent(new Event('blur'));1"); await wait(100);
  ok('6d. a real blur later (the person going to another window) still closes it', await q("!document.querySelector('.cmenu')"));
  await q("SHELL=null;1");
  ok('no page error', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
