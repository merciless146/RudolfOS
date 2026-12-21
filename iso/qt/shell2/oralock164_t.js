// 1.6.4 (the owner, 2026-12-11: GeForce NOW in Oracle on the native desktop: its cursor moved only on a left click, a right-click
// gave a black box; MDN's pointer lock demo in Oracle: no capture at all). A page in a Controlled Frame cannot capture the pointer
// itself, so Oracle's shell captures it for the tab (iso/shell/shell.js: plkAsk and the listeners after it) and the page's own
// world has rudolfPlk, which stands in for requestPointerLock, exitPointerLock and pointerLockElement and makes the events from
// the shell's messages. And the page's right-click is the page's when it handles it (PAGE_JS), as in Chrome.
//   A. static: the parts are where they must be.
//   B. rudolfPlk in a page of its own (top window), with an opener playing the shell (its origin is SO).
//   C. PAGE_JS: the capture's requests (only with a person's click fresh) and the right-click menu after the page's own handlers.
//   D. the shell's half (plkAsk, the listeners) in a page with a stand-in tab frame, the real pointer capture.
// node oralock164_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), SRC = fs.readFileSync(path.join(ROOT, 'iso/shell/shell.js'), 'utf8');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const NONCE = 'rudolfTEST';
const grab = re => { const m = re.exec(SRC); return m ? m[1] : '' };
const PLK = grab(/\n(function rudolfPlk\(N, SO\) \{[\s\S]*?\n\})\n/);
const PAGE_JS = eval(grab(/const PAGE_JS = (`[\s\S]*?`);\n/).replace(/\$\{JSON\.stringify\(NONCE\)\}/g, JSON.stringify(NONCE)));
const SHELL_HALF = grab(/\n(const PLK = \{[\s\S]*?\n)document\.addEventListener\('wheel', e => \{ if \(PLK\.t\)[^\n]*\n/) + (/\n(document\.addEventListener\('wheel', e => \{ if \(PLK\.t\)[^\n]*)\n/.exec(SRC) || ['', ''])[1];
const page = body => `<!doctype html><meta charset=utf-8><body style="margin:0;height:100vh">${body}</body>`;
const srv = http.createServer((q, s) => {
  const u = q.url; s.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
  if (u == '/shell') return s.end(page('<div id=x>shell</div>'));
  if (u == '/tab') return s.end(page('<canvas id=c width=400 height=300 style="display:block"></canvas><div id=g style="height:200px">game</div><iframe id=f src="http://127.0.0.1:8623/sub"></iframe>'));
  if (u == '/sub') return s.end(page('<div id=s>sub</div>'));
  if (u == '/menu') return s.end(page('<div id=own style="height:200px">handles its own right-click</div><div id=plain style="height:200px">plain</div><script>own.addEventListener("contextmenu",e=>e.preventDefault())</script>'));
  if (u == '/half') return s.end(page('<div id=frame style="position:absolute;left:0;top:0;width:600px;height:400px;background:#246"></div>'));
  s.end('');
});
srv.listen(8623, '127.0.0.1');
(async () => {
  // ---- A
  ok('A1. shell.js has rudolfPlk, and FP_MAIN runs it in every tab\'s top frame, first, whatever the protection\'s mode', !!PLK && /const FP_MAIN = [^\n]*const N=new WeakMap\(\);try\{\(\$\{rudolfPlk\}\)\(N\)\}[^\n]*\(self,c,N\);else try\{/.test(SRC) && /const hide=c\.m==='off'&&!\(c\.v&&!c\.a\);[^\n]*s\.setAttribute\('data-c',hide\?'null':JSON\.stringify\(c\)\)/.test(SRC)   /* (1.6.4 Part 21 item 12, #1394: 'off' became 'hide', Off with no AV1 choice to carry) */ && !/if\(c\.m==='off'\)\{window\.__rudolfFP=1;return\}/.test(SRC));
  ok('A2. the page asks through PAGE_JS (__rudolfplk), and the shell takes plk from the tab\'s console only with its NONCE', /addEventListener\('__rudolfplk'/.test(SRC) && /typeof o\.plk == 'string'\) plkAsk\(t, o\.plk\)/.test(SRC));
  ok('A3. a tab hidden, closed or every tab gone (the desktop started again) lets the capture go', /visibility = 'hidden'; s\.clipPath = ''; plkLeave\(t\); return/.test(SRC) && /close: \(m, t\) => \{ plkLeave\(t\);/.test(SRC) && /function tabsReset\(\) \{ for \(const t of TABS\.values\(\)\) \{ plkLeave\(t\);/.test(SRC));
  ok('A4. the right-click menu comes after the page\'s own handlers and no longer stops the event', /addEventListener\('contextmenu',e=>\{if\(!e\.isTrusted\|\|e\.defaultPrevented\)return;e\.preventDefault\(\);\n/.test(SRC));
  ok('A5. the sign-in window gets no capture, nor a hidden tab', /signinTab\(t\) \|\| t\.f\.style\.visibility === 'hidden'\) return plkPost\(t, \{rudolfLock: 'err'\}\)/.test(SRC));
  ok('A6. the parts extract (for B to D)', !!PLK && !!PAGE_JS && /const PLK = /.test(SHELL_HALF) && /'wheel'/.test(SHELL_HALF));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const ctx = await b.newContext({viewport: {width: 1000, height: 700}});
  // ---- B: rudolfPlk. The "shell" (127.0.0.1) opens the "tab" (localhost: another origin) as a window of its own.
  {const sh = await ctx.newPage(); await sh.goto('http://127.0.0.1:8623/shell');
   const [tp] = await Promise.all([ctx.waitForEvent('page'), sh.evaluate(() => { window.T = window.open('http://localhost:8623/tab', 'tab', 'width=800,height=600') })]);
   await tp.waitForLoadState();
   await tp.evaluate(`window.ASKED=[];document.addEventListener('__rudolfplk',e=>ASKED.push(String(e.detail)),true);window.NAT=new WeakMap();(${PLK})(NAT,'http://127.0.0.1:8623');
     window.EV=[];for(const n of ['pointermove','mousemove','pointerdown','mousedown','pointerup','mouseup','click','auxclick','contextmenu','wheel'])c.addEventListener(n,e=>EV.push([n,e.movementX|0,e.movementY|0,e.button,e.buttons,e.deltaY||0,e.isTrusted]));
     window.CH=[];document.addEventListener('pointerlockchange',()=>CH.push(document.pointerLockElement&&document.pointerLockElement.id));document.addEventListener('pointerlockerror',()=>CH.push('error'));
     addEventListener('message',e=>{if(e.data&&e.data.rudolfLock)window.PAGESAW=(window.PAGESAW||0)+1});1`);
   const post = m => sh.evaluate(m => T.postMessage(m, '*'), m);
   const st = () => tp.evaluate(() => ({asked: ASKED.slice(), el: document.pointerLockElement && document.pointerLockElement.id, ch: CH.slice(), ev: EV.splice(0), saw: window.PAGESAW || 0}));
   await tp.evaluate(() => { window.P = c.requestPointerLock(); window.PR = 'pending'; P.then(() => PR = 'resolved', e => PR = e.name); 1 });
   let s = await st();
   ok('B1. requestPointerLock asks the shell (and is not captured until the shell says so)', JSON.stringify(s.asked) == '["req"]' && s.el == null && (await tp.evaluate('PR')) == 'pending', s);
   await post({rudolfLock: 'on'}); await tp.waitForTimeout(100); s = await st();
   ok('B2. the shell\'s "on": pointerlockchange, pointerLockElement is the canvas, the promise resolves', s.el == 'c' && JSON.stringify(s.ch) == '["c"]' && (await tp.evaluate('PR')) == 'resolved', s);
   ok('...the page itself never sees the shell\'s messages', s.saw == 0, s);
   await post({rudolfLock: 'mm', dx: 7, dy: -3}); await post({rudolfLock: 'mm', dx: -2, dy: 5}); await tp.waitForTimeout(100); s = await st();
   ok('B3. movement: pointermove and mousemove at the canvas with movementX/Y', JSON.stringify(s.ev.map(e => e.slice(0, 3))) == JSON.stringify([['pointermove', 7, -3], ['mousemove', 7, -3], ['pointermove', -2, 5], ['mousemove', -2, 5]]), s.ev);
   await tp.evaluate(() => { window.CO = []; window.RAWN = 0; c.addEventListener('pointermove', e => CO.push(e.getCoalescedEvents().map(x => x.movementX))); c.addEventListener('pointerrawupdate', e => RAWN += e.movementX); 1 });
   await post({rudolfLock: 'mm', dx: 4, dy: 0}); await tp.waitForTimeout(100);
   const co = await tp.evaluate(() => ({co: CO.splice(0), raw: RAWN, real: typeof PointerEvent.prototype.getCoalescedEvents, nat: NAT.get(PointerEvent.prototype.getCoalescedEvents), hasRaw: 'onpointerrawupdate' in window})); await st();
   ok('B3b. a move\'s coalesced events are itself (as a real move\'s with nothing coalesced; GeForce NOW reads them), pointerrawupdate before pointermove where Chromium has it, and getCoalescedEvents says "[native code]"', JSON.stringify(co.co) == '[[4]]' && (co.hasRaw ? co.raw == 4 : co.raw == 0) && co.nat == 'function getCoalescedEvents() { [native code] }', co);
   await post({rudolfLock: 'mb', b: 2, down: 1}); await post({rudolfLock: 'mb', b: 2, down: 0}); await tp.waitForTimeout(100); s = await st();
   ok('B4. a right-click: pointerdown, mousedown (button 2, buttons 2), pointerup, mouseup, auxclick, contextmenu: the page\'s own',
     JSON.stringify(s.ev.map(e => [e[0], e[3], e[4]])) == JSON.stringify([['pointerdown', 2, 2], ['mousedown', 2, 2], ['pointerup', 2, 0], ['mouseup', 2, 0], ['auxclick', 2, 0], ['contextmenu', 2, 0]]), s.ev);
   await post({rudolfLock: 'mb', b: 0, down: 1}); await post({rudolfLock: 'mm', dx: 1, dy: 1}); await post({rudolfLock: 'mb', b: 0, down: 0}); await tp.waitForTimeout(100); s = await st();
   ok('B5. a left drag: down, a move with buttons 1, up, click', JSON.stringify(s.ev.map(e => [e[0], e[4]])) == JSON.stringify([['pointerdown', 1], ['mousedown', 1], ['pointermove', 1], ['mousemove', 1], ['pointerup', 0], ['mouseup', 0], ['click', 0]]), s.ev);
   await post({rudolfLock: 'mw', dx: 0, dy: 120, dm: 0}); await tp.waitForTimeout(100); s = await st();
   ok('B6. the wheel', s.ev.length == 1 && s.ev[0][0] == 'wheel' && s.ev[0][5] == 120, s.ev);
   await tp.evaluate(() => postMessage({rudolfLock: 'mm', dx: 99, dy: 99}, '*')); await tp.evaluate(() => postMessage({rudolfLock: 'off'}, '*')); await tp.waitForTimeout(100); s = await st();
   ok('B7. the page cannot send the shell\'s messages itself (its own origin): no movement, still captured', s.ev.length == 0 && s.el == 'c', s);
   await tp.evaluate(() => document.exitPointerLock()); await tp.waitForTimeout(50); s = await st();
   ok('B8. exitPointerLock asks the shell; still captured until it answers', s.asked[s.asked.length - 1] == 'exit' && s.el == 'c', s);
   await post({rudolfLock: 'off'}); await tp.waitForTimeout(100); s = await st();
   ok('B9. the shell\'s "off" (Esc, the tab hidden): pointerlockchange, nothing captured; movement then goes nowhere', s.el == null && s.ch[s.ch.length - 1] == null, s);
   await post({rudolfLock: 'mm', dx: 3, dy: 3}); await tp.waitForTimeout(80); s = await st(); ok('...', s.ev.length == 0, s.ev);
   await tp.evaluate(() => { window.P = g.requestPointerLock(); window.PR = 'pending'; P.then(() => PR = 'resolved', e => PR = e.name); 1 });
   await post({rudolfLock: 'err'}); await tp.waitForTimeout(100); s = await st();
   ok('B10. refused by the shell: pointerlockerror, the promise rejects (NotAllowedError)', s.ch[s.ch.length - 1] == 'error' && (await tp.evaluate('PR')) == 'NotAllowedError' && s.el == null, s);
   await tp.evaluate(() => { g.requestPointerLock().catch(() => {}); 1 }); await post({rudolfLock: 'on'}); await tp.waitForTimeout(80);
   await tp.evaluate(() => g.remove()); await post({rudolfLock: 'mm', dx: 1, dy: 1}); await tp.waitForTimeout(100); s = await st();
   ok('B11. the captured element taken out of the page: the capture ends (pointerlockchange, the shell asked to let go)', s.el == null && s.asked[s.asked.length - 1] == 'exit' && s.ch[s.ch.length - 1] == null, s);
   await post({rudolfLock: 'on'}); await tp.waitForTimeout(80); s = await st();
   ok('B12. an "on" nobody asked for: nothing captured, the shell told to let go', s.el == null && s.asked[s.asked.length - 1] == 'exit', s);
   const sub = await tp.frames().find(f => /\/sub$/.test(f.url())).evaluate(`(${PLK})(new WeakMap(),'http://127.0.0.1:8623');Object.getOwnPropertyDescriptor(Element.prototype,'requestPointerLock').value.toString().includes('[native code]')`);
   ok('B13. a frame inside the page keeps Chromium\'s own (rudolfPlk only in the top frame)', sub === true, sub);
   const nat = await tp.evaluate(() => [NAT.get(Element.prototype.requestPointerLock), NAT.get(Document.prototype.exitPointerLock), NAT.get(Object.getOwnPropertyDescriptor(Document.prototype, 'pointerLockElement').get), Element.prototype.requestPointerLock.name, Element.prototype.requestPointerLock.length]);
   ok('B14. its functions are named and given "[native code]" for the protection\'s toString (N), and its text names no shell', nat[0] == 'function requestPointerLock() { [native code] }' && nat[1] == 'function exitPointerLock() { [native code] }' && nat[2] == 'function get pointerLockElement() { [native code] }' && nat[3] == 'requestPointerLock' && nat[4] == 0 && !/location\.origin|isolated-app:\/\/[a-z0-9]/.test(PLK), nat);
   await tp.close(); await sh.close()}
  // ---- C: PAGE_JS
  {const p = await ctx.newPage(); const said = []; p.on('console', c => { const t = c.text(); if (t.startsWith(NONCE)) said.push(JSON.parse(t.slice(NONCE.length))) });
   await p.goto('http://127.0.0.1:8623/menu'); await p.evaluate(PAGE_JS);
   await p.evaluate(() => { setTimeout(() => document.dispatchEvent(new CustomEvent('__rudolfplk', {detail: 'req'})), 5600); 1 }); await p.waitForTimeout(5900);   // (Playwright's evaluate counts as a person's gesture: asked for once it is spent)
   ok('C1. a capture asked for with no click of a person\'s: refused (deny)', JSON.stringify(said.filter(o => o.plk)) == '[{"plk":"deny"}]', said);
   await p.evaluate(() => { plain.addEventListener('click', () => document.dispatchEvent(new CustomEvent('__rudolfplk', {detail: 'req'})), {once: true}); 1 });
   await p.click('#plain'); await p.waitForTimeout(150);
   ok('C2. ...asked for in a person\'s click: sent on (req)', said.filter(o => o.plk).pop().plk == 'req', said);
   await p.evaluate(() => document.dispatchEvent(new CustomEvent('__rudolfplk', {detail: 'exit'}))); await p.waitForTimeout(150);
   ok('C3. exit is sent on at any time', said.filter(o => o.plk).pop().plk == 'exit', said);
   const n0 = said.filter(o => o.ctx).length;
   await p.click('#own', {button: 'right'}); await p.waitForTimeout(150);
   ok('C4. a right-click on a part that handles it (a game, a stream): no Oracle menu (the page has it)', said.filter(o => o.ctx).length == n0, said);
   await p.click('#plain', {button: 'right'}); await p.waitForTimeout(150);
   ok('C5. a right-click on a plain part: Oracle\'s menu, as before', said.filter(o => o.ctx).length == n0 + 1, said);
   await p.evaluate(() => { window.PS = 0; plain.addEventListener('contextmenu', () => PS++); 1 }); await p.click('#plain', {button: 'right'}); await p.waitForTimeout(150);
   ok('C6. ...and the page\'s own listeners see the right-click too (it was stopped before)', (await p.evaluate('PS')) == 1);
   await p.evaluate(() => document.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true}))); await p.waitForTimeout(100);
   ok('C7. a right-click the page makes itself opens no menu', said.filter(o => o.ctx).length == n0 + 2, said);
   await p.close()}
  // ---- D: the shell's half, with a stand-in tab frame (a div) and the real pointer capture
  {const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
   await p.goto('http://127.0.0.1:8623/half');
   await p.evaluate(`window.POSTS=[];window.TABS=new Map();window.signinTab=t=>!!t.signin;
     const f=document.getElementById('frame');f.contentWindow={postMessage:(m,o)=>POSTS.push(m)};
     window.T={tid:'1',f};TABS.set('1',T);
     window.F2=document.createElement('div');F2.contentWindow={postMessage:(m,o)=>POSTS.push(Object.assign({other:1},m))};document.body.appendChild(F2);window.T2={tid:'2',f:F2,signin:1};TABS.set('2',T2);
     ${SHELL_HALF.replace(/^const PLK = /m, 'window.PLK = ').replace(/^function plkAsk/m, 'window.plkAsk = function plkAsk').replace(/^function plkLeave/m, 'window.plkLeave = function plkLeave')}
     f.addEventListener('click',()=>plkAsk(T,'req'));1`);
   const posts = () => p.evaluate(() => POSTS.splice(0));
   await p.mouse.click(300, 200); await p.waitForTimeout(300);
   let ps = await posts(), el = await p.evaluate(() => document.pointerLockElement && document.pointerLockElement.id);
   ok('D1. the page asks in a person\'s click: the shell captures the pointer for that tab\'s frame, and tells the page "on"', el == 'frame' && ps.some(m => m.rudolfLock == 'on'), [el, ps, errs]);
   await p.mouse.move(320, 210); await p.mouse.move(340, 230); await p.waitForTimeout(200); ps = await posts();
   const mm = ps.filter(m => m.rudolfLock == 'mm');
   ok('D2. movement goes to the page as mm (dx, dy), the frame\'s only', mm.length >= 1 && mm.every(m => typeof m.dx == 'number' && !m.other), ps);
   await p.evaluate(() => { const s0 = PLK.sum.slice(); document.dispatchEvent(new MouseEvent('mousemove', {movementX: 30, movementY: 0})); document.dispatchEvent(new MouseEvent('mousemove', {movementX: -(s0[0] + 30), movementY: -s0[1]})) }); ps = (await posts()).filter(m => m.rudolfLock == 'mm');
   ok('D3. Chromium\'s jump back to the middle (exactly undoing the sum, not small) is left out', ps.length == 1 && ps[0].dx == 30, ps);
   await p.mouse.down({button: 'right'}); await p.mouse.up({button: 'right'}); await p.waitForTimeout(150); ps = await posts();
   ok('D4. a right-click while captured goes to the page (mb 2 down and up), and no menu', JSON.stringify(ps.filter(m => m.rudolfLock == 'mb').map(m => [m.b, m.down])) == '[[2,1],[2,0]]', ps);
   await p.mouse.wheel(0, 100); await p.waitForTimeout(150); ps = await posts();
   ok('D5. the wheel goes to the page (mw)', ps.some(m => m.rudolfLock == 'mw' && m.dy == 100), ps);
   await p.evaluate(() => plkAsk(T2, 'req')); ps = (await posts()).filter(m => m.rudolfLock != 'mm');
   ok('D6. the sign-in window asks: refused (err), the capture stays the tab\'s', ps.length == 1 && ps[0].other && ps[0].rudolfLock == 'err' && (await p.evaluate(() => document.pointerLockElement.id)) == 'frame', ps);
   await p.evaluate(() => plkLeave(T)); await p.waitForTimeout(200); ps = await posts();
   ok('D7. the tab hidden or closed (plkLeave): the capture ends and the page is told "off"', (await p.evaluate(() => document.pointerLockElement)) == null && ps.some(m => m.rudolfLock == 'off'), ps);
   await p.mouse.move(100, 100); await p.mouse.click(50, 50, {button: 'right'}); await p.waitForTimeout(150); ps = await posts();
   ok('D8. nothing captured: nothing sent to the page', ps.length == 0, ps);
   await p.evaluate(() => { T.f.style.visibility = 'hidden'; plkAsk(T, 'req') }); ps = await posts();
   ok('D9. a hidden tab asks: refused', ps.length == 1 && ps[0].rudolfLock == 'err', ps);
   ok('D10. no page errors', errs.length == 0, errs);
   await p.close()}
  // ---- E: FP_MAIN itself, the protection Off (data-c null): rudolfPlk in, its functions say "[native code]"
  {const tm = /const FP_MAIN = typeof RUDOLF_FP == 'function' \? (`[\s\S]*?`) : '';/.exec(SRC);
   const RUDOLF_FP = function rudolfFp(G, c, N) { G.__FPRAN = c }; const rudolfPlk = eval('(' + PLK + ')'); const location = {origin: 'isolated-app://x'};
   const MAIN = tm ? eval(tm[1]) : '';
   const p = await ctx.newPage(); await p.goto('http://127.0.0.1:8623/tab');
   const r = await p.evaluate(m => { const s = document.createElement('script'); s.setAttribute('data-c', 'null'); s.textContent = m; document.documentElement.appendChild(s); s.remove();
     return [Element.prototype.requestPointerLock.toString(), Function.prototype.toString.toString(), String(window.__FPRAN), (function x() { return 1 }).toString()] }, MAIN);
   ok('E1. Off: rudolfPlk is in (requestPointerLock says "[native code]"), the protection does not run, other functions read as they are', r[0] == 'function requestPointerLock() { [native code] }' && r[1] == 'function toString() { [native code] }' && r[2] == 'undefined' && r[3] == 'function x() { return 1 }', r);
   await p.close()}
  await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL exception ' + (e && e.stack)); process.exit(1) });
