// 1.6.4 (docs/plan-1.6.4.md Part 6, item 2): Inspect in Oracle, the page's side (desktop/inspect64.js): Settings › Developer ›
// "Developer tools for websites" (off by default, not shown to Guest), and with it on Inspect in the page's and a link's right-click
// menu and F12 / Ctrl+Shift+I (the shell's tabev keys "insp") asking the shell for that tab (op inspect); never in a Tor window, for
// Guest, or with an engine whose caps have no "inspect" (a Tor or encrypted window's shell); Lite's real rudolf-webkit offers it (its
// half: iso/qt/host/inspect164_lite_t.py). rudolf-webkit's stand-in carries the shell's messages
// (__rwkIn); the Chromium side, the shell and rudolf-launch, is iso/qt/host/inspect164_t.js.
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const LINK = 'https://example.com/a?b=1', IMG = 'https://example.com/pic.png';
const M = {api: []};
const srv = http.createServer((q, s) => { const u = q.url; q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};window.__out=[];window.webkit={messageHandlers:{rudolfShell:{postMessage:m=>window.__out.push(m)}}};</script>')) }
  if (u.startsWith('/api/')) { M.api.push(u); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true,"events":""}') }
  s.writeHead(404); s.end();
}) }).listen(8621, '127.0.0.1');
const prep = "(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__net=false;window.__clip=[];try{Object.defineProperty(navigator,'clipboard',{value:{writeText:t=>{window.__clip.push(String(t));return Promise.resolve()}},configurable:true})}catch(e){}return 1})()";
const mq = pg => pg.evaluate(() => { const m = document.querySelector('.ctx'); return m ? {title: (m.querySelector('.cmh') || {}).textContent || '', rows: [...m.children].filter(e => !e.classList.contains('cmh')).map(e => e.tagName == 'HR' ? '-' : (e.querySelector('span') || {}).textContent)} : null });
const hit = (pg, l) => pg.evaluate(l => { const e = [...document.querySelectorAll('.ctx .cmi')].find(x => x.querySelector('span').textContent == l); if (!e) return 0; e.click(); return 1 }, l);
// node inspect164pg_t.js [CHROME]   (build iso/www/index.html first)
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.stack).slice(0, 300)));
  await p.goto('http://127.0.0.1:8621/'); await p.waitForFunction(() => typeof browser == 'function' && typeof rtOn == 'function' && typeof inspTab == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s); await q(prep);
  await q("window.__notes=[];const _n=notify;notify=function(t,b,o){__notes.push(t+': '+b);return _n.apply(this,arguments)}");
  const hello = caps => q(`__rwkIn({rudolfShell:'hello',version:'t',caps:${JSON.stringify(caps)}})`);
  const open = async () => { await q("wins.slice().forEach(w=>w.close())"); await q(`browser('http://127.0.0.1:8621/page')`); await p.waitForTimeout(500); return q("[...RT.keys()].pop()") };
  const ctx = async (tid, o) => { await q(`__rwkIn(Object.assign({rudolfShell:'tabev',tid:${JSON.stringify(tid)},ev:'ctx',x:120,y:90},${JSON.stringify(o || {})}))`); await p.waitForTimeout(250); const m = await mq(p); await q("document.querySelectorAll('.ctx').forEach(c=>c.remove())"); return m };
  const key = async tid => { await q('__out.length=0'); await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid)},ev:'keys',k:'insp'})`); await p.waitForTimeout(200); return q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='inspect')") };
  const has = m => !!(m && m.rows.includes('Inspect'));
  // an engine that offers it (the Chromium shell's caps), the switch off by default
  await hello(['tabs', 'dark', 'inspect']); await p.waitForTimeout(200);
  let tid = await open();
  ok('1. off by default: no Inspect in the page\'s menu, nor on a link', (await q("ld('bd164insp',false)")) === false && !has(await ctx(tid)) && !has(await ctx(tid, {lk: 'https://example.com/'})));
  ok('...F12 / Ctrl+Shift+I (tabev keys "insp") ask nothing and say nothing', (await key(tid)).length == 0 && (await q('__notes.length')) == 0);
  // Settings › Developer: the switch, beside the Developer Console's
  await q('settings()'); await p.waitForTimeout(600); await q("SW.show('dev',1)"); await p.waitForTimeout(800);
  const row = await q("(()=>{const c=SW.body.querySelector('.devtools56 .insp64');return c?{on:c.checked,t:c.closest('label').textContent}:null})()");
  ok('2. Settings › Developer has "Developer tools for websites", off, in the Developer Console\'s section', row && !row.on && /Developer tools for websites/.test(row.t), row);
  await q("(()=>{const c=SW.body.querySelector('.insp64');c.click()})()"); await p.waitForTimeout(150);
  ok('...turning it on keeps it for the account', (await q("ld('bd164insp',false)")) === true);
  await q("wins.filter(w=>w.app!='browser').forEach(w=>w.close())");
  // on
  let m = await ctx(tid);
  ok('3. on: the page\'s menu ends with Inspect', m && m.rows[m.rows.length - 1] == 'Inspect', m);
  m = await ctx(tid, {lk: 'https://example.com/', lt: 'x'});
  ok('...and the link\'s menu too', m && m.rows[m.rows.length - 1] == 'Inspect', m);
  await q('__out.length=0'); await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid)},ev:'ctx',x:120,y:90})`); await p.waitForTimeout(250); await hit(p, 'Inspect'); await p.waitForTimeout(200);
  const sent = await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='inspect')");
  ok('4. Inspect asks the shell for that tab (op inspect, its tid)', sent.length == 1 && sent[0].tid == tid && sent[0].id > 0, sent);
  ok('5. F12 / Ctrl+Shift+I ask the same', JSON.stringify((await key(tid)).map(x => x.tid)) == JSON.stringify([tid]));
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid)},ev:'inspect',id:1,ok:false,why:'refused'})`); await p.waitForTimeout(200);
  ok('6. a refusal is said (a notification)', (await q('__notes')).some(x => /^Inspect: Developer tools are not available/.test(x)), await q('__notes'));
  // a Tor window: never
  await q("(()=>{const W=wins.find(w=>w.app=='browser');W.tor=true})()"); await q('__notes.length=0');
  ok('7. a Tor window: no Inspect in its menu', !has(await ctx(tid)));
  const tk = await key(tid);
  ok('...and its keys ask nothing, and say why', tk.length == 0 && (await q('__notes')).some(x => /Tor window/.test(x)), await q('__notes'));
  // a private window (not Guest's): yes
  await q("wins.slice().forEach(w=>w.close())"); await q(`browser('http://127.0.0.1:8621/page',{priv:1})`); await p.waitForTimeout(500); tid = await q("[...RT.keys()].pop()");
  ok('8. a private window: Inspect is there', has(await ctx(tid)));
  // Lite's own hello (rudolf-webkit's caps since its half): the same Inspect, the same op
  await q("__rwkIn({rudolfShell:'hello',version:'webkit-1.5.8',caps:['tabs','dark','inspect']})"); await p.waitForTimeout(200); tid = await open();
  ok('8b. Lite (rudolf-webkit\'s hello, "inspect" in its caps): Inspect in the menu, and F12 asks rudolf-webkit for that tab', has(await ctx(tid)) && JSON.stringify((await key(tid)).map(x => x.tid)) == JSON.stringify([tid]));
  // an engine that does not offer it (the Tor / encrypted windows' shells): no item, the keys quiet
  await hello(['tabs', 'dark']); await p.waitForTimeout(200); tid = await open(); await q('__notes.length=0');
  ok('9. an engine without "inspect" in its caps: no Inspect, and the keys ask nothing, quietly', !has(await ctx(tid)) && (await key(tid)).length == 0 && (await q('__notes.length')) == 0);
  // Guest: never, and no switch
  await hello(['tabs', 'dark', 'inspect']); await p.waitForTimeout(200);
  await q("USER.r='guest'"); tid = await open();
  ok('10. Guest: no Inspect, the keys ask nothing', !has(await ctx(tid)) && (await key(tid)).length == 0);
  await q('settings()'); await p.waitForTimeout(600); await q("SW.show('dev',1)"); await p.waitForTimeout(800);
  ok('...and Settings › Developer has no switch for Guest', (await q("!!SW.body.querySelector('.insp64')")) === false);
  ok('11. no page error', !errs.length, errs);
  await b.close(); srv.close();
  console.log('\n' + R.filter(Boolean).length + '/' + R.length); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error('FAIL', e); process.exit(1) });
