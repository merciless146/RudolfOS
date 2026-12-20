// 1.6.4 (docs/plan-1.6.4.md Part 21, item 12): Oracle's "Prefer video formats the graphics card can play".
// A page test of iso/shell/fp.js with a stand-in GPU answer (the card decodes AV1 or does not), on the built page for its
// setting in Settings > Oracle > Video (desktop/oravideo164.js), with a stand-in shell.
//   F1.  setting off, both cards: the three answers are untouched (and look native); with fingerprinting protection on too.
//   F2.  setting on, card without AV1, protection off: MediaSource.isTypeSupported, HTMLMediaElement.prototype.canPlayType
//        and navigator.mediaCapabilities.decodingInfo say no for av01; vp09 and avc1 are untouched; toString and descriptors
//        look native; DOMString coercion (new String) is covered; the result has the browser's shape (keySystemAccess null);
//        the iframe and a new about:blank frame get the same; the old public marker is not installed.
//   F3.  setting on, card with AV1, protection off: untouched.
//   F4.  setting on with fingerprinting protection on (Standard and Strict), both cards: av01 said no on both cards, the
//        same answer whatever the card; vp09/avc1 untouched; toString and descriptors look native.
//   F5.  in a Tor window: setting on says no for av01 on both cards; setting off is untouched.
//   S1.  Settings > Oracle > Video: off by default, the exact label, one line of help naming fingerprinting, saved at once
//        and sent to the shell (op av1), the security log says who changed it; the shell asked before a tab opens.
//   S2.  no page errors.
//   node av1pref164_t.js [CHROME]   (port 8649)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), PORT = 8649;
const FPJS = fs.readFileSync(path.join(ROOT, 'iso/shell/fp.js'), 'utf8');
const FN = FPJS.replace(/^[\s\S]*?self\.RUDOLF_FP = /, '').replace(/;\s*$/, '');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const READ = `<script>
window.readAv1 = async () => {
  const T = { av1: 'video/mp4; codecs="av01.0.05M.08"', vp9: 'video/mp4; codecs="vp09.00.10.08"', avc1: 'video/mp4; codecs="avc1.42E01E"' };
  const mk = t => ({type: 'file', video: {contentType: t, width: 1280, height: 720, bitrate: 2000000, framerate: 30}});
  const values = {};
  for (const [k, t] of Object.entries(T)) {
    const d = await navigator.mediaCapabilities.decodingInfo(mk(t));
    values[k] = {ms: MediaSource.isTypeSupported(t), cp: document.createElement('video').canPlayType(t), d: {supported: d.supported, smooth: d.smooth, powerEfficient: d.powerEfficient},
      keys: Object.keys(d).join(','), ks: d.keySystemAccess === null ? null : typeof d.keySystemAccess};
  }
  const so = new String(T.av1), dobj = await navigator.mediaCapabilities.decodingInfo(mk(so));
  values.av1obj = {ms: MediaSource.isTypeSupported(so), cp: document.createElement('video').canPlayType(so), d: dobj.supported};
  const sv = new String(T.vp9), dvobj = await navigator.mediaCapabilities.decodingInfo(mk(sv));
  values.vp9obj = {ms: MediaSource.isTypeSupported(sv), cp: document.createElement('video').canPlayType(sv), d: dvobj.supported};
  /* (the browser's own checks kept: a call on a plain object, and a configuration without its type) */
  try { HTMLMediaElement.prototype.canPlayType.call({}, T.av1); values.brand = 'no error' } catch (e) { values.brand = e.constructor.name + ': ' + e.message }
  try { await navigator.mediaCapabilities.decodingInfo({video: {contentType: T.av1, width: 1, height: 1, bitrate: 1, framerate: 1}}); values.bad = 'resolved' } catch (e) { values.bad = e.constructor.name }
  /* WebCodecs, the same question */
  values.wc = {};
  if (typeof VideoDecoder == 'function') for (const [k, codec] of [['av1', 'av01.0.04M.08'], ['vp9', 'vp09.00.10.08']]) {
    const r = await VideoDecoder.isConfigSupported({codec, codedWidth: 1280, codedHeight: 720}); values.wc[k] = {supported: r.supported, keys: Object.keys(r).join(','), codec: r.config && r.config.codec} }
  const look = {};
  for (const [n, P, name] of [['ms', MediaSource, 'isTypeSupported'], ['cp', HTMLMediaElement.prototype, 'canPlayType'], ['d', MediaCapabilities.prototype, 'decodingInfo'], ['wc', VideoDecoder, 'isConfigSupported']]) {
    const f = P[name], d = Object.getOwnPropertyDescriptor(P, name), T = Function.prototype.toString;
    look[n] = {s: f.toString(), ts: T.call(f), name: f.name, len: f.length, nameLen: Object.getOwnPropertyDescriptor(f, 'name').value, lenLen: Object.getOwnPropertyDescriptor(f, 'length').value,
      writable: d.writable, enumerable: d.enumerable, configurable: d.configurable, keys: Object.keys(d).join(','), own: Object.prototype.hasOwnProperty.call(P, name),
      proto: Object.getPrototypeOf(f) === Function.prototype, tag: Object.prototype.toString.call(f), ft: T.toString(), ftName: T.name, ftLen: T.length};
  }
  look.ft = {s: Function.prototype.toString.toString(), ts: Function.prototype.toString.call(Function.prototype.toString), name: Function.prototype.toString.name, len: Function.prototype.toString.length};
  const H = (s) => { s = String(s); let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677) }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return [a >>> 0, b >>> 0] };
  const hex = (p) => p.map((x) => x.toString(16).padStart(8, '0')).join('');
  let markThrows = false; try { Function.prototype.toString.call(Symbol.for('rfp' + hex(H('tor|mark')))); } catch (e) { markThrows = true; }
  let blank = null; try { const f = document.createElement('iframe'); f.style.display = 'none'; document.body.appendChild(f);
    const w = f.contentWindow; if (w) blank = {ms: w.MediaSource.isTypeSupported(T.av1), cp: w.document.createElement('video').canPlayType(T.av1)}; f.remove(); } catch (e) { blank = null; }
  return {values, look, markThrows, blank};
};
</script>`;
const PAGE = `<!doctype html><meta charset="utf-8"><title>av1 pref</title><iframe id="f" src="/frame.html"></iframe>${READ}`;
const FRAME = `<!doctype html><meta charset="utf-8"><title>av1 frame</title>${READ}`;
const API = a => a == 'events' ? {ok: true, events: ''} : a == 'info' ? {ok: true, backlight: false, live: 0, boot: 'uefi', kernel: 'test'} : {ok: true};
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(PAGE) }
    if (u == '/frame.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(FRAME) }
    if (u == '/app' || u == '/app/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};window.__out=[];window.webkit={messageHandlers:{rudolfShell:{postMessage:m=>__out.push(m)}}}</script>')) }
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(API(u.slice(5) == 'events/wait' ? 'events' : u.slice(5)))) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const J = x => JSON.stringify(x);
(async () => {
  const chrome = process.argv[2] || undefined;
  const b = await chromium.launch({executablePath: chrome, args: ['--disable-gpu']});
  const allErrs = [];
  const run = async cfg => {
    const ctx = await b.newContext({viewport: {width: 640, height: 480}});
    if (cfg) await ctx.addInitScript({content: `(()=>{const FN=(${FN});const c0=FN(null,${J(cfg)});FN(window,c0)})()`});
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof window.readAv1 == 'function', null, {timeout: 30000});
    const fr = p.frames().find(f => /\/frame\.html$/.test(f.url())); if (fr) await fr.waitForFunction(() => typeof window.readAv1 == 'function', null, {timeout: 30000});
    const out = await p.evaluate(() => window.readAv1()), child = fr ? await fr.evaluate(() => window.readAv1()) : null;
    await ctx.close(); allErrs.push(...errs);
    return {out, child, errs};
  };
  const base = (await run(null)).out;
  ok('F0. the browser itself plays av01, vp09 and avc1 here (the baseline); the result shape and coercion are native; its own checks throw and refuse',
    /^TypeError: Illegal invocation/.test(base.values.brand) && base.values.bad === 'TypeError' && base.values.wc.av1 && base.values.wc.av1.supported === true && base.values.av1.ms === true && base.values.vp9.ms === true && base.values.avc1.ms === true && base.values.av1.d.supported === true
      && base.values.av1.keys === 'powerEfficient,smooth,supported,keySystemAccess' && base.values.av1.ks === null && base.values.av1obj.ms === true && base.values.vp9obj.ms === true, base.values);
  const offCfg = (d, v, a) => ({m: 'std', K: 'testkey|av1', d, off: [], v, a});
  const untouched = (r, label, child, mark = true) => {
    const same = J(r.out.values) == J(base.values) && J(r.out.look) == J(base.look) && (!mark || r.out.markThrows === true) && J(r.out.blank) == J(base.blank);
    const sameChild = !child || (J(child.values) == J(base.values) && J(child.look) == J(base.look) && (!mark || child.markThrows === true) && J(child.blank) == J(base.blank));
    ok(label, same && sameChild && !r.errs.length, {top: r.out.values, child: child && child.values, look: r.out.look, errs: r.errs});
  };
  const overridden = (r, label, child, mark = true) => {
    const v = r.out.values;
    const okv = v.av1.ms === false && v.av1.cp === '' && v.av1.d.supported === false && v.av1.d.smooth === false && v.av1.d.powerEfficient === false
      && v.av1.keys === 'powerEfficient,smooth,supported,keySystemAccess' && v.av1.ks === null
      && v.av1obj.ms === false && v.av1obj.cp === '' && v.av1obj.d === false && J(v.vp9obj) == J(base.values.vp9obj)
      && J(v.vp9) == J(base.values.vp9) && J(v.avc1) == J(base.values.avc1)
      && v.brand === base.values.brand && v.bad === base.values.bad
      && v.wc.av1 && v.wc.av1.supported === false && v.wc.av1.keys === base.values.wc.av1.keys && v.wc.av1.codec === base.values.wc.av1.codec && J(v.wc.vp9) == J(base.values.wc.vp9);
    const look = J(r.out.look) == J(base.look) && (!mark || r.out.markThrows === true) && r.out.blank && r.out.blank.ms === false && r.out.blank.cp === '';
    const cv = child && child.values;
    const okc = !child || (cv.av1.ms === false && cv.av1.cp === '' && cv.av1.d.supported === false && cv.av1.d.smooth === false && cv.av1.d.powerEfficient === false
      && cv.av1.keys === 'powerEfficient,smooth,supported,keySystemAccess' && cv.av1.ks === null
      && cv.av1obj.ms === false && cv.av1obj.cp === '' && cv.av1obj.d === false && J(cv.vp9obj) == J(base.values.vp9obj)
      && J(cv.vp9) == J(base.values.vp9) && J(cv.avc1) == J(base.values.avc1) && J(child.look) == J(base.look)
      && (!mark || child.markThrows === true) && child.blank && child.blank.ms === false && child.blank.cp === '');
    ok(label, okv && look && okc && !r.errs.length, {top: v, child: cv, look: r.out.look, baseLook: base.look, markThrows: r.out.markThrows, blank: r.out.blank, errs: r.errs});
  };
  // F1. off: untouched, both cards and with fingerprinting protection on
  { const r = await run(offCfg('off', 0, 0)); untouched(r, 'F1a. off, card without AV1 (protection off): all three answers untouched, native look, iframe too', r.child); }
  { const r = await run(offCfg('off', 0, 1)); untouched(r, 'F1b. off, card with AV1 (protection off): all three answers untouched, native look', r.child); }
  { const r = await run(offCfg('std', 0, 0)); untouched(r, 'F1c. off, protection Standard: all three media answers untouched, native look', false); }
  // F2. on, card without AV1, protection off
  { const r = await run(offCfg('off', 1, 0)); overridden(r, 'F2. on, card without AV1, protection off: av01 no in all three, vp09/avc1 untouched, native toString/descriptors, iframe too', r.child); }
  // F3. on, card with AV1, protection off
  { const r = await run(offCfg('off', 1, 1)); untouched(r, 'F3. on, card with AV1, protection off: all three answers untouched, native look, iframe too', r.child); }
  // F4. on with fingerprinting protection on: Standard and Strict, both cards
  for (const d of ['std', 'strict']) for (const a of [0, 1]) {
    const r = await run(offCfg(d, 1, a));
    overridden(r, `F4. on, protection ${d == 'std' ? 'Standard' : 'Strict'}, card ${a ? 'with' : 'without'} AV1: av01 no, the same whatever the card; vp09/avc1 untouched; native look`, false);
  }
  // F5. Tor window
  { const r = await run({m: 'tor', v: 1, a: 0}); untouched(r, 'F5a. Tor window, setting on, card without AV1: the browser\'s own answers (a Tor window never takes the setting, so it never splits Tor windows in two)', r.child, false); }
  { const r = await run({m: 'tor', v: 1, a: 1}); untouched(r, 'F5b. Tor window, setting on, card with AV1: the browser\'s own answers too', false, false); }
  { const r = await run({m: 'tor', v: 0, a: 0}); untouched(r, 'F5c. Tor window, setting off: all three answers untouched', r.child, false); }

  // S. Settings > Oracle > Video (built desktop page, stand-in WebKit shell)
  const ctx = await b.newContext({viewport: {width: 1280, height: 800}});
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.goto('http://127.0.0.1:' + PORT + '/app'); await p.waitForFunction(() => typeof browser == 'function' && typeof rtOn == 'function' && typeof oraAv1On == 'function' && typeof oraAv1Save == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__net=false;window.__sys=false;delete S.oav1;if(SC)delete SC.oav1})()`);
  await q(`__rwkIn({rudolfShell:'hello',version:'webkit-1.6.4',caps:['tabs']})`); await p.waitForTimeout(200);
  await q(`settings('web')`); await p.waitForTimeout(500);
  const panel = await q(`(()=>{const x=SW&&SW.body.querySelector('.oav1box');if(!x)return null;const c=x.querySelector('#oav1'),L=x.querySelector('label.ck'),m=x.querySelector('.msg');
    return {h4:x.querySelector('h4')&&x.querySelector('h4').textContent,label:L&&L.textContent.trim(),checked:c&&c.checked,help:m&&m.textContent,
      order:[...SW.body.querySelectorAll('h4')].map(h=>h.textContent).join('|')}})()`);
  ok('S1. Settings > Oracle > Video: off by default, the exact label, one line of help naming fingerprinting and why the answer is uniform',
    !!panel && panel.h4 == 'Video' && panel.label == 'Prefer video formats the graphics card can play' && panel.checked === false
      && /fingerprinting protection/i.test(panel.help) && /every computer, whatever the card/.test(panel.help) && /this setting is on/.test(panel.help)
      && /Fingerprinting\|Video\|Memory/.test(panel.order), panel);
  const n0 = await q('__out.length'); const log0 = await q(`((JSON.parse(localStorage.getItem('bd95seclog')||'{}').sys)||[]).length`);
  await p.click('.oav1box #oav1'); await p.waitForTimeout(300);
  const on = await q(`({s: S.oav1, saved: JSON.parse(localStorage.getItem('bd95set')||'{}').oav1, sent: __out.slice(${n0}).filter(m=>m.op=='av1').map(m=>m.cfg),
    log: ((JSON.parse(localStorage.getItem('bd95seclog')||'{}').sys)||[]).slice(${log0}).map(e=>e.m).join('|')})`);
  ok('S2. on: S.oav1 true, kept at once (bd95set), sent as op av1 {on: true}, the security log says who turned it on',
    on.s === true && on.saved === true && on.sent.some(c => c && c.on === true) && /turned on preferring video formats the graphics card can play/.test(on.log), on);
  await q(`__rwkIn({rudolfShell:'hello',version:'webkit-1.6.4',caps:['tabs']})`); await p.waitForTimeout(150);
  const n1 = await q('__out.length'); await q(`browser('https://example.net/')`); await p.waitForTimeout(600);
  const ops = await q(`__out.slice(${n1}).map(m=>m.op||m.rudolfShell)`);
  ok('S3. a new tab: op av1 sent before the tab opens', ops.includes('av1') && ops.includes('open') && ops.indexOf('av1') < ops.indexOf('open'), ops);
  await p.click('.oav1box #oav1'); await p.waitForTimeout(300);
  const off = await q(`({s: S.oav1, saved: JSON.parse(localStorage.getItem('bd95set')||'{}').oav1, sent: __out.slice(${n1}).filter(m=>m.op=='av1').map(m=>m.cfg),
    log: ((JSON.parse(localStorage.getItem('bd95seclog')||'{}').sys)||[]).map(e=>e.m).join('|')})`);
  ok('S4. off again: S.oav1 false, kept, sent as op av1 {on: false}, the security log says who turned it off',
    off.s === false && off.saved === false && off.sent.some(c => c && c.on === false) && /turned off preferring video formats the graphics card can play/.test(off.log), off);
  ok('S5. no page errors', !allErrs.length && !errs.length, allErrs.concat(errs));
  await ctx.close(); await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
