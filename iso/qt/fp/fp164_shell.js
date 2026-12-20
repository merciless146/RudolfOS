// 1.6.4 Part 17 (docs/plan-1.6.4.md): what the fingerprint test page (fptest164.html) gives in Oracle's real tabs, the shell's
// <controlledframe>s: since items 3 and 4, the real shell (iso/shell, with fp.js), built here as an Isolated Web App with a throwaway test
// key (mkiwa.py), its desktop address moved from 127.0.0.1:8080 to the stand-in desktop page fp164_srv.py serves (--desk DPORT: this
// file writes it to OUT/desk.html), which opens the tabs as Oracle does (tab open, then place) from the window's own #...&fp=JSON.
// Chromium is started by rudolf-launch --oracle (as Native's Oracle and every Tor window are), one shell window at a time:
//   normal and private: Oracle's flags (fp164_chromium.js's ORACLE, the session's oracle_chrome), the account's profile kept between
//     two sessions (two starts): an account's tabs ("persist:web-a1") and a private window's (in memory, a new one each session),
//     each on two sites (127.0.0.1 and 127.0.0.2), and in session 1 the account's first site twice (the same answer within a session),
//     and once with a page's own Content-Security-Policy (?csp=1: fp164_srv.py's strict policy and a cookie it sets);
//   tor: tor_chrome's flags (through fp164_srv.py's stand-in for Tor's proxy) with the environment rudolfd and rudolf-native give a
//     Tor window's Chromium (TZ=UTC, LANGUAGE=en_US), two fresh profiles, one Tor window each (#app=browser&tor=1), both sites.
//   setting (item 5): the account's setting sent as the desktop sends it (op fp): Strict, and site b set to Off, in two sessions; the
//     Tor windows get a setting too (Off in one, Strict in the other), which must change nothing there.
// The answers are posted to the server as shell-MODE-sN-SITE.json (MODE normal, private, csp, set, setp or tor), for fp164_report.py.
//   node fp164_shell.js PORT SOCKSPORT DESKPORT OUT [CHROME] [RUDOLF-LAUNCH] [MODES]   (DISPLAY set; Xvfb; FP_CHROME_FLAGS as fp164_chromium.js)
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const F = require('./fp164_chromium.js');
const [PORT, SOCKS, DPORT, OUT] = [+process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]];
const CHROME = process.argv[6] && process.argv[6] != '-' ? process.argv[6] : require('playwright').chromium.executablePath();
const MODES = (process.argv[8] || 'normal,setting,tor').split(',');
const REPO = path.resolve(__dirname, '../../..'), wait = ms => new Promise(r => setTimeout(r, ms));
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'fp164shell-'));
let LAUNCH = process.argv[7] && process.argv[7] != '-' ? process.argv[7] : '';
if (!LAUNCH) { LAUNCH = path.join(T, 'rudolf-launch'); cp.execFileSync('gcc', ['-O2', '-w', '-o', LAUNCH, path.join(REPO, 'iso/sys/rudolf-launch.c')]) }
// the real shell, its desktop at the test's address
const app = path.join(T, 'shell'); cp.execFileSync('cp', ['-a', path.join(REPO, 'iso/shell'), app]);
const sj = path.join(app, 'shell.js'); fs.writeFileSync(sj, fs.readFileSync(sj, 'utf8').replace(/http:\/\/127\.0\.0\.1:8080/g, 'http://127.0.0.1:' + DPORT));
// the stand-in desktop: answers the shell's hello, opens the tabs its window's # names ([[tid, part, url], ...]) and places them
fs.writeFileSync(path.join(OUT, 'desk.html'), `<!doctype html><meta charset="utf-8"><title>desk</title><body style="background:#345">desk<script>
let started=0;const q=new URLSearchParams(location.hash.slice(1));const U=([k,run,x])=>'http://127.0.0.'+(k=='b'?2:1)+':${PORT}/?post='+run+(x||'');
const tabs=JSON.parse(q.get('fp')||'[]').map(([tid,part,a,go])=>[tid,part,U(a),a[1],go&&U(go)]);
const cfg=q.get('cfg');
addEventListener('message',e=>{const m=e.data;if(m&&m.rudolfShell=='log')fetch('/fp/log',{method:'POST',body:String(m.m)});if(!m||m.rudolfShell!='hello'||!e.source)return;const S=e.source;S.postMessage({rudolfShell:'ready'},'*');if(started)return;started=1;
 if(cfg)S.postMessage({rudolfShell:'tab',op:'fp',cfg:JSON.parse(cfg)},'*');
 tabs.forEach(async([tid,part,url,run,go],i)=>{S.postMessage({rudolfShell:'tab',op:'open',tid,url,part},'*');S.postMessage({rudolfShell:'tab',op:'place',tid,r:[10,10,1050,730],vis:null,z:i},'*');
  if(!go)return;const t0=Date.now();while(Date.now()-t0<60000&&(await fetch('/fp/have?run='+run).then(r=>r.text()).catch(()=>''))!='yes')await new Promise(r=>setTimeout(r,300));
  S.postMessage({rudolfShell:'tab',op:'go',tid,url:go},'*')})});
</script>`);
const key = path.join(T, 'test.key');
const id = cp.execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'key', key]).toString().trim().split(/\s/)[0];
const swbn = path.join(T, 'shell.swbn'); cp.execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'build', app, swbn, key]);
const env0 = Object.assign({}, process.env, require('../host/fixtures/chromehome.js')(T));   /* (1.6.4: Chromium's own home, never the real one's Desktop) */
 for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'no_proxy', 'NO_PROXY']) delete env0[k];
