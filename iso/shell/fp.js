/* Rudolf OS: Oracle's fingerprinting protection (docs/plan-1.6.4.md Part 17, items 3 and 4). GPL-2.0-or-later.
   One script, run before a page's own in the page's world, in every frame: the same function on both engines.
     Chromium (Oracle's real tabs, the shell's <controlledframe>s; Standard's and Native's Oracle and every Tor window): shell.js
       gives each tab a content script (its isolated world, document start, every frame) that works out this frame's key with
       RUDOLF_FP(null, {K, m}) and puts the function into the page's world as a <script> whose text is always the same, with the
       key in an attribute it takes and removes before anything of the page runs. The shell adds that text's hash to a page's
       Content-Security-Policy (only that one script: nothing else of the page's policy changes), so a site's policy does not stop it.
     Lite (rudolf-webkit): a user script in the page's world at document start in every frame, made by iso/systools/mkfph.py
       (iso/sys/rudolf-fp.h) from this file: RUDOLF_FP(self, {K, m, rtc: 1}).
   c: {m, K} or {m, k}
     m   'std'     Standard, normal and private windows: small changes, the same for a site (its registrable domain, the top
                   frame's: a tracker's frame on two sites sees two answers) in one session, different elsewhere
         'tor'     Tor windows: the same answers in every Rudolf OS Tor window (blank canvas and WebGL readback, fixed strings
                   and numbers, the screen the window's size, en-US)
         'strict'  Standard plus blank canvas, WebGL and audio readback, and the fonts a page can find limited to Rudolf OS's
                   own bundled set and the page's own web fonts (item 5)
         'off'     nothing
     K   the window's key (a session's, a private window's own): the site's key k is worked out here from it, never given to
         the page: with G null only that is done, and {m, k} is returned (the shell's content script)
     d   (with K; item 5) the account's setting for every site: 'std' (the default), 'strict' or 'off'
     off (with K; item 5) the sites the account set to Off (registrable domains, as siteOf names them): the real values there
         d and off choose m for the top frame's site and go no further: the page never sees them. A Tor window ('tor') ignores both.
     k   the site's key itself (a worker's copy, a frame's own)
     rtc 1: no address of this computer in WebRTC's candidates (Lite; Chromium's own policy does it there, item 2)
     v   1: the account's "Prefer video formats the graphics card can play" setting is on (1.6.4 Part 21, item 12)
     a   1: this computer's graphics card decodes AV1 (read once from Chromium's GPU information); 0: it does not
   (with v and no a, or with v and any protection on (std, strict, tor), the page is told AV1 cannot be played: with
   protection on the answer is the same on every computer, whatever the card, so a site learns only that the setting
   is on; with v off nothing changes. See the AV1 block below.)
   What it cannot reach is written in the plan (Part 17, item 3): workers started from a site's own file (or, on a page that
   requires Trusted Types, from a trusted address), shared and service workers, a new same-origin frame's window reached through frames[i] before its own script ran, a WebGL function taken from its
   interface before the page's first WebGL context and before the page was first idle, and what CSS alone measures. */
