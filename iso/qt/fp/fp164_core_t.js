// 1.6.4 Part 17, items 3 and 4 (docs/plan-1.6.4.md): the fingerprinting protection's one script (iso/shell/fp.js) itself, in
// Chromium, given to every frame's page world at document start as both engines give it (Playwright's init script stands in for the
// shell's content script and rudolf-webkit's user script; fp164_t.sh checks those two). On the test page (fptest164.html) and pages
// of its own, on two sites (127.0.0.1 and 127.0.0.2): Standard's answers differ between sites and between keys (sessions, private
// windows) and are the same within one; drawn twice the same; the iframe's and the worker's the page's; a page that reads the canvas
// in its first line is reached; a new about:blank frame's own functions too; the functions look like the browser's own; a blank
// canvas stays blank; a drawing keeps all but a few lowest bits; Tor: two keys give one answer, blank readback, the fixed numbers;
// Strict: blank canvas and audio; Off: the real values; item 5's setting (Strict, a site set to Off, every site Off, Tor windows unchanged
// by it) and Strict's fonts (each way a page names one); media devices' names hidden until the page is given a camera; Lite's WebRTC
// filter (rtc); the cost; WebGL's interfaces changed once the page is idle.
//   node fp164_core_t.js [PORT]   (default 8674; Playwright's Chromium, or CHROME)
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http');
const PORT = +(process.argv[2] || 8674), REPO = path.resolve(__dirname, '../../..');
const FPJS = fs.readFileSync(path.join(REPO, 'iso/shell/fp.js'), 'utf8');
const FN = FPJS.replace(/^[\s\S]*?self\.RUDOLF_FP = /, '').replace(/;\s*$/, '');
const PAGE = fs.readFileSync(path.join(__dirname, 'fptest164.html'));
let n = 0, fails = 0; const ok = (c, m, d) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 400) : '')) };
const FIRST = `<!doctype html><script>const c=document.createElement('canvas');c.width=80;c.height=20;const x=c.getContext('2d');x.fillStyle='#c33';x.fillRect(0,0,80,20);x.fillStyle='#fff';x.font='12px sans-serif';x.fillText('first',4,14);
window.FIRST=c.toDataURL();window.BLANK=(()=>{const b=document.createElement('canvas');b.width=50;b.height=50;b.getContext('2d');const d=b.getContext('2d').getImageData(0,0,50,50).data;return d.every(v=>v===0)})();
window.F2=(()=>{const f=document.createElement('iframe');document.documentElement.appendChild(f);const w=f.contentWindow;const k=w.document.createElement('canvas');k.width=80;k.height=20;const y=k.getContext('2d');y.fillStyle='#c33';y.fillRect(0,0,80,20);y.fillStyle='#fff';y.font='12px sans-serif';y.fillText('first',4,14);return k.toDataURL()})();
window.NATIVE=[HTMLCanvasElement.prototype.toDataURL.toString(),Function.prototype.toString.toString(),Object.getOwnPropertyDescriptor(Navigator.prototype,'hardwareConcurrency').get.toString(),Worker.toString(),CanvasRenderingContext2D.prototype.getImageData.length,HTMLCanvasElement.prototype.toDataURL.name];
window.DRAW=(()=>{const c=document.createElement('canvas');c.width=200;c.height=200;const x=c.getContext('2d');x.fillStyle='rgb(10,120,200)';x.fillRect(0,0,200,200);x.fillStyle='rgb(250,250,10)';x.fillRect(50,50,100,100);
 const d=x.getImageData(0,0,200,200).data;let off=0;for(let i=0;i<d.length;i+=4){const inner=(i/4%200)>=50&&(i/4%200)<150&&Math.floor(i/800)>=50&&Math.floor(i/800)<150;const e=inner?[250,250,10]:[10,120,200];
 const dd=Math.abs(d[i]-e[0])+Math.abs(d[i+1]-e[1])+Math.abs(d[i+2]-e[2]);if(dd>1)return 'far '+dd;if(dd)off++}return off})();
</script>`;
const DEV = `<!doctype html><script>window.DEV=(async()=>{const a=(await navigator.mediaDevices.enumerateDevices()).map(d=>d.label).join('|');const j=JSON.stringify((await navigator.mediaDevices.enumerateDevices())[0]||{});
 const s=await navigator.mediaDevices.getUserMedia({audio:true}).catch(e=>null);if(s)s.getTracks().forEach(t=>t.stop());const b=(await navigator.mediaDevices.enumerateDevices()).map(d=>d.label).join('|');return {before:a,json:j,after:b,got:!!s}})()</script>`;
