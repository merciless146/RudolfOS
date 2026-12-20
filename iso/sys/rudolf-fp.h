/* 1.6.4 (docs/plan-1.6.4.md Part 17, items 3 and 4): the fingerprinting protection's one script, as Lite gives it to every
 * frame of its tabs (rudolf-webkit.c tab_new). MADE by iso/systools/mkfph.py from iso/shell/fp.js, which says what it does:
 * edit that file, then run the tool. */
#ifndef RUDOLF_FP_H
#define RUDOLF_FP_H
#define FP_JS \
	"(function rudolfFp(G, c, NAT0) {\n" \
	"  'use strict';\n" \
	"  /* cyrb53, both halves: the same numbers in every engine */\n" \
	"  const H = (s) => { s = String(s); let a = 0xdeadbeef, b = 0x41c6ce57;\n" \
	"    for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677) }\n" \
	"    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);\n" \
	"    return [a >>> 0, b >>> 0] };\n" \
	"  const hex = (p) => p.map((x) => x.toString(16).padStart(8, '0')).join('');\n" \
	"  /* the site a host belongs to (as Oracle's blocker and site settings name it): mail.example.co.uk is example.co.uk */\n" \
	"  const SLD2 = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'co.nz', 'co.jp', 'ne.jp', 'or.jp', 'co.kr', 'com.br', 'com.mx',\n" \
	"    'com.ar', 'com.cn', 'com.tw', 'com.tr', 'co.in', 'co.za', 'com.sg', 'com.hk', 'co.il']);\n" \
	"  const siteOf = (h) => { const p = String(h || '').split('.'); if (p.length <= 2 || /^\\d+$/.test(p[p.length - 1]) || /:/.test(h)) return h;\n" \
	"    const l2 = p.slice(-2).join('.'); return SLD2.has(l2) ? p.slice(-3).join('.') : l2 };\n" \
	"  /* the top frame's site: its origin is the last of the frame's ancestors' (an iframe of another site cannot read top's address) */\n" \
	"  const topSite = (W) => { let o = ''; try { const a = W.location.ancestorOrigins; o = a && a.length ? a[a.length - 1] : W.origin } catch (e) { o = '' }\n" \
	"    if (!o || o === 'null') return 'null'; try { return siteOf(new URL(o).hostname.toLowerCase()) } catch (e) { return 'null' } };\n" \
	"  /* (item 5) the account's setting, given with the window's key (never to the page): d the mode for every site (std, strict or\n" \
	"     off), off the sites set to Off (registrable domains); worked out here for the top frame's site, so the page gets only {m, k}:\n" \
	"     Off is nothing at all (no key either; only with the AV1 setting on and no AV1 decoder does it get the site's private\n" \
	"     key, for the native-look marker, which the page never sees), and a Tor window's mode is never changed by it */\n" \
	"  if (c && c.K) { const W = G || self, ts = topSite(W); let m = c.m;\n" \
	"    if (m !== 'tor') { const off = Array.isArray(c.off) && c.off.some((x) => siteOf(String(x).toLowerCase()) === ts);\n" \
	"      m = off || c.d === 'off' ? 'off' : c.d === 'strict' ? 'strict' : m }\n" \
	"    const v = c.v ? 1 : 0, a = c.a ? 1 : 0, k = hex(H(c.K + '|' + ts)) + hex(H(ts + '|' + c.K));\n" \
	"    c = m === 'off' ? (v && !a ? {m, k, v, a} : {m, v, a}) : {m, k, rtc: c.rtc, v, a}; if (!G) return c }\n" \
	"  if (!G || !c || !c.m) return c;\n" \
	"  const M = c.m, TOR = M === 'tor', BLANK = TOR || M === 'strict', K = String(c.k || 'tor');\n" \
	"  /* (a Tor window never takes the setting: every Tor window gives the browser's own answers, whatever the account chose) */\n" \
	"  const V = c.v && !TOR ? 1 : 0, A = c.a ? 1 : 0;\n" \
	"  /* (1.6.4 Part 21, item 12) with the setting off nothing changes; with it on, AV1 is said not to play when the card has no\n" \
	"     AV1 decoder, and also when protection is on (std, strict), so with protection on every computer gives the same\n" \
	"     answer, whatever the card: a site learns only that this setting is on */\n" \
	"  const AV1 = V && (!A || M !== 'off');\n" \
	"  if (M === 'off' && !AV1) return c;\n" \
	"  /* a generator for one purpose: the same numbers for the same site, purpose and input */\n" \
	"  const rng = (tag) => { let s = H(K + '|' + tag)[0]; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);\n" \
	"    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) } };\n" \
	"  const O = Object, dp = O.defineProperty, gd = O.getOwnPropertyDescriptor;\n" \
	"  /* our functions say what a browser's own say: \"function NAME() { [native code] }\" */\n" \
	"  /* once a realm: a realm that has it already (its own script and a parent's reach into a new frame) answers this frame's mark,\n" \
	"     a symbol named from the site's key, given to its toString, with the names of its functions (shared, so each says \"native\") */\n" \
	"  const FPR = G.Function && G.Function.prototype; if (!FPR) return c;\n" \
	"  const MARK = Symbol.for('rfp' + hex(H(K + '|mark'))), had = (F) => { try { return F.toString.call(MARK) } catch (e) { return null } };\n" \
	"  if (had(FPR)) return c;\n" \
	"  const FTS = FPR.toString, NAT = NAT0 instanceof WeakMap ? NAT0 : new WeakMap();\n" \
	"  const mask = (f, name) => { NAT.set(f, 'function ' + name + '() { [native code] }'); return f };\n" \
	"  { const d = gd(FPR, 'toString'); const w = {toString() { if (this === MARK) return NAT; const n = NAT.get(this); return n !== undefined ? n : FTS.call(this) }}.toString;\n" \
	"    mask(w, 'toString'); dp(FPR, 'toString', {value: w, writable: d.writable, enumerable: d.enumerable, configurable: d.configurable}) }\n" \
	"  const wrapM = (P, name, f) => { const d = P && gd(P, name); if (!d || typeof d.value != 'function') return null; const o = d.value;\n" \
	"    const w = {[name](...a) { return f.call(this, a, o) }}[name]; dp(w, 'length', {value: o.length}); mask(w, name);\n" \
	"    dp(P, name, {value: w, writable: d.writable, enumerable: d.enumerable, configurable: d.configurable}); return o };\n" \
	"  const wrapG = (P, name, f) => { const d = P && gd(P, name); if (!d || typeof d.get != 'function') return null; const o = d.get;\n" \
	"    const w = gd({get [name]() { return f.call(this, o) }}, name).get; mask(w, 'get ' + name);\n" \
	"    dp(P, name, {get: w, set: d.set, enumerable: d.enumerable, configurable: d.configurable}); return o };\n" \
	"  const P = (n) => G[n] && G[n].prototype;\n" \
	"\n" \
	"  /* ---- (1.6.4 Part 21, item 12) AV1: with AV1 on, the three answers say no for any type whose codecs name av01 (vp09 and\n" \
	"     avc1 are left as the browser gives them); the wrappers keep their native look through mask and wrapM above */\n" \
	"  if (AV1) {\n" \
	"    /* DOMString conversion, as the browser does it (a new String(...) or another object is converted); an object whose\n" \
	"       conversion throws is left to the browser, which throws the same error */\n" \
	"    const asStr = (t) => { if (typeof t == 'symbol') return null; try { return String(t) } catch (e) { return null } };\n" \
	"    const isAv1 = (t) => { const s = asStr(t); return s !== null && /\\bav01\\b/i.test(s) };\n" \
	"    const arg = (a) => { if (!a.length || typeof a[0] == 'string') return a; const s = asStr(a[0]); if (s === null) return a;\n" \
	"      const b = a.slice(); b[0] = s; return b };\n" \
	"    const MS = G.MediaSource;\n" \
	"    /* (the browser is always asked first, so its own checks stay: a call on something that is not a media element still throws\n" \
	"       \"Illegal invocation\", and a configuration the browser refuses is still refused; only an AV1 answer is then changed) */\n" \
	"    if (MS) wrapM(MS, 'isTypeSupported', function (a, o) { a = arg(a); const r = o.apply(this, a); return isAv1(a[0]) ? false : r });\n" \
	"    wrapM(P('HTMLMediaElement'), 'canPlayType', function (a, o) { a = arg(a); const r = o.apply(this, a); return isAv1(a[0]) ? '' : r });\n" \
	"    wrapM(P('MediaCapabilities'), 'decodingInfo', function (a, o) {\n" \
	"      const p = o.apply(this, a), cfg = a[0]; let av = false;\n" \
	"      try { av = !!(cfg && cfg.video && isAv1(cfg.video.contentType)) } catch (e) { av = false }\n" \
	"      return av ? p.then(() => ({powerEfficient: false, smooth: false, supported: false, keySystemAccess: null})) : p });\n" \
	"    /* WebCodecs gives the same answer (else a site compares the two; with hardwareAcceleration \"prefer-hardware\" it would also\n" \
	"       tell the card's own AV1 decoder): the browser's answer, its keys in its order, with supported false */\n" \
	"    const VD = G.VideoDecoder;\n" \
	"    if (VD) wrapM(VD, 'isConfigSupported', function (a, o) {\n" \
	"      const p = o.apply(this, a), cfg = a[0]; let av = false;\n" \
	"      try { av = !!(cfg && typeof cfg.codec != 'symbol' && /^av01\\b/i.test(String(cfg.codec))) } catch (e) { av = false }\n" \
	"      return av ? p.then((r) => { const x = {}; for (const k of Object.keys(r)) x[k] = k === 'supported' ? false : r[k]; return x }) : p });\n" \
	"  }\n" \
	"  if (M === 'off') {\n" \
	"    /* (AV1 on and no AV1 decoder: protection is off, but a new same-origin frame reached before its own script still gets\n" \
	"       the AV1 answers; no other protection is added here) */\n" \
	"    const DONE = new WeakSet(); DONE.add(G);\n" \
	"    const sub = (w) => { try { if (!w || DONE.has(w)) return; void w.document; DONE.add(w); rudolfFp(w, {m: M, k: K, v: V, a: A}, NAT) } catch (e) {} };\n" \
	"    for (const n of ['HTMLIFrameElement', 'HTMLFrameElement', 'HTMLObjectElement']) { const FP = P(n);\n" \
	"      wrapG(FP, 'contentWindow', function (o) { const w = o.call(this); sub(w); return w });\n" \
	"      wrapG(FP, 'contentDocument', function (o) { const d = o.call(this); if (d) sub(d.defaultView); return d }) }\n" \
	"    return c;\n" \
	"  }\n" \
	"\n" \
	"  /* ---- canvas: a few pixels' lowest bits, where the picture has something (a blank canvas stays blank), chosen from the\n" \
	"     picture itself and the site's key: the same picture gives the same answer, a known picture tells nothing of another */\n" \
	"  const px = (d, tag) => { const n = d.length >> 2; if (!n) return; let h = 0x811c9dc5; const st = d.length > 4194304 ? 7 : 1;\n" \
	"    for (let i = 0; i < d.length; i += st) h = Math.imul(h ^ d[i], 16777619);\n" \
	"    const r = rng(tag + (h >>> 0) + ':' + n); let want = Math.min(n, 6 + Math.ceil(n / 4096)), tries = want * 8;\n" \
	"    while (want > 0 && tries-- > 0) { const p = r() % n; if (d[p * 4 + 3] === 0) continue; d[p * 4 + (r() % 3)] ^= 1; want-- } };\n" \
	"  const C2 = P('CanvasRenderingContext2D'), OC2 = P('OffscreenCanvasRenderingContext2D'), OC = G.OffscreenCanvas;\n" \
	"  const gid = C2 && C2.getImageData, ogid = OC2 && OC2.getImageData;\n" \
	"  const getID = function (a, o) { const r = o.apply(this, a); if (BLANK) r.data.fill(255); else px(r.data, 'c'); return r };\n" \
	"  wrapM(C2, 'getImageData', getID); wrapM(OC2, 'getImageData', getID);\n" \
	"  /* a copy of a canvas with the changed pixels (or white), for its encoders */\n" \
	"  const copy = (cv, w, h, html) => { let s;\n" \
	"    if (html) { s = (cv.ownerDocument || G.document).createElement('canvas'); s.width = w; s.height = h } else s = new OC(w, h);\n" \
	"    const x = s.getContext('2d'); if (BLANK) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); return s }\n" \
	"    x.drawImage(cv, 0, 0); const id = (html ? gid : ogid || gid).call(x, 0, 0, w, h); px(id.data, 'c'); x.putImageData(id, 0, 0); return s };\n" \
	"  const enc = (html) => function (a, o) { const w = this.width, h = this.height; if (!w || !h) return o.apply(this, a); let s;\n" \
	"    try { if (BLANK) { const t = html ? (this.ownerDocument || G.document).createElement('canvas') : new OC(1, 1); t.width = t.height = 1;\n" \
	"      const x = t.getContext('2d'); x.drawImage(this, 0, 0); (html ? gid : ogid || gid).call(x, 0, 0, 1, 1) }   /* (a canvas another site drew on still refuses) */\n" \
	"      s = copy(this, w, h, html) } catch (e) { return o.apply(this, a) }\n" \
	"    return o.apply(s, a) };\n" \
	"  const HC = P('HTMLCanvasElement'); wrapM(HC, 'toDataURL', enc(true)); wrapM(HC, 'toBlob', enc(true));\n" \
	"  if (OC) wrapM(OC.prototype, 'convertToBlob', enc(false));\n" \
	"\n" \
	"  /* ---- WebGL: readPixels the same way; the graphics card's names said as its family only */\n" \
	"  const fam = (s) => /nvidia|geforce|quadro|tesla|\\brtx|\\bgtx/i.test(s) ? 'NVIDIA' : /\\bamd\\b|radeon|\\bati\\b/i.test(s) ? 'AMD' : /intel/i.test(s) ? 'Intel'\n" \
	"    : /apple/i.test(s) ? 'Apple' : /mali|\\barm\\b/i.test(s) ? 'ARM' : /adreno|qualcomm/i.test(s) ? 'Qualcomm' : /powervr|imagination/i.test(s) ? 'Imagination'\n" \
	"    : /swiftshader|llvmpipe|softpipe|lavapipe|software/i.test(s) ? 'Software' : 'Other';\n" \
	"  const api = (s) => /vulkan/i.test(s) ? 'Vulkan' : /opengl es/i.test(s) ? 'OpenGL ES' : /opengl/i.test(s) ? 'OpenGL' : /d3d|direct3d/i.test(s) ? 'Direct3D11' : 'OpenGL';\n" \
	"  const glStr = (p, r, rn) => { if (typeof r != 'string') return r; if (/^Apple (Inc\\.|GPU)$/.test(r)) return r;\n" \
	"    if (TOR) return p === 0x9245 ? 'Google Inc.' : 'ANGLE (Rudolf OS, WebGL, OpenGL)';\n" \
	"    return p === 0x9245 ? 'Google Inc. (' + fam(String(rn)) + ')' : 'ANGLE (' + fam(r) + ', ' + fam(r) + ' graphics, ' + api(r) + ')' };\n" \
	"  /* (changed at the realm's first WebGL context, or once the page is idle, whichever is first: Chromium makes these two interfaces\n" \
	"     only when they are first reached, and making them was most of what this script cost a page that has no WebGL) */\n" \
	"  let glOn = false;\n" \
	"  const gl = () => { if (glOn) return; glOn = true;\n" \
	"  for (const n of ['WebGLRenderingContext', 'WebGL2RenderingContext']) { const GP = P(n); if (!GP) continue;\n" \
	"    wrapM(GP, 'readPixels', function (a, o) { const r = o.apply(this, a); const b = a[6];\n" \
	"      if (a[4] === 0x1908 && a[5] === 0x1401 && b && ArrayBuffer.isView(b) && b.BYTES_PER_ELEMENT === 1) {\n" \
	"        const off = typeof a[7] == 'number' ? a[7] : 0, len = Math.min(b.byteLength - off, Math.max(0, (a[2] * a[3] * 4) | 0));\n" \
	"        if (len > 0) { const v = new Uint8Array(b.buffer, b.byteOffset + off, len); if (BLANK) v.fill(255); else px(v, 'g') } }\n" \
	"      return r });\n" \
	"    wrapM(GP, 'getParameter', function (a, o) { const r = o.apply(this, a); if (a[0] !== 0x9245 && a[0] !== 0x9246) return r;\n" \
	"      let rn = r; if (a[0] === 0x9245) try { rn = o.call(this, 0x9246) || r } catch (e) {} return glStr(a[0], r, rn) }) } };\n" \
	"  const getCtx = function (a, o) { const r = o.apply(this, a); if (r && !glOn && typeof r.readPixels == 'function') gl(); return r };\n" \
	"  wrapM(HC, 'getContext', getCtx); if (OC) wrapM(OC.prototype, 'getContext', getCtx);\n" \
	"  try { const ric = G.requestIdleCallback; if (typeof ric == 'function') ric.call(G, gl, {timeout: 1000}); else G.setTimeout(gl, 0) } catch (e) { gl() }\n" \
	"\n" \
	"  /* ---- audio: what is rendered off-line (and an analyser's numbers) scaled by one part in about ten million, once a buffer;\n" \
	"     Strict: silence. (Tor windows: the real rendering, which the same Chromium gives alike) */\n" \
	"  const ABP = P('AudioBuffer'), gcd = ABP && ABP.getChannelData, ADONE = new WeakSet();\n" \
	"  const aE = 1 + ((rng('a')() % 997) + 1) * 1e-7;\n" \
	"  const aud = (b) => { if (TOR || !b || !gcd || ADONE.has(b)) return; ADONE.add(b);\n" \
	"    for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = gcd.call(b, ch); if (M === 'strict') d.fill(0); else for (let i = 0; i < d.length; i++) d[i] *= aE } };\n" \
	"  for (const n of ['OfflineAudioContext', 'webkitOfflineAudioContext']) wrapM(P(n), 'startRendering', function (a, o) {\n" \
	"    const p = o.apply(this, a); return p && typeof p.then == 'function' ? p.then((b) => { aud(b); return b }) : p });\n" \
	"  wrapG(P('OfflineAudioCompletionEvent'), 'renderedBuffer', function (o) { const b = o.call(this); aud(b); return b });\n" \
	"  if (!TOR) for (const n of ['getFloatFrequencyData', 'getFloatTimeDomainData']) wrapM(P('AnalyserNode'), n, function (a, o) {\n" \
	"    const r = o.apply(this, a); const d = a[0]; if (d && d.length) { if (M === 'strict') d.fill(n === 'getFloatFrequencyData' ? -Infinity : 0); else for (let i = 0; i < d.length; i++) d[i] *= aE } return r });\n" \
	"\n" \
	"  /* ---- navigator: processors 2, 4 or 8 (never more than the real number), memory at most 8 GB; Tor: 2 and 8, en-US */\n" \
	"  const NP = P('Navigator') || P('WorkerNavigator'), nav = G.navigator;\n" \
	"  const pick = (tag, real, l) => { const o = l.filter((v) => v <= real); return o.length ? o[rng(tag)() % o.length] : real };\n" \
	"  const hcd = NP && gd(NP, 'hardwareConcurrency'); if (hcd && hcd.get && nav) { const real = hcd.get.call(nav); const v = TOR ? 2 : pick('hc', real, [2, 4, 8]);\n" \
	"    wrapG(NP, 'hardwareConcurrency', function (o) { o.call(this); return v }) }\n" \
	"  const dmd = NP && gd(NP, 'deviceMemory'); if (dmd && dmd.get && nav) { const real = dmd.get.call(nav); const v = TOR ? 8 : pick('dm', Math.min(8, real), [2, 4, 8]);\n" \
	"    wrapG(NP, 'deviceMemory', function (o) { o.call(this); return v }) }\n" \
	"  if (TOR && NP) { const L = O.freeze(['en-US', 'en']); wrapG(NP, 'language', function (o) { o.call(this); return 'en-US' }); wrapG(NP, 'languages', function (o) { o.call(this); return L }) }\n" \
	"  /* media devices' names: none until the page has been given the camera or the microphone */\n" \
	"  let given = false; const MDP = P('MediaDevices');\n" \
	"  wrapM(MDP, 'getUserMedia', function (a, o) { return o.apply(this, a).then((s) => { given = true; return s }) });\n" \
	"  const MIP = P('MediaDeviceInfo'); wrapG(MIP, 'label', function (o) { const l = o.call(this); return given ? l : '' });\n" \
	"  wrapM(MIP, 'toJSON', function (a, o) { const j = o.apply(this, a); if (!given && j && typeof j == 'object') j.label = ''; return j });\n" \
	"\n" \
	"  /* ---- Strict: the fonts a page can find, limited to Rudolf OS's own bundled set (the same on every Rudolf OS: DejaVu, Liberation,\n" \
	"     Noto, FreeSans and FreeSerif, Twemoji) and the page's own web fonts; any other family a page names (the fonts an account or a\n" \
	"     program installed) is asked for as one that is not there. Reached: a canvas's font (measureText), an element's style (fontFamily,\n" \
	"     font, setProperty, cssText, the style attribute and property), a style sheet's insertRule and replace, document.fonts' check and\n" \
	"     load, and a FontFace's local() sources. Not reached (written in the plan): style sheets and style attributes in the page's HTML\n" \
	"     and its <style> elements' text, which CSS alone measures. */\n" \
	"  if (M === 'strict') {\n" \
	"    const GEN = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-(serif|sans-serif|monospace|rounded)|emoji|math|fangsong|inherit|initial|unset|revert|revert-layer|-webkit-[a-z-]+|var\\(.*)$/;\n" \
	"    const OWN = /^(dejavu|liberation|noto|freesans|freeserif|free (sans|serif)|twemoji)( |$)/;\n" \
	"    const nm = (f) => String(f).trim().replace(/^(['\"])(.*)\\1$/, '$2').replace(/\\\\(.)/g, '$1').replace(/\\s+/g, ' ').toLowerCase();\n" \
	"    const okN = (n) => !n || GEN.test(n) || OWN.test(n);\n" \
	"    const webF = () => { const w = new Set(); try { const fs = G.document ? G.document.fonts : G.fonts; if (fs) fs.forEach((x) => w.add(nm(x.family))) } catch (e) {} return w };\n" \
	"    const split = (v) => { const o = []; let cur = '', q = '';\n" \
	"      for (const ch of v) { if (q) { cur += ch; if (ch === q) q = '' } else if (ch === '\"' || ch === \"'\") { q = ch; cur += ch } else if (ch === ',') { o.push(cur); cur = '' } else cur += ch }\n" \
	"      o.push(cur); return o };\n" \
	"    const fam = (v) => { if (typeof v != 'string' || !v || /\\(/.test(v) && !/^\\s*var\\(/.test(v)) return v; let w = null;\n" \
	"      return split(v).map((f) => { const n = nm(f); if (okN(n)) return f; w = w || webF(); return w.has(n) ? f : (/^\\s/.test(f) ? ' ' : '') + '\"rudolf-none\"' }).join(',') };\n" \
	"    const SZ = /^(.*?(?:^|\\s)(?:[\\d.]+(?:px|pt|pc|in|cm|mm|q|em|rem|ex|ch|lh|vw|vh|vmin|vmax|%)|xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|larger|smaller)(?:\\s*\\/\\s*\\S+)?\\s+)(\\S.*)$/i;\n" \
	"    const font = (v) => { if (typeof v != 'string') return v; const m = SZ.exec(v); return m ? m[1] + fam(m[2]) : v };\n" \
	"    const decl = (v) => typeof v == 'string' && /font/i.test(v) ? v.replace(/(^|[;{\\s])(font-family|font)(\\s*:\\s*)([^;!}]*)/gi, (a, p, n, s, x) => p + n + s + (n.toLowerCase() === 'font' ? font(x) : fam(x))) : v;\n" \
	"    const wrapS = (P, name, f) => { const d = P && gd(P, name); if (!d || typeof d.set != 'function') return; const o = d.set;\n" \
	"      const w = gd({set [name](v) { o.call(this, f(v)) }}, name).set; mask(w, 'set ' + name);\n" \
	"      dp(P, name, {get: d.get, set: w, enumerable: d.enumerable, configurable: d.configurable}) };\n" \
	"    for (const n of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D']) wrapS(P(n), 'font', font);\n" \
	"    const SD = P('CSSStyleDeclaration');\n" \
	"    /* (Chromium 158 has an element's style properties as named properties, on no prototype: an accessor of the same name on\n" \
	"       CSSStyleDeclaration's prototype is reached first, and gives and takes the value through the declaration's own methods) */\n" \
	"    const gpv = SD && SD.getPropertyValue, spr = SD && SD.setProperty;\n" \
	"    const css = (name, cn, f) => { if (gd(SD, name)) return wrapS(SD, name, f);\n" \
	"      const g = gd({get [name]() { return gpv.call(this, cn) }}, name).get, st = gd({set [name](v) { spr.call(this, cn, f(v == null ? '' : String(v))) }}, name).set;\n" \
	"      mask(g, 'get ' + name); mask(st, 'set ' + name); dp(SD, name, {get: g, set: st, enumerable: true, configurable: true}) };\n" \
	"    if (SD && gpv && spr) { css('fontFamily', 'font-family', fam); css('font-family', 'font-family', fam); css('font', 'font', font); wrapS(SD, 'cssText', decl);\n" \
	"      wrapM(SD, 'setProperty', function (a, o) { const n = String(a[0]).trim().toLowerCase(); if (a.length > 1 && (n === 'font-family' || n === 'font')) { a = a.slice(); a[1] = n === 'font' ? font(String(a[1])) : fam(String(a[1])) } return o.apply(this, a) }) }\n" \
	"    for (const n of ['HTMLElement', 'SVGElement', 'MathMLElement']) wrapS(P(n), 'style', decl);\n" \
	"    const EP = P('Element');\n" \
	"    wrapM(EP, 'setAttribute', function (a, o) { if (a.length > 1 && String(a[0]).toLowerCase() === 'style' && typeof a[1] == 'string') { a = a.slice(); a[1] = decl(a[1]) } return o.apply(this, a) });\n" \
	"    wrapM(EP, 'setAttributeNS', function (a, o) { if (a.length > 2 && !a[0] && String(a[1]).toLowerCase() === 'style' && typeof a[2] == 'string') { a = a.slice(); a[2] = decl(a[2]) } return o.apply(this, a) });\n" \
	"    const SS = P('CSSStyleSheet');\n" \
	"    for (const n of ['insertRule', 'replace', 'replaceSync']) wrapM(SS, n, function (a, o) { if (typeof a[0] == 'string') { a = a.slice(); a[0] = decl(a[0]) } return o.apply(this, a) });\n" \
	"    for (const n of ['check', 'load']) wrapM(P('FontFaceSet'), n, function (a, o) { if (typeof a[0] == 'string') { a = a.slice(); a[0] = font(a[0]) } return o.apply(this, a) });\n" \
	"    const OF = G.FontFace;\n" \
	"    if (typeof OF == 'function' && !NAT.has(OF)) { const loc = (v) => typeof v == 'string' ? v.replace(/local\\(\\s*(['\"]?)([^'\")]*)\\1\\s*\\)/gi, (a, q, n) => okN(nm(n)) ? a : 'local(\"rudolf-none\")') : v;\n" \
	"      const RF = {FontFace: function (...a) { if (!new.target) return OF.apply(this, a); if (a.length > 1) { a = a.slice(); a[1] = loc(a[1]) } return Reflect.construct(OF, a, new.target) }}.FontFace;\n" \
	"      RF.prototype = OF.prototype; dp(RF, 'length', {value: OF.length}); mask(RF, 'FontFace');\n" \
	"      try { O.setPrototypeOf(RF, O.getPrototypeOf(OF)); dp(OF.prototype, 'constructor', {value: RF, writable: true, configurable: true, enumerable: false}) } catch (e) {}\n" \
	"      dp(G, 'FontFace', {value: RF, writable: true, configurable: true, enumerable: false}) }\n" \
	"  }\n" \
	"\n" \
	"  /* ---- Tor windows: the screen is the window (letterboxed by the shell to steps of 200 x 100), at 0, 0 */\n" \
	"  if (TOR && G.document) { const SP = P('Screen'), iw = () => G.innerWidth, ih = () => G.innerHeight;\n" \
	"    for (const [n, f] of [['width', iw], ['availWidth', iw], ['height', ih], ['availHeight', ih], ['availLeft', () => 0], ['availTop', () => 0]])\n" \
	"      wrapG(SP, n, function (o) { o.call(this); return f() });\n" \
	"    const WP = gd(G, 'outerWidth') ? G : P('Window');\n" \
	"    for (const [n, f] of [['outerWidth', iw], ['outerHeight', ih], ['screenX', () => 0], ['screenY', () => 0], ['screenLeft', () => 0], ['screenTop', () => 0]])\n" \
	"      wrapG(WP, n, function (o) { o.call(this); return f() }) }\n" \
	"\n" \
	"  /* ---- WebRTC (Lite): candidates that name this computer's own addresses are not given to the page */\n" \
	"  if (c.rtc) for (const n of ['RTCPeerConnection', 'webkitRTCPeerConnection']) { const OP = G[n]; if (typeof OP != 'function' || NAT.has(OP)) continue;\n" \
	"    const host = (s) => / typ host( |$)/.test(String(s || ''));\n" \
	"    const sdp = (d) => d && d.sdp && /a=candidate:/.test(d.sdp) ? new G.RTCSessionDescription({type: d.type, sdp: d.sdp.split(/\\r?\\n/).filter((l) => !(/^a=candidate:/.test(l) && host(l))).join('\\r\\n')}) : d;\n" \
	"    const RP = {[n]: function (...a) { if (!new.target) return OP.apply(this, a); const pc = Reflect.construct(OP, a, new.target);\n" \
	"      pc.addEventListener('icecandidate', (e) => { if (e.candidate && host(e.candidate.candidate)) e.stopImmediatePropagation() }); return pc }}[n];\n" \
	"    RP.prototype = OP.prototype; dp(RP, 'length', {value: OP.length}); mask(RP, n);\n" \
	"    for (const d of ['localDescription', 'currentLocalDescription', 'pendingLocalDescription']) wrapG(OP.prototype, d, function (o) { return sdp(o.call(this)) });\n" \
	"    try { O.setPrototypeOf(RP, O.getPrototypeOf(OP)); dp(OP.prototype, 'constructor', {value: RP, writable: true, configurable: true, enumerable: false}) } catch (e) {}\n" \
	"    dp(G, n, {value: RP, writable: true, configurable: true, enumerable: false}) }\n" \
	"\n" \
	"  /* ---- workers made from a blob of the page's: the same function first, with this site's key, in a blob of its own made from\n" \
	"     the page's (nothing is read or fetched: no policy is asked), whose address is let go at once */\n" \
	"  let SRC = ''; const U = G.URL, BL = G.Blob, BLOBS = new Map();\n" \
	"  const mkURL = U && U.createObjectURL, rvURL = U && U.revokeObjectURL;\n" \
	"  if (mkURL && BL) { wrapM(U, 'createObjectURL', function (a, o) { const u = o.apply(this, a); try { if (a[0] instanceof BL) BLOBS.set(u, a[0]) } catch (e) {} return u });\n" \
	"    wrapM(U, 'revokeObjectURL', function (a, o) { BLOBS.delete(String(a[0])); return o.apply(this, a) }) }\n" \
	"  for (const n of ['Worker']) { const OW = G[n]; if (typeof OW != 'function' || NAT.has(OW) || !BL || !mkURL) continue;\n" \
	"    const RW = {[n]: function (...a) { if (!new.target) return OW.apply(this, a); let made = null;\n" \
	"      try { const b = BLOBS.get(String(a[0])); if (b && !(G.TrustedScriptURL && a[0] instanceof G.TrustedScriptURL)) made = mkURL(new BL(['(' + (SRC = SRC || FTS.call(rudolfFp)) + ')(self,' + JSON.stringify({m: M, k: K, rtc: c.rtc, v: V, a: A}) + ');\\n', b], {type: 'text/javascript'})) } catch (e) { made = null }\n" \
	"      if (!made) return Reflect.construct(OW, a, new.target);\n" \
	"      try { return Reflect.construct(OW, [made].concat(a.slice(1)), new.target) } finally { try { rvURL(made) } catch (e) {} } }}[n];\n" \
	"    RW.prototype = OW.prototype; dp(RW, 'length', {value: OW.length}); mask(RW, n);\n" \
	"    try { O.setPrototypeOf(RW, O.getPrototypeOf(OW)); dp(OW.prototype, 'constructor', {value: RW, writable: true, configurable: true, enumerable: false}) } catch (e) {}\n" \
	"    dp(G, n, {value: RW, writable: true, configurable: true, enumerable: false}) }\n" \
	"\n" \
	"  /* ---- a same-origin frame's window, reached from here before its own script ran (a new about:blank frame): the same */\n" \
	"  const DONE = new WeakSet(); DONE.add(G);\n" \
	"  const sub = (w) => { try { if (!w || DONE.has(w)) return; void w.document; DONE.add(w); rudolfFp(w, {m: M, k: K, rtc: c.rtc, v: V, a: A}, NAT) } catch (e) {} };\n" \
	"  for (const n of ['HTMLIFrameElement', 'HTMLFrameElement', 'HTMLObjectElement']) { const FP = P(n);\n" \
	"    wrapG(FP, 'contentWindow', function (o) { const w = o.call(this); sub(w); return w });\n" \
	"    wrapG(FP, 'contentDocument', function (o) { const d = o.call(this); if (d) sub(d.defaultView); return d }) }\n" \
	"  return c;\n" \
	"})\n"
#endif
