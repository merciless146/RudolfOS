// 1.6.3 (the owner's hardware session, N37: on the Vivobook, Media Player listed a YouTube address and played nothing; Native's log said
// "an app window does not leave the desktop for https://www.youtube-nocookie.com/embed/…" eight times): in Chromium's mode Media Player's
// player is a frame of another site inside the desktop's page, and it loads. Native's app windows are each a page of their own; a frame
// of another site in Media Player's window loads as in Chromium, while the window's own page still never leaves the desktop (blocked
// before its request is sent), and other apps' windows still refuse frames of other sites. "Another site" here is 127.0.0.2:8637 (the
// desktop's own address is 127.0.0.1), a server of this test that writes down what it is asked.
//   SAME_SCRIPT=mediaembed163_t.js sh same_t.sh OUT '' [RUDOLF-NATIVE]     (same_t.sh starts same_rd.py and Xvfb)
const fs = require('fs'), path = require('path'), cp = require('child_process'), http = require('http');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, SITE = 'http://127.0.0.2:8637';
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js'), ACCT = ST.ACCT;
const wait = ms => new Promise(r => setTimeout(r, ms));
const xdo = a => cp.execSync('xdotool ' + a, {env: Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'})});
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(d).slice(0, 400) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const SF = path.join(D, 'state'), NLOG = path.join(OUT, 'native.log');
const stx = () => { try { return fs.readFileSync(SF, 'utf8') } catch (e) { return '' } };
const nst = k => { const l = stx().split('\n').find(x => x.startsWith(k + ' ')); return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = stx().split('\n').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [Math.round(a[0] + a[2] / 2), Math.round(a[1] + a[3] / 2)] };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(100) } return false }
let TEV = path.join(D, 'teval'); try { fs.unlinkSync(TEV) } catch (e) {} cp.execSync('mkfifo ' + TEV);
async function neval(k, js) {
  const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR | fs.constants.O_NONBLOCK); fs.writeSync(fd, k + ' ' + js + '\n'); fs.closeSync(fd);
  await until(() => got().length > n0, 8000); const r = got()[n0]; return r == null ? null : r.slice(k.length + 1);
}
async function nawait(k, js, ms) { await neval(k, `(window.__nr=undefined,Promise.resolve((async()=>{${js}})()).then(v=>window.__nr=String(v),e=>window.__nr='ERR '+e),'started')`);
  let v = null; await until(async () => { v = await neval(k, "String(window.__nr)"); return v != null && v != 'undefined' }, ms); return v }
// the other site: an embed that says it loaded to its parent, and pages a window's own page might be sent to
const ASKED = [];
const site = http.createServer((q, s) => { ASKED.push(q.url.split('?')[0]);
  const embed = "<!doctype html><title>Embed</title><p>player</p><a id=a target=_top href='" + SITE + "/fromembed.html'>away</a>" +
    "<script>parent.postMessage({embed:location.href},'*');setTimeout(()=>{try{document.getElementById('a').click()}catch(e){}},300)</script>";
  s.writeHead(200, {'content-type': 'text/html'}); s.end(q.url.startsWith('/embed') ? embed : '<!doctype html><title>Away</title><p>left the desktop</p>') });
const frameIn = (k, u) => nawait(k, "return await new Promise(r=>{const f=document.createElement('iframe');f.src=" + JSON.stringify(u) + ";" +
  "addEventListener('message',e=>{if(e.data&&e.data.embed)r('loaded '+e.origin)});document.body.appendChild(f);setTimeout(()=>r('none'),6000)})", 15000);
(async () => {
  await new Promise(r => site.listen(8637, '127.0.0.2', r));
  ST.state(D, {}, {['bd95pins:' + ACCT]: ['explorer', 'media', 'notepad']});
  const env = Object.assign({}, process.env, {DISPLAY: DSP, HOME: D, RUDOLF_NATIVE_STATE: SF, RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC', RUDOLF_WX_BASE: BASE, RUDOLF_WX_GEO: BASE});
  for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY']) delete env[k];
  const lg = fs.openSync(NLOG, 'w'), NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  const log = () => { try { return fs.readFileSync(NLOG, 'utf8') } catch (e) { return '' } };
  const left = u => log().includes('an app window does not leave the desktop for ' + SITE + u);
  try {
    await until(() => nst('signin') == '1', 40000); await wait(2000);
    xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
    ok('signed in', await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000));
    await until(() => /^svc ready/m.test(stx()), 40000); await wait(2000);
    let h = nhit('pin media'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1');
    ok('Media Player\'s window opens', await until(() => /^client .* app=media /m.test(stx()), 20000), h);
    await wait(1500);
    const home = await neval('media', 'location.href');
    // (Media Player's player: a frame of another site, as its YouTube embed)
    const em = await frameIn('media', SITE + '/embed.html?rel=0&autoplay=1');
    ok('a frame of another site loads in Media Player\'s window (its player, as in Chromium)', em == 'loaded ' + SITE && ASKED.includes('/embed.html'), em + ' asked ' + ASKED.join(','));
    ok('Native\'s log does not say it refused the frame', !left('/embed.html'), log().split('\n').filter(l => /does not leave/.test(l)).join(' | '));
    await wait(1500);   /* (the embed's own link to the top frame: refused) */
    ok('the frame cannot send Media Player\'s window away (its target=_top link)', !ASKED.includes('/fromembed.html') && (await neval('media', 'location.href')) == home, ASKED.join(','));
    // (the window's own page sent to the other site: blocked before its request is sent; the page stays)
    await neval('media', "setTimeout(()=>{location.href='" + SITE + "/top.html'},10),'ok'");
    await until(() => left('/top.html'), 8000); await wait(1000);
    ok('Media Player\'s window does not leave the desktop: its page stays', (await neval('media', 'location.href')) == home, await neval('media', 'location.href'));
    ok('nothing asked of the other site for it', !ASKED.includes('/top.html'), ASKED.join(','));
    ok('Native\'s log says so', left('/top.html'), log().slice(-600));
    ok('Media Player\'s page still runs (no error page in its place)', (await neval('media', "typeof media")) == 'function');
    // (another app's window: frames of other sites refused as before)
    h = nhit('pin notepad'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1');
    ok('Notepad\'s window opens', await until(() => /^client .* app=notepad /m.test(stx()), 20000), h);
    await wait(1500);
    const on = await frameIn('notepad', SITE + '/other.html');
    ok('another app\'s window still refuses a frame of another site', on == 'none' && !ASKED.includes('/other.html') && left('/other.html'), on + ' asked ' + ASKED.join(','));
    await neval('notepad', "setTimeout(()=>{location.href='" + SITE + "/top2.html'},10),'ok'"); await wait(2500);
    ok('and its own page does not leave the desktop', !ASKED.includes('/top2.html') && left('/top2.html') && /^http:\/\/127\.0\.0\.1:/.test(await neval('notepad', 'location.href')), ASKED.join(','));
  } catch (e) { ok('ran', false, e.stack) }
  NP.kill(); site.close(); await wait(500);
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})();
