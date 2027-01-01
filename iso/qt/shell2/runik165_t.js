// 1.6.5: Runik, Rudolf OS's own typeface (libs/runik), on the built page: in Settings' fonts and WordPro's, SpreadsheetPro's and PresentPro's
// lists, really drawn (not a stand-in), in both weights, and named in the files the apps save. The font files: iso/qt/host/runikfont165_t.py.
// node runik165_t.js [CHROME]    RUNIK_SHOTS=DIR keeps pictures   (build iso/www/index.html first; needs npm's jszip only as the page has it)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8658, R = [], SH = process.env.RUNIK_SHOTS; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || d === undefined ? '' : ' - ' + JSON.stringify(d).slice(0, 400))) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 760}}), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(`http://127.0.0.1:${PORT}/`);
  await p.waitForFunction(() => typeof lazyApp == 'function' && typeof uiFontStack == 'function', null, {timeout: 30000}); await p.evaluate("Promise.all([lazyApp('sheet'),lazyApp('deck')])");
  await p.evaluate("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{w.__force=1;w.close()});USER=USER||ACCTS[0];USER.r='admin';const h=homePath();let n=fs;for(const x of h){if(!n[x])n[x]={};n=n[x]}return 1})()");
  const q = s => p.evaluate(s), shot = async n => { if (SH) await p.screenshot({path: path.join(SH, n + '.png')}) };
  ok('1. both weights load', await q("Promise.all(['16px Runik','bold 16px Runik'].map(f=>document.fonts.load(f).then(l=>l.length==1&&l[0].status=='loaded'))).then(a=>a.every(Boolean))"));
  const wd = await q("(()=>{const c=document.createElement('canvas').getContext('2d'),m=f=>{c.font=f;return c.measureText('Runik 0123 Wg').width};return[m('40px Runik,monospace'),m('40px monospace'),m('bold 40px Runik,monospace')]})()"); ok('2. ...and are drawn, each its own', new Set(wd).size == 3, wd);
  // WordPro
  await q("launch('wordpro');1"); await wait(700); await q('window.KW=wins.at(-1);1'); await p.click('.wp-ed'); await p.keyboard.type('Runik in WordPro: The quick brown fox'); await p.keyboard.press('Control+a'); await p.selectOption('.wp-ff', 'Runik'); await wait(300);
  const h = await q("KW.el.querySelector('.wp-ed').innerHTML"); ok('3. WordPro has it in its list and sets the words in it', /font-family:\s*("|&quot;|')?Runik/i.test(h) || /face="Runik"/.test(h), h); await shot('wordpro');
  await q('KW.__force=1;KW.close();1');
  // SpreadsheetPro
  await q('window.KW=sheetApp();1'); await wait(700); await q("[['A1','Month'],['B1','Sales'],['A2','January'],['B2','1204.50'],['A3','February'],['B3','9867.25'],['A4','Total'],['B4','=SUM(B2:B3)']].forEach(([a,t])=>KW.sp.type(a,t));KW.sp.select('A1:B4');1"); await p.selectOption('.sp-ff', 'Runik'); await wait(300);
  const st = await q("JSON.stringify([...KW.sp.sheet.cells].slice(0,2))+JSON.stringify(KW.sp.book.styles||'')"); ok('4. SpreadsheetPro sets the cells in it', /Runik/.test(st), st); await shot('spreadsheetpro'); await q('KW.__force=1;KW.close();1');
  // PresentPro
  await q('window.KW=deckApp();1'); await wait(700); await q("KW.pp.change('t',()=>{const o=KW.pp.deck.slides[0].objs;o[0].html='<p>Runik 2027</p>';o[1]&&(o[1].html='<p>Straight strokes, cut with a chisel</p>')});1"); await q("[...KW.el.querySelectorAll('[tabindex]')].find(x=>x.contains(KW.pp.stage())).focus();1"); await p.keyboard.press('Control+a'); await p.selectOption('.pp-ff', 'Runik'); await wait(400);
  ok('5. PresentPro sets the text in it', await q("KW.pp.deck.slides[0].objs.filter(o=>o.html).every(o=>o.font=='Runik')")); await shot('presentpro'); await q('KW.__force=1;KW.close();1');
  // the desktop
  await q("personalize('text');1"); await wait(1200); await p.selectOption('#ff', 'Runik'); await wait(200); await p.click('text=Apply'); await wait(400); await p.click('text=Confirm').catch(() => 0); await wait(600);
  const ff = await q("[S.ff,uiFontStack(S.ff),getComputedStyle(document.getElementById('desk')).fontFamily]"); ok("6. Settings offers it and the desktop is written in it", ff[0] == 'Runik' && /^'?Runik/.test(ff[1]) && /Runik/.test(ff[2]), ff); await shot('settings');
  ok('7. no page error', !errs.length, errs); console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