// (WebGL's interfaces are changed at a page's first WebGL context, or once it is idle: a page that takes readPixels and getParameter
// from them after that, before it has a context, gets the changed ones)
const IDLE = `<!doctype html><script>window.IDLE=new Promise(r=>setTimeout(()=>{const P=WebGLRenderingContext.prototype,rp=P.readPixels,gp=P.getParameter;
 const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('webgl');g.clearColor(0.2,0.4,0.6,1);g.clear(g.COLOR_BUFFER_BIT);const b=new Uint8Array(16*16*4);rp.call(g,0,0,16,16,g.RGBA,g.UNSIGNED_BYTE,b);
 const e=g.getExtension('WEBGL_debug_renderer_info');r({px:Array.from(b).join(','),name:String(gp.call(g,e?e.UNMASKED_RENDERER_WEBGL:0x1F01))})},1500))</script>`;
// (item 5, Strict's fonts: each way a page names a font, the families this computer has and Rudolf OS does not bundle (of Fira Sans and
// FreeMono, those the page finds without the script: GitHub's runner has FreeMono only; at least one must be found, every way) against
// the generic family it falls back to; a bundled one (DejaVu Serif) and the page's own web font must still be found)
const NOTB = ['Fira Sans', 'FreeMono'];
const FONTS = `<!doctype html><body><script>window.FONTS=(async()=>{const r={},t='mmmmmmmmmmlli WwQq@#é';const c=document.createElement('canvas').getContext('2d');
 const cw=f=>{c.font='72px '+f;return c.measureText(t).width};const sp=(set)=>{const e=document.createElement('span');e.textContent=t;e.style.fontSize='72px';set(e);document.body.appendChild(e);const w=e.getBoundingClientRect().width;e.remove();return w};
 const fams={};${JSON.stringify(NOTB)}.forEach((f,i)=>fams['n'+i]="'"+f+"'");fams.dejavu="'DejaVu Serif'";
 for(const [k,f] of Object.entries(fams)){const L=f+',monospace';r[k]={canvas:cw(L)!==cw('monospace'),fontFamily:sp(e=>e.style.fontFamily=L)!==sp(e=>e.style.fontFamily='monospace'),
  font:sp(e=>e.style.font='72px '+L)!==sp(e=>e.style.font='72px monospace'),cssText:sp(e=>e.style.cssText='font-size:72px;font-family:'+L)!==sp(e=>e.style.cssText='font-size:72px;font-family:monospace'),
  attr:sp(e=>e.setAttribute('style','font-size:72px;font-family:'+L))!==sp(e=>e.setAttribute('style','font-size:72px;font-family:monospace')),
  prop:sp(e=>e.style.setProperty('font-family',L))!==sp(e=>e.style.setProperty('font-family','monospace'))}}
 const ff=new FontFace('zzlocal',${JSON.stringify(NOTB.map(f => "local('" + f + "')").join(', '))});let lo='';try{await ff.load();lo='loaded'}catch(e){lo='refused'}r.local=lo;
 const wf=new FontFace('Zz Web',"url(/web.ttf)");await wf.load();document.fonts.add(wf);r.web=cw("'Zz Web',monospace")!==cw('monospace')&&sp(e=>e.style.fontFamily="'Zz Web',monospace")!==sp(e=>e.style.fontFamily='monospace');
 r.read=(()=>{const e=document.createElement('span');e.style.fontFamily="'Fira Sans',serif";return e.style.fontFamily})();
 r.native=[Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,'font').set.toString(),FontFace.toString(),Element.prototype.setAttribute.toString(),Element.prototype.setAttribute.length];
 return r})()</script>`;