self.RUDOLF_FP = function rudolfFp(G, c, NAT0) {
  'use strict';
  /* cyrb53, both halves: the same numbers in every engine */
  const H = (s) => { s = String(s); let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677) }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return [a >>> 0, b >>> 0] };
  const hex = (p) => p.map((x) => x.toString(16).padStart(8, '0')).join('');
  /* the site a host belongs to (as Oracle's blocker and site settings name it): mail.example.co.uk is example.co.uk */
  const SLD2 = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'co.nz', 'co.jp', 'ne.jp', 'or.jp', 'co.kr', 'com.br', 'com.mx',
    'com.ar', 'com.cn', 'com.tw', 'com.tr', 'co.in', 'co.za', 'com.sg', 'com.hk', 'co.il']);
  const siteOf = (h) => { const p = String(h || '').split('.'); if (p.length <= 2 || /^\d+$/.test(p[p.length - 1]) || /:/.test(h)) return h;
    const l2 = p.slice(-2).join('.'); return SLD2.has(l2) ? p.slice(-3).join('.') : l2 };
  /* the top frame's site: its origin is the last of the frame's ancestors' (an iframe of another site cannot read top's address) */
  const topSite = (W) => { let o = ''; try { const a = W.location.ancestorOrigins; o = a && a.length ? a[a.length - 1] : W.origin } catch (e) { o = '' }
    if (!o || o === 'null') return 'null'; try { return siteOf(new URL(o).hostname.toLowerCase()) } catch (e) { return 'null' } };
  /* (item 5) the account's setting, given with the window's key (never to the page): d the mode for every site (std, strict or
     off), off the sites set to Off (registrable domains); worked out here for the top frame's site, so the page gets only {m, k}:
     Off is nothing at all (no key either; only with the AV1 setting on and no AV1 decoder does it get the site's private
     key, for the native-look marker, which the page never sees), and a Tor window's mode is never changed by it */
  if (c && c.K) { const W = G || self, ts = topSite(W); let m = c.m;
    if (m !== 'tor') { const off = Array.isArray(c.off) && c.off.some((x) => siteOf(String(x).toLowerCase()) === ts);
      m = off || c.d === 'off' ? 'off' : c.d === 'strict' ? 'strict' : m }
    const v = c.v ? 1 : 0, a = c.a ? 1 : 0, k = hex(H(c.K + '|' + ts)) + hex(H(ts + '|' + c.K));
    c = m === 'off' ? (v && !a ? {m, k, v, a} : {m, v, a}) : {m, k, rtc: c.rtc, v, a}; if (!G) return c }
  if (!G || !c || !c.m) return c;
  const M = c.m, TOR = M === 'tor', BLANK = TOR || M === 'strict', K = String(c.k || 'tor');
  /* (a Tor window never takes the setting: every Tor window gives the browser's own answers, whatever the account chose) */
  const V = c.v && !TOR ? 1 : 0, A = c.a ? 1 : 0;
  /* (1.6.4 Part 21, item 12) with the setting off nothing changes; with it on, AV1 is said not to play when the card has no
     AV1 decoder, and also when protection is on (std, strict), so with protection on every computer gives the same
     answer, whatever the card: a site learns only that this setting is on */
  const AV1 = V && (!A || M !== 'off');
  if (M === 'off' && !AV1) return c;
  /* a generator for one purpose: the same numbers for the same site, purpose and input */
  const rng = (tag) => { let s = H(K + '|' + tag)[0]; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) } };
  const O = Object, dp = O.defineProperty, gd = O.getOwnPropertyDescriptor;
  /* our functions say what a browser's own say: "function NAME() { [native code] }" */
  /* once a realm: a realm that has it already (its own script and a parent's reach into a new frame) answers this frame's mark,
     a symbol named from the site's key, given to its toString, with the names of its functions (shared, so each says "native") */
  const FPR = G.Function && G.Function.prototype; if (!FPR) return c;
  const MARK = Symbol.for('rfp' + hex(H(K + '|mark'))), had = (F) => { try { return F.toString.call(MARK) } catch (e) { return null } };
  if (had(FPR)) return c;
  const FTS = FPR.toString, NAT = NAT0 instanceof WeakMap ? NAT0 : new WeakMap();
  const mask = (f, name) => { NAT.set(f, 'function ' + name + '() { [native code] }'); return f };
  { const d = gd(FPR, 'toString'); const w = {toString() { if (this === MARK) return NAT; const n = NAT.get(this); return n !== undefined ? n : FTS.call(this) }}.toString;
    mask(w, 'toString'); dp(FPR, 'toString', {value: w, writable: d.writable, enumerable: d.enumerable, configurable: d.configurable}) }
  const wrapM = (P, name, f) => { const d = P && gd(P, name); if (!d || typeof d.value != 'function') return null; const o = d.value;
    const w = {[name](...a) { return f.call(this, a, o) }}[name]; dp(w, 'length', {value: o.length}); mask(w, name);
    dp(P, name, {value: w, writable: d.writable, enumerable: d.enumerable, configurable: d.configurable}); return o };
  const wrapG = (P, name, f) => { const d = P && gd(P, name); if (!d || typeof d.get != 'function') return null; const o = d.get;
    const w = gd({get [name]() { return f.call(this, o) }}, name).get; mask(w, 'get ' + name);
    dp(P, name, {get: w, set: d.set, enumerable: d.enumerable, configurable: d.configurable}); return o };
  const P = (n) => G[n] && G[n].prototype;

  /* ---- (1.6.4 Part 21, item 12) AV1: with AV1 on, the three answers say no for any type whose codecs name av01 (vp09 and
     avc1 are left as the browser gives them); the wrappers keep their native look through mask and wrapM above */
  if (AV1) {
    /* DOMString conversion, as the browser does it (a new String(...) or another object is converted); an object whose
       conversion throws is left to the browser, which throws the same error */
    const asStr = (t) => { if (typeof t == 'symbol') return null; try { return String(t) } catch (e) { return null } };
    const isAv1 = (t) => { const s = asStr(t); return s !== null && /\bav01\b/i.test(s) };
    const arg = (a) => { if (!a.length || typeof a[0] == 'string') return a; const s = asStr(a[0]); if (s === null) return a;
      const b = a.slice(); b[0] = s; return b };
    const MS = G.MediaSource;
    /* (the browser is always asked first, so its own checks stay: a call on something that is not a media element still throws
       "Illegal invocation", and a configuration the browser refuses is still refused; only an AV1 answer is then changed) */
    if (MS) wrapM(MS, 'isTypeSupported', function (a, o) { a = arg(a); const r = o.apply(this, a); return isAv1(a[0]) ? false : r });
    wrapM(P('HTMLMediaElement'), 'canPlayType', function (a, o) { a = arg(a); const r = o.apply(this, a); return isAv1(a[0]) ? '' : r });
    wrapM(P('MediaCapabilities'), 'decodingInfo', function (a, o) {
      const p = o.apply(this, a), cfg = a[0]; let av = false;
      try { av = !!(cfg && cfg.video && isAv1(cfg.video.contentType)) } catch (e) { av = false }
      return av ? p.then(() => ({powerEfficient: false, smooth: false, supported: false, keySystemAccess: null})) : p });
    /* WebCodecs gives the same answer (else a site compares the two; with hardwareAcceleration "prefer-hardware" it would also
       tell the card's own AV1 decoder): the browser's answer, its keys in its order, with supported false */
    const VD = G.VideoDecoder;
    if (VD) wrapM(VD, 'isConfigSupported', function (a, o) {
      const p = o.apply(this, a), cfg = a[0]; let av = false;
      try { av = !!(cfg && typeof cfg.codec != 'symbol' && /^av01\b/i.test(String(cfg.codec))) } catch (e) { av = false }
      return av ? p.then((r) => { const x = {}; for (const k of Object.keys(r)) x[k] = k === 'supported' ? false : r[k]; return x }) : p });
  }
  if (M === 'off') {
    /* (AV1 on and no AV1 decoder: protection is off, but a new same-origin frame reached before its own script still gets
       the AV1 answers; no other protection is added here) */
    const DONE = new WeakSet(); DONE.add(G);
    const sub = (w) => { try { if (!w || DONE.has(w)) return; void w.document; DONE.add(w); rudolfFp(w, {m: M, k: K, v: V, a: A}, NAT) } catch (e) {} };
    for (const n of ['HTMLIFrameElement', 'HTMLFrameElement', 'HTMLObjectElement']) { const FP = P(n);
      wrapG(FP, 'contentWindow', function (o) { const w = o.call(this); sub(w); return w });
      wrapG(FP, 'contentDocument', function (o) { const d = o.call(this); if (d) sub(d.defaultView); return d }) }
    return c;
  }

  /* ---- canvas: a few pixels' lowest bits, where the picture has something (a blank canvas stays blank), chosen from the
     picture itself and the site's key: the same picture gives the same answer, a known picture tells nothing of another */
  const px = (d, tag) => { const n = d.length >> 2; if (!n) return; let h = 0x811c9dc5; const st = d.length > 4194304 ? 7 : 1;
    for (let i = 0; i < d.length; i += st) h = Math.imul(h ^ d[i], 16777619);
    const r = rng(tag + (h >>> 0) + ':' + n); let want = Math.min(n, 6 + Math.ceil(n / 4096)), tries = want * 8;
    while (want > 0 && tries-- > 0) { const p = r() % n; if (d[p * 4 + 3] === 0) continue; d[p * 4 + (r() % 3)] ^= 1; want-- } };
  const C2 = P('CanvasRenderingContext2D'), OC2 = P('OffscreenCanvasRenderingContext2D'), OC = G.OffscreenCanvas;
  const gid = C2 && C2.getImageData, ogid = OC2 && OC2.getImageData;
  const getID = function (a, o) { const r = o.apply(this, a); if (BLANK) r.data.fill(255); else px(r.data, 'c'); return r };
  wrapM(C2, 'getImageData', getID); wrapM(OC2, 'getImageData', getID);
  /* a copy of a canvas with the changed pixels (or white), for its encoders */
  const copy = (cv, w, h, html) => { let s;
    if (html) { s = (cv.ownerDocument || G.document).createElement('canvas'); s.width = w; s.height = h } else s = new OC(w, h);
    const x = s.getContext('2d'); if (BLANK) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); return s }
    x.drawImage(cv, 0, 0); const id = (html ? gid : ogid || gid).call(x, 0, 0, w, h); px(id.data, 'c'); x.putImageData(id, 0, 0); return s };
  const enc = (html) => function (a, o) { const w = this.width, h = this.height; if (!w || !h) return o.apply(this, a); let s;
    try { if (BLANK) { const t = html ? (this.ownerDocument || G.document).createElement('canvas') : new OC(1, 1); t.width = t.height = 1;
      const x = t.getContext('2d'); x.drawImage(this, 0, 0); (html ? gid : ogid || gid).call(x, 0, 0, 1, 1) }   /* (a canvas another site drew on still refuses) */
      s = copy(this, w, h, html) } catch (e) { return o.apply(this, a) }
    return o.apply(s, a) };
  const HC = P('HTMLCanvasElement'); wrapM(HC, 'toDataURL', enc(true)); wrapM(HC, 'toBlob', enc(true));
  if (OC) wrapM(OC.prototype, 'convertToBlob', enc(false));

  /* ---- WebGL: readPixels the same way; the graphics card's names said as its family only */
  const fam = (s) => /nvidia|geforce|quadro|tesla|\brtx|\bgtx/i.test(s) ? 'NVIDIA' : /\bamd\b|radeon|\bati\b/i.test(s) ? 'AMD' : /intel/i.test(s) ? 'Intel'
    : /apple/i.test(s) ? 'Apple' : /mali|\barm\b/i.test(s) ? 'ARM' : /adreno|qualcomm/i.test(s) ? 'Qualcomm' : /powervr|imagination/i.test(s) ? 'Imagination'
    : /swiftshader|llvmpipe|softpipe|lavapipe|software/i.test(s) ? 'Software' : 'Other';
  const api = (s) => /vulkan/i.test(s) ? 'Vulkan' : /opengl es/i.test(s) ? 'OpenGL ES' : /opengl/i.test(s) ? 'OpenGL' : /d3d|direct3d/i.test(s) ? 'Direct3D11' : 'OpenGL';
  const glStr = (p, r, rn) => { if (typeof r != 'string') return r; if (/^Apple (Inc\.|GPU)$/.test(r)) return r;
    if (TOR) return p === 0x9245 ? 'Google Inc.' : 'ANGLE (Rudolf OS, WebGL, OpenGL)';
    return p === 0x9245 ? 'Google Inc. (' + fam(String(rn)) + ')' : 'ANGLE (' + fam(r) + ', ' + fam(r) + ' graphics, ' + api(r) + ')' };
  /* (changed at the realm's first WebGL context, or once the page is idle, whichever is first: Chromium makes these two interfaces
     only when they are first reached, and making them was most of what this script cost a page that has no WebGL) */
  let glOn = false;
  const gl = () => { if (glOn) return; glOn = true;
  for (const n of ['WebGLRenderingContext', 'WebGL2RenderingContext']) { const GP = P(n); if (!GP) continue;
    wrapM(GP, 'readPixels', function (a, o) { const r = o.apply(this, a); const b = a[6];
      if (a[4] === 0x1908 && a[5] === 0x1401 && b && ArrayBuffer.isView(b) && b.BYTES_PER_ELEMENT === 1) {
        const off = typeof a[7] == 'number' ? a[7] : 0, len = Math.min(b.byteLength - off, Math.max(0, (a[2] * a[3] * 4) | 0));
        if (len > 0) { const v = new Uint8Array(b.buffer, b.byteOffset + off, len); if (BLANK) v.fill(255); else px(v, 'g') } }
      return r });
    wrapM(GP, 'getParameter', function (a, o) { const r = o.apply(this, a); if (a[0] !== 0x9245 && a[0] !== 0x9246) return r;
      let rn = r; if (a[0] === 0x9245) try { rn = o.call(this, 0x9246) || r } catch (e) {} return glStr(a[0], r, rn) }) } };
  const getCtx = function (a, o) { const r = o.apply(this, a); if (r && !glOn && typeof r.readPixels == 'function') gl(); return r };
  wrapM(HC, 'getContext', getCtx); if (OC) wrapM(OC.prototype, 'getContext', getCtx);
  try { const ric = G.requestIdleCallback; if (typeof ric == 'function') ric.call(G, gl, {timeout: 1000}); else G.setTimeout(gl, 0) } catch (e) { gl() }

  /* ---- audio: what is rendered off-line (and an analyser's numbers) scaled by one part in about ten million, once a buffer;
     Strict: silence. (Tor windows: the real rendering, which the same Chromium gives alike) */
  const ABP = P('AudioBuffer'), gcd = ABP && ABP.getChannelData, ADONE = new WeakSet();
  const aE = 1 + ((rng('a')() % 997) + 1) * 1e-7;
  const aud = (b) => { if (TOR || !b || !gcd || ADONE.has(b)) return; ADONE.add(b);
    for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = gcd.call(b, ch); if (M === 'strict') d.fill(0); else for (let i = 0; i < d.length; i++) d[i] *= aE } };
  for (const n of ['OfflineAudioContext', 'webkitOfflineAudioContext']) wrapM(P(n), 'startRendering', function (a, o) {
    const p = o.apply(this, a); return p && typeof p.then == 'function' ? p.then((b) => { aud(b); return b }) : p });
  wrapG(P('OfflineAudioCompletionEvent'), 'renderedBuffer', function (o) { const b = o.call(this); aud(b); return b });
  if (!TOR) for (const n of ['getFloatFrequencyData', 'getFloatTimeDomainData']) wrapM(P('AnalyserNode'), n, function (a, o) {
    const r = o.apply(this, a); const d = a[0]; if (d && d.length) { if (M === 'strict') d.fill(n === 'getFloatFrequencyData' ? -Infinity : 0); else for (let i = 0; i < d.length; i++) d[i] *= aE } return r });

  /* ---- navigator: processors 2, 4 or 8 (never more than the real number), memory at most 8 GB; Tor: 2 and 8, en-US */
  const NP = P('Navigator') || P('WorkerNavigator'), nav = G.navigator;
  const pick = (tag, real, l) => { const o = l.filter((v) => v <= real); return o.length ? o[rng(tag)() % o.length] : real };
  const hcd = NP && gd(NP, 'hardwareConcurrency'); if (hcd && hcd.get && nav) { const real = hcd.get.call(nav); const v = TOR ? 2 : pick('hc', real, [2, 4, 8]);
    wrapG(NP, 'hardwareConcurrency', function (o) { o.call(this); return v }) }
  const dmd = NP && gd(NP, 'deviceMemory'); if (dmd && dmd.get && nav) { const real = dmd.get.call(nav); const v = TOR ? 8 : pick('dm', Math.min(8, real), [2, 4, 8]);
    wrapG(NP, 'deviceMemory', function (o) { o.call(this); return v }) }
  if (TOR && NP) { const L = O.freeze(['en-US', 'en']); wrapG(NP, 'language', function (o) { o.call(this); return 'en-US' }); wrapG(NP, 'languages', function (o) { o.call(this); return L }) }
  /* media devices' names: none until the page has been given the camera or the microphone */
  let given = false; const MDP = P('MediaDevices');
  wrapM(MDP, 'getUserMedia', function (a, o) { return o.apply(this, a).then((s) => { given = true; return s }) });
  const MIP = P('MediaDeviceInfo'); wrapG(MIP, 'label', function (o) { const l = o.call(this); return given ? l : '' });
  wrapM(MIP, 'toJSON', function (a, o) { const j = o.apply(this, a); if (!given && j && typeof j == 'object') j.label = ''; return j });

  /* ---- Strict: the fonts a page can find, limited to Rudolf OS's own bundled set (the same on every Rudolf OS: DejaVu, Liberation,
     Noto, FreeSans and FreeSerif, Twemoji) and the page's own web fonts; any other family a page names (the fonts an account or a
     program installed) is asked for as one that is not there. Reached: a canvas's font (measureText), an element's style (fontFamily,
     font, setProperty, cssText, the style attribute and property), a style sheet's insertRule and replace, document.fonts' check and
     load, and a FontFace's local() sources. Not reached (written in the plan): style sheets and style attributes in the page's HTML
     and its <style> elements' text, which CSS alone measures. */
  if (M === 'strict') {
    const GEN = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-(serif|sans-serif|monospace|rounded)|emoji|math|fangsong|inherit|initial|unset|revert|revert-layer|-webkit-[a-z-]+|var\(.*)$/;
    const OWN = /^(dejavu|liberation|noto|freesans|freeserif|free (sans|serif)|twemoji)( |$)/;
    const nm = (f) => String(f).trim().replace(/^(['"])(.*)\1$/, '$2').replace(/\\(.)/g, '$1').replace(/\s+/g, ' ').toLowerCase();
    const okN = (n) => !n || GEN.test(n) || OWN.test(n);
    const webF = () => { const w = new Set(); try { const fs = G.document ? G.document.fonts : G.fonts; if (fs) fs.forEach((x) => w.add(nm(x.family))) } catch (e) {} return w };
    const split = (v) => { const o = []; let cur = '', q = '';
      for (const ch of v) { if (q) { cur += ch; if (ch === q) q = '' } else if (ch === '"' || ch === "'") { q = ch; cur += ch } else if (ch === ',') { o.push(cur); cur = '' } else cur += ch }
      o.push(cur); return o };
    const fam = (v) => { if (typeof v != 'string' || !v || /\(/.test(v) && !/^\s*var\(/.test(v)) return v; let w = null;
      return split(v).map((f) => { const n = nm(f); if (okN(n)) return f; w = w || webF(); return w.has(n) ? f : (/^\s/.test(f) ? ' ' : '') + '"rudolf-none"' }).join(',') };
    const SZ = /^(.*?(?:^|\s)(?:[\d.]+(?:px|pt|pc|in|cm|mm|q|em|rem|ex|ch|lh|vw|vh|vmin|vmax|%)|xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|larger|smaller)(?:\s*\/\s*\S+)?\s+)(\S.*)$/i;
    const font = (v) => { if (typeof v != 'string') return v; const m = SZ.exec(v); return m ? m[1] + fam(m[2]) : v };
    const decl = (v) => typeof v == 'string' && /font/i.test(v) ? v.replace(/(^|[;{\s])(font-family|font)(\s*:\s*)([^;!}]*)/gi, (a, p, n, s, x) => p + n + s + (n.toLowerCase() === 'font' ? font(x) : fam(x))) : v;
    const wrapS = (P, name, f) => { const d = P && gd(P, name); if (!d || typeof d.set != 'function') return; const o = d.set;
      const w = gd({set [name](v) { o.call(this, f(v)) }}, name).set; mask(w, 'set ' + name);
      dp(P, name, {get: d.get, set: w, enumerable: d.enumerable, configurable: d.configurable}) };
    for (const n of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D']) wrapS(P(n), 'font', font);
    const SD = P('CSSStyleDeclaration');
    /* (Chromium 158 has an element's style properties as named properties, on no prototype: an accessor of the same name on
       CSSStyleDeclaration's prototype is reached first, and gives and takes the value through the declaration's own methods) */
    const gpv = SD && SD.getPropertyValue, spr = SD && SD.setProperty;
    const css = (name, cn, f) => { if (gd(SD, name)) return wrapS(SD, name, f);
      const g = gd({get [name]() { return gpv.call(this, cn) }}, name).get, st = gd({set [name](v) { spr.call(this, cn, f(v == null ? '' : String(v))) }}, name).set;
      mask(g, 'get ' + name); mask(st, 'set ' + name); dp(SD, name, {get: g, set: st, enumerable: true, configurable: true}) };
    if (SD && gpv && spr) { css('fontFamily', 'font-family', fam); css('font-family', 'font-family', fam); css('font', 'font', font); wrapS(SD, 'cssText', decl);
      wrapM(SD, 'setProperty', function (a, o) { const n = String(a[0]).trim().toLowerCase(); if (a.length > 1 && (n === 'font-family' || n === 'font')) { a = a.slice(); a[1] = n === 'font' ? font(String(a[1])) : fam(String(a[1])) } return o.apply(this, a) }) }
    for (const n of ['HTMLElement', 'SVGElement', 'MathMLElement']) wrapS(P(n), 'style', decl);
    const EP = P('Element');
    wrapM(EP, 'setAttribute', function (a, o) { if (a.length > 1 && String(a[0]).toLowerCase() === 'style' && typeof a[1] == 'string') { a = a.slice(); a[1] = decl(a[1]) } return o.apply(this, a) });
    wrapM(EP, 'setAttributeNS', function (a, o) { if (a.length > 2 && !a[0] && String(a[1]).toLowerCase() === 'style' && typeof a[2] == 'string') { a = a.slice(); a[2] = decl(a[2]) } return o.apply(this, a) });
    const SS = P('CSSStyleSheet');
    for (const n of ['insertRule', 'replace', 'replaceSync']) wrapM(SS, n, function (a, o) { if (typeof a[0] == 'string') { a = a.slice(); a[0] = decl(a[0]) } return o.apply(this, a) });
    for (const n of ['check', 'load']) wrapM(P('FontFaceSet'), n, function (a, o) { if (typeof a[0] == 'string') { a = a.slice(); a[0] = font(a[0]) } return o.apply(this, a) });
    const OF = G.FontFace;
    if (typeof OF == 'function' && !NAT.has(OF)) { const loc = (v) => typeof v == 'string' ? v.replace(/local\(\s*(['"]?)([^'")]*)\1\s*\)/gi, (a, q, n) => okN(nm(n)) ? a : 'local("rudolf-none")') : v;
      const RF = {FontFace: function (...a) { if (!new.target) return OF.apply(this, a); if (a.length > 1) { a = a.slice(); a[1] = loc(a[1]) } return Reflect.construct(OF, a, new.target) }}.FontFace;
      RF.prototype = OF.prototype; dp(RF, 'length', {value: OF.length}); mask(RF, 'FontFace');
      try { O.setPrototypeOf(RF, O.getPrototypeOf(OF)); dp(OF.prototype, 'constructor', {value: RF, writable: true, configurable: true, enumerable: false}) } catch (e) {}
      dp(G, 'FontFace', {value: RF, writable: true, configurable: true, enumerable: false}) }
  }

  /* ---- Tor windows: the screen is the window (letterboxed by the shell to steps of 200 x 100), at 0, 0 */
  if (TOR && G.document) { const SP = P('Screen'), iw = () => G.innerWidth, ih = () => G.innerHeight;
    for (const [n, f] of [['width', iw], ['availWidth', iw], ['height', ih], ['availHeight', ih], ['availLeft', () => 0], ['availTop', () => 0]])
      wrapG(SP, n, function (o) { o.call(this); return f() });
    const WP = gd(G, 'outerWidth') ? G : P('Window');
    for (const [n, f] of [['outerWidth', iw], ['outerHeight', ih], ['screenX', () => 0], ['screenY', () => 0], ['screenLeft', () => 0], ['screenTop', () => 0]])
      wrapG(WP, n, function (o) { o.call(this); return f() }) }

  /* ---- WebRTC (Lite): candidates that name this computer's own addresses are not given to the page */
  if (c.rtc) for (const n of ['RTCPeerConnection', 'webkitRTCPeerConnection']) { const OP = G[n]; if (typeof OP != 'function' || NAT.has(OP)) continue;
    const host = (s) => / typ host( |$)/.test(String(s || ''));
    const sdp = (d) => d && d.sdp && /a=candidate:/.test(d.sdp) ? new G.RTCSessionDescription({type: d.type, sdp: d.sdp.split(/\r?\n/).filter((l) => !(/^a=candidate:/.test(l) && host(l))).join('\r\n')}) : d;
    const RP = {[n]: function (...a) { if (!new.target) return OP.apply(this, a); const pc = Reflect.construct(OP, a, new.target);
      pc.addEventListener('icecandidate', (e) => { if (e.candidate && host(e.candidate.candidate)) e.stopImmediatePropagation() }); return pc }}[n];
    RP.prototype = OP.prototype; dp(RP, 'length', {value: OP.length}); mask(RP, n);
    for (const d of ['localDescription', 'currentLocalDescription', 'pendingLocalDescription']) wrapG(OP.prototype, d, function (o) { return sdp(o.call(this)) });
    try { O.setPrototypeOf(RP, O.getPrototypeOf(OP)); dp(OP.prototype, 'constructor', {value: RP, writable: true, configurable: true, enumerable: false}) } catch (e) {}
    dp(G, n, {value: RP, writable: true, configurable: true, enumerable: false}) }

  /* ---- workers made from a blob of the page's: the same function first, with this site's key, in a blob of its own made from
     the page's (nothing is read or fetched: no policy is asked), whose address is let go at once */
  let SRC = ''; const U = G.URL, BL = G.Blob, BLOBS = new Map();
  const mkURL = U && U.createObjectURL, rvURL = U && U.revokeObjectURL;
  if (mkURL && BL) { wrapM(U, 'createObjectURL', function (a, o) { const u = o.apply(this, a); try { if (a[0] instanceof BL) BLOBS.set(u, a[0]) } catch (e) {} return u });
    wrapM(U, 'revokeObjectURL', function (a, o) { BLOBS.delete(String(a[0])); return o.apply(this, a) }) }
  for (const n of ['Worker']) { const OW = G[n]; if (typeof OW != 'function' || NAT.has(OW) || !BL || !mkURL) continue;
    const RW = {[n]: function (...a) { if (!new.target) return OW.apply(this, a); let made = null;
      try { const b = BLOBS.get(String(a[0])); if (b && !(G.TrustedScriptURL && a[0] instanceof G.TrustedScriptURL)) made = mkURL(new BL(['(' + (SRC = SRC || FTS.call(rudolfFp)) + ')(self,' + JSON.stringify({m: M, k: K, rtc: c.rtc, v: V, a: A}) + ');\n', b], {type: 'text/javascript'})) } catch (e) { made = null }
      if (!made) return Reflect.construct(OW, a, new.target);
      try { return Reflect.construct(OW, [made].concat(a.slice(1)), new.target) } finally { try { rvURL(made) } catch (e) {} } }}[n];
    RW.prototype = OW.prototype; dp(RW, 'length', {value: OW.length}); mask(RW, n);
    try { O.setPrototypeOf(RW, O.getPrototypeOf(OW)); dp(OW.prototype, 'constructor', {value: RW, writable: true, configurable: true, enumerable: false}) } catch (e) {}
    dp(G, n, {value: RW, writable: true, configurable: true, enumerable: false}) }

  /* ---- a same-origin frame's window, reached from here before its own script ran (a new about:blank frame): the same */
  const DONE = new WeakSet(); DONE.add(G);
  const sub = (w) => { try { if (!w || DONE.has(w)) return; void w.document; DONE.add(w); rudolfFp(w, {m: M, k: K, rtc: c.rtc, v: V, a: A}, NAT) } catch (e) {} };
  for (const n of ['HTMLIFrameElement', 'HTMLFrameElement', 'HTMLObjectElement']) { const FP = P(n);
    wrapG(FP, 'contentWindow', function (o) { const w = o.call(this); sub(w); return w });
    wrapG(FP, 'contentDocument', function (o) { const d = o.call(this); if (d) sub(d.defaultView); return d }) }
  return c;
};
