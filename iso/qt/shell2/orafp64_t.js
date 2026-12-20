// 1.6.4 (docs/plan-1.6.4.md Part 17, item 5, the script's half): the fingerprinting protection's setting.
// A. fp.js chooses a frame's mode from the setting given with the key (d, off), for the top frame's site: Strict, a site set to Off
//    (and its sub-domains, by the registrable domain), another site left Standard, every site Off; Tor windows never changed by it;
//    the page's copy holds {m, k} only. desktop/orafp64.js's oraFpSiteOf names sites as fp.js does (the same hosts set to Off are Off).
//    shell.js: op fp checks the setting (unknown modes Standard, names [a-z0-9.-] only), puts it only into the content script with the
//    key, a Tor window's script never gets it, and an Off page is given nothing (no script element, no key).
// B. the desktop (the built page, with rudolf-webkit's protocol standing in for the shell): the setting goes to the shell before the
//    first tab (op fp: Standard, no sites) and again after a new hello; oraFpSiteOff keeps a site (its registrable domain) in the
//    account's settings (S.ofp) and sends it; oraFpMode says what a page gets; oraFpSave keeps Strict and Off and drops what is not a
//    mode or a site's name.
//   node orafp64_t.js [CHROME]   (port 8676)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
// ---- A. fp.js and shell.js, alone
const FPJS = fs.readFileSync(path.join(ROOT, 'iso/shell/fp.js'), 'utf8');
const sb = {self: {}, URL}; vm.runInNewContext(FPJS, sb); const RF = sb.self.RUDOLF_FP;
const win = (origin, anc) => ({location: {ancestorOrigins: anc || []}, origin});
// (RUDOLF_FP(G, c) with a G that is only a window's location stands in for the content script's call: it returns {m, k} and stops
//  where a real window would be changed; G without Function makes it stop there)
const pick = (c, origin, anc) => { const W = win(origin, anc); return RF(W, Object.assign({}, c)) };
{
  const K = 'key1|persist:web-a1';
  const r1 = pick({m: 'std', K, d: 'strict'}, 'https://www.example.com');
     ok('A1. the setting Strict: the page gets m strict and its site\'s key, nothing else (only the AV1 flags v and a besides)', r1.m == 'strict' && /^[0-9a-f]{32}$/.test(r1.k) && r1.v === 0 && r1.a === 0 && Object.keys(r1).sort().join() == 'a,k,m,rtc,v', r1);
  const r2 = pick({m: 'std', K, off: ['example.com']}, 'https://maps.example.com'), r3 = pick({m: 'std', K, off: ['example.com']}, 'https://www.other.org');
     ok('A2. a site set to Off: off there (a sub-domain too), with no key; another site Standard', r2.m == 'off' && !('k' in r2) && Object.keys(r2).sort().join() == 'a,m,v' && r3.m == 'std' && /^[0-9a-f]{32}$/.test(r3.k), [r2, r3]);
  const r4 = pick({m: 'std', K, off: ['example.com']}, 'https://tracker.net', ['https://news.example.com']);
  ok('A3. a frame of another site inside a page of a site set to Off: Off (the top frame\'s site decides)', r4.m == 'off', r4);
  ok('A4. the setting Off: every site off', pick({m: 'std', K, d: 'off'}, 'https://a.example').m == 'off' && pick({m: 'std', K, d: 'std', off: []}, 'https://a.example').m == 'std');
  ok('A5. an unknown mode in the setting: Standard', pick({m: 'std', K, d: 'paranoid'}, 'https://a.example').m == 'std');
  const t = pick({m: 'tor', d: 'off', off: ['a.example']}, 'https://a.example');
  ok('A6. a Tor window: its uniform answers whatever the setting says', t.m == 'tor', t);
  const t2 = pick({m: 'tor', K, d: 'off', off: ['a.example']}, 'https://a.example');
  ok('A7. ...and with a key given by mistake, still tor', t2.m == 'tor', t2);
  // oraFpSiteOf (the desktop) names a site as fp.js does: setting it Off makes that host Off, and its parent's other sites not
  const dsb = {S: {}, persistS() {}, URL, addEventListener() {}, setInterval() {}}; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'desktop/orafp64.js'), 'utf8') + ';this.oraFpSiteOf=oraFpSiteOf', dsb);
  const H = ['www.example.com', 'a.b.example.co.uk', 'example.co.uk', 'shop.example.com.au', 'x.y.z.example.org', 'localhost', '127.0.0.2', 'mail.google.com', 'co.uk', 'a.ne.jp', 'b.a.ne.jp', 'news.bbc.co.uk'];
  const bad = H.filter(h => { const s = dsb.oraFpSiteOf('https://' + h + '/p'); return pick({m: 'std', K, off: [s]}, 'https://' + h).m != 'off' || pick({m: 'std', K, off: [s]}, 'https://zz-' + s.replace(/^[^.]*\./, '') + '.invalid-other').m == 'off' });
  ok('A8. oraFpSiteOf (desktop/orafp64.js) names the site as fp.js does (' + H.length + ' hosts)', !bad.length, bad);
  ok('A9. oraFpSiteOf: an address that is not a website has no site', dsb.oraFpSiteOf('about:oracle') == '' && dsb.oraFpSiteOf('file:///home/x') == '' && dsb.oraFpSiteOf('javascript:alert(1)') == '' && dsb.oraFpSiteOf('https://EXAMPLE.com/') == 'example.com');
  // shell.js's op fp and the content script it makes
  const src = fs.readFileSync(path.join(ROOT, 'iso/shell/shell.js'), 'utf8');
  const take = re => { const m = re.exec(src); if (!m) throw new Error('shell.js: ' + re); return m[0] };
  const code = take(/^FP\.cfg = [^\n]*\n/m) + take(/^const fpCfg = [\s\S]*?\} \};\n/m) + take(/^const fpScript = t => \{\n[\s\S]*?\n\};\n/m);
  const mk = tor => { const s = {RUDOLF_FP: RF, FP: {key: '0123456789abcdef0123456789abcdef', gpuAv1: 0}, FP_TOR: tor, FP_MAIN: 'MAIN', FP_TT: 'rudolffp', partName: p => 'persist:web-' + p};
    vm.runInNewContext(code + ';this.fpCfg=fpCfg;this.fpScript=fpScript', s); return s };
  const s1 = mk(false); s1.fpCfg({m: 'strict', off: ['Example.COM', 'bad name', '"><script>', 'x.org', 'x.org']});
  ok('A10. shell.js op fp: the setting checked (the mode, the names: lower case, [a-z0-9.-] only, once each)', s1.FP.cfg.d == 'strict' && JSON.stringify(s1.FP.cfg.off) == '["example.com","x.org"]', s1.FP.cfg);
  s1.fpCfg({m: 'evil'}); ok('A11. ...an unknown mode is Standard, a missing list none', s1.FP.cfg.d == 'std' && s1.FP.cfg.off.length == 0, s1.FP.cfg);
  s1.fpCfg({m: 'std', off: ['example.com']}); const cs = s1.fpScript({part: 'a1'});
  ok('A12. the content script holds the setting with the key (its isolated world only)', cs.includes('"off":["example.com"]') && cs.includes('"d":"std"') && cs.includes('0123456789abcdef0123456789abcdef'), cs.slice(0, 200));
  const s2 = mk(true); s2.fpCfg({m: 'off', off: ['example.com']}); const ct = s2.fpScript({part: 'priv-tor1'});
     ok("A13. a Tor window's content script never gets the site list or the window key (only its AV1 flags v and a)", ct.includes('{"m":"tor","v":0,"a":0}') && !ct.includes('example.com') && !ct.includes('"d":'), ct.slice(0, 220));
  // the content script run in a stand-in isolated world: an Off page is given nothing; another page gets {m, k} only
  const runCS = (origin) => { const els = []; const doc = {readyState: 'loading', scripts: [], documentElement: {appendChild(e) { els.push(e) }}, createElementNS() { const a = {}; return {setAttribute(k, v) { a[k] = v }, attrs: a, remove() {}, set textContent(v) { this.text = v }} }};
    const w = {document: doc, location: {ancestorOrigins: []}, origin, URL}; w.window = w; w.self = w; vm.runInNewContext(cs, w); return {els, flag: w.__rudolfFP} };
  const off = runCS('https://www.example.com'), on = runCS('https://other.org');
  ok('A14. a page of a site set to Off: the page\'s script without settings (data-c null: no protection, no key; 1.6.4: it carries rudolfPlk, the pointer capture, for every page); the shell does not take it for late (__rudolfFP 1)', off.els.length == 1 && off.els[0].attrs['data-c'] === 'null' && off.flag === 1, off);
  const dc = on.els[0] && JSON.parse(on.els[0].attrs['data-c']);
     ok('A15. another page: the one script, its data-c only {m, k, v, a} (no setting, no window key)', on.els.length == 1 && dc && Object.keys(dc).filter(k => dc[k] !== undefined).sort().join() == 'a,k,m,v' && dc.m == 'std' && dc.v === 0 && dc.a === 0 && !JSON.stringify(dc).includes('0123456789abcdef0123456789abcdef'), dc);
}
// ---- B. the desktop
const api = a => a == 'events' ? {ok: true, events: ''} : a == 'info' ? {ok: true, backlight: false, live: 0, boot: 'uefi', kernel: 'test'} : {ok: true};
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', async () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};window.__out=[];window.webkit={messageHandlers:{rudolfShell:{postMessage:m=>__out.push(m)}}}</script>')) }
    if (u == '/api/events/wait') await new Promise(r => setTimeout(r, 800));
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5) == 'events/wait' ? 'events' : u.slice(5)))) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8676, '127.0.0.1');
const prep = "(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__net=false;window.__sys=false;delete S.ofp})()";
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const ctx = await b.newContext({viewport: {width: 1280, height: 800}});
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack.slice(0, 300)));
  await p.goto('http://127.0.0.1:8676/'); await p.waitForFunction(() => typeof browser == 'function' && typeof rtOn == 'function' && typeof oraFpSave == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s); await q(prep);
  await q("__rwkIn({rudolfShell:'hello',version:'webkit-1.6.4',caps:['tabs']})"); await p.waitForTimeout(200);
  await q("browser('https://example.com/news')"); await p.waitForTimeout(600);
  const ops = await q("__out.filter(m=>m.rudolfShell=='tab').map(m=>m.op)"), fp0 = await q("__out.filter(m=>m.op=='fp').pop()");
  ok('B1. the setting goes to the shell before the first tab (op fp): Standard, no sites', ops.indexOf('fp') >= 0 && ops.indexOf('fp') < ops.indexOf('open') && fp0 && fp0.cfg.m == 'std' && Array.isArray(fp0.cfg.off) && !fp0.cfg.off.length, [ops, fp0]);
  let n0 = await q('__out.length');
  const r = await q("oraFpSiteOff('https://maps.example.co.uk/place?q=1', true)");
  let after = await q(`__out.slice(${n0})`);
  ok('B2. oraFpSiteOff: the site (its registrable domain) kept in the account\'s settings (S.ofp) and sent (op fp)', r === true && JSON.stringify(await q('S.ofp')) == '{"m":"std","off":["example.co.uk"]}' && after.some(m => m.op == 'fp' && m.cfg.off.includes('example.co.uk')), [await q('S.ofp'), after.map(m => m.op)]);
  ok('B3. oraFpMode: off there (another page of the site too), std elsewhere, tor in a Tor window', await q("[oraFpMode('https://www.example.co.uk/'),oraFpMode('example.co.uk'),oraFpMode('https://other.co.uk/'),oraFpMode('https://www.example.co.uk/',{tor:true})].join()") == 'off,off,std,tor');
  ok('B4. kept with the account\'s settings (persistS: the saved settings hold it)', await q("JSON.parse(localStorage.getItem('bd95set')||'{}').ofp && JSON.parse(localStorage.getItem('bd95set')).ofp.off.includes('example.co.uk')"));
  n0 = await q('__out.length'); await q("oraFpSave({m:'strict',off:oraFpSet().off.concat(['Bad Site','<x>','news.example.org'])})"); after = await q(`__out.slice(${n0})`);
  ok('B5. oraFpSave: Strict kept and sent; what is not a site\'s name dropped, a host kept as its site', JSON.stringify(await q('S.ofp')) == '{"m":"strict","off":["example.co.uk","example.org"]}' && after.some(m => m.op == 'fp' && m.cfg.m == 'strict'), [await q('S.ofp'), after]);
  await q("oraFpSave({m:'nonsense'})"); ok('B6. a mode that is not one: Standard', await q('S.ofp.m') == 'std');
  await q("oraFpSave({m:'off',off:['example.org']})"); await q("oraFpSiteOff('https://example.org/',false)");
  ok('B7. oraFpSiteOff(…, false): the site back to the setting for every site; Off for every site kept', JSON.stringify(await q('S.ofp')) == '{"m":"off","off":[]}' && await q("oraFpMode('https://example.org/')") == 'off');
  ok('B8. oraFpSiteOff: an address that is not a website changes nothing', await q("oraFpSiteOff('about:oracle',true)") === false && JSON.stringify(await q('S.ofp')) == '{"m":"off","off":[]}');
  n0 = await q('__out.length'); await q("__rwkIn({rudolfShell:'hello',version:'webkit-1.6.4',caps:['tabs']})"); await q("browser('https://example.net/')"); await p.waitForTimeout(600);
  after = await q(`__out.slice(${n0})`);
  ok('B9. a shell that says hello again (started again) gets the setting again', after.some(m => m.op == 'fp' && m.cfg.m == 'off'), after.map(m => m.op));
  ok('B10. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error('FAIL', e); try { srv.close() } catch (x) {} process.exit(1) });
