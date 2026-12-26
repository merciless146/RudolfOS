// 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 8): a folder of 20,000 items in File Explorer, in Chromium,
// the baseline: the desktop page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed
// in with a password. Every row was made at once (3 to 5 s before the folder showed, the window frozen; every arrow key sorted all of it
// again); now only the rows in view (desktop/xbig165.js). The steps (xbig164_steps.js) are also Lite's (iso/qt/webkit/xbig164_ci.py) and
// Native's (iso/qt/native/xbig164_t.js); here also: Trusted Types, no page errors, and a picture of the folder at its end.
//   node xbig164_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./xbig164_steps.js'), PORT = +process.env.XBIG_PORT || 8724, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xbig164-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
(async () => {
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {});
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  try {
    const ctx = await b.newContext({viewport: {width: 1280, height: 800}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof xvList == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter');
    await p.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS);
    const r = await p.evaluate('__xb164()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok('17. the steps ran to their end (16 checks)', r.checks.length == 16, r.checks.length);
    ok('18. Trusted Types is enforced on this page', await p.evaluate("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    const box = await p.evaluate('__xb164show()');
    if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, 'xbig-end.png'), clip: {x: Math.max(0, box[0] - 6), y: Math.max(0, box[1] - 6), width: box[2] + 12, height: box[3] + 12}}) }
    // with a real pointer: the selection box dragged past what was made, and a file dragged while the folder scrolls under it
    const geo = await p.evaluate(`(async()=>{const W=__xb164win(),pn=W.__ph.tabs()[0].panes[0];pn.path=__xb164dir();pn.view='icons';pn.sel=new Set();W.__ph.draw();await new Promise(r=>setTimeout(r,400));const b=W.body.querySelector('.xc');b.scrollTop=0;await new Promise(r=>setTimeout(r,300));
      const r=b.getBoundingClientRect(),c=[...b.querySelectorAll('[data-k]')].slice(0,2).map(x=>x.getBoundingClientRect());return{l:r.left,t:r.top,b:r.bottom,r:r.right,x:(c[0].right+c[1].left)/2,gap:c[1].left-c[0].right,y:c[0].top+10}})()`);
    await p.mouse.move(geo.l + 3, geo.t + 3); await p.mouse.down(); await p.mouse.move(geo.l + 60, geo.t + 60, {steps: 4}); await p.mouse.move(geo.r - 40, Math.min(795, geo.b + 110), {steps: 6}); await wait(5000);
    const sel = await p.evaluate(`(()=>{const W=__xb164win(),pn=W.__ph.tabs()[0].panes[0],b=W.body.querySelector('.xc');const n=[...pn.sel].map(k=>+k.split('/').pop().slice(4,9)).sort((a,b)=>a-b);return{n:n.length,first:n[0],last:n.at(-1),top:b.scrollTop,holes:n.filter((x,i)=>i&&x!=n[i-1]+1).length}})()`);
    await p.mouse.up();
    ok('19. the selection box dragged down through the icons while they scroll: every file it passed stays selected, from the first', sel.top > 2000 && sel.first == 0 && sel.n > 400 && sel.holes == 0, sel);
    await p.evaluate(`(async()=>{const W=__xb164win(),pn=W.__ph.tabs()[0].panes[0];pn.view='list';pn.sel=new Set();W.__ph.draw();await new Promise(r=>setTimeout(r,400));W.body.querySelector('.xc').scrollTop=0;await new Promise(r=>setTimeout(r,300))})()`);
    const rw = await p.evaluate(`(()=>{const r=__xb164win().body.querySelector('.xc [data-k]').getBoundingClientRect();return[r.left+40,r.top+8]})()`);
    await p.mouse.move(rw[0], rw[1]); await p.mouse.down(); await p.mouse.move(rw[0] + 30, rw[1] + 60, {steps: 5}); await wait(200); const mid = await p.evaluate('!!FC.drag');
    await p.evaluate("__xb164win().body.querySelector('.xc').scrollTop=60000"); await wait(500); await p.mouse.move(rw[0] + 40, rw[1] + 90, {steps: 3}); await p.keyboard.press('Escape'); await wait(300); await p.mouse.up(); await wait(500);
    const dr = await p.evaluate('FC.drag'); ok('20. a file dragged, the folder scrolled under it, Escape: nothing goes on being dragged (the next file dropped from outside would have moved it)', mid && !dr, [mid, dr]);
    ok('21. no page errors', !errs.length, errs);
  } catch (e) { ok('the test ran', 0, e.stack) }
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
