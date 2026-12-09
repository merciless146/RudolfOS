// 1.6.4 Part 17, items 1 and 2 (docs/plan-1.6.4.md): what Oracle's Chromium gives the fingerprint test page (fptest164.html), in its three kinds
// of window, started with the flags the session gives them (iso/sys/root/usr/lib/rudolf/session: oracle_chrome for Standard's and
// Native's Oracle, tor_chrome for a Tor window; the shell's own flags and the graphics flags left out, the extension and the
// Isolated Web App not being what a page can read):
//   normal   the account's profile (kept on the disk: the same profile in both sessions)
//   private  a context of its own in memory (as a private window's "priv-" partition), new in each session
//   tor      tor_chrome's flags, through fp164_srv.py's stand-in for Tor's SOCKS5 proxy (loopback included, so the test sites are
//            reached through it as sites are through Tor), its profile new and in memory with rudolfd's Preferences (WebRTC; none
//            with FP_TOR_PREFS=0, to see the command line's policy alone)
// Item 2: the session gives Oracle's Chromium WebRTC's IP handling policy (RTC below; FP_RTC=0 leaves it out, to see the difference).
// Oracle's real tabs are the shell's <controlledframe>s: fp164_shell.js, with these flags (required from here: ORACLE, GL, EXTRA).
// Each in two sessions (two starts of the browser) and on two sites (127.0.0.1 and 127.0.0.2). The answers are posted to the server
// as chromium-MODE-sN-SITE.json.   node fp164_chromium.js PORT SOCKSPORT OUT [CHROME] [MODES]   (DISPLAY set; Xvfb)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const [PORT, SOCKS, OUT] = process.argv.slice(2, 5).map((x, i) => i < 2 ? +x : x);
const CHROME = process.argv[5] && process.argv[5] != '-' ? process.argv[5] : undefined;
const MODES = (process.argv[6] || 'normal,private,tor').split(',');
const FEAT = process.env.FP_FEATURES ? ',' + process.env.FP_FEATURES : '';   // (features added to the one --enable-features, to compare)
// (item 2: WebRTC's IP handling policy, the session's, as Chromium reads it from its command line: "webrtc-ip-handling-policy";
// Chromium has no "force-webrtc-ip-handling-policy", which the session gave Tor windows until 1.6.4)
const RTC = process.env.FP_RTC == '0' ? () => [] : p => ['--webrtc-ip-handling-policy=' + p];
const COMMON = ['--no-first-run', '--no-default-browser-check', '--noerrdialogs', '--disable-infobars', '--disable-session-crashed-bubble',
  '--disable-translate', '--password-store=basic', '--disable-vulkan-surface', '--autoplay-policy=no-user-gesture-required',
  '--use-fake-ui-for-media-stream', '--enable-features=SharedArrayBuffer,IsolatedWebApps' + FEAT, '--disable-gpu-watchdog', '--window-size=1280,800', '--disable-blink-features=AutomationControlled'];
const ORACLE = [...COMMON, '--disable-features=Translate,MediaRouter,DialMediaRouteProvider,OptimizationHints,PrivacySandboxSettings4,Vulkan,WebGPUService,SkiaGraphite,OptimizationGuideOnDeviceModel',
  '--auto-select-desktop-capture-source=Entire', '--disk-cache-size=67108864', ...RTC('default_public_interface_only')];
const TOR = [...COMMON, '--disable-features=Translate,MediaRouter,DialMediaRouteProvider,OptimizationHints,PrivacySandboxSettings4,Vulkan,WebGPUService,SkiaGraphite,OptimizationGuideOnDeviceModel,FedCm',
  '--disk-cache-size=33554432', `--proxy-server=socks5://127.0.0.1:${SOCKS}`, ...RTC('disable_non_proxied_udp'),
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--proxy-bypass-list=<-loopback>'];
// (the session's GLFLAGS when nothing is on the graphics card: what the shell's tabs are given in fp164_shell.js)
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-compositing'];
const EXTRA = (process.env.FP_CHROME_FLAGS || '').split(' ').filter(Boolean);   // (other flags, to compare)
const SITES = {a: '127.0.0.1', b: '127.0.0.2'};
// (Playwright drives the browser: navigator.webdriver is turned off again, as in Oracle, which nothing drives)
const base = {executablePath: CHROME, headless: false, ignoreDefaultArgs: ['--enable-automation'], viewport: null};
async function visit(ctx, name) {
  for (const [k, ip] of Object.entries(SITES)) {
    const p = await ctx.newPage(); const run = `chromium-${name}-${k}`; const f = path.join(OUT, run + '.json'); try { fs.unlinkSync(f) } catch (e) {}
    await p.goto(`http://${ip}:${PORT}/?post=${run}`, {timeout: 30000});
    const t0 = Date.now(); while (!fs.existsSync(f) && Date.now() - t0 < 30000) await p.waitForTimeout(200);
    console.log((fs.existsSync(f) ? 'got ' : 'MISSING ') + run); await p.close();
  }
}
module.exports = {COMMON, ORACLE, TOR, GL, EXTRA};
if (require.main === module) (async () => {
  for (const s of [1, 2]) {
    if (MODES.includes('normal')) {   // the account's profile: kept between the sessions
      const dir = path.join(OUT, 'profile-normal'); const ctx = await chromium.launchPersistentContext(dir, {...base, args: [...ORACLE, ...EXTRA]});
      await visit(ctx, `normal-s${s}`); await ctx.close();
    }
    if (MODES.includes('private')) {   // a new context in memory for the window
      const b = await chromium.launch({...base, args: [...ORACLE, ...EXTRA]}); const pc = await b.newContext({viewport: null});
      await visit(pc, `private-s${s}`); await pc.close(); await b.close();
    }
    if (MODES.includes('tor')) {   // a profile of its own, new for each window, with rudolfd's Preferences
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fptor-')); fs.mkdirSync(path.join(dir, 'Default'));
      if (process.env.FP_TOR_PREFS != '0') fs.writeFileSync(path.join(dir, 'Default/Preferences'), '{"browser":{"custom_chrome_frame":false},"webrtc":{"ip_handling_policy":"disable_non_proxied_udp","multiple_routes_enabled":false,"nonproxied_udp_enabled":false}}\n');
      const ctx = await chromium.launchPersistentContext(dir, {...base, args: [...TOR, ...EXTRA]}); await visit(ctx, `tor-s${s}`); await ctx.close();
      fs.rmSync(dir, {recursive: true, force: true});
    }
  }
})().catch(e => { console.error('FAIL', e); process.exit(1) });
