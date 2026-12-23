// 1.6.4 (the owner, 2026-12-23, from the privacy policy's check of the code): what the desktop asks of others by itself. On the
// built page with a stand-in rudolfd, then as the browser edition; every request that leaves this computer is counted (and stopped).
//   1. an installed system asks nobody outside whether the internet is there (www.gstatic.com every minute until now)
//   2. its answer is rudolfd's: online, none, signin, off
//   3. Check now asks rudolfd to check, waits for the new answer (not the old one), and says it; the check off: said
//   4. something fails while the last answer was "online": rudolfd is asked again, once a minute at most
//   5. the search relay is off by default, also where the old default ("auto") was kept; a failed search sends no words to it
//   6. the relay chosen ("backup") is used, and stays chosen
//   7. the Help's privacy statement and the first-time setup name what goes out
//   8. the browser edition asks only the site it came from
// node priv164_t.js [CHROME]   (build iso/www/index.html first; port 8672)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const ST = {rd: true, state: 'online', why: '', checked: 100, next: null}, POSTS = [], HEADS = [];
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', async () => {
    if (u == '/' || u == '/index.html') { if (q.method == 'HEAD') { HEADS.push(u); s.writeHead(200); return s.end() }
      s.writeHead(200, {'content-type': 'text/html'}); const h = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
      return s.end(ST.rd ? h.replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>') : h) }
    const J = o => { s.writeHead(200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/api/events/wait') { await new Promise(r => setTimeout(r, 800)); return J({ok: true, events: ''}) }
    if (u == '/api/net/portal') {
      if (q.method == 'POST') { POSTS.push(qs || ''); if (/check=1/.test(qs || '') && ST.next) { const n = ST.next; ST.next = null; setTimeout(() => { ST.state = n[0]; ST.why = n[1] || ''; ST.checked++ }, 2500) } return J({ok: true}) }
      return J({ok: true, check: ST.state != 'off', portal: {state: ST.state, url: '', since: 1, network: 'wlan0 10.0.0.5', why: ST.why, checked: ST.checked}}) }
    if (u == '/api/net') return J({ok: true, wifiTools: false, interfaces: [{name: 'wlan0', wireless: true, ssid: 'Home', ip: '10.0.0.5/24', state: 'up', default: true, rssi: -55}]});
    if (u.startsWith('/api/')) return J({ok: true});
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8672, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const open = async old => { const c = await b.newContext({viewport: {width: 1280, height: 800}}), p = await c.newPage(), out = [];
    await c.route(u => !/^(http:\/\/127\.0\.0\.1:8672|data:|blob:|about:)/.test(u.href), r => { out.push(r.request().url()); return r.abort() });
    if (old) await p.addInitScript(o => { if (!localStorage.getItem('bd95net')) localStorage.setItem('bd95net', o) }, JSON.stringify(old));
    await p.goto('http://127.0.0.1:8672/'); await p.waitForFunction(() => typeof netProbe == 'function' && typeof netSearch == 'function' && typeof np63Poll == 'function' && typeof launch == 'function', null, {timeout: 30000});
    await p.evaluate("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0]||{id:'u1',n:'ann'};USER.r='admin';window.elevate=async()=>true;return 1})()");
    return {p, out, q: s => p.evaluate(s)} };
  { const {p, out, q} = await open(); await q('net31Poll()'); await q('np63Poll()'); await wait(1500);
    await q('netProbe()'); await q("dispatchEvent(new Event('online'))"); await wait(800);
    ok('1. an installed system: nobody outside is asked whether the internet is there', !out.some(u => /gstatic|google|generate_204|detectportal|connectivity/.test(u)), out);
    const say = {}; for (const [s, w] of [['online', ''], ['none', 'timeout'], ['signin', ''], ['off', ''], ['online', '']]) { ST.state = s; ST.why = w; await q('np63Poll()'); await q('netProbe()'); say[s] = await q('String(NETST.inet)') }
    ok("2. its answer is rudolfd's: online reachable; none and sign-in not; off not known", say.online == 'true' && say.none == 'false' && say.signin == 'false' && say.off == 'null', say);
    await q("settings('net')"); await wait(1500);
    const ck = async () => { const n = POSTS.length; await q("document.querySelector('#nchk').click()"); for (let i = 0; i < 24; i++) { await wait(500); const t = await q("document.querySelector('#nsm').textContent"); if (t && !/Checking/.test(t)) return [t, POSTS.slice(n)] } return ['(nothing)', POSTS.slice(n)] };
    if (await q("!!document.querySelector('#nchk')")) {
      ST.next = ['none', 'timeout']; const c1 = await ck(); ok('3a. Check now: rudolfd checks, and its new answer is said, not the old one', c1[1].includes('check=1') && /could not be reached/.test(c1[0]), c1);
      ST.next = ['online']; const c2 = await ck(); ok('3b. ...and again once it is there', /is reachable/.test(c2[0]), c2);
      ST.state = 'off'; await q('np63Poll()'); const c3 = await ck(); ok('3c. the check turned off: said, not guessed', /turned off/.test(c3[0]) && (await q("document.querySelector('#ns3').textContent")) == 'Not checked', [c3, await q("document.querySelector('#ns3').textContent")]);
    } else ok('3. Settings has Check now', false);
    ST.state = 'online'; await q('np63Poll()'); await q('NP63_ASKED=0'); let n = POSTS.length; ST.next = ['none', 'refused'];
    await q("np64Wx('Weather');np64Wx('Weather');1"); await wait(4500);
    ok('4. the weather fails while the last answer was "online": rudolfd is asked once, and the taskbar says so', POSTS.slice(n).filter(x => x == 'check=1').length == 1 && (await q('NETST.inet')) === false && (await q("document.querySelector('#net').dataset.st")) == 'limited', [POSTS.slice(n), await q("document.querySelector('#net').title")]);
    ST.state = 'online'; ST.why = ''; await q('np63Poll()');
    out.length = 0; const r = await q("netSearch('secret words')");
    ok('5a. the relay is off by default: a search that fails sends its words to the search service only', (await q('NETC.search.relay')) == 'off' && !r.ok && out.length > 0 && out.every(u => /wikipedia\.org/.test(u)), [r, out]);
    const src = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
    ok('7a. the Help\'s privacy statement names what goes out by itself', ['GitHub for system updates', 'pool.ntp.org', 'time.google.com', 'Open-Meteo', 'detectportal.firefox.com', 'every half hour'].every(x => src.includes(x)) && !/www\.gstatic\.com\/generate_204/.test(src), '');
    ok('7b. the first-time setup no longer says that nothing goes out, in any of its languages', !/It sends nothing anywhere unless/.test(src) && ['No recopila nada sobre ti', 'Ele não coleta nada', 'Il ne collecte rien', 'Es sammelt nichts', 'не собирает', '不会收集', '一切収集しません', '아무것도 수집하지'].every(x => src.includes(x)), '');
    await p.context().close() }
  { const {p, q} = await open({conns: [], active: null, search: {prov: 'wikipedia', url: '', key: '', relay: 'auto', relayUrl: 'https://api.allorigins.win/raw?url={urlenc}', n: 10}, dl: {exe: 'ask', max: 4096}});
    ok('5b. ...also where the old default ("auto") was kept', (await q("ld('bd95net').search.relay")) == 'auto' && (await q('NETC.search.relay')) == 'off', await q('NETC.search'));
    await p.context().close() }
  { const {p, out, q} = await open({conns: [], active: null, search: {prov: 'wikipedia', url: '', key: '', relay: 'backup', relayUrl: 'https://api.allorigins.win/raw?url={urlenc}', n: 10}, dl: {exe: 'ask', max: 4096}});
    await q('net31Poll()'); await wait(300); out.length = 0; await q("netSearch('words')");
    ok('6. the relay chosen: kept, and used when the direct request fails', (await q('NETC.search.relay')) == 'backup' && /wikipedia\.org/.test(out[0] || '') && out.some(u => /allorigins/.test(u)), [await q('NETC.search.relay'), out]);
    await p.context().close() }
  { ST.rd = false; const {p, out, q} = await open(); HEADS.length = 0; await wait(1200); await q('netProbe()'); await wait(300);
    ok('8. the browser edition asks only the site it came from', HEADS.length > 0 && (await q('NETST.inet')) === true && !out.some(u => /gstatic|google|generate_204/.test(u)), [HEADS, out, await q('NETST')]);
    await p.context().close() }
  await b.close(); srv.close(); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1)
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