const has = r => fs.existsSync(path.join(OUT, r + '.json'));
const site = (k, run, q) => [`http://127.0.0.${k == 'b' ? 2 : 1}:${PORT}/?post=${run}${q || ''}`, k, run, q || ''];   // (the address, and what makes it)
const line_len = s => ('app=browser&tor=1&fp=' + s).length;
async function session(name, flags, prof, tabs, hash, env) {   // tabs: [tid, part, url, run, [url2, run2]?]: url2 opened in the same tab once run has answered
  const ctl = path.join(T, 'ctl-' + name); try { fs.unlinkSync(ctl) } catch (e) {} cp.execFileSync('mkfifo', [ctl]);
  const args = [CHROME, '--user-data-dir=' + prof, ...flags.map(a => a.startsWith('--enable-features=') ? a + ',IsolatedWebAppDevMode' : a),
    ...F.GL, '--install-isolated-web-app-from-file=' + swbn, ...F.EXTRA].concat(process.getuid && process.getuid() == 0 || !/\/snap\//.test(CHROME) ? ['--no-sandbox'] : []);
  const p = cp.spawn(LAUNCH, ['--oracle', ctl, id, ...args], {env: Object.assign({}, env0, env || {}), stdio: ['ignore', 'ignore', 'pipe']}); let err = ''; p.stderr.on('data', d => err += d);
  // (the # holds each tab's site, run and more of its address: rudolf-launch takes up to 1,099 characters)
  const fp = encodeURIComponent(JSON.stringify(tabs.map(([tid, part, url, run, go]) => [tid, part, url.slice(1), go ? go[0].slice(1) : 0])));
  tabs = tabs.concat(tabs.filter(t => t[4]).map(t => [t[0], t[1], t[4][0], t[4][1]]));
  if (line_len(fp) + String(hash || '').length > 1050) throw new Error('the tabs do not fit in the window\'s #');
  for (const [, , , run] of tabs) try { fs.unlinkSync(path.join(OUT, run + '.json')) } catch (e) {}
  // the window: as rudolf-native and rudolfd ask for it (the FIFO opens once Chromium listens)
  const line = `open 1280 800 0 0 app=browser${hash || ''}&fp=${fp}\n`; let sent = false;
  for (let i = 0; i < 100 && !sent; i++) { try { const fd = fs.openSync(ctl, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK); fs.writeSync(fd, line); fs.closeSync(fd); sent = true } catch (e) { await wait(200) } }
  const t0 = Date.now(); while (Date.now() - t0 < 90000 && !tabs.every(t => has(t[3]))) await wait(300);
  for (const t of tabs) console.log((has(t[3]) ? 'got ' : 'MISSING ') + t[3]);
  if (!sent || !tabs.every(t => has(t[3]))) console.log((sent ? '' : 'the window was not asked for\n') + err.split('\n').filter(l => !/dbus|Fontconfig/i.test(l)).slice(-12).join('\n'));
  p.kill('SIGTERM'); await new Promise(r => { p.on('exit', r); setTimeout(r, 15000) }); await wait(800);
}
(async () => {
  if (MODES.includes('normal')) for (const s of [1, 2]) {
    const tabs = [['n1', 'a1', site('a', `shell-normal-s${s}-a`), `shell-normal-s${s}-a`, s == 1 && [site('b', 'shell-normal-s1-bgo'), 'shell-normal-s1-bgo']], ['n2', 'a1', site('b', `shell-normal-s${s}-b`), `shell-normal-s${s}-b`],
      ['p1', 'priv-fp' + s, site('a', `shell-private-s${s}-a`), `shell-private-s${s}-a`], ['p2', 'priv-fp' + s, site('b', `shell-private-s${s}-b`), `shell-private-s${s}-b`]];
    if (s == 1) tabs.push(['n3', 'a1', site('a', 'shell-normal-s1-a2'), 'shell-normal-s1-a2'], ['c1', 'a1', site('a', 'shell-csp-s1-a', '&csp=1'), 'shell-csp-s1-a']);
    await session('s' + s, F.ORACLE, path.join(OUT, 'profile-shell'), tabs);
  }
  // (item 5) the account's setting, as desktop/orafp64.js sends it (op fp, before the first tab): Strict for every site, and site b
  // (127.0.0.2) and a site only this test knows set to Off; the pages look for that name (?find, reversed). Two sessions: Off's real
  // values are the same in both (Standard's are not), Strict's blanks too.
  if (MODES.includes('setting')) for (const s of [1, 2]) {
    const cfg = '&cfg=' + encodeURIComponent(JSON.stringify({m: 'strict', off: ['127.0.0.2', 'secret-off.example']})), fd = '&find=' + 'secret-off.example'.split('').reverse().join('');
    await session('set' + s, F.ORACLE, path.join(OUT, 'profile-shell'), [['n1', 'a1', site('a', `shell-set-s${s}-a`, fd), `shell-set-s${s}-a`], ['n2', 'a1', site('b', `shell-set-s${s}-b`, fd), `shell-set-s${s}-b`],
      ['p1', 'priv-set' + s, site('b', `shell-setp-s${s}-b`, fd), `shell-setp-s${s}-b`]], cfg);
  }
  if (MODES.includes('tor')) for (const s of [1, 2]) {
    const prof = fs.mkdtempSync(path.join(T, 'tor-')); fs.mkdirSync(path.join(prof, 'Default'));
    fs.writeFileSync(path.join(prof, 'Default/Preferences'), '{"webrtc":{"ip_handling_policy":"disable_non_proxied_udp","multiple_routes_enabled":false,"nonproxied_udp_enabled":false},"intl":{"accept_languages":"en-US,en"}}\n');
    const tor = F.TOR.map(a => a.replace(/socks5:\/\/127\.0\.0\.1:\d+/, 'socks5://127.0.0.1:' + SOCKS));
    await session('t' + s, tor, prof, [['t1', 'priv-tor' + s, site('a', `shell-tor-s${s}-a`), `shell-tor-s${s}-a`], ['t2', 'priv-tor' + s, site('b', `shell-tor-s${s}-b`), `shell-tor-s${s}-b`],
      ['t3', 'priv-tor' + s, site('a', `shell-tor-s${s}-hop`, '&hop=2'), `shell-tor-s${s}-hop`]],
      '&tor=1' + (MODES.includes('setting') ? '&cfg=' + encodeURIComponent(JSON.stringify({m: s == 1 ? 'off' : 'strict', off: ['127.0.0.1', '127.0.0.2']})) : ''), {TZ: 'UTC', LANGUAGE: 'en_US'});
  }
  fs.rmSync(T, {recursive: true, force: true});
})().catch(e => { console.error('FAIL', e); try { fs.rmSync(T, {recursive: true, force: true}) } catch (x) {} process.exit(1) });