const WEBTTF = (() => { try { return fs.readFileSync('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf') } catch (e) { return null } })();
const srv = http.createServer((q, s) => { const p = q.url.split('?')[0];
  if (p == '/web.ttf' && WEBTTF) { s.writeHead(200, {'content-type': 'font/ttf'}); return s.end(WEBTTF) }
  const b = p == '/first' ? FIRST : p == '/dev' ? DEV : p == '/idle' ? IDLE : p == '/fonts' ? FONTS : p == '/' ? PAGE : null;
  s.writeHead(b ? 200 : 404, {'content-type': 'text/html', 'cache-control': 'no-store'}); s.end(b || 'no') }).listen(PORT, '0.0.0.0');
const init = (cfg) => cfg ? `(()=>{const t0=performance.now();const F=${FN};F(self,${JSON.stringify(cfg)});window.__fpms=performance.now()-t0})()` : '';
// (the test page's own hash, for the white canvas's)
const H = (s, seed = 0) => { s = String(s); let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677) }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0') };
const HB = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 4096) s += String.fromCharCode.apply(null, u8.subarray(i, i + 4096)); return H(s) };
const S = (k) => `http://127.0.0.${k == 'b' ? 2 : 1}:${PORT}`;
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROME || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  async function run(cfg, site, url = '/') {
    const ctx = await b.newContext(); if (cfg) await ctx.addInitScript(init(cfg)); const p = await ctx.newPage();
    await p.goto(S(site) + url); let r;
    if (url == '/') { await p.waitForFunction(() => document.title == 'Fingerprint test: done', null, {timeout: 30000}); r = await p.evaluate(() => Object.assign(window.FP, {ms: window.__fpms})) }
    else if (url == '/dev') r = await p.evaluate(() => window.DEV);
    else if (url == '/idle') r = await p.evaluate(() => window.IDLE);
    else if (url == '/fonts') r = await p.evaluate(() => window.FONTS);
    else r = await p.evaluate(() => ({FIRST, BLANK, F2, NATIVE, DRAW, ms: window.__fpms, hc: navigator.hardwareConcurrency}));
    await ctx.close(); return r;
  }
  const sv = (r, x, y) => { const v = r.surfaces[x].v; return y ? v[y] : v };
  const real = await run(null, 'a'), realB = await run(null, 'b');
  ok(real.surfaces.canvas.h == realB.surfaces.canvas.h, 'without it: the same canvas on both sites (the measure of item 1)');
  const A1 = await run({K: 'k1', m: 'std'}, 'a'), A1b = await run({K: 'k1', m: 'std'}, 'a'), B1 = await run({K: 'k1', m: 'std'}, 'b'), A2 = await run({K: 'k2', m: 'std'}, 'a');
  for (const [x, y] of [['canvas', 'toDataURL'], ['canvas', 'getImageData'], ['canvas', 'toBlob'], ['canvas', 'offscreen'], ['webgl', 'readPixels'], ['audio', 'hash'], ['worker', 'offscreen']]) {
    ok(sv(A1, x, y) == sv(A1b, x, y), `Standard ${x} ${y}: the same for one site with one key (two page loads)`, [sv(A1, x, y), sv(A1b, x, y)]);
    ok(sv(A1, x, y) != sv(B1, x, y), `Standard ${x} ${y}: two sites differ`, sv(A1, x, y));
    ok(sv(A1, x, y) != sv(A2, x, y), `Standard ${x} ${y}: two keys (sessions, a private window) differ`, sv(A1, x, y));
    ok(sv(A1, x, y) != sv(real, x, y), `Standard ${x} ${y}: not the real value`, sv(A1, x, y));
  }
  ok(['canvas', 'webgl', 'audio'].every(x => A1.surfaces[x].stable), 'Standard: canvas, WebGL and audio the same drawn twice in one page', ['canvas', 'webgl', 'audio'].map(x => A1.surfaces[x].stable));
  const fr = A1.surfaces.iframe.v; ok(fr.canvas == sv(A1, 'canvas', 'toDataURL') && fr.webgl == sv(A1, 'webgl', 'readPixels') && fr.audio == sv(A1, 'audio', 'hash'), "Standard: the iframe's canvas, WebGL and audio are the page's", fr);
  ok(sv(A1, 'worker', 'hardwareConcurrency') == sv(A1, 'navigator', 'hardwareConcurrency'), "Standard: the worker's processors are the page's", [sv(A1, 'worker'), sv(A1, 'navigator', 'hardwareConcurrency')]);
  const rhc = sv(real, 'navigator', 'hardwareConcurrency'); ok([2, 4, 8, rhc].includes(sv(A1, 'navigator', 'hardwareConcurrency')) && sv(A1, 'navigator', 'hardwareConcurrency') <= rhc, `Standard: processors 2, 4 or 8, not above the real ${rhc}`, sv(A1, 'navigator', 'hardwareConcurrency'));
  ok(sv(A1, 'navigator', 'deviceMemory') <= 8, 'Standard: memory at most 8', sv(A1, 'navigator', 'deviceMemory'));
  ok(!/swiftshader|vulkan 1/i.test(sv(A1, 'webgl', 'unmaskedRenderer')) && /^ANGLE \(Software, Software graphics, (Vulkan|OpenGL)/.test(sv(A1, 'webgl', 'unmaskedRenderer')), "Standard: WebGL's renderer named by its family", [sv(real, 'webgl', 'unmaskedRenderer'), sv(A1, 'webgl', 'unmaskedRenderer')]);
  ok(sv(A1, 'webgl', 'unmaskedVendor') == 'Google Inc. (Software)', "Standard: WebGL's vendor by its family", sv(A1, 'webgl', 'unmaskedVendor'));
  ok(A1.surfaces.audio.v.sum != real.surfaces.audio.v.sum && Math.abs(A1.surfaces.audio.v.sum / real.surfaces.audio.v.sum - 1) < 2e-4, 'Standard: the audio sum changed, by under 0.02 %', [A1.surfaces.audio.v.sum, real.surfaces.audio.v.sum]);
  ok(sv(A1, 'time', 'timeZone') == sv(real, 'time', 'timeZone') && sv(A1, 'screen', 'screen') == sv(real, 'screen', 'screen'), 'Standard: the time zone and screen untouched', [sv(A1, 'time', 'timeZone'), sv(A1, 'screen', 'screen')]);
  // the first line of a page, a new blank frame, the functions' look, a blank canvas, a drawing
  const FRa = await run({K: 'k1', m: 'std'}, 'a', '/first'), FRb = await run({K: 'k1', m: 'std'}, 'b', '/first'), FR0 = await run(null, 'a', '/first');
  ok(FRa.FIRST != FR0.FIRST && FRa.FIRST != FRb.FIRST, "a page that reads the canvas in its first script is reached (and the two sites differ)");
  ok(FRa.F2 == FRa.FIRST && FR0.F2 == FR0.FIRST, "a new about:blank frame's own canvas, reached at once through contentWindow, answers as the page", [FRa.F2 == FRa.FIRST]);
  ok(JSON.stringify(FRa.NATIVE) == JSON.stringify(FR0.NATIVE), 'the functions changed look like the browser\'s own (toString, length, name)', [FRa.NATIVE, FR0.NATIVE]);
  ok(FRa.BLANK === true, 'a blank canvas stays blank');
  ok(typeof FRa.DRAW == 'number' && FRa.DRAW > 0 && FRa.DRAW < 40 && FR0.DRAW === 0, 'a drawing read back: all but a few pixels exact, those by one in their lowest bit', [FRa.DRAW, FR0.DRAW]);
  const MS = [FRa.ms]; for (let i = 0; i < 4; i++) MS.push((await run({K: 'k' + i, m: 'std'}, 'a', '/first')).ms); MS.sort((x, y) => x - y);
  ok(MS[2] < 5, `the cost on a page load: ${MS[2].toFixed(2)} ms, the middle of five (under 5 ms; ${MS.map(x => x.toFixed(1)).join(', ')})`, MS);
  const I1 = await run({K: 'k1', m: 'std'}, 'a', '/idle'), I0 = await run(null, 'a', '/idle');
  ok(I1.px != I0.px && I1.name != I0.name && /^ANGLE \(Software, /.test(I1.name), "WebGL's functions taken from their interface once the page is idle, before any context: the changed ones", [I1.name, I0.name, I1.px == I0.px]);
  // WebRTC (rtc: Lite's; Chromium's own policy does it in Oracle): no candidate naming this computer
  const RT = await run({K: 'k1', m: 'std', rtc: 1}, 'a');
  ok(sv(real, 'webrtc', 'types') != '(none)' && /host/.test(sv(real, 'webrtc', 'types')) && sv(RT, 'webrtc', 'addresses') == '(none)', "rtc: WebRTC's host candidates (this computer's own addresses) not given to the page", [sv(real, 'webrtc'), sv(RT, 'webrtc')]);
  // Tor windows: one answer for every Tor window, blank readback, fixed numbers
  const T1 = await run({m: 'tor'}, 'a'), T2 = await run({m: 'tor'}, 'b');
  for (const x of ['canvas', 'webgl', 'audio', 'navigator', 'screen', 'worker']) ok(T1.surfaces[x].h == T2.surfaces[x].h, `Tor: ${x} the same for every Tor window and site`, [T1.surfaces[x].v, T2.surfaces[x].v]);
  ok(sv(T1, 'canvas', 'toDataURL') != sv(real, 'canvas', 'toDataURL') && sv(T1, 'canvas', 'getImageData') == HB(new Uint8Array(280 * 60 * 4).fill(255)), 'Tor: canvas readback white', sv(T1, 'canvas'));
  ok(sv(T1, 'navigator', 'hardwareConcurrency') == 2 && sv(T1, 'navigator', 'deviceMemory') == 8 && sv(T1, 'navigator', 'languages') == 'en-US,en' && sv(T1, 'navigator', 'language') == 'en-US', 'Tor: processors 2, memory 8, en-US', sv(T1, 'navigator'));
  ok(sv(T1, 'worker', 'hardwareConcurrency') == 2, "Tor: the worker's processors 2", sv(T1, 'worker'));
  ok(sv(T1, 'webgl', 'unmaskedRenderer') == 'ANGLE (Rudolf OS, WebGL, OpenGL)', "Tor: WebGL's names fixed", sv(T1, 'webgl', 'unmaskedRenderer'));
  ok(sv(T1, 'screen', 'screen') == sv(T1, 'screen', 'inner') && sv(T1, 'screen', 'outer') == sv(T1, 'screen', 'inner'), 'Tor: the screen and the window are the inner size', sv(T1, 'screen'));
  // Strict and Off
  const ST = await run({K: 'k1', m: 'strict'}, 'a'), OFF = await run({K: 'k1', m: 'off'}, 'a');
  ok(sv(ST, 'canvas', 'getImageData') == sv(T1, 'canvas', 'getImageData') && /^0\.0+$/.test(ST.surfaces.audio.v.sum), 'Strict: canvas white, audio silent', [ST.surfaces.audio.v.sum]);
  ok(OFF.all == real.all, 'Off: the real values', [OFF.all, real.all]);
  // item 5: the account's setting (d, off) given with the key: the page gets only the mode it chooses for the top frame's site
  const SD = await run({K: 'k1', m: 'std', d: 'strict'}, 'a'), OFFa = await run({K: 'k1', m: 'std', off: ['127.0.0.1', 'secret-off.example']}, 'a'),
    OFFb = await run({K: 'k1', m: 'std', off: ['127.0.0.1']}, 'b'), DOFF = await run({K: 'k1', m: 'std', d: 'off'}, 'a'), DSTD = await run({K: 'k1', m: 'std', d: 'std', off: []}, 'a');
  ok(['getImageData', 'toDataURL', 'offscreen'].every(y => sv(SD, 'canvas', y) == sv(ST, 'canvas', y)) && sv(SD, 'webgl', 'readPixels') == sv(T1, 'webgl', 'readPixels') && /^0\.0+$/.test(SD.surfaces.audio.v.sum) && sv(SD, 'worker', 'offscreen') == sv(ST, 'worker', 'offscreen'),
    "the setting Strict: canvas (the page's, OffscreenCanvas's, a worker's) and WebGL readback white, audio silent", [sv(SD, 'canvas'), SD.surfaces.audio.v.sum]);
  ok(OFFa.all == real.all && ['canvas', 'webgl', 'audio', 'navigator', 'worker'].every(x => OFFa.surfaces[x].h == real.surfaces[x].h), 'a site set to Off: the real values (the page, its frame and its worker)', [OFFa.all, real.all]);
  ok(OFFb.all != realB.all && sv(OFFb, 'canvas', 'toDataURL') == sv(B1, 'canvas', 'toDataURL'), 'another site than the one set to Off: Standard, as without the setting', [OFFb.all, realB.all]);
  ok(DOFF.all == real.all, 'the setting Off (every site): the real values', [DOFF.all, real.all]);
  ok(DSTD.all == A1.all, 'the setting Standard: the same answers as without a setting', [DSTD.all, A1.all]);
  const TS = await run({m: 'tor', d: 'off', off: ['127.0.0.1']}, 'a'), TS2 = await run({m: 'tor', d: 'strict'}, 'b');
  ok(TS.all == T1.all && TS2.all == T2.all, 'Tor windows: uniform whatever the setting says (Off, Strict)', [TS.all, T1.all, TS2.all]);
  // Strict's fonts: only Rudolf OS's bundled set and the page's own web fonts can be found
  const F0 = await run(null, 'a', '/fonts'), FS = await run({K: 'k1', m: 'std', d: 'strict'}, 'a', '/fonts'), FT = await run({K: 'k1', m: 'std'}, 'a', '/fonts');
  const WAYS = ['canvas', 'fontFamily', 'font', 'cssText', 'attr', 'prop'];
  const NK = NOTB.map((f, i) => 'n' + i).filter(k => WAYS.some(w => F0[k][w])), NF = NK.map(k => NOTB[+k.slice(1)]);
  ok(NK.length && WAYS.every(w => NK.every(k => F0[k][w]) && F0.dejavu[w]) && F0.local == 'loaded' && F0.web, `without Strict: ${NF.join(' and ') || 'neither Fira Sans nor FreeMono'} (installed here, not bundled) found every way, a local() font loads`, F0);
  ok(NK.length && WAYS.every(w => NOTB.every((f, i) => !FS['n' + i][w])), 'Strict: a font Rudolf OS does not bundle is not found, whichever way the page names it (canvas, fontFamily, font, cssText, the style attribute, setProperty)', FS);
  ok(WAYS.every(w => FS.dejavu[w]) && FS.web === true, "Strict: a bundled font (DejaVu Serif) and the page's own web font still are", FS);
  ok(FS.local == 'refused', "Strict: a FontFace from local() names of fonts not bundled finds none", FS.local);
  ok(JSON.stringify(FS.native) == JSON.stringify(F0.native), "Strict: the functions changed look like the browser's own", [FS.native, F0.native]);
  ok(NK.length && WAYS.every(w => NK.every(k => FT[k][w])), 'Standard: the fonts untouched', FT);
  const SF = await run({K: 'k1', m: 'std', d: 'strict'}, 'a'), present = String(sv(SF, 'fonts', 'present')).split(',').filter(Boolean);
  ok(present.length && present.every(f => /^(DejaVu|Liberation|Noto|FreeSans|FreeSerif)/.test(f)) && String(sv(real, 'fonts', 'present')).split(',').length > present.length,
    `Strict: the test page finds only bundled fonts (${present.length} of the ${String(sv(real, 'fonts', 'present')).split(',').length} it finds without)`, [present, sv(real, 'fonts', 'present')]);
  const MSS = []; for (let i = 0; i < 5; i++) MSS.push((await run({K: 'k' + i, m: 'std', d: 'strict'}, 'a', '/first')).ms); MSS.sort((x, y) => x - y);
  ok(MSS[2] < 5, `Strict's cost on a page load: ${MSS[2].toFixed(2)} ms, the middle of five (under 5 ms; ${MSS.map(x => x.toFixed(1)).join(', ')})`, MSS);
  // media devices' names
  const D1 = await run({K: 'k1', m: 'std'}, 'a', '/dev'), D0 = await run(null, 'a', '/dev');
  ok(D0.before.length > 3, 'without it, a page reads the devices\' names at once (the fake devices here)', D0);
  ok(D1.before.replace(/\|/g, '') == '' && !/Fake/.test(D1.json) && /Fake|fake/.test(D1.after) && D1.got, "media devices' names hidden until the page is given the microphone", D1);
  await b.close(); srv.close();
  console.log(`${n - fails}/${n} passed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1) });
