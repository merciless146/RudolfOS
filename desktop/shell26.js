/* ===== V26 the Rudolf OS shell (1.2.0) =====
   On Rudolf OS 1.2 the desktop page runs inside the shell, an Isolated Web App (iso/shell) whose Controlled Frames
   give Oracle real browser tabs. The shell says hello after every load; SHELL is then its window, and
   shellAsk(op, data) sends it a request and resolves with its answer. Without the shell (older systems, a normal
   browser, or the session's fallback) SHELL stays null and everything works as before. ===== */
let SHELL = null, SHELL_VER = '', SHELL_N = 0, SHELL_ORIGIN = '', SHELL_CAPS = [];
/* the shell's address: isolated-app://<its ID>/ (the ID is published next to the shell's bundle) */
if (RD && RD.engine != 'webkit') fetch('/iwa/id').then(r => r.ok ? r.text() : '').then(t => { t = t.trim(); if (/^[a-z2-7]{56}$/.test(t)) SHELL_ORIGIN = 'isolated-app://' + t }).catch(() => {});
const SHELL_WAIT = new Map(), SHELL_LOG = [];   // SHELL_LOG: the shell's notes (what went wrong), for support
function shellSend(m) { if (SHELL) try { SHELL.postMessage(m, '*') } catch (e) {} }
function shellAsk(op, data) {
  if (!SHELL) return Promise.reject(new Error('no shell'));
  const id = ++SHELL_N;
  return new Promise((res, rej) => {
    const t = setTimeout(() => { SHELL_WAIT.delete(id); rej(new Error('the shell did not answer')) }, 5000);
    SHELL_WAIT.set(id, v => { clearTimeout(t); res(v) });
    shellSend(Object.assign({rudolfShell: op, id}, data || {}));
  });
}
addEventListener('message', e => {
  const m = e.data;
  if (!m || typeof m.rudolfShell != 'string' || e.source == null) return;
  if (!SHELL_ORIGIN || e.origin !== SHELL_ORIGIN) return;           // only Rudolf OS's own shell
  if (m.rudolfShell == 'hello') { if (!SHELL) fsStandIn(on => { SHELL_FS = on; try { window.__oaFs && window.__oaFs(on) } catch (x) {} return true }); SHELL = e.source; SHELL_VER = String(m.version || ''); SHELL_CAPS = Array.isArray(m.caps) ? m.caps.map(String) : []; document.documentElement.classList.add('inshell'); shellSend({rudolfShell: 'ready'}); if (typeof rtOn == 'function' && rtOn()) dispatchEvent(new Event('rudolf-shell')); return }
  if (m.rudolfShell == 'log') { SHELL_LOG.push(new Date().toISOString().slice(11, 19) + ' ' + String(m.m || '').slice(0, 500)); if (SHELL_LOG.length > 50) SHELL_LOG.shift(); return }
  if (m.id && SHELL_WAIT.has(m.id)) { SHELL_WAIT.get(m.id)(m); SHELL_WAIT.delete(m.id); return }
  if (m.rudolfShell == 'newwindow' && /^https?:/i.test(m.url || '')) { if (typeof webOpen == 'function') webOpen(m.url); return }
});

/* Chromium acts on Ctrl+W, Ctrl+T, Ctrl+N and Ctrl+Q before a page sees them (closing or quitting the desktop's
   window), so rudolf-display hands them to the desktop's window as Ctrl+F20..F23 (rudolf-display.c: desk_key).
   Here they become the keys the desktop's apps listen for again. Also on the plain desktop page (no shell). */
const DESK_SUB = {F20: ['w', 'KeyW'], F21: ['t', 'KeyT'], F22: ['n', 'KeyN'], F23: ['q', 'KeyQ']};
for (const type of ['keydown', 'keyup']) addEventListener(type, e => {
  // 1.5.6: Alt+F4 arrives as Alt+F20 (Chromium closed the desktop's window on Alt+F4): it closes the window in front
  const alt = !e.ctrlKey && e.altKey && e.isTrusted && e.code == 'F20';
  const s = alt ? ['F4', 'F4'] : e.ctrlKey && e.isTrusted && DESK_SUB[e.code]; if (!s) return;   // (the code: X may have no key name for F20..F23)
  e.preventDefault(); e.stopImmediatePropagation();
  (e.target || document).dispatchEvent(new KeyboardEvent(type, {key: e.shiftKey && !alt ? s[0].toUpperCase() : s[0], code: s[1], ctrlKey: !alt, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, repeat: e.repeat, bubbles: true, cancelable: true, composed: true}));
}, true);

