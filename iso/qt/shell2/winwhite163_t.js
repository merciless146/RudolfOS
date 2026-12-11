// 1.6.3 Part 23 (Starport GE's white window): Settings › Apps › Linux says when Wine has no Wine Gecko (web pages inside Windows
// programs are then white rectangles) and Add Wine Gecko… asks rudolf-debian for it (debian/wine, which fetches only what is
// missing); a rudolf-debian from before 1.6.3 (no gecko= line) changes nothing. node winwhite163_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 400) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8961, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0};
    window.T = {gecko: 0, calls: [], job: null};
    const f0 = window.fetch;
    window.fetch = (u, o) => { u = String(u); const J = x => Promise.resolve(new Response(JSON.stringify(Object.assign({ok: true}, x)), {headers: {'content-type': 'application/json'}}));
      if (u.includes('/api/')) T.calls.push(u.replace(/^.*\/api\//, ''));
      if (u.includes('/api/debian/status')) return J(Object.assign({installed: 1, version: '13.7', running: 1, size: 3e9, free: 1e11, wine: 1}, T.gecko === null ? {} : {gecko: T.gecko}));
      if (u.includes('/api/debian/wine')) { T.job = {running: true, status: -1, log: 'Wine Gecko 2.47.4 (x86): downloading, about 55 MB\n'}; setTimeout(() => { T.job = {running: false, status: 0, log: 'Wine Gecko 2.47.4 (x86): downloading, about 55 MB\nWine Gecko 2.47.4 (x86): installed in /usr/share/wine/gecko\nWine Gecko 2.47.4 (x86_64): already there\ndone Wine is installed\n'}; T.gecko = 1 }, 1500); return J({}) }
      if (u.includes('/api/job')) return J(T.job || {running: false, status: 0, log: ''});
      if (u.includes('/api/')) return J({items: [], apps: []});
      return f0(u, o) } });
  await p.goto('http://127.0.0.1:8961/'); await p.waitForFunction(() => typeof debInstallWine == 'function' && FSLOADED && fs['C:'] && fs['C:'].USERS && typeof settings == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{w.__force=1;w.close()});USER=USER||ACCTS[0];USER.r='admin';if(!HOME){HOME={DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}return 1})()");
  await q("settings('apps');1"); await wait(2500);
  const cell = await q("(document.querySelector('.dwine')||{}).textContent||''");
  ok('1. Wine without Wine Gecko: Settings › Apps › Linux says web pages inside Windows programs show white, with Add Wine Gecko…', /without Wine Gecko/.test(cell) && /white rectangle/.test(cell) && (await q("(document.querySelector('.dwine .dwi')||{}).textContent")) == 'Add Wine Gecko…', cell);
  await q("document.querySelector('.dwine .dwi').click();1"); await wait(700);
  ok('2. Add Wine Gecko… asks rudolfd once (debian/wine: rudolf-debian fetches only what is missing)', (await q("T.calls.filter(c=>/^debian\\/wine(\\?|$)/.test(c)).length")) == 1   /* (debian/wine itself: since 1.6.4 Settings also reads debian/winefolders and debian/winewhich) */, await q("T.calls"));
  await wait(4000);
  const cell2 = await q("(document.querySelector('.dwine')||{}).textContent||''"), msg = await q("(document.querySelector('.dmsg')||{}).textContent||''");
  ok('3. when it is done, the panel says Wine is installed, without the warning', /Wine is installed: \.exe/.test(cell2) && !/without Wine Gecko/.test(cell2), [cell2, msg]);
  ok('3b. ...and its notification says Wine Gecko is added (not "Wine is installed")', await q("NC.some(n=>n.t=='Wine Gecko is added')&&!NC.some(n=>n.t=='Wine is installed')"));
  // a failed download: said, not taken as done
  await q("T.gecko=0;1"); await q("(()=>{const c=document.createElement('div'),m=document.createElement('p');c.id='wwc';m.id='wwm';document.body.append(c,m);debWineCell(c,{wine:1,gecko:0},m,()=>{});return 1})()");
  await q("window.fetch0=window.fetch;const f=window.fetch;window.fetch=(u,o)=>String(u).includes('/api/debian/wine')?(T.calls.push('debian/wine'),T.job={running:false,status:0,log:'Wine Gecko 2.47.4 (x86): could not be downloaded\\ndone Wine is installed, but Wine Gecko (web pages inside Windows programs) could not be downloaded\\n'},Promise.resolve(new Response('{\"ok\":true}',{headers:{'content-type':'application/json'}}))):f(u,o);1");
  await q("document.querySelector('#wwc .dwi').click();1"); await wait(2500);
  const m3 = await q("document.getElementById('wwm').textContent");
  ok('4. a download that failed is said (web pages stay white until it works)', /could not be downloaded/.test(m3) && /stay white/.test(m3), m3);
  // 4a. a file the checksum refused: a failure too, never "Wine Gecko is added"
  await q("window.fetch=window.fetch0;window.fetch0=window.fetch;const f3=window.fetch;window.fetch=(u,o)=>String(u).includes('/api/debian/wine')?(T.calls.push('debian/wine'),T.job={running:false,status:0,log:'Wine Gecko 2.47.4 (x86_64): the download did not match its checksum, not kept\\ndone Wine is installed\\n'},Promise.resolve(new Response('{\"ok\":true}',{headers:{'content-type':'application/json'}}))):f3(u,o);1");
  await q("(()=>{const c=document.createElement('div'),m=document.createElement('p');c.id='wwd';m.id='wwdm';document.body.append(c,m);debWineCell(c,{wine:1,gecko:0},m,()=>{});document.querySelector('#wwd .dwi').click();return 1})()"); await wait(2500);
  const m4a = await q("document.getElementById('wwdm').textContent");
  ok('4a. a file the checksum refused is said as a failure, not as Wine Gecko added', /could not be downloaded/.test(m4a) && /stay white/.test(m4a) && !/Wine Gecko is added/.test(m4a), m4a);
  await q("window.fetch=window.fetch0;window.fetch0=window.fetch;const f2=window.fetch;window.fetch=(u,o)=>String(u).includes('/api/debian/wine')?(T.calls.push('debian/wine'),T.job={running:false,status:0,log:'Wine Gecko: this Wine wants Gecko 9.9.9, which Rudolf OS does not know yet\\ndone Wine is installed, but this Wine needs a Wine Gecko (web pages inside Windows programs) that this Rudolf OS does not know: it comes with an update of Rudolf OS\\n'},Promise.resolve(new Response('{\"ok\":true}',{headers:{'content-type':'application/json'}}))):f2(u,o);1");
  await q("(()=>{const c=document.createElement('div'),m=document.createElement('p');c.id='wwn';m.id='wwnm';document.body.append(c,m);debWineCell(c,{wine:1,gecko:0},m,()=>{});document.querySelector('#wwn .dwi').click();return 1})()"); await wait(2500);
  const m4 = await q("document.getElementById('wwnm').textContent");
  ok('4b. a Gecko this Rudolf OS does not know: says an update of Rudolf OS is needed, not to try again', /until Rudolf OS is updated/.test(m4) && !/Add Wine Gecko works/.test(m4), m4);
  await q("(()=>{const c=document.createElement('div');c.id='wwo';document.body.append(c);debWineCell(c,{wine:1},document.createElement('p'),()=>{});return 1})()");
  ok('5. a rudolf-debian from before 1.6.3 (no gecko line): as before', /^Wine is installed: \.exe/.test(await q("document.getElementById('wwo').textContent")));
  ok('6. no page errors', !errs.length, errs);
  console.log(`${R.filter(x => x).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(x => x) ? 0 : 1);
})();