/* fullscreen inside the shell. Controlled Frame does not let its page go fullscreen, but the shell's window already
   fills the screen, so the desktop gets a stand-in: requestFullscreen() makes the element fill the page,
   document.fullscreenElement and the fullscreenchange events behave as usual, and Esc leaves. While something is
   fullscreen, Oracle's real tabs are hidden (SHELL_FS). The same function as the shell's (iso/shell/shell.js). (1.5.9, 12.3c)
   Oracle's window on the native desktop is not the screen: there the page asks for its window's full screen (oneapp59.js __oaFs). */
let SHELL_FS = false;
function fsStandIn(notify) {
  if (window.__rudolfFs) return; window.__rudolfFs = 1;
  const D = Document.prototype, E = Element.prototype; let cur = null;
  const css = document.createElement('style');
  css.textContent = '.rudolf-fs{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;margin:0!important;padding:0!important;z-index:2147483647!important;transform:none!important;border:0!important;border-radius:0!important;box-sizing:border-box!important;background:#000}video.rudolf-fs{object-fit:contain!important}html.rudolf-fs-on,html.rudolf-fs-on body{overflow:hidden!important}';
  const fire = el => { for (const n of ['fullscreenchange', 'webkitfullscreenchange']) try { (el && el.isConnected ? el : document).dispatchEvent(new Event(n, {bubbles: true, composed: true})) } catch (e) {} };
  const enter = function () {
    const el = this;
    if (!(el instanceof Element)) return Promise.reject(new TypeError('Not an element'));
    if (cur !== el && !notify(true)) return Promise.reject(new TypeError('Permissions check failed'));
    if (!css.isConnected) (document.head || document.documentElement).appendChild(css);
    if (cur && cur !== el) cur.classList.remove('rudolf-fs');
    cur = el; el.classList.add('rudolf-fs'); document.documentElement.classList.add('rudolf-fs-on');
    setTimeout(() => fire(el), 0); return Promise.resolve();
  };
  const exit = function () {
    if (!cur) return Promise.reject(new TypeError('Document not active'));
    const el = cur; cur = null; el.classList.remove('rudolf-fs'); document.documentElement.classList.remove('rudolf-fs-on');
    notify(false); setTimeout(() => fire(el), 0); return Promise.resolve();
  };
  E.requestFullscreen = enter; E.webkitRequestFullscreen = E.webkitRequestFullScreen = function () { enter.call(this).catch(() => {}) };
  D.exitFullscreen = exit; D.webkitExitFullscreen = D.webkitCancelFullScreen = function () { exit.call(this).catch(() => {}) };
  for (const k of ['fullscreenElement', 'webkitFullscreenElement', 'webkitCurrentFullScreenElement']) Object.defineProperty(D, k, {configurable: true, get() { return cur }});
  for (const k of ['fullscreen', 'webkitIsFullScreen']) Object.defineProperty(D, k, {configurable: true, get() { return !!cur }});
  for (const k of ['fullscreenEnabled', 'webkitFullscreenEnabled']) Object.defineProperty(D, k, {configurable: true, get() { return true }});
  /* 1.5.8: a video element's own fullscreen (webkitEnterFullscreen) is the stand-in's too */
  if (window.HTMLVideoElement) { const V = HTMLVideoElement.prototype; V.webkitEnterFullscreen = V.webkitEnterFullScreen = function () { enter.call(this).catch(() => {}) }; V.webkitExitFullscreen = V.webkitExitFullScreen = function () { exit.call(document).catch(() => {}) } }
  /* 1.5.8: a page can take untouched copies of these functions from a new, empty frame of its own (about:blank, which
     the stand-in is not put into). YouTube's player does: its fullscreen then reached Chromium's real one, which
     Controlled Frame puts straight back, and the video returned to its size at once (the Vivobook, 2026-11-11). Such a
     frame gets the stand-in's functions as soon as the page reaches its window or document. */
  const own = w => { try { if (!w || w === window || w.__rudolfFs) return; w.__rudolfFs = 1;
      const WE = w.Element.prototype, WD = w.Document.prototype;
      for (const k of ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen']) WE[k] = E[k];
      for (const k of ['exitFullscreen', 'webkitExitFullscreen', 'webkitCancelFullScreen']) WD[k] = D[k];
      for (const k of ['fullscreenElement', 'webkitFullscreenElement', 'webkitCurrentFullScreenElement', 'fullscreen', 'webkitIsFullScreen', 'fullscreenEnabled', 'webkitFullscreenEnabled']) Object.defineProperty(WD, k, Object.getOwnPropertyDescriptor(D, k));
      if (w.HTMLVideoElement && window.HTMLVideoElement) for (const k of ['webkitEnterFullscreen', 'webkitEnterFullScreen', 'webkitExitFullscreen', 'webkitExitFullScreen']) w.HTMLVideoElement.prototype[k] = HTMLVideoElement.prototype[k];
    } catch (e) {} };
  if (window.HTMLIFrameElement) { const IF = HTMLIFrameElement.prototype;
    for (const k of ['contentWindow', 'contentDocument']) { const d = Object.getOwnPropertyDescriptor(IF, k); if (!d || !d.get) continue;
      Object.defineProperty(IF, k, {configurable: true, enumerable: d.enumerable, get() { const v = d.get.call(this); own(k == 'contentWindow' ? v : v && v.defaultView); return v }}) } }
  addEventListener('keydown', e => { if (cur && e.key == 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); exit.call(document) } }, true);
  /* (1.5.9) also when it is no longer on the screen (its window minimised or hidden): it stayed "full screen" for good,
     which kept game mode on and the screen saver off */
  setInterval(() => { if (cur && (!cur.isConnected || !cur.getClientRects().length)) exit.call(document).catch(() => {}) }, 1000);
}

/* pointer capture for games inside the shell (the frame cannot capture the pointer itself): h = {move(dx,dy),
   button(b,down), wheel(dy), change(locked)}. Resolves true when the pointer is captured. */
/* (1.6.4; the owner, 2026-12-23: Flashpoint's mouse lost again) A capture let go and asked for again at once: the shell's word that
   the first one ended was still on its way and was taken for the new one's end. The shell then held the pointer, hidden, for no one:
   no movement, no click could take it, until Esc. Messages come in order, so until the shell has said that this capture began (or
   has answered), an end it speaks of is an earlier one's (SHELL_PEND). A refused capture leaves no holder; and movement or a button
   that comes while nobody holds the pointer has the shell let it go. */
let SHELL_PTR = null, SHELL_PEND = null, SHELL_LOST = 0;
async function shellLock(h, debug) {
  SHELL_PTR = h; SHELL_PEND = h; let ok = false;
  try { const r = await shellAsk('lock', debug ? {debug: true} : null); ok = !!r.ok } catch (e) {}
  if (SHELL_PEND === h) SHELL_PEND = null;
  if (!ok && SHELL_PTR === h) SHELL_PTR = null;
  return ok && SHELL_PTR === h;
}
function shellUnlock() { shellSend({rudolfShell: 'unlock'}) }
addEventListener('message', e => {
  if (!SHELL || e.source !== SHELL) return;
  const m = e.data || {};
  if (!SHELL_PTR) { if ((m.rudolfShell == 'mm' || m.rudolfShell == 'mb') && Date.now() - SHELL_LOST > 500) { SHELL_LOST = Date.now(); shellUnlock() } return }
  if (m.rudolfShell == 'mm') SHELL_PTR.move && SHELL_PTR.move(m.dx | 0, m.dy | 0);
  else if (m.rudolfShell == 'mb') SHELL_PTR.button && SHELL_PTR.button(m.b | 0, !!m.down);
  else if (m.rudolfShell == 'mw') SHELL_PTR.wheel && SHELL_PTR.wheel(+m.dy || 0);
  else if (m.rudolfShell == 'mk') SHELL_PTR.key && typeof m.code == 'string' && SHELL_PTR.key({down: !!m.down, code: m.code, key: typeof m.key == 'string' ? m.key : '', repeat: !!m.repeat, c: !!m.c, s: !!m.s, a: !!m.a, m: !!m.m});   /* (1.6.4: a game's keys, games58.js) */
  else if (m.rudolfShell == 'lockchange') { if (m.locked) SHELL_PEND = null; else if (SHELL_PEND === SHELL_PTR) return;
    SHELL_PTR.change && SHELL_PTR.change(!!m.locked); if (!m.locked) SHELL_PTR = null }
});

/* the clipboard inside the shell: reading goes through rudolfd (the X clipboard, shared with Linux apps);
   writing falls back to the copy command when the frame is not allowed to write */
function shellClipboard() {
  if (!navigator.clipboard || navigator.clipboard.__rudolf) return;
  const C = navigator.clipboard, w0 = C.writeText && C.writeText.bind(C);
  const copyCmd = t => { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy') } catch (e) {} a.remove(); if (!ok) throw new DOMException('Copying is not allowed here', 'NotAllowedError') };
  try {
    Object.defineProperty(C, 'readText', {configurable: true, value: async () => (await rd('clipboard')).text || ''});
    Object.defineProperty(C, 'writeText', {configurable: true, value: async t => { try { if (w0) return await w0(t) } catch (e) {} copyCmd(String(t)) }});
    Object.defineProperty(C, '__rudolf', {value: true});
  } catch (e) {}
}

/* Rudolf OS 1.2's one-time move to the shell. On the plain desktop page, once the databases are in rudolfd's
   mirror and Chromium has installed the shell, the browser starts again with the shell: by itself right after
   start-up, otherwise when the person agrees. */
async function shellOffer() {
  /* 1.5.7: not in the Lite desktop (WebKit): the shell is Chromium's, and Lite starts again as Lite, so on the Vivobook
     the offer came back after every restart ("Real browser tabs are ready", every 8 s) */
  /* 1.6.0 (the owner's report 5): nor on the native desktop, whose every app window is a page of its own and offered it again
     ("Real browser tabs are ready", with the bell marked), though Oracle there is Rudolf's Chromium with its real tabs already;
     and its "restart the desktop" restarted the native desktop as Standard's browser with the shell. Nor in a page of one app */
  if (!RD || SHELL || RD.engine == 'webkit' || RD.engine == 'native' || (typeof ONEAPP != 'undefined' && ONEAPP)) return;
  /* 1.6.3 (the owner, 2026-11-28: a new installation from a stick made in Make a USB stick booted, its setup wizard came up
     and the browser started again at once over it, so the first account was never made and the person was left at the sign-in
     screen with the placeholder account alone): not before Rudolf OS is set up (the wizard's last step keeps "bd95setup"),
     and never with the wizard on the screen. The move waits for a start after setup, or Settings' "Restart the desktop now" */
  if (!ld('bd95setup', 0) || ld('bd95oobe2', null) || document.getElementById('oobe')) return;   /* (1.6.5: nor before its steps after the first sign-in, oobe65.js) */
  let st; try { st = await rd('shell') } catch (e) { return }
  if (!st.id || !st.on || st.failed || st.active) return;
  /* 1.6.3 (the sweep's App links check: kErrorAppNotInAllowlist, and no shell at all): the first look is ~6 s after the page
     loads, and rudolfd's handover of the page's data ("ready", .rudolf-shell-ready) or Chromium's install of the shell from
     its file can still be finishing then; one look that found either missing returned for good, so on a computer whose first
     start is slower than that the shell never came until the next start. Keep asking, a few seconds apart and for a bounded
     time (the next start would offer it anyway); never before setup, as above. */
  if (!st.ready || !st.installed) { if ((shellOffer.n = (shellOffer.n || 0) + 1) < 20) setTimeout(shellOffer, 5000); return }
  /* 1.6.4 (the owner's ThinkPad, 2026-12-19: "It is stuck in a loop", this notice over the sign-in again and again: rudolfd said
     the shell had not failed while the session kept to the desktop page, rudolfd.c shell_failed_now). Whatever the cause, the page
     starts the browser again by itself at most once in 10 minutes, and comes back to the desktop page after that without offering it
     again (System health says why). */
  let last = 0; try { last = +localStorage.getItem('bd95shsw') || 0 } catch (e) {}
  const again = Date.now() - last < 600000 && Date.now() >= last;
  const quiet = !again && performance.now() < 120000 && !(typeof wins != 'undefined' && wins.length);
  const go = () => { try { localStorage.setItem('bd95shsw', String(Date.now())) } catch (e) {} try { if (typeof fsFlush == 'function') fsFlush() } catch (e) {} ; setTimeout(() => rdPost('shell/switch').catch(() => {}), 600) };
  if (again) return;
  if (quiet) {
    const o = document.createElement('div'); o.className = 'rmodal'; o.style.zIndex = 2147483000;
    o.innerHTML = ttUi`<div class='rmbox' role='status'><h3 style='margin-top:0'>Real browser tabs are ready</h3><p>Rudolf OS is starting its browser again so websites in Oracle open as real tabs. This takes a few seconds and happens once.</p></div>`;
    document.body.appendChild(o); go();
  } else notify('Real browser tabs are ready', 'Oracle can open websites as real tabs, where signing in works. Click to restart the desktop now (your files are saved).', {action: go, toast: 15000});
}
if (RD) {
  /* inside the shell: the clipboard workaround; on the plain page: the move to the shell, after the databases are in the mirror */
  setTimeout(() => { if (SHELL) shellClipboard(); else IDB.ready.then(() => setTimeout(shellOffer, 1500)) }, 4000);
  addEventListener('message', e => { if (SHELL && e.source === SHELL && e.data && e.data.rudolfShell == 'hello') shellClipboard() });
}
