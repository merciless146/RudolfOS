/* Rudolf OS shell (an Isolated Web App, installed by Chromium's policy and started by the session).
   The desktop page runs unchanged in a full-screen Controlled Frame; Oracle's website tabs are Controlled Frames
   too, placed over Oracle's windows, so websites are real, first-party browser pages (signing in works).
   GPL-2.0-or-later.

   Messages (window.postMessage), desktop <-> shell. Only the desktop frame (http://127.0.0.1:8080) is listened to.
     shell -> desktop  {rudolfShell: 'hello', version, caps}       after every load of the desktop, every second until
                                                                   the desktop answers {rudolfShell: 'ready'}
                       {rudolfShell: 'newwindow', url}              the desktop asked for a new browser window
     desktop -> shell  {rudolfShell: 'ping', id}  ->  {rudolfShell: 'pong', id}
                       {rudolfShell: 'lock', id}  ->  {rudolfShell: 'locked', id, ok}   pointer capture for games: the
                       pointer cannot be captured inside the desktop's frame, so the shell captures it on the frame
                       and sends {rudolfShell: 'mm', dx, dy}, {'mb', b, down}, {'mw', dy}; {'lockchange', locked};
                       (1.6.4) a key that reaches the shell itself while captured: {'mk', down, code, key, ...}
                       {rudolfShell: 'unlock'}
                       {rudolfShell: 'oa', op: 'title', t} | {rudolfShell: 'oa', op: 'close'}   (1.5.9) Oracle's own window
                       on the native desktop (opened at #app=browser&...): the window's title, and closing it with the app
   Tabs (see TABS below): desktop -> shell {rudolfShell: 'tab', op, tid, ...}; shell -> desktop {rudolfShell: 'tabev',
   tid, ev, ...}. */
'use strict';
const DESK_URL = 'http://127.0.0.1:8080/';
const DESK_ORIGIN = 'http://127.0.0.1:8080';
const VERSION = '1.5.9';   /* 1.5.1: controllers (the gamepad permission) for cloud games in real tabs; 1.5.9: Oracle's window on the native desktop */
/* 1.5.9 (docs/plan-1.5.9.md 12.3c): on the native desktop each of Oracle's windows is this shell, opened at
   #app=browser&...: the # goes on to the desktop page, which opens Oracle alone in it (one-app mode) with these real tabs */
const DESK_HASH = /^#app=[a-z0-9_-]{1,40}(&[A-Za-z0-9&=._~%+-]*)?$/.test(location.hash) ? location.hash : '';
const DESK_SRC = DESK_URL + DESK_HASH;
/* 1.6.4 (docs/plan-1.6.4.md Part 6, item 2): Inspect, never in a Tor window or the encrypted setting's (an inspector fetches source
   maps and the like outside the page's own rules): their shell has no "inspect" in its caps, and refuses the op */
const INSPECT_NO = /(^#|&)(tor|enc)=1(&|$)/.test(DESK_HASH);
const CAPS = INSPECT_NO ? ['tabs', 'dark'] : ['tabs', 'dark', 'inspect'];
const desk = document.getElementById('desk');
/* 1.6.4 (Part 21, item 7, step 3): an Oracle window on the native desktop: the desktop page 28 px down in Chromium's unframed mode
   (shell.css), the row where Chromium still draws its own window buttons, which the native desktop cuts away; tabs placed with it */
if (DESK_HASH) document.documentElement.classList.add('oa');
const deskTop = () => { try { return Math.round(desk.getBoundingClientRect().top) } catch (e) { return 0 } };
const starting = document.getElementById('starting');

const toDesk = m => { try { desk.contentWindow.postMessage(m, DESK_ORIGIN) } catch (e) {} };
/* notes for the desktop's shell log (SHELL_LOG there): what went wrong, for support */
const note = (...a) => toDesk({rudolfShell: 'log', m: a.map(x => typeof x == 'string' ? x : JSON.stringify(x)).join(' ').slice(0, 500)});


/* permissions the desktop may have; it asks the person itself where that matters (camera, screen sharing) */
const ALLOW = new Set(['media', 'fullscreen', 'pointerLock', 'download', 'geolocation']);
desk.addEventListener('permissionrequest', e => {
  try { ALLOW.has(e.permission) ? e.request.allow() : e.request.deny() } catch (x) {}
});
/* the desktop opens websites itself (Oracle, the browser window); anything else that asks for a window goes there */
desk.addEventListener('newwindow', e => {
  const url = e.targetUrl || '';
  try { e.window.discard() } catch (x) {}
  if (/^https?:/i.test(url)) toDesk({rudolfShell: 'newwindow', url});
});
let helloTimer = null, ready = false;
desk.addEventListener('loadstop', () => {
  starting.hidden = true; ready = false; desk.focus();
  clearInterval(helloTimer);
  const hello = () => { if (ready) clearInterval(helloTimer); else toDesk({rudolfShell: 'hello', version: VERSION, caps: CAPS}) };
  hello(); helloTimer = setInterval(hello, 1000);
});
/* the desktop page started again (reload, crash): its tabs are gone with it */
desk.addEventListener('loadcommit', e => { if (e.isTopLevel) tabsReset() });
/* rudolfd may not be listening yet right after start-up: try again */
desk.addEventListener('loadabort', e => {
  if (e.isTopLevel === false) return;
  starting.hidden = false; setTimeout(() => { desk.src = DESK_SRC }, 2000);
});
addEventListener('focus', () => { if (!document.activeElement || document.activeElement === document.body) desk.focus() });
/* 1.5.6: a key that reaches the shell itself (the keyboard is on neither the desktop nor a tab) never lets Chromium
   act: Ctrl+Shift+R reloaded the desktop from here (the host test, in this shell), and F5, Alt+F4, Ctrl+H, Shift+Esc
   and the others do what desktop/keys56.js lists. The key is stopped, and the keyboard goes back to the desktop */
const SHELL_KEYS = new Set(['CKeyW', 'CKeyT', 'CKeyN', 'CKeyR', 'CKeyS', 'CKeyO', 'CKeyP', 'CKeyH', 'CKeyJ', 'CKeyD', 'CKeyF', 'CKeyU', 'CKeyQ', 'CKeyG',
  'CKeyE', 'CKeyK', 'CKeyL', 'CF4', 'CF5', 'CTab', 'CPageUp', 'CPageDown', 'CSKeyW', 'CSKeyN', 'CSKeyT', 'CSKeyR', 'CSKeyQ', 'CSKeyB', 'CSKeyO', 'CSKeyA',
  'CSKeyM', 'CSKeyG', 'CSKeyJ', 'CSKeyI', 'CSKeyC', 'CSDelete', 'CSTab', 'AF4', 'AHome', 'AKeyD', 'AKeyF', 'AKeyE', 'ASKeyI', 'SEscape', 'SF5',
  'F1', 'F3', 'F5', 'F6', 'F7', 'F10', 'F11', 'F12', 'CF20', 'CF21', 'CF22', 'CF23', 'AF20']);
addEventListener('keydown', e => {
  if (!e.isTrusted || document.activeElement === desk || (document.activeElement && document.activeElement.tagName === 'CONTROLLEDFRAME')) return;
  const n = (e.ctrlKey ? 'C' : '') + (e.shiftKey ? 'S' : '') + (e.altKey ? 'A' : '') + e.code;
  if (/^C?S?A?Digit[1-9]$/.test(n) && e.ctrlKey || SHELL_KEYS.has(n)) { e.preventDefault(); desk.focus() }
}, true);

/* pointer capture for games (Quake): movement, buttons and the wheel go to the desktop while captured */
let captured = false;
document.addEventListener('pointerlockchange', () => { captured = document.pointerLockElement === desk; lockSum = [0, 0]; toDesk({rudolfShell: 'lockchange', locked: captured}) });
let lockDebug = 0, lockSum = [0, 0];   /* 'lock' with debug: the first moves go to the shell's notes, as the shell sees them */
document.addEventListener('mousemove', e => {
  if (lockDebug > 0) { lockDebug--; note('move', e.movementX, e.movementY, e.screenX, e.screenY, e.isTrusted, document.pointerLockElement === desk) }
  if (!captured) return;
  /* While the pointer is captured, Chromium moves the hidden pointer back to the middle of the screen now and then and
     reports that as one movement undoing everything since the last time; a game would jump back. That movement is
     left out: it exactly cancels the movement collected since the pointer was last put back (and is not small). */
  const dx = e.movementX, dy = e.movementY;
  if (dx === -lockSum[0] && dy === -lockSum[1] && Math.abs(dx) + Math.abs(dy) >= 24) { lockSum = [0, 0]; return }
  lockSum = [lockSum[0] + dx, lockSum[1] + dy];
  toDesk({rudolfShell: 'mm', dx, dy});
});
document.addEventListener('mousedown', e => { if (captured) { e.preventDefault(); if (document.activeElement !== desk) desk.focus(); toDesk({rudolfShell: 'mb', b: e.button, down: true}) } });   /* (1.6.4: the keyboard kept on the desktop, whose game has it: games58.js) */
document.addEventListener('mouseup', e => { if (captured) toDesk({rudolfShell: 'mb', b: e.button, down: false}) });
document.addEventListener('wheel', e => { if (captured) toDesk({rudolfShell: 'mw', dy: e.deltaY}) }, {passive: true});
/* (1.6.4, the owner's third report of 2026-12-21: aiming in Flashpoint stopped the movement keys again) While the pointer is
   captured for the desktop's game, a key that reaches the shell's own document (the keyboard on neither the desktop nor a
   tab) is the game's: it is sent to the desktop ({rudolfShell: 'mk', down, code, key, repeat, c, s, a, m}), which sends it on
   to the game (games58.js), and the keyboard goes back to the desktop. Never a key Chromium made (untrusted). */
const capKey = e => {
  if (!captured || !e.isTrusted || document.activeElement === desk || (document.activeElement && document.activeElement.tagName === 'CONTROLLEDFRAME')) return;
  toDesk({rudolfShell: 'mk', down: e.type === 'keydown', code: e.code, key: e.key, repeat: e.repeat, c: e.ctrlKey, s: e.shiftKey, a: e.altKey, m: e.metaKey});
  desk.focus();
};
addEventListener('keydown', capKey, true); addEventListener('keyup', capKey, true);
/* (1.6.4, the owner's report of 2026-12-19: in Flashpoint on the Chromium desktop, aiming with the right button stopped the
   movement keys until Esc) A right-click while the pointer is captured for the desktop's game is the game's, as a tab's is below:
   Chromium's own menu is never let open there, where out of sight under the captured pointer it would take the keyboard (the
   arrows and letters) until Esc closed it. */
document.addEventListener('contextmenu', e => { if (captured) e.preventDefault() });

/* ===== a website's pointer capture in Oracle's tabs (1.6.4; the owner, 2026-12-11: GeForce NOW in Oracle on Native: its cursor moved
   only on a click; MDN's pointer lock demo: no capture at all). A page in a Controlled Frame cannot capture the pointer itself (the
   desktop's games never could either: the shell captures it for them, above). So a tab's page asks, and the shell captures it for
   that tab's frame, then sends the page the movement, the buttons and the wheel, filtered as the desktop's are; the page's own
   world has rudolfPlk, which stands in for requestPointerLock, exitPointerLock and pointerLockElement and makes the events. Esc
   (Chromium's), the tab hidden or closed, or another capture ends it, and the page is told. A page asks only while a person's click
   is fresh (PAGE_JS), only for its tab while that tab is shown (Chromium itself refuses a window without the focus), never the
   sign-in window. ===== */
const PLK = {t: null, want: null, sum: [0, 0], bs: 0};
const plkPost = (t, m) => { try { t.f.contentWindow.postMessage(m, '*') } catch (e) {} };
const plkTab = el => { if (!el) return null; for (const t of TABS.values()) if (t.f === el) return t; return null };
function plkAsk(t, k) {
  if (k === 'exit') { if (PLK.t === t) document.exitPointerLock(); return }
  if (k !== 'req') { if (k === 'deny') plkPost(t, {rudolfLock: 'err'}); return }
  if (TABS.get(t.tid) !== t || signinTab(t) || t.f.style.visibility === 'hidden') return plkPost(t, {rudolfLock: 'err'});
  if (PLK.t === t) return plkPost(t, {rudolfLock: 'on'});
  PLK.want = t;
  let p; try { p = t.f.requestPointerLock() } catch (e) { PLK.want = null; return plkPost(t, {rudolfLock: 'err'}) }
  if (p && typeof p.catch == 'function') p.catch(() => { if (PLK.want === t) { PLK.want = null; plkPost(t, {rudolfLock: 'err'}) } });
}
function plkLeave(t) { if (PLK.want === t) PLK.want = null; if (PLK.t === t && document.pointerLockElement === t.f) document.exitPointerLock() }
document.addEventListener('pointerlockchange', () => {
  const t = plkTab(document.pointerLockElement);
  if (PLK.t && PLK.t !== t) plkPost(PLK.t, {rudolfLock: 'off'});
  PLK.t = t; PLK.sum = [0, 0]; PLK.bs = 0;
  if (t) { PLK.want = null; plkPost(t, {rudolfLock: 'on'}) }
});
document.addEventListener('pointerlockerror', () => { const t = PLK.want; PLK.want = null; if (t) plkPost(t, {rudolfLock: 'err'}) });
const plkKeys = e => ({c: e.ctrlKey ? 1 : 0, s: e.shiftKey ? 1 : 0, a: e.altKey ? 1 : 0, mt: e.metaKey ? 1 : 0, bs: e.buttons | 0});
document.addEventListener('mousemove', e => {
  if (!PLK.t) return;
  const dx = e.movementX, dy = e.movementY;   /* (Chromium's jump back to the middle, left out as for the desktop's games) */
  if (!dx && !dy) return;
  if (dx === -PLK.sum[0] && dy === -PLK.sum[1] && Math.abs(dx) + Math.abs(dy) >= 24) { PLK.sum = [0, 0]; return }
  PLK.sum = [PLK.sum[0] + dx, PLK.sum[1] + dy];
  plkPost(PLK.t, Object.assign({rudolfLock: 'mm', dx, dy}, plkKeys(e)));
});
document.addEventListener('mousedown', e => { if (PLK.t) { e.preventDefault(); plkPost(PLK.t, Object.assign({rudolfLock: 'mb', b: e.button, down: 1}, plkKeys(e))) } });
document.addEventListener('mouseup', e => { if (PLK.t) { e.preventDefault(); plkPost(PLK.t, Object.assign({rudolfLock: 'mb', b: e.button, down: 0}, plkKeys(e))) } });
document.addEventListener('contextmenu', e => { if (PLK.t) e.preventDefault() });   /* (a right-click is the page's while it has the pointer: no menu) */
document.addEventListener('wheel', e => { if (PLK.t) plkPost(PLK.t, Object.assign({rudolfLock: 'mw', dx: e.deltaX, dy: e.deltaY, dm: e.deltaMode}, plkKeys(e))) }, {passive: true});


/* ===== TABS: Oracle's website tabs =====
   desktop -> shell {rudolfShell: 'tab', op, tid, ...}
     open {url, part, adopt?}   a new tab (part: whose tab, so each Rudolf OS account has its own cookies; a part
                                beginning "priv-" is a private window's, kept in memory only);
                                adopt: a tab the shell already made for a page's new window (tabev 'newwin')
     go {url} | back | forward | reload | stop | zoom {z} | focus | close
     busy {id}                  (1.5.9) may the tab sleep (game mode)? answered by tabev busy {id, m, f}
     notice {text, s, btn?, id?} (1.5.9) a notice inside the page for s seconds, over its full screen too (memory warning);
                                with btn, a button that answers tabev notice {id}
     place {r: [x, y, w, h] | null, vis: [[x, y, w, h], ...] | null, z}
                                where the tab is on the screen (null: not shown); vis: the parts of it not covered
                                by the desktop (menus, other windows), relative to r; null when nothing covers it
     dialog {did, ok, text}     the answer to a page's alert/confirm/prompt
     perm {pid, allow}          the answer to a page asking for the camera, the microphone or the location
     fw {rules}                 the firewall (all tabs): {on, mode: open|trusted|lock, block: [], trust: []}
     clear {part}               forget a partition's cookies, storage and cache
     readhtml {id}              (1.6.1) the page's HTML for reader mode: tabev readhtml {id, html, url, title}; tabev readable {on} after each load
     blur                       keyboard focus back to the desktop
     block {cfg}                (1.6.1) ad and tracker blocking (all tabs): {on, b, tp, ex, off}; tabev adblock {n} the page's count
     fp {cfg}                   (1.6.4) the fingerprinting protection's setting (all tabs but a Tor window's): {m: std|strict|off,
                                off: [sites set to Off]}; a tab's next page uses it
     unfs                       (1.5.8) leave full screen, whichever tab has it (Task Manager and the power dialog come first)
     ruffle {cfg}               Ruffle for Flash content in pages: {on, urls, config} (as the extension's settings)
     find {text, mc, back, again, id} | findstop | findsel {id}   (1.6.1) find in page; answered by tabev find {id, n, i} or {id, sel}
     seltext {id}               (1.6.4) the page's selected text: tabev sel {id, text} (at most 200 characters)
   shell -> desktop {rudolfShell: 'tabev', tid, ev, ...}
     nav {url, back, fwd}       the page's address changed (also inside the page); back/fwd: its own history
     load {loading}             title {title}       focus       close (the page closed itself)
     progress {p}               how far the page has loaded, 0..1 (1.6.0: Oracle's loading line)
     keys {k}                   a shortcut pressed inside the page: ct cw cn cl cr f5 back fwd z+ z- z0 ntab ptab af4 cpn (Ctrl+Shift+N)
                                (Ctrl+W, T, N, Q arrive as Ctrl+F20..F23, Alt+F4 as Alt+F20: see rudolf-display's desk_key; af4 closes the window)
     newwin {url, ntid, popup}  the page opened a window: a new tab ntid already holds it (opener kept)
     dialog {did, kind, text, def}   perm {pid, perm, url}   blocked {url, why, main}   gone {why}
     fs {on}                    the page is fullscreen: its frame fills the screen
     flash                      Ruffle was loaded for Flash content in the page
     download {url, started}    the page started a download (Chromium saves it; the desktop files it)
     busy {id, m, f}            (1.5.9) m: sound or video is playing; f: text is typed into the page and not sent
     notice {id}                (1.5.9) the button of a notice was pressed
     ctx {x, y, lk, lt, im, sel}  (1.6.3 Part 35; 1.6.4 Part 25) the page's right-click: where, and what was under
                                it: the link (lk: its resolved address; http, https, mailto, tel and ftp only), its text
                                (lt), an image's address (im), and whether a selection is not empty (sel) */
const TABS = new Map();
const NONCE = 'rudolf' + crypto.getRandomValues(new Uint32Array(2)).join('');
let FW = {on: false}, RUFFLE = {on: false, urls: [], config: {}};
const toTab = (tid, ev, o) => toDesk(Object.assign({rudolfShell: 'tabev', tid, ev}, o || {}));
const hostOf = u => { try { return new URL(u).hostname.toLowerCase() } catch (e) { return '' } };
const hostIn = (h, l) => (l || []).some(x => h == x || h.endsWith('.' + x));
/* the firewall's answer for an address: null (allowed) or why not */
function fwWhy(u) {
  if (!/^(https?|wss?):/i.test(u) || !FW.on) return null;
  const h = hostOf(u);
  if (FW.mode == 'lock') return 'All internet access is blocked by the firewall.';
  if (hostIn(h, FW.block)) return 'This site is on the blocked list.';
  if (FW.mode == 'trusted' && !hostIn(h, FW.trust)) return 'This site is not on the trusted list.';
  return null;
}
/* inside every page (isolated world): Oracle's shortcuts, and the title */
const PAGE_JS = `(()=>{const R=document.documentElement;if(window.__rudolfPJ||R&&R.hasAttribute('data-rudolf-pj'))return;window.__rudolfPJ=1;if(R)R.setAttribute('data-rudolf-pj','');
const N=${JSON.stringify(NONCE)},say=o=>{try{console.debug(N+JSON.stringify(o))}catch(e){}};
const SUB={F20:'w',F21:'t',F22:'n',F23:'q'};
/* 1.6.1 (Part 10): Ctrl+Shift+T reopens Oracle's last closed tab (on Standard and Native it may come as Ctrl+Shift+F21: rudolf-display, rudolf-native) */
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&(e.code=='KeyT'||e.code=='F21')){e.preventDefault();e.stopImmediatePropagation();say({k:'cst'})}},true);
const UI=new Set(['CKeyH','CKeyJ','CKeyD','CKeyU','CKeyS','CKeyO','CSKeyN','CSKeyT','CSKeyW','CSKeyO','CSKeyB','CSDelete','CSKeyA','CSKeyM','ASKeyI','SEscape','F1','F7','AHome']);
addEventListener('keydown',e=>{const c=e.ctrlKey||e.metaKey,k=SUB[e.code]&&e.ctrlKey?SUB[e.code]:e.key;let a='';
 if(e.isTrusted&&((e.code=='F12'&&!c&&!e.altKey&&!e.shiftKey)||(c&&e.shiftKey&&!e.altKey&&e.code=='KeyI')))a='insp';/* 1.6.4 (Part 6): Inspect, Oracle's to allow or not; Chromium's own tools never open from here */
 else if(c&&e.shiftKey&&!e.altKey&&e.code=='KeyN')a='cpn';else if(c&&!e.altKey&&!e.shiftKey&&/^[twlrn]$/i.test(k))a='c'+k.toLowerCase();else if(c&&!e.altKey&&!e.shiftKey&&e.code=='KeyU')a='cu';else if(c&&k=='q')a='none';else if(k=='F5')a='f5';
 else if(e.altKey&&!c&&(k=='ArrowLeft'||k=='ArrowRight'))a=k=='ArrowLeft'?'back':'fwd';else if(e.altKey&&!c&&(k=='F4'||e.code=='F20'))a='af4';
 else if(c&&!e.altKey&&(k=='+'||k=='='||k=='-'||k=='0'))a='z'+(k=='='?'+':k);else if(c&&k=='Tab')a=e.shiftKey?'ptab':'ntab';
 else if((c&&(e.code=='KeyR'||e.code=='F5'))||(e.shiftKey&&!c&&e.code=='F5'))a='f5';
 if(a){e.preventDefault();e.stopImmediatePropagation();if(a!='none')say({k:a})}
 /* 1.5.6: Chromium's own pages, windows and bubbles (history, downloads, bookmarks, its task manager, view source,
    save and open dialogs, help) never open from a website: the page still sees the key */
 else if(e.isTrusted&&UI.has((c?'C':'')+(e.shiftKey?'S':'')+(e.altKey?'A':'')+e.code))e.preventDefault()},true);
/* 1.6.1 (Part 10): find in page: Ctrl+F, F3, Shift+F3, Ctrl+G and Ctrl+Shift+G open Oracle's find bar, before the page sees them, as Chrome does */
addEventListener('keydown',e=>{if(!e.isTrusted)return;const c=e.ctrlKey||e.metaKey;let a='';if(c&&!e.shiftKey&&!e.altKey&&e.code=='KeyF')a='cf';else if(!c&&!e.altKey&&e.code=='F3')a=e.shiftKey?'sf3':'f3';else if(c&&!e.altKey&&e.code=='KeyG')a=e.shiftKey?'sf3':'f3';
 if(a){e.preventDefault();e.stopImmediatePropagation();say({k:a})}},true);
addEventListener('click',e=>{if(!e.isTrusted)return;const a=e.target&&e.target.closest&&e.target.closest('a[href^="tel:" i]');if(!a)return;e.preventDefault();e.stopImmediatePropagation();say({tel:String(a.getAttribute('href')).slice(4,80)})},true);
/* 1.6.3 (Part 35): the page's right-click menu is Oracle's (View page source among it); the page's own is not shown.
   1.6.4 (Part 25): it also says what was clicked, for a person's own click only: the link, resolved (http, https, mailto,
   tel and ftp only; never javascript: or data:), at most 2,048 characters and its text (at most 200); an image's address;
   whether a selection is not empty. A website can fake none of it: only a trusted click is read here. */
addEventListener('contextmenu',e=>{if(!e.isTrusted||e.defaultPrevented)return;e.preventDefault();
 const m={ctx:[e.clientX|0,e.clientY|0]},ok=u=>typeof u=='string'&&u.length<=2048&&/^(https?|mailto|tel|ftp):/i.test(u);
 const a=e.target&&e.target.closest&&e.target.closest('a[href],area[href]');
 if(a){let h='';try{h=String(a.href||'')}catch(x){}if(ok(h)){m.lk=h;const t=String(a.textContent||'').replace(/\\s+/g,' ').trim().slice(0,200);if(t)m.lt=t}}
 const im=e.target&&e.target.closest&&e.target.closest('img');
 if(im){const s=String(im.currentSrc||im.src||'');if(s.length<=2048&&/^https?:\\/\\//i.test(s))m.im=s}
 try{if(String(getSelection()||'').trim())m.sel=1}catch(x){}
 say(m)});
/* 1.6.4 (the owner, 2026-12-11: GeForce NOW's right-click gave a black box): as in Chrome, a page that handles the right-click itself
   (preventDefault, as a game, a map or a streamed desktop does) gets it, and Oracle's menu is not shown; the menu comes after the
   page's own handlers (window, bubbling: registered here first, before the page's scripts). Before, it came first and stopped
   the event, so a page never saw a right-click. (A page that stops the event on its way without taking it gets no menu of
   Oracle's either: Chromium's own, as a Controlled Frame shows it.) */
/* 1.6.4 (same): the page's pointer capture (rudolfPlk, in the page's own world) asks through here: 'req' only while a person's
   click or key is fresh (the page can send this event itself, so its own claim is not trusted), 'exit' at any time */
document.addEventListener('__rudolfplk',e=>{const d=String(e.detail||'');if(d=='req')say({plk:navigator.userActivation&&!navigator.userActivation.isActive?'deny':'req'});else if(d=='exit')say({plk:'exit'})},true);
let t=null;const tt=()=>{if(document.title!==t){t=document.title;say({title:t})}};
/* 1.6.1 (Part 10): F9 shows the page's article in Oracle's reader mode (and back), before the page sees it */
addEventListener('keydown',e=>{if(e.isTrusted&&e.key=='F9'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();say({k:'f9'})}},true);
addEventListener('DOMContentLoaded',tt);addEventListener('load',tt);setInterval(tt,1500)})()`;
/* 1.6.3 (docs/plan-1.6.3.md Part 7, step 1): Oracle's own password manager, in the page's top frame (isolated world: the page's own
   scripts cannot see or call it), on https: pages only, never in a private window's or Guest's tabs (their partitions, priv-...).
   It tells Oracle when a password field gets the keyboard ({pwf}: the page's origin, whether it is a new password) and, when a
   sign-in is sent (the form's submit, Enter in the password field, or a click on its button), the user name and password typed,
   encrypted with a pad of random bytes only this world and the shell hold ({pws}: a one-time pad, never used twice; the console
   message that carries it, which Chromium's log may keep, is unreadable without it). The shell gives a new pad with each page and
   after each use. Nothing is filled from here: Oracle fills (pwFill) only after the person's click in Oracle's own bar. */
const PW_JS = `(()=>{if(window.__rudolfPw||window.top!==window||location.protocol!=='https:')return;window.__rudolfPw=1;
const N=${JSON.stringify(NONCE)},say=o=>{try{console.debug(N+JSON.stringify(o))}catch(e){}};
const vis=e=>!!(e&&e.isConnected&&!e.disabled&&e.type!=='hidden'&&(e.offsetWidth||e.offsetHeight||e.getClientRects().length));
const pws=r=>[...(r||document).querySelectorAll('input[type=password]')].filter(vis);
const isNew=p=>/new-password/i.test(p.autocomplete||'')||pws(p.form).length>1;
const userOf=p=>{const r=p.form||document,L=[...r.querySelectorAll('input')].filter(e=>vis(e)&&/^(text|email|tel|)$/i.test(e.type||'')&&e.value);
 const before=L.filter(e=>e.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING);const u=(before.length?before[before.length-1]:L[0]);return u?String(u.value).slice(0,200):''};
let last='';
const sent=p=>{if(!p||!p.value)return;const L=pws(p.form);const pw=(isNew(p)&&L.length>1?L.filter(x=>x.value).pop()||p:p).value;if(!pw||pw.length>500)return;
 const u=userOf(p),k=u+'\\n'+pw;if(k===last)return;const pad=window.__rudolfPwPad;if(!pad)return;
 const b=new TextEncoder().encode(JSON.stringify([u,pw]));if(b.length>pad.length)return;window.__rudolfPwPad=null;last=k;
 let h='';for(let i=0;i<b.length;i++)h+=((b[i]^pad[i])&255).toString(16).padStart(2,'0');say({pws:h})};
addEventListener('focusin',e=>{const p=e.target;if(e.isTrusted&&p&&p.tagName==='INPUT'&&p.type==='password')say({pwf:isNew(p)?2:1})},true);
addEventListener('submit',e=>{const f=e.target;if(!f||!f.querySelectorAll)return;const L=pws(f).filter(x=>x.value);if(L.length)sent(L[L.length-1])},true);
addEventListener('keydown',e=>{const p=e.target;if(e.isTrusted&&e.key==='Enter'&&p&&p.tagName==='INPUT'&&p.type==='password')sent(p)},true);
addEventListener('click',e=>{if(!e.isTrusted)return;const b=e.target&&e.target.closest&&e.target.closest('button,input[type=submit],input[type=button],[role=button]');if(!b)return;
 /* (a form's own submit button; outside a form, a button that says it signs in: never a show-password eye or another button) */
 const sub=(b.form&&(b.type==='submit'))||(!b.form&&/log ?in|sign ?in|continue|next|submit|anmelden|connexion|entrar|iniciar|accedi/i.test(b.textContent||b.value||b.getAttribute('aria-label')||''));if(!sub)return;
 const L=pws(b.form||document).filter(x=>x.value);if(L.length)sent(L[L.length-1])},true)})()`;
/* the fill, after the person's click in Oracle's bar (pwfill): only into this page's top frame, only while it is still at that origin;
   the user name too unless the person has typed one; a new password (Oracle's strong one) into every new-password field */
const PW_FILL = o => { if (location.origin !== o.o || location.protocol !== 'https:') return 'origin';
  const vis = e => !!(e && e.isConnected && !e.disabled && e.type !== 'hidden' && (e.offsetWidth || e.offsetHeight || e.getClientRects().length));
  const set = (e, v) => { const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'); d.set.call(e, v); e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})) };
  const L = [...document.querySelectorAll('input[type=password]')].filter(vis); if (!L.length) return 'none';
  const a = document.activeElement, p = L.includes(a) ? a : L[0], F = p.form || document;
  if (o.g) { const N = [...F.querySelectorAll('input[type=password]')].filter(vis).filter(e => e !== F.querySelector('input[autocomplete=current-password]')); N.forEach(e => set(e, o.p)); return 'ok' }
  set(p, o.p);
  if (o.u) { const U = [...F.querySelectorAll('input')].filter(e => vis(e) && /^(text|email|tel|)$/i.test(e.type || '') && e.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING); const u = U[U.length - 1]; if (u && !u.value) set(u, o.u) }
  return 'ok' };
const pwPrivate = t => /^priv-/.test(t.part || '');
const pwPad = t => { t.pad = crypto.getRandomValues(new Uint8Array(1024)); return 'window.__rudolfPwPad=new Uint8Array(' + JSON.stringify(Array.from(t.pad)) + ');' };
/* 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, step 4): the shared sign-in to Google, Microsoft and Dropbox. A tab that comes to rudolf-oauth's own
   address (http://127.0.0.1:905/begin/N; a port only root can open) goes on to the service: until the answer comes back to /signin/, or the
   person goes elsewhere by hand (op go), that tab's pages get no PW_JS. So nothing of Rudolf OS's reads the password typed there, and none is
   offered to be kept. (A website that leads its own tab there only does without the offer) */
const OA_BEGIN = /^http:\/\/(127\.0\.0\.1|localhost):905\/begin\//, OA_END = /^http:\/\/(127\.0\.0\.1|localhost):905\/signin\//;
function oaTab(t, url) { if (OA_BEGIN.test(url || '')) t.oa = 1; else if (OA_END.test(url || '')) t.oa = 0 }
function pwPage(t, url) { if (t.oa || pwPrivate(t) || !/^https:/i.test(url || '')) { t.pad = null; return } t.f.executeScript({code: pwPad(t) + PW_JS}).catch(() => {}) }
/* a sign-in sent ({pws}): undone with the pad, given a new one; told to the desktop only for this tab's own https: origin */
function pwSent(t, h) {
  const pad = t.pad; t.pad = null; if (!pad || t.oa || typeof h != 'string' || h.length > 2048 || h.length % 2 || !/^[0-9a-f]*$/.test(h) || pwPrivate(t)) return;
  const b = new Uint8Array(h.length / 2); for (let i = 0; i < b.length; i++) b[i] = parseInt(h.substr(i * 2, 2), 16) ^ pad[i];
  pad.fill(0); let o = null; try { o = JSON.parse(new TextDecoder().decode(b)) } catch (e) {} b.fill(0);
  t.f.executeScript({code: pwPad(t)}).catch(() => {});
  let origin = ''; try { const u = new URL(t.url); if (u.protocol == 'https:') origin = u.origin } catch (e) {}
  if (!origin || !Array.isArray(o) || typeof o[0] != 'string' || typeof o[1] != 'string' || !o[1]) return;
  toTab(t.tid, 'pwsave', {origin, user: o[0].slice(0, 200), pw: o[1].slice(0, 500)});
}
function pwFocus(t, k) { if (t.oa || pwPrivate(t)) return; let origin = ''; try { const u = new URL(t.url); if (u.protocol == 'https:') origin = u.origin } catch (e) {} if (origin) toTab(t.tid, 'pwfocus', {origin, newpw: k === 2}) }
/* 1.6.1 (the owner, 2026-11-20): in every frame of a page, where a link (or a form's submit button) goes, while the mouse is
   over it or it has the keyboard's focus: Oracle's status line says "Goes To: <address>" (tabs26.js hover). Only the
   address is sent ('' when it leaves); javascript: links are not shown. */
const HOVER_JS = `(()=>{if(window.__rudolfHov)return;window.__rudolfHov=1;const N=${JSON.stringify(NONCE)},say=o=>{try{console.debug(N+JSON.stringify(o))}catch(e){}};let hv='';
const at=t=>{if(!t||!t.closest)return'';const a=t.closest('a[href],area[href]');if(a){const h=a.href;return typeof h=='string'?h:(h&&h.animVal?new URL(h.animVal,document.baseURI).href:'')}
 const b=t.closest('button,input[type=submit],input[type=image]');if(b&&b.form&&(b.type=='submit'||b.type=='image'))return b.hasAttribute('formaction')?b.formAction:b.form.action;return''};
const set=u=>{if(/^javascript:/i.test(u))u='';u=String(u).slice(0,2000);if(u!==hv){hv=u;say({hov:u})}};
addEventListener('mouseover',e=>set(at(e.target)),true);addEventListener('focusin',e=>set(at(e.target)),true);
addEventListener('mouseout',e=>{if(!e.relatedTarget)set('')},true);addEventListener('pagehide',()=>set(''));
/* 1.6.5: the page was pressed, in whichever of its frames: a menu of Oracle's over it closes (tabs26.js 'press') */
addEventListener('pointerdown',e=>{if(e.isTrusted)say({press:1})},true)})()`;
/* in every frame of a page: Flash content (an <embed> or <object> with a .swf) asks for Ruffle */
const FLASH_SEL = 'embed[src*=".swf" i],embed[type*="shockwave" i],embed[type*="futuresplash" i],object[data*=".swf" i],object[type*="shockwave" i],object[classid*="d27cdb6e" i],param[name="movie" i][value*=".swf" i]';
const FLASH_JS = `(()=>{const N=${JSON.stringify(NONCE)},S=${JSON.stringify(FLASH_SEL)};let done=false,mo=null;
const go=()=>{if(done)return;done=true;if(mo)mo.disconnect();try{console.debug(N+JSON.stringify({flash:location.href}))}catch(e){}};
if(document.querySelector(S))return go();mo=new MutationObserver(()=>{if(document.querySelector(S))go()});
mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src','data','type','value']});setTimeout(()=>mo&&mo.disconnect(),60000)})()`;
/* Ruffle, loaded into the page's own world (a script element) so it can replace the Flash content; the same
   copy of Ruffle and settings as the desktop's Flash Player (the desktop sends them) */
const ruffleJS = () => `(()=>{if(!document.querySelector(${JSON.stringify(FLASH_SEL)})||document.documentElement.dataset.rudolfRuffle)return;document.documentElement.dataset.rudolfRuffle='1';
const C=${JSON.stringify(Object.assign({unmuteOverlay: 'visible', warnOnUnsupportedContent: false}, RUFFLE.config))},U=${JSON.stringify(RUFFLE.urls)};
const cfg=document.createElement('script');cfg.textContent='window.RufflePlayer=window.RufflePlayer||{};window.RufflePlayer.config=Object.assign('+JSON.stringify(C)+',window.RufflePlayer.config||{});';(document.head||document.documentElement).appendChild(cfg);cfg.remove();
let i=0;const next=()=>{if(i>=U.length)return;const s=document.createElement('script');s.src=U[i++];s.onerror=()=>{s.remove();next()};(document.head||document.documentElement).appendChild(s)};next()})()`;

/* 1.6.1 (docs/plan-1.6.1.md Part 10): reader mode (desktop/orareader61.js). When a page has loaded, whether it holds an article (the
   same check as the desktop's oraReadable, after Readability's isProbablyReaderable: the visible paragraphs' text) -> tabev readable
   {on}; op readhtml {id}: the page's HTML as it is now (at most 4 MB), its address and title -> tabev readhtml, which the desktop reads
   with Readability in an inert copy (nothing of the page runs there). Only read when the person asks for reader mode. */
const READABLE_JS = `(()=>{try{const U=/-ad-|ai2html|banner|breadcrumbs|combx|comment|community|cover-wrap|disqus|extra|footer|gdpr|header|legends|menu|related|remark|replies|rss|shoutbox|sidebar|skyscraper|social|sponsor|supplemental|ad-break|agegate|pagination|pager|popup|yom-remote/i,C=/and|article|body|column|content|main|shadow/i;
const L=new Set(document.querySelectorAll('p,pre,article'));document.querySelectorAll('div > br').forEach(b=>L.add(b.parentNode));let sc=0;
for(const n of L){if(n.checkVisibility&&!n.checkVisibility({visibilityProperty:true}))continue;const m=(n.getAttribute('class')||'')+' '+(n.id||'');if(U.test(m)&&!C.test(m))continue;if(n.matches('li p'))continue;
 const l=(n.textContent||'').trim().length;if(l<140)continue;sc+=Math.sqrt(l-140);if(sc>20)return true}}catch(e){}return false})()`;
const READHTML_JS = `JSON.stringify({u:location.href,t:document.title,h:(document.documentElement?document.documentElement.outerHTML:'').slice(0,4000000)})`;
/* 1.6.3 (docs/plan-1.6.3.md Part 35): View page source. The page's HTML as the server sends it again, asked from inside
   the tab's own page, so the request carries the tab's cookies, its proxy (a Tor window's through Tor: nothing leaves
   outside it) and its HTTP cache, and a cached copy is used when it is there. A plain GET, never the form's POST again:
   a page that answers only to a POST refuses (405), and Oracle says it cannot be fetched again. At most 10 MB. */
const VS_JS = `(async()=>{try{const r=await fetch(location.href,{credentials:'include',cache:'default',redirect:'follow'});
 if(!r.ok)return JSON.stringify({ok:false,status:r.status});
 const ct=String(r.headers.get('content-type')||'').toLowerCase();
 if(ct&&!/html|xml|text\\/plain/.test(ct))return JSON.stringify({ok:false,why:'type',status:r.status});
 let s=await r.text();const cut=s.length>10485760;if(cut)s=s.slice(0,10485760);
 return JSON.stringify({ok:true,u:r.url||location.href,text:s,cut})}catch(e){return JSON.stringify({ok:false,why:String(e&&e.message||e).slice(0,120)})}})()`;
function tabReadable(t) { if (/^https?:/i.test(t.url || '')) t.f.executeScript({code: READABLE_JS}).then(r => toTab(t.tid, 'readable', {on: !!(r && r[0])})).catch(() => {}) }
function tabEvents(t) {
  const f = t.f;
  const navState = async () => {
    let back = false, fwd = false;
    try { back = await f.canGoBack(); fwd = await f.canGoForward() } catch (e) {}
    toTab(t.tid, 'nav', {url: t.url, back, fwd});
  };
  /* (1.6.0) PAGE_JS in every page of the tab: the content scripts reached only the first tab of an account's partition,
     so in Oracle's other website tabs Ctrl+T, Ctrl+W and the other keys did nothing (and their titles were not told);
     PAGE_JS runs once in a page, whichever gives it first */
  f.addEventListener('loadcommit', e => { if (e.isTopLevel) { t.url = e.url; oaTab(t, e.url); navState(); if (/^https?:/i.test(e.url || '')) f.executeScript({code: PAGE_JS}).catch(() => {}); f.executeScript({code: HOVER_JS, allFrames: true}).catch(() => {}); pwPage(t, e.url) } });   // (1.6.3: pwPage, Oracle's passwords)
  f.addEventListener('loadstart', e => {
    if (!e.isTopLevel) return;
    oaTab(t, e.url);
    const why = fwWhy(e.url || '');
    if (why) { f.stop(); if (!(t.blk && t.blk.startsWith(e.url + ' ') && Date.now() - +t.blk.split(' ')[1] < 3000)) toTab(t.tid, 'blocked', {url: e.url, why, main: true}); if (/^https?:/i.test(t.url) && t.url !== e.url && !fwWhy(t.url)) f.back().catch(() => {}); return }
    toTab(t.tid, 'load', {loading: true});
  });
  f.addEventListener('loadstop', () => { if (t.sy) { const y = t.sy; t.sy = 0; f.executeScript({code: 'if(!scrollY)scrollTo(0,' + y + ')'}).catch(() => {}) }   // (1.6.3: scrollto)
    toTab(t.tid, 'load', {loading: false}); navState(); if (/^https?:/i.test(t.url || '')) f.executeScript({code: HOVER_JS, allFrames: true}).catch(() => {}) });   // (1.6.1: frames added while it loaded)
  /* 1.6.0: how far the page has loaded (0..1), for Oracle's loading line (oload60.js) */
  f.addEventListener('loadcommit', e => { if (e.isTopLevel) { t.bn = 0; clearTimeout(t.bnT); t.bnT = 0; toTab(t.tid, 'adblock', {n: 0}) } });   // (1.6.1: a new page's count of blocked requests)
  f.addEventListener('loadprogress', e => { if (e.isTopLevel !== false) toTab(t.tid, 'progress', {p: Math.max(0, Math.min(1, +e.progress || 0))}) });
  f.addEventListener('loadstop', () => setTimeout(() => tabReadable(t), 300));   // (1.6.1: reader mode: whether the page has an article)
  f.addEventListener('loadabort', e => {
    if (e.isTopLevel === false || /ERR_ABORTED|ERR_BLOCKED_BY_CLIENT/.test(String(e.reason))) return;   // stopped by the person, or by the firewall (reported already)
    toTab(t.tid, 'load', {loading: false, error: String(e.reason || ''), url: e.url});
  });
  f.addEventListener('consolemessage', e => {
    const s = String(e.message || ''); if (!s.startsWith(NONCE)) return;
    let o; try { o = JSON.parse(s.slice(NONCE.length)) } catch (x) { return }
    if (typeof o.k == 'string') toTab(t.tid, 'keys', {k: o.k.slice(0, 8)});
    else if (typeof o.flash == 'string') { if (RUFFLE.on && RUFFLE.urls.length) { f.executeScript({code: ruffleJS(), allFrames: true}).catch(() => {}); toTab(t.tid, 'flash') } }
    else if (typeof o.title == 'string') toTab(t.tid, 'title', {title: o.title.slice(0, 300)});
    else if (typeof o.hov == 'string') toTab(t.tid, 'hover', {url: o.hov.slice(0, 2000)});   // (1.6.1: where a link goes, for the status line)
    else if (o.press === 1) toTab(t.tid, 'press');   // (1.6.5)
    else if (typeof o.notice == 'number') toTab(t.tid, 'notice', {id: o.notice});
    else if (typeof o.pws == 'string') pwSent(t, o.pws);   // (1.6.3, plan Part 7: a sign-in sent, under its pad)
    else if (o.pwf === 1 || o.pwf === 2) pwFocus(t, o.pwf);   // (1.6.3: a password field has the keyboard)
    else if (typeof o.tel == 'string') toTab(t.tid, 'tel', {num: o.tel.slice(0, 80)});   // (1.5.9, plan 7.3: a phone number clicked)
    else if (typeof o.plk == 'string') plkAsk(t, o.plk);   // (1.6.4: a page's pointer capture, rudolfPlk)
    else if (Array.isArray(o.ctx)) toTab(t.tid, 'ctx', {x: o.ctx[0] | 0, y: o.ctx[1] | 0, lk: typeof o.lk == 'string' ? o.lk.slice(0, 2048) : '', lt: typeof o.lt == 'string' ? o.lt.slice(0, 200) : '', im: typeof o.im == 'string' ? o.im.slice(0, 2048) : '', sel: o.sel ? 1 : 0});   // (1.6.3 Part 35: the page's right-click menu; 1.6.4 Part 25: the link, its text, an image, a selection)
  });
  f.addEventListener('focus', () => toTab(t.tid, 'focus'));
  f.addEventListener('close', () => toTab(t.tid, 'close'));
  /* (1.5.8: a page that ends while full screen, as the memory guard ended a game's on the Vivobook, leaves full screen:
     its frame stayed over everything with Chromium's sad-face icon, and Task Manager opened behind it) */
  f.addEventListener('exit', e => { if (FS_TAB === t || document.fullscreenElement === f) document.exitFullscreen().catch(() => {}); if (e.reason != 'normal') toTab(t.tid, 'gone', {why: String(e.reason || '')}) });
  f.addEventListener('unresponsive', () => toTab(t.tid, 'gone', {why: 'unresponsive'}));
  f.addEventListener('newwindow', e => {
    const url = e.targetUrl || '';
    if (!/^(https?:|about:blank)/i.test(url) || TABS.size >= 60) { try { e.window.discard() } catch (x) {} return }
    const nt = makeTab('n' + (++NEWN) + '-' + t.tid, t.part);
    try { e.window.attach(nt.f) } catch (x) { nt.f.src = url }
    nt.url = url;
    toTab(t.tid, 'newwin', {url, ntid: nt.tid, popup: e.windowOpenDisposition == 'new_popup' || e.windowOpenDisposition == 'new_window'});
  });
  f.addEventListener('dialog', e => {
    const did = ++DLGN; DLG.set(did, e.dialog);
    try { e.preventDefault() } catch (x) {}
    toTab(t.tid, 'dialog', {did, kind: e.messageType, text: String(e.messageText || '').slice(0, 2000), def: String(e.defaultPromptText || '')});
  });
  f.addEventListener('permissionrequest', e => {
    const p = e.permission;
    if (signinTab(t)) { try { e.request.deny() } catch (x) {} return }   // (1.6.3: the sign-in window gets nothing: signinTab)
    if (p == 'download') { const u = e.request && e.request.url || ''; try { e.request.allow() } catch (x) {} toTab(t.tid, 'download', {url: /^https?:/i.test(u) ? u : t.url, started: true}); return }
    if (p == 'fullscreen' || p == 'pointerLock') { try { e.request.allow() } catch (x) {} return }
    if (p == 'media' || p == 'geolocation') {
      try { e.preventDefault() } catch (x) {}
      const pid = ++PERMN; PERM.set(pid, e.request);
      toTab(t.tid, 'perm', {pid, perm: p, url: e.request && e.request.url || t.url});
      return;
    }
    try { e.request.deny() } catch (x) {}
  });
}
/* ---- downloads: Chromium saves the file (with the site's cookies, straight to disk, any size) in its download folder,
   Downloads/.incoming (set by policy); the desktop checks it there and files it (dl27.js). The shell only says that
   a download started, so Oracle can show it at once. */
let NEWN = 0, DLGN = 0, PERMN = 0;
const DLG = new Map(), PERM = new Map();

/* (1.2.2) dark pages, when Oracle asks for them: each page is turned dark as it loads (inverted, with pictures, videos
   and frames turned back), unless it is dark already. The desktop sends {op: 'dark', on}.
   (1.6.0) A layer that is turned back is turned back once: inside another one it has no filter of its own, and it has
   no backdrop-filter, whose backdrop (the page below, already inverted by <html>'s filter) its own filter would turn
   back as well. Either drew the video under it as a negative: YouTube's progress bar while the mouse is on it (the
   Vivobook, 2026-11-15). And whether the page is dark already is read without the style: its white on <html> made a
   dark page whose colour is on <html> (not on <body>) look light. (iso/qt/host/darkvideo60_t.sh) */
let DARK = false;
const DARK_CSS = 'html{filter:invert(.9) hue-rotate(180deg)!important;background:#fff!important}img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]{filter:invert(1) hue-rotate(180deg)!important;backdrop-filter:none!important}:is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]){filter:none!important}';
const DARK_SHADOW_CSS = 'img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]{filter:invert(1) hue-rotate(180deg)!important;backdrop-filter:none!important}:is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]),:host-context(img) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]),:host-context(video) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]),:host-context(picture) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]),:host-context(canvas) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]),:host-context(iframe) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]),:host-context(embed) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]),:host-context(object) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]),:host-context([style*="background-image"]) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]),:host-context([style*="url("]) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"],[style*="url("]){filter:none!important}';
/* 1.6.4 (the owner, 2026-12-19: YouTube's video previews as negatives, and negative flashes as a video starts): what is turned
   back is also an element whose own style draws a picture with the shorthand (background: url(...): a player's preview frames
   and storyboard thumbnails), not only background-image; and the same inside a web component's open shadow roots, which the
   page's style does not reach (a <video> or <img> there stayed inverted): each gets a sheet of its own (DARK_SHADOW_CSS), found
   as the page builds them (a scan of what is added, at most once a second, and at load). Whether the page is dark already is
   read again at load and 1.5 s later, so a page that turns its own dark theme on after it starts (as YouTube's does) is left as
   it is rather than turned light. (iso/qt/host/darkvideo60_t.sh) */
const darkJS = on => `(()=>{const id='rudolf-dark',G=window.__rudolfDark||(window.__rudolfDark={roots:new Set(),mo:null,t:[],sh:null});
 const unshadow=()=>{if(G.mo){G.mo.disconnect();G.mo=null}G.t.forEach(clearTimeout);G.t=[];for(const r of G.roots){try{r.adoptedStyleSheets=r.adoptedStyleSheets.filter(x=>x!==G.sh)}catch(e){}}G.roots.clear()};
 let s=document.getElementById(id);if(!${on}){if(s)s.remove();unshadow();return}
 if(!s){s=document.createElement('style');s.id=id;s.textContent=${JSON.stringify(DARK_CSS)};(document.head||document.documentElement).appendChild(s)}
 const adopt=n=>{try{const w=document.createTreeWalker(n,1);for(let e=w.currentNode;e;e=w.nextNode()){const r=e.shadowRoot;if(r&&!G.roots.has(r)){if(!G.sh){G.sh=new CSSStyleSheet();G.sh.replaceSync(${JSON.stringify(DARK_SHADOW_CSS)})}
   r.adoptedStyleSheets=[...r.adoptedStyleSheets,G.sh];G.roots.add(r);adopt(r)}}}catch(e){}};
 const watch=()=>{if(G.mo||!s.isConnected)return;adopt(document.documentElement);let q=[],tm=0;
  G.mo=new MutationObserver(l=>{for(const m of l)for(const n of m.addedNodes)if(n.nodeType==1)q.push(n);if(!tm)tm=setTimeout(()=>{tm=0;const a=q;q=[];if(s.isConnected)a.forEach(n=>n.isConnected&&adopt(n))},1000)});
  G.mo.observe(document.documentElement,{childList:true,subtree:true})};
 const chk=()=>{try{if(!s.isConnected)return;const L=c=>{const m=/rgba?\\(([^)]+)\\)/.exec(c||'');if(!m)return null;const v=m[1].split(',').map(Number);if(v.length>3&&v[3]<.5)return null;return(.2126*v[0]+.7152*v[1]+.0722*v[2])/255};
  const sh=s.sheet;if(sh)sh.disabled=true;let l=document.body?L(getComputedStyle(document.body).backgroundColor):null;if(l==null)l=L(getComputedStyle(document.documentElement).backgroundColor);if(sh)sh.disabled=false;
  if(l!=null&&l<.4){s.remove();unshadow()}else watch()}catch(e){}};
 const late=()=>{chk();G.t.push(setTimeout(()=>{chk();if(s.isConnected)adopt(document.documentElement)},1500))};
 if(document.readyState=='loading')document.addEventListener('DOMContentLoaded',chk,{once:true});else chk();
 if(document.readyState!='complete')addEventListener('load',late,{once:true});else late()})()`;
const darken = t => { if (DARK) t.f.executeScript({code: darkJS(true)}).catch(() => {}) };
/* 1.6.1 (docs/plan-1.6.1.md Part 10): ad and tracker blocking (desktop/orablock61.js). The desktop sends the lists {on, b, tp, ex, off}
   (op block): whole domains blocked (b), blocked from other sites only (tp), never blocked (ex), and the sites the person turned it off
   for. A request of a tab's page (never the page itself) to such a domain is cancelled here, in the firewall's interceptor, and
   counted: tabev adblock {n}, the count of the page in the tab. Nothing leaves this computer: the lists are checked here. A private
   window's tabs ("priv-" partitions: private and Tor windows) always block. */
let BLOCK = {on: false, b: new Set(), tp: new Set(), ex: new Set(), off: new Set()};
const SLD2 = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'co.nz', 'co.jp', 'ne.jp', 'or.jp', 'co.kr', 'com.br', 'com.mx', 'com.ar', 'com.cn', 'com.tw', 'com.tr', 'co.in', 'co.za', 'com.sg', 'com.hk', 'co.il']);
const siteOf = h => { const p = String(h || '').split('.'); if (p.length <= 2 || /^\d+$/.test(p[p.length - 1])) return h; const l2 = p.slice(-2).join('.'); return SLD2.has(l2) ? p.slice(-3).join('.') : l2 };
const inSet = (h, S) => { if (!h || !S.size) return false; for (let x = h; ;) { if (S.has(x)) return true; const i = x.indexOf('.'); if (i < 0) return false; x = x.slice(i + 1) } };
function blockWhy(t, u, ty) {
  if (/main/i.test(ty) || !/^(https?|wss?):/i.test(u)) return false;
  const priv = /^priv-/.test(String(t.part || '')); if (!BLOCK.on && !priv) return false;
  const top = hostOf(t.url); if (!priv && top && inSet(top, BLOCK.off)) return false;
  const h = hostOf(u); if (!h || inSet(h, BLOCK.ex)) return false;
  return inSet(h, BLOCK.b) || (inSet(h, BLOCK.tp) && siteOf(h) !== siteOf(top));
}
function tabBlock(t, e, u) {
  if (!blockWhy(t, u, String(e.request.type || e.request.resourceType || ''))) return false;
  e.preventDefault(); t.bn = (t.bn || 0) + 1;
  if (!t.bnT) t.bnT = setTimeout(() => { t.bnT = 0; toTab(t.tid, 'adblock', {n: t.bn}) }, 250);
  return true;
}
/* whose cookies and site storage: an account's are kept on the disk (persist:); a private window's (1.5.9, "priv-…")
   are in memory only, and a new private session gets a new name, so nothing of an earlier one is seen again */
/* 1.6.3 (docs/plan-1.6.3.md Part 24, item 3): the sign-in window of a network that asks you to sign in first ("priv-signin-…": in
   memory, as a private window's, and of its own): its pages get nothing of this computer: no download, no camera, microphone,
   location, full screen or pointer lock (refused above), no saved password (pwPrivate). (A page's file input still asks the person
   through File Explorer, as every website's does: nothing is handed over that they did not choose. Lite refuses it outright.)
   rudolf-webkit's signin_tab, the same. */
const signinTab = t => /^priv-signin-/.test(String(t && t.part || ''));
const partName = p => { const n = 'web-' + String(p || 'x').replace(/[^a-z0-9_-]/gi, '').slice(0, 40); return /^priv-/.test(String(p || '')) ? n : 'persist:' + n };
/* 1.6.4 (docs/plan-1.6.4.md Part 17, items 3 and 4): Oracle's fingerprinting protection, fp.js (RUDOLF_FP), in every page of every
   tab, before the page's own scripts: a content script (the tab's isolated world, document start, every frame) works out the frame's
   key and puts the function into the page's world as a <script> whose text, FP_MAIN, is always the same: the key goes in its data-c
   attribute, which it takes and removes before anything of the page runs (the content script then removes the element). A page's
   Content-Security-Policy (and -Report-Only) that would refuse that one script gets FP_MAIN's hash added where inline scripts are
   decided (script-src-elem, else script-src, else default-src), only when it does not already allow inline scripts: nothing else
   of its policy changes. Keys: one for this Chromium's run (FP.key: made by its first shell window, asked for by the others over
   a BroadcastChannel, so Native's Oracle windows share it), then one for each partition (an account's, a private window's own:
   a new private window is a new key), and fp.js one for each site from that. A Tor window (this shell at #...tor=1) is uniform:
   no key, the same answers in every Rudolf OS Tor window, and its tabs letterboxed (place). Measured with iso/qt/fp's tests. */
const FP_TOR = /(^#|&)tor=1(&|$)/.test(DESK_HASH);
/* rudolfPlk: never run in the shell; its text runs in a tab's top frame, in the page's own world, first (FP_MAIN). It stands in
   for the page's pointer capture (requestPointerLock, exitPointerLock, pointerLockElement and the events), which a Controlled
   Frame's page cannot have itself: it asks the shell through the isolated world (PAGE_JS: event __rudolfplk), and takes the
   shell's answers and the movement, the buttons and the wheel only from an isolated app's origin (the shell's: no website can
   send from one; SO, a test's stand-in, otherwise). Its functions say what a browser's own say ("[native code]", N: FP_MAIN's,
   shared with the fingerprinting protection), and its text names no shell, so a page learns nothing of Oracle from it.
   The events it makes are the page's own kind (pointermove and mousemove with movementX/Y, pointerdown/mousedown and up,
   click, auxclick, contextmenu, wheel) at the place the pointer was captured, as a captured pointer's are. A frame inside the
   page keeps Chromium's own (no capture). */
function rudolfPlk(N, SO) {
  if (self !== top) return;
  const nat = (f, n) => { try { N.set(f, 'function ' + n + '() { [native code] }') } catch (e) {} return f };
  const okO = o => SO ? o === SO : /^isolated-app:\/\//.test(String(o));
  const D = document, EP = Element.prototype, DP = Document.prototype, SR = self.ShadowRoot && ShadowRoot.prototype;
  if (!EP || !DP || EP.requestPointerLock === undefined) return;
  let el = null, want = null, wait = null, at = [0, 0], bs = 0;
  const fire = n => { try { D.dispatchEvent(new Event(n, {bubbles: true})) } catch (e) {} };
  const ask = d => { try { D.dispatchEvent(new CustomEvent('__rudolfplk', {detail: d})) } catch (e) {} };
  const fail = n => { const w = wait; wait = null; want = null; fire('pointerlockerror'); if (w) w.rej(new DOMException('Pointer lock was refused.', n)) };
  const drop = () => { if (el) { el = null; bs = 0; fire('pointerlockchange') } };
  addEventListener('mousemove', e => { if (e.isTrusted) at = [e.clientX, e.clientY] }, true);
  addEventListener('pointerdown', e => { if (e.isTrusted) at = [e.clientX, e.clientY] }, true);
  const req = nat({requestPointerLock() {
    const me = this;
    return new Promise((res, rej) => {
      if (!(me instanceof Element) || !me.isConnected || me.ownerDocument !== D) { setTimeout(() => fire('pointerlockerror')); return rej(new DOMException('The element is not in this document.', 'WrongDocumentError')) }
      if (el === me) return res();
      if (el) { el = me; fire('pointerlockchange'); return res() }
      if (wait) { const w = wait; wait = null; w.rej(new DOMException('Another request was made.', 'AbortError')) }
      want = me; wait = {res, rej}; ask('req');
      setTimeout(() => { if (wait && want === me) fail('NotAllowedError') }, 5000);
    });
  }}.requestPointerLock, 'requestPointerLock');
  const host = n => { while (n && n.getRootNode && n.getRootNode() !== D && n.getRootNode().host) n = n.getRootNode().host; return n };
  try {
    Object.defineProperty(EP, 'requestPointerLock', {value: req, writable: true, configurable: true});
    Object.defineProperty(DP, 'exitPointerLock', {value: nat({exitPointerLock() { if (el) ask('exit') }}.exitPointerLock, 'exitPointerLock'), writable: true, configurable: true});
    Object.defineProperty(DP, 'pointerLockElement', {get: nat(Object.getOwnPropertyDescriptor({get pointerLockElement() { return this === D && el && el.isConnected ? host(el) : null }}, 'pointerLockElement').get, 'get pointerLockElement'), configurable: true, enumerable: true});
    if (SR) Object.defineProperty(SR, 'pointerLockElement', {get: nat(Object.getOwnPropertyDescriptor({get pointerLockElement() { return el && el.isConnected && el.getRootNode() === this ? el : null }}, 'pointerLockElement').get, 'get pointerLockElement'), configurable: true, enumerable: true});
  } catch (e) { return }
  /* (1.6.4, the owner, 2026-12-12: on the Chromium desktop GeForce NOW's cursor stayed where the capture began) a page that
     reads a move's coalesced events (getCoalescedEvents: the moves between two frames, as games and streams do) got none from
     a made event (a browser gives a made one an empty list): ours give themselves, as a real move with nothing coalesced does;
     and pointerrawupdate, which such pages listen to for the lowest latency, comes before pointermove, as in Chrome */
  const MINE = new WeakSet(), PEP = self.PointerEvent && PointerEvent.prototype, GCE = PEP && PEP.getCoalescedEvents;
  if (GCE) try { Object.defineProperty(PEP, 'getCoalescedEvents', {value: nat({getCoalescedEvents() { return MINE.has(this) ? [this] : GCE.call(this) }}.getCoalescedEvents, 'getCoalescedEvents'), writable: true, configurable: true}) } catch (e) {}
  const RAW = 'onpointerrawupdate' in self;
  const ev = (C, n, o) => { try { const x = new C(n, o); if (C === PointerEvent) MINE.add(x); el.dispatchEvent(x) } catch (e) {} };
  addEventListener('message', e => {
    if (!okO(e.origin)) return;
    const m = e.data; if (!m || typeof m.rudolfLock != 'string') return;
    e.stopImmediatePropagation();
    const k = m.rudolfLock;
    if (k === 'on') { if (!want) { if (!el) ask('exit'); return } el = want; want = null; bs = 0; const w = wait; wait = null; fire('pointerlockchange'); if (w) w.res(); return }
    if (k === 'off') { if (wait) fail('AbortError'); drop(); return }
    if (k === 'err') { if (wait) fail('NotAllowedError'); return }
    if (!el) return;
    if (!el.isConnected) { ask('exit'); drop(); return }
    const b = {bubbles: true, cancelable: true, composed: true, view: self, clientX: at[0], clientY: at[1], screenX: at[0] + (self.screenX | 0), screenY: at[1] + (self.screenY | 0),
      ctrlKey: !!m.c, shiftKey: !!m.s, altKey: !!m.a, metaKey: !!m.mt};
    const P = {pointerId: 1, pointerType: 'mouse', isPrimary: true};
    if (k === 'mm') { const o = Object.assign({}, b, {buttons: bs, movementX: m.dx | 0, movementY: m.dy | 0}); if (RAW) ev(PointerEvent, 'pointerrawupdate', Object.assign({}, o, P, {cancelable: false})); ev(PointerEvent, 'pointermove', Object.assign({}, o, P)); ev(MouseEvent, 'mousemove', o) }
    else if (k === 'mb') {
      const n = m.b | 0, bit = [1, 4, 2, 8, 16][n] || 0, was = bs; bs = m.down ? bs | bit : bs & ~bit;
      const o = Object.assign({}, b, {button: n, buttons: bs});
      if (m.down) { ev(PointerEvent, was ? 'pointermove' : 'pointerdown', Object.assign({}, o, P)); ev(MouseEvent, 'mousedown', o) }
      else { ev(PointerEvent, bs ? 'pointermove' : 'pointerup', Object.assign({}, o, P)); ev(MouseEvent, 'mouseup', o);
        if (n === 0) ev(PointerEvent, 'click', Object.assign({}, o, P, {detail: 1})); else ev(PointerEvent, 'auxclick', Object.assign({}, o, P, {detail: 1}));
        if (n === 2) ev(PointerEvent, 'contextmenu', Object.assign({}, o, P)) }
    }
    else if (k === 'mw') ev(WheelEvent, 'wheel', Object.assign({}, b, {buttons: bs, deltaX: +m.dx || 0, deltaY: +m.dy || 0, deltaMode: m.dm | 0}));
  }, true);
}
/* (1.6.4, the owner's GeForce NOW in Oracle on Native, 2026-12-11) FP_MAIN also carries rudolfPlk, the page's pointer capture
   through the shell (see rudolfPlk), run whatever the protection's mode: Off gives the script with no settings (data-c null), and
   then only rudolfPlk's own functions are made to say "[native code]" (the protection, when on, does it for them with its own). */
const FP_MAIN = typeof RUDOLF_FP == 'function' ? `(function(){const N=new WeakMap();try{(${rudolfPlk})(N)}catch(e){}const s=document.currentScript;let c=null;if(s){try{c=JSON.parse(s.getAttribute('data-c'))}catch(e){}s.removeAttribute('data-c')}if(c)(${RUDOLF_FP})(self,c,N);else try{const P=Function.prototype,T=P.toString,w={toString(){const n=N.get(this);return n!==undefined?n:T.call(this)}}.toString;N.set(w,'function toString() { [native code] }');Object.defineProperty(P,'toString',{value:w,writable:true,enumerable:false,configurable:true})}catch(e){}})()` : '';
const FP = {key: '', hash: '', n: 0, av1: 0, gpuAv1: null};
/* (a page that requires Trusted Types refuses a script's text that is not one: the content script makes FP_MAIN one with a policy of
   this name, which a page's own list of allowed policies, where it has one, is given; no page can make a policy of that name first) */
const FP_TT = 'rudolffp';
/* (1.6.4 Part 21, item 12) whether this computer's graphics card decodes AV1: Chromium's GPU information (the decoders
   chrome://gpu lists under "Video Acceleration Information"), read once by rudolf-launch and given to each shell window by its
   rudolfGpu binding. Kept for this shell's session. Each tab's fp script gets v (the setting) and a (this answer). */
/* (null until an answer comes: an unknown answer must not claim the card has no AV1 decoder, so the AV1 setting does nothing
   when protection is off until the answer is known; with protection on fp.js still gives the uniform answer) */
FP.gpuAv1 = null;
FP.gpuAsk = () => { if (FP.gpuAv1 !== null) return; if (typeof rudolfGpu == 'function') { try { rudolfGpu('1') } catch (e) {} } };
FP.gpuReady = new Promise(res => {
  let done = false;
  const fin = v => { FP.gpuAv1 = v == 1 || v === true ? 1 : 0; if (!done) { done = true; res() } };
  window.__rudolfGpu = v => fin(v);
  FP.gpuAsk();
});
FP.ready = (async () => {
  if (!FP_MAIN) { note('fingerprinting protection: fp.js is missing'); return }
  try { const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(FP_MAIN))); FP.hash = "'sha256-" + btoa(String.fromCharCode(...d)) + "'" } catch (e) { note('fingerprinting protection:', String(e)) }
  if (!FP_TOR) {
    const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
    FP.key = await new Promise(res => {
      let bc = null; try { bc = new BroadcastChannel('rudolf-fp') } catch (e) { return res(rand()) }
      let mine = ''; FP.bc = bc;
      bc.onmessage = e => { const m = e.data || {}; if (m.q && mine) bc.postMessage({k: mine}); else if (typeof m.k == 'string' && /^[0-9a-f]{32}$/.test(m.k) && !mine) { mine = m.k; res(mine) } };
      bc.postMessage({q: 1}); setTimeout(() => { if (!mine) { mine = rand(); res(mine) } }, 150);
    });
  }
  FP.gpuAsk();
  await Promise.race([FP.gpuReady, new Promise(res => setTimeout(res, 3000))]);
})();
/* (item 5) the account's setting, from the desktop (op fp {cfg: {m, off}}: Settings › Oracle › Fingerprinting and the site menu's
   switch, desktop/orafp64.js): m the mode for every site (std, strict or off), off the sites set to Off. It goes only into the tab's
   isolated world with the key, where fp.js chooses the frame's mode from it: the page gets {m, k} and nothing else. A Tor window
   keeps its uniform answers whatever it says (it is not even used there). A change reaches a tab's next page (its navigation gives
   the scripts again); the site menu reloads the tab. */
FP.cfg = {d: 'std', off: []};
const fpCfg = c => { c = c && typeof c == 'object' ? c : {};
  FP.cfg = {d: ['std', 'strict', 'off'].includes(c.m) ? c.m : 'std', off: [...new Set([].concat(c.off || []).map(x => String(x).toLowerCase()).filter(x => /^[a-z0-9.-]{1,253}$/.test(x)))].slice(0, 2000)} };
/* (1.6.4 Part 21, item 12) the account's "Prefer video formats the graphics card can play" setting, from the desktop (op av1
   {cfg: {on}}, desktop/oravideo164.js): with fingerprinting protection off and this on, fp.js still runs to give the AV1
   answers when the card has no AV1 decoder; otherwise off changes nothing. A change reaches a tab's next page. */
const fpAv1 = c => { FP.av1 = !!(c && c.on) };
const fpScript = t => {
  const v = FP.av1 ? 1 : 0, a = FP.gpuAv1 === 0 ? 0 : 1;
  const c = FP_TOR ? {m: 'tor'} : {m: 'std', K: FP.key + '|' + partName(t.part), d: FP.cfg.d, off: FP.cfg.off, v, a};
  return `(()=>{if(window.__rudolfFP)return;window.__rudolfFP=document.readyState=='loading'&&!document.scripts.length?1:2;try{const c=(${RUDOLF_FP})(null,${JSON.stringify(c)});const hide=c.m==='off'&&!(c.v&&!c.a);if(hide)window.__rudolfFP=1;const d=document;const s=d.createElementNS('http://www.w3.org/1999/xhtml','script');s.setAttribute('data-c',hide?'null':JSON.stringify(c));
let t=${JSON.stringify(FP_MAIN)};try{if(self.trustedTypes)t=trustedTypes.createPolicy(${JSON.stringify(FP_TT)},{createScript:x=>x}).createScript(t)}catch(e){}
s.textContent=t;(d.documentElement||d).appendChild(s);s.remove()}catch(e){}})()`;
};
/* a policy's one directive that decides inline <script> elements, given FP_MAIN's hash unless it already allows them */
const fpCsp = v => String(v).split(',').map(pol => {
  const ds = pol.split(';'), at = n => ds.findIndex(d => (d.trim().split(/\s+/)[0] || '').toLowerCase() === n);
  let i = at('script-src-elem'); if (i < 0) i = at('script-src'); if (i < 0) i = at('default-src'); if (i < 0) return pol;
  const tk = ds[i].trim().split(/\s+/), src = tk.slice(1).map(x => x.toLowerCase());
  if (src.includes(FP.hash.toLowerCase())) return pol;
  if (src.includes("'unsafe-inline'") && !src.some(x => /^'(nonce-|sha(256|384|512)-)/.test(x) || x === "'strict-dynamic'")) return pol;
  ds[i] = ' ' + tk.filter((x, k) => !k || x.toLowerCase() !== "'none'").join(' ') + ' ' + FP.hash; return ds.join(';');
}).map(pol => {   /* the policy's list of Trusted Types policies, where it has one, given FP_TT's name */
  const ds = pol.split(';'), i = ds.findIndex(d => (d.trim().split(/\s+/)[0] || '').toLowerCase() === 'trusted-types'); if (i < 0) return pol;
  const tk = ds[i].trim().split(/\s+/); if (tk.slice(1).some(x => x === '*' || x === FP_TT)) return pol;
  ds[i] = ' ' + tk.filter((x, k) => !k || x.toLowerCase() !== "'none'").join(' ') + ' ' + FP_TT; return ds.join(';');
}).join(',');
function fpHeaders(e) {
  try {
    const r = e.response, h0 = r && r.headers; if (!h0 || !FP.hash) return;
    const h = new Headers(h0); let ch = false;
    for (const n of ['content-security-policy', 'content-security-policy-report-only']) { const v = h.get(n); if (v == null) continue; const w = fpCsp(v); if (w !== v) { h.set(n, w); ch = true } }
    if (ch) e.setResponseHeaders(h);
  } catch (x) {}
}
function makeTab(tid, part) {
  const f = document.createElement('controlledframe');
  f.className = 'tab';
  f.setAttribute('partition', partName(part));
  f.setAttribute('allowtransparency', 'off');
  document.body.appendChild(f);
  const t = {tid, part, f, url: '', r: null};
  TABS.set(tid, t);
  f.addEventListener('loadcommit', e => { if (e.isTopLevel) darken(t) });
  f.addEventListener('contentload', () => darken(t));
  /* (1.6.0) registering the content scripts takes a moment: a tab opened with its address (a link's new tab, Oracle's
     oNewTab) waits for them before its first page (t.ready). (They reach only an account's first tab in Chromium 153: see
     tabEvents' loadcommit, which gives PAGE_JS to every page.) */
  t.ready = Promise.resolve();
  /* (1.6.4 Part 17) The fingerprinting protection's script. Measured in Chromium 158: a tab's content scripts reach the renderer
     processes it is in, or is moving to, when they are given, and not a process its navigation joins later (another site's, or the
     process another tab of the same partition already has for the site: a second tab of one site had none). So they are given
     again, under a new name, at the start of every navigation of the tab (the old ones taken away once the new ones are in): then
     they reach the process the page will use, before the page, frames of other sites included (fp164_shell.js). The tab's first
     page, which the shell itself asks for (op open), is stopped at its start and asked for again once they are in, so that one
     is never a race; for a later navigation (a link) the race is the page's answer against the browser's own message, and a page
     that still came without them is given them at its commit (late: its first scripts may have run first), said in the log.
     (1.6.4 Part 17, the Fingerprint check on GitHub's runner) The first page's race is not always won either: the process the page
     commits in can be one made after the scripts were given (a redirect to another site; a busy computer). So a page the shell
     itself asked for (op open, op go: an address, never a form's answer) that commits without them is stopped, given them again
     now that the tab is in its process, and loaded again, once: then its scripts are there before its first (fp164_shell.js's
     redirected first pages). A redirect gives them again too, as a navigation's start does. A page is "without them" also when they
     came after its start: Chromium gives a document scripts that arrive once it has begun at its end instead, after its own; the
     content script says so (__rudolfFP 2: the document no longer loading, or already with scripts of its own). */
  const fpReg = () => { const nm = 'fp' + (++FP.n), old = t.fpn; t.fpn = nm;
    const gpu = () => FP.gpuAv1 !== null ? Promise.resolve() : (FP.gpuAsk(), Promise.race([FP.gpuReady, new Promise(res => setTimeout(res, 500))]));
    return FP.ready.then(gpu).then(() => f.addContentScripts([{name: nm, urlPatterns: ['http://*/*', 'https://*/*'], js: {code: fpScript(t)}, runAt: 'document-start', allFrames: true, matchAboutBlank: true}]))
      .then(() => { if (old) f.removeContentScripts([old]).catch(() => {}) }).catch(e => note('fingerprinting protection:', String(e))) };
  if (FP_MAIN) {
    t.ready = fpReg(); t.fpReg = fpReg;
    f.addEventListener('loadstart', e => { if (!e.isTopLevel || !/^https?:/i.test(e.url || '')) return;
      if (t.fpFirst) { const u = t.fpFirst; t.fpFirst = ''; f.stop(); fpReg().then(() => { if (TABS.get(t.tid) === t && t.url === u) { t.fpOwn = 1; f.src = u } }); return }
      fpReg() });
    f.addEventListener('loadredirect', e => { if (e.isTopLevel && /^https?:/i.test(e.newUrl || '')) fpReg() });
    f.addEventListener('loadcommit', e => { if (!e.isTopLevel || !/^https?:/i.test(e.url || '')) return; const own = t.fpOwn; t.fpOwn = 0;
      f.executeScript({code: 'window.__rudolfFP===1?1:0'}).then(r => { if (!(r && r[0] === 0)) return;
        if (own === 1 && TABS.get(t.tid) === t) { note('fingerprinting protection: late in ' + hostOf(e.url) + ', loaded again'); f.stop(); fpReg().then(() => { if (TABS.get(t.tid) === t) { t.fpOwn = 2; f.reload() } }); return }
        note('fingerprinting protection: given late to ' + hostOf(e.url)); f.executeScript({code: fpScript(t)}).catch(() => {}) }).catch(() => {}) });
  }
  try { const a = t.ready; t.ready = Promise.all([a, f.addContentScripts([{name: 'oracle', urlPatterns: ['http://*/*', 'https://*/*'], js: {code: PAGE_JS}, runAt: 'document-start', allFrames: false},
    {name: 'flash', urlPatterns: ['http://*/*', 'https://*/*'], js: {code: FLASH_JS}, runAt: 'document-idle', allFrames: true},
    {name: 'hover', urlPatterns: ['http://*/*', 'https://*/*'], js: {code: HOVER_JS}, runAt: 'document-start', allFrames: true}]).catch(e => note('content scripts:', String(e)))]) } catch (e) { note('content scripts:', String(e)) }
  try { if (FP_MAIN) f.request.createWebRequestInterceptor({urlPatterns: ['*://*/*'], blocking: true, includeHeaders: 'all', resourceTypes: ['main-frame', 'sub-frame']}).addEventListener('headersreceived', fpHeaders) } catch (e) { note('fingerprinting protection:', String(e)) }
  try {
    const i = f.request.createWebRequestInterceptor({urlPatterns: ['*://*/*'], blocking: true,
      resourceTypes: ['main-frame', 'sub-frame', 'stylesheet', 'script', 'image', 'font', 'object', 'xmlhttprequest', 'ping', 'csp-report', 'media', 'websocket', 'webbundle', 'other']});
    i.addEventListener('beforerequest', e => {
      const u = e.request && e.request.url || '', why = fwWhy(u);
      if (!why && tabBlock(t, e, u)) return;   // (1.6.1: an ad or a tracker)
      if (!why) return;
      e.preventDefault();
      const ty = String(e.request.type || e.request.resourceType || '');
      const main = !ty || /main/i.test(ty);
      if (main) t.blk = u + ' ' + Date.now();
      toTab(t.tid, 'blocked', {url: u, why, main, type: ty});
    });
  } catch (e) {}
  tabEvents(t);
  return t;
}
function tabsReset() { for (const t of TABS.values()) { plkLeave(t); t.f.remove() } TABS.clear(); DLG.clear(); PERM.clear() }

/* where a tab is shown: a fixed box over Oracle's window, with the parts the desktop covers cut away */
function place(t, r, vis, zi) {
  const s = t.f.style;
  t.r = r; t.vis = vis; if (zi === undefined) zi = t.zi; else t.zi = zi;   /* (its place in the stack kept when placed again) */
  if (t.pfs) return;
  if (!r || r[2] < 1 || r[3] < 1 || (vis && !vis.length)) { s.visibility = 'hidden'; s.clipPath = ''; plkLeave(t); return }
  /* (1.6.4 Part 17, item 4) a Tor window's page is letterboxed: its size in steps of 200 x 100, in the middle of the window */
  if (FP_TOR) { const w = r[2] >= 200 ? r[2] - r[2] % 200 : r[2], h = r[3] >= 100 ? r[3] - r[3] % 100 : r[3], dx = (r[2] - w) >> 1, dy = (r[3] - h) >> 1;
    r = [r[0] + dx, r[1] + dy, w, h]; if (vis) vis = vis.map(([x, y, vw, vh]) => [x - dx, y - dy, vw, vh]) }
  s.left = r[0] + 'px'; s.top = (r[1] + deskTop()) + 'px'; s.width = r[2] + 'px'; s.height = r[3] + 'px';
  s.zIndex = String(10 + (zi | 0));
  s.clipPath = vis ? `path('${vis.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join('')}')` : '';
  s.visibility = 'visible';
}
/* ---- fullscreen (1.5.8). A page in a tab goes fullscreen the real way: Chromium asks the shell (permissionrequest,
   allowed above) and the tab's frame then fills the screen, with Chromium's own "press Esc" notice. Chromium asks only
   when the shell's permissions policy lets websites use fullscreen (the manifest: "fullscreen": ["self", "*"]); with
   "self" alone it said no by itself, at once, so a video went back to its size (YouTube on the Vivobook, 2026-11-11).
   (Before, pages had a stand-in put into them, which a site with Trusted Types, such as YouTube, refuses.)
   While a tab is fullscreen the shell does not move or cut it; afterwards it goes back over Oracle's window. */
let FS_TAB = null;
/* (Part 21, item 7: the band above the desktop page comes and goes with the window's display mode: the tabs placed again) */
try { matchMedia('(display-mode: unframed)').addEventListener('change', () => { for (const t of TABS.values()) if (t.r) place(t, t.r, t.vis) }) } catch (e) {}
document.addEventListener('fullscreenchange', () => {
  const el = document.fullscreenElement;
  const t = el ? [...TABS.values()].find(x => x.f === el) || null : null;
  if (FS_TAB && FS_TAB !== t) { const o = FS_TAB; FS_TAB = null; o.pfs = false; toTab(o.tid, 'fs', {on: false}); place(o, o.r, o.vis) }
  if (t && FS_TAB !== t) { FS_TAB = t; t.pfs = true; t.f.style.clipPath = ''; t.f.style.visibility = 'visible'; t.f.focus(); toTab(t.tid, 'fs', {on: true}) }
});
const num = (v, d) => Number.isFinite(+v) ? +v : d;
const rect = r => Array.isArray(r) && r.length == 4 ? r.map(v => Math.round(num(v, 0))) : null;
/* (1.5.9) a notice shown inside a page for S seconds: a popover (the top layer: above the page's full-screen element) */
const noticeJS = (text, sec, btn, id) => `(()=>{try{const o=document.getElementById('rudolf-notice');o&&o.remove();const d=document.createElement('div');d.id='rudolf-notice';d.setAttribute('popover','manual');
d.style.cssText='position:fixed;inset:auto auto 24px 50%;transform:translateX(-50%);margin:0;max-width:560px;padding:12px 18px;border:0;border-radius:10px;background:rgba(20,20,24,.92);color:#fff;font:15px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5);z-index:2147483647';
d.textContent=${JSON.stringify('⚠ ')}+${JSON.stringify(text)};
${btn ? `const b=document.createElement('button');b.textContent=${JSON.stringify(btn)};b.style.cssText='margin-left:12px;padding:4px 12px;border:0;border-radius:6px;background:#fff;color:#111;font:inherit;cursor:pointer';
b.onclick=e=>{if(!e.isTrusted)return;try{console.debug(${JSON.stringify(NONCE)}+JSON.stringify({notice:${Number(id) || 0}}))}catch(x){}d.remove()};d.appendChild(b);` : ''}
(document.body||document.documentElement).appendChild(d);try{d.showPopover()}catch(e){}setTimeout(()=>d.remove(),${sec * 1000})}catch(e){}})()`;
/* (1.5.9) what the page is doing that sleeping would lose: media playing, text typed and not sent */
/* (1.6.3, plan Part 4: and how far it is scrolled, so a tab freed for memory comes back where it was) */
const BUSY_JS = `JSON.stringify({y:Math.round(scrollY)||0,m:[...document.querySelectorAll('video,audio')].some(x=>!x.paused&&!x.muted&&x.readyState>2),
f:[...document.querySelectorAll('input,textarea')].some(x=>!x.disabled&&/^(text|search|email|url|tel|number|password|textarea|)$/.test(x.type||'')&&x.value&&x.value!==x.defaultValue)||[...document.querySelectorAll('[contenteditable]')].some(x=>x.isContentEditable&&(x.textContent||'').trim().length>0&&x.contains(document.activeElement))})`;
/* 1.6.1 (docs/plan-1.6.1.md Part 10): find in page. Oracle's find bar (desktop/orafind61.js) asks {text, mc, back, again, id};
   the Controlled Frame's own find does it (Chromium's highlighting, every frame), its answer (and findupdate's) sent as tabev find
   {id, n, i}. Without it (or if it fails), FIND_FN in the page's isolated world: the same walker as Oracle's own pages
   (orafind61.js oraFindFn; oraclefind61_t.js checks that they are the same). findstop clears; findsel asks for the selected text. */
const FIND_FN = function (o) {
  const F = window.__rudolfFind || (window.__rudolfFind = {q: null, mc: false, r: [], i: -1});
  const HL = typeof CSS != 'undefined' && CSS.highlights && typeof Highlight == 'function';
  const clear = () => { try { if (HL) { CSS.highlights.delete('rudolf-find'); CSS.highlights.delete('rudolf-find-cur') } else if (F.r.length) getSelection().removeAllRanges() } catch (e) {} F.r = []; F.i = -1; F.q = null };
  if (o.stop) { clear(); return {n: 0, i: 0} }
  if (o.sel) { let s = ''; try { s = String(getSelection() || '').trim() } catch (e) {} return {sel: s.length <= 200 && !/\n/.test(s) ? s : ''} }
  const q = String(o.text || '').slice(0, 500); if (!q) { clear(); return {n: 0, i: 0} }
  if (F.q !== q || F.mc !== !!o.mc || !o.again) {
    clear(); F.q = q; F.mc = !!o.mc;
    /* the visible text nodes, joined; a block's edge (or a hidden part) breaks a match, as in Chromium's find */
    const root = document.body || document.documentElement, nodes = [], blk = new Map();
    const blockOf = el => { let e = el; while (e && e !== root) { let b = blk.get(e); if (b === undefined) { let d = ''; try { d = getComputedStyle(e).display } catch (x) {} b = !/^(inline|contents)/.test(d); blk.set(e, b) } if (b) return e; e = e.parentElement } return root };
    if (root) { const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => { const p = n.parentElement;
        if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA|SELECT|OPTION)$/.test(p.tagName) || !n.data) return NodeFilter.FILTER_REJECT;
        if (p.checkVisibility && !p.checkVisibility({visibilityProperty: true})) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT }});
      for (let n = tw.nextNode(), k = 0; n && k < 20000; n = tw.nextNode(), k++) nodes.push(n) }
    let txt = '', at = [], prev = null;
    for (const n of nodes) { const b = blockOf(n.parentElement); if (prev && b !== prev) txt += '\u0000'; prev = b; at.push([txt.length, n]); txt += n.data }
    const hay = F.mc ? txt : txt.toLowerCase(), nd = F.mc ? q : q.toLowerCase(), pos = (k) => { let lo = 0, hi = at.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (at[m][0] <= k) lo = m; else hi = m - 1 } return at[lo] };
    for (let k = hay.indexOf(nd); k >= 0 && F.r.length < 1000; k = hay.indexOf(nd, k + nd.length)) {
      try { const a = pos(k), b = pos(k + nd.length - 1), r = document.createRange(); r.setStart(a[1], k - a[0]); r.setEnd(b[1], k + nd.length - b[0]); F.r.push(r) } catch (e) {} }
    F.i = F.r.length ? (o.back ? F.r.length - 1 : 0) : -1;
    if (HL && F.r.length) { try { if (!document.getElementById('rudolf-find-css')) { const s = document.createElement('style'); s.id = 'rudolf-find-css';
        s.textContent = '::highlight(rudolf-find){background-color:#fde047;color:#111}::highlight(rudolf-find-cur){background-color:#f97316;color:#000}'; (document.head || document.documentElement).appendChild(s) }
      CSS.highlights.set('rudolf-find', new Highlight(...F.r)) } catch (e) {} }
  } else if (F.r.length) F.i = (F.i + (o.back ? F.r.length - 1 : 1)) % F.r.length;
  const r = F.r[F.i];
  if (r) { try { if (HL) CSS.highlights.set('rudolf-find-cur', new Highlight(r)); else { const s = getSelection(); s.removeAllRanges(); s.addRange(r) } } catch (e) {}
    try { const el = r.startContainer.parentElement, b = r.getBoundingClientRect(); if (b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth) el.scrollIntoView({block: 'center', inline: 'nearest'}) } catch (e) {} }
  return {n: F.r.length, i: F.i + 1};
};
const findJs = (t, o) => t.f.executeScript({code: '(' + FIND_FN.toString() + ')(' + JSON.stringify(o) + ')'}).then(r => { const x = r && r[0]; if (x && typeof x == 'object') toTab(t.tid, 'find', Object.assign({id: o.id | 0}, x)) }).catch(() => {});
function tabFind(t, m) {
  const text = String(m.text || '').slice(0, 500), id = m.id | 0, o = {text, mc: !!m.mc, back: !!m.back, again: !!m.again, id};
  if (!text) return tabFindStop(t);
  if (t.fnat !== false && typeof t.f.find == 'function') {
    try {
      if (!t.fev) { t.fev = 1; t.f.addEventListener('findupdate', e => { const q = t.fq; if (q && t.fnat && e.searchText === q.text && !e.canceled) toTab(t.tid, 'find', {id: q.id, n: e.numberOfMatches | 0, i: e.activeMatchOrdinal | 0}) }) }
      /* (a new search, not the next match, when the case choice changed for the same words) */
      if (t.fq && t.fq.text === text && t.fq.mc !== o.mc) try { t.f.stopFinding('clear') } catch (e) {}
      t.fq = {text, mc: o.mc, id}; let got = false;
      const done = r => { if (got || !r || typeof r != 'object' || r.canceled) return; got = true; t.fnat = true; toTab(t.tid, 'find', {id, n: r.numberOfMatches | 0, i: r.activeMatchOrdinal | 0}) };
      const p = t.f.find(text, {backward: o.back, matchCase: o.mc}, done);
      if (p && typeof p.then == 'function') p.then(done, () => { if (!got) { t.fnat = false; findJs(t, o) } });
      /* (no answer at all: the walker) */
      setTimeout(() => { if (!got && t.fq && t.fq.id === id && t.fnat !== true) { t.fnat = false; findJs(t, Object.assign({}, o, {again: false})) } }, 3000);
      return;
    } catch (e) { t.fnat = false }
  }
  findJs(t, o);
}
function tabFindStop(t) { t.fq = null; if (t.fnat && typeof t.f.stopFinding == 'function') try { t.f.stopFinding('keep') } catch (e) {} t.f.executeScript({code: '(' + FIND_FN.toString() + ')({stop:1})'}).catch(() => {}) }
const TAB_OPS = {
  open: m => {
    let t = m.adopt && TABS.get(String(m.adopt));
    if (t) { TABS.delete(t.tid); t.tid = String(m.tid); TABS.set(t.tid, t); return }   // the page's new window
    if (TABS.has(String(m.tid)) || TABS.size >= 60) return;
    t = makeTab(String(m.tid), String(m.part || 'x'));
    if (/^https?:/i.test(m.url || '')) { const tt = t; tt.url = m.url; tt.ready.then(() => { if (TABS.get(tt.tid) === tt && tt.url === m.url && !tt.f.src) { if (tt.fpReg) tt.fpFirst = m.url; tt.f.src = m.url } }) }
  },
  go: (m, t) => { if (/^https?:/i.test(m.url || '')) { t.oa = 0; t.url = m.url; t.fpOwn = 1; t.f.src = m.url; if (t.fpReg) t.fpReg() } },   // (1.6.4 Part 17: its script given again with the navigation, as at its start)
  back: (m, t) => t.f.back().catch(() => {}),
  forward: (m, t) => t.f.forward().catch(() => {}),
  reload: (m, t) => t.f.reload(),
  stop: (m, t) => t.f.stop(),
  zoom: (m, t) => t.f.setZoom(Math.max(.25, Math.min(5, num(m.z, 1)))).catch(() => {}),
  focus: (m, t) => t.f.focus(),
  close: (m, t) => { plkLeave(t); t.f.remove(); TABS.delete(t.tid) },
  /* 1.6.3 (plan Part 4): a tab freed for memory, opened again: back where it was scrolled once its page has loaded (unless the
     page itself scrolled already) */
  scrollto: (m, t) => { t.sy = Math.max(0, Math.min(1e7, Math.round(num(m.y, 0)))) },
  /* 1.5.9 (plan 9.2b): a notice inside the page, in the top layer, so it shows over the page's own full screen too */
  notice: (m, t) => { t.f.executeScript({code: noticeJS(String(m.text || '').slice(0, 300), Math.max(3, Math.min(30, num(m.s, 12))), m.btn ? String(m.btn).slice(0, 40) : '', m.id)}).catch(() => {}) },
  /* 1.5.9 (game mode, plan 9.2): may this tab sleep? Sound playing, or text typed into a form, says no */
  busy: async (m, t) => {
    let a = false, r = {};
    try { a = !!(await t.f.getAudioState()) } catch (e) {}
    try { const x = await t.f.executeScript({code: BUSY_JS}); r = JSON.parse((x && x[0]) || '{}') } catch (e) { r = {f: true} }
    toTab(t.tid, 'busy', {id: m.id, m: a || !!r.m, f: !!r.f, y: Math.max(0, Math.min(1e7, Math.round(num(r.y, 0))))});
  },
  readhtml: (m, t) => { t.f.executeScript({code: READHTML_JS}).then(r => { let o = {}; try { o = JSON.parse((r && r[0]) || '{}') } catch (e) {} toTab(t.tid, 'readhtml', {id: m.id | 0, html: String(o.h || ''), url: String(o.u || ''), title: String(o.t || '').slice(0, 300)}) }).catch(() => toTab(t.tid, 'readhtml', {id: m.id | 0, html: ''})) },   // (1.6.1: reader mode)
  source: (m, t) => { t.f.executeScript({code: VS_JS}).then(r => { let o = {}; try { o = JSON.parse((r && r[0]) || '{}') } catch (e) {}
      toTab(t.tid, 'source', {id: m.id | 0, ok: !!o.ok, text: typeof o.text == 'string' ? o.text : '', cut: !!o.cut, status: o.status | 0, why: String(o.why || '').slice(0, 120)}) })
    .catch(() => toTab(t.tid, 'source', {id: m.id | 0, ok: false, why: 'failed'})) },   // (1.6.3 Part 35: View page source)
  find: (m, t) => tabFind(t, m),   // (1.6.1: find in page)
  findstop: (m, t) => tabFindStop(t),
  /* 1.6.3 (plan Part 7): Oracle's bar's Fill (or a strong password), after the person's click there: into the page's top frame, only
     while it is still at that origin (checked here and in the page) */
  pwfill: (m, t) => { let origin = ''; try { const u = new URL(t.url); if (u.protocol == 'https:') origin = u.origin } catch (e) {}
    if (!origin || m.origin !== origin || pwPrivate(t) || typeof m.pw != 'string' || !m.pw || m.pw.length > 500) { toTab(t.tid, 'pwfilled', {id: m.id | 0, r: 'origin'}); return }
    t.f.executeScript({code: '(' + PW_FILL.toString() + ')(' + JSON.stringify({o: origin, u: typeof m.user == 'string' ? m.user.slice(0, 200) : '', p: m.pw, g: !!m.gen}) + ')'})
      .then(r => toTab(t.tid, 'pwfilled', {id: m.id | 0, r: String(r && r[0] || 'none')})).catch(() => toTab(t.tid, 'pwfilled', {id: m.id | 0, r: 'none'})) },
  findsel: (m, t) => { t.f.executeScript({code: '(' + FIND_FN.toString() + ')({sel:1})'}).then(r => { const x = r && r[0]; if (x && typeof x.sel == 'string') toTab(t.tid, 'find', {id: m.id | 0, sel: x.sel.slice(0, 200)}) }).catch(() => {}) },
  seltext: (m, t) => { t.f.executeScript({code: 'String((getSelection() && getSelection().toString()) || "")'}).then(r => { const x = r && r[0]; if (typeof x == 'string') toTab(t.tid, 'sel', {id: m.id | 0, text: x.slice(0, 200)}) }).catch(() => {}) },   // (1.6.4 Part 25: the selected text, for Copy and Search in the page's menu)
  /* 1.6.4 (docs/plan-1.6.4.md Part 6, item 2): Inspect: Chromium's developer tools for this tab only, opened by rudolf-launch over its
     private pipe. A new random word goes into this tab's page, in the shell's own (isolated) world, which the page's scripts can
     neither see nor set; then rudolfInspect (a binding rudolf-launch gives this window's page alone) is told it, and rudolf-launch
     opens the tools for the one tab of this window whose shell world holds it. Never a Tor window's or the encrypted setting's
     tab (INSPECT_NO), Guest's ("priv-g…", "priv-priv-g…") or a sign-in window's; the desktop page asks only while Settings ›
     Developer › "Developer tools for websites" is on. Answer: tabev inspect {id, ok, why}. */
  inspect: (m, t) => { const say = (ok, why) => toTab(t.tid, 'inspect', {id: m.id | 0, ok, why: why || ''});
    if (INSPECT_NO || /^priv-(priv-)?g/.test(String(t.part || '')) || signinTab(t)) return say(false, 'refused');
    if (typeof rudolfInspect != 'function') return say(false, 'none');
    if (!/^https?:/i.test(t.url || '')) return say(false, 'page');
    const w = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
    t.f.executeScript({code: 'window.__rudolfInspect=' + JSON.stringify(w) + ';0'}).then(() => { try { rudolfInspect(w); say(true) } catch (e) { say(false, 'none') } }, () => say(false, 'page')) },
  place: (m, t) => place(t, rect(m.r), Array.isArray(m.vis) ? m.vis.map(rect).filter(Boolean) : null, m.z),
};
function onTab(m) {
  if (m.op == 'block') { const c = m.cfg || {}, set = l => new Set([].concat(l || []).map(x => String(x).toLowerCase()).filter(x => /^[a-z0-9.-]{1,253}$/.test(x)));
    BLOCK = {on: !!c.on, b: set(c.b), tp: set(c.tp), ex: set(c.ex), off: set(c.off)}; return }   // (1.6.1: ad and tracker blocking)
  if (m.op == 'fp') { fpCfg(m.cfg); return }   // (1.6.4 Part 17, item 5: the fingerprinting protection's setting)
  if (m.op == 'av1') { fpAv1(m.cfg); return }   // (1.6.4 Part 21, item 12: prefer video formats the graphics card can play)
  if (m.op == 'fw') { const r = m.rules || {}; FW = {on: !!r.on, mode: String(r.mode || 'open'), block: [].concat(r.block || []).map(String), trust: [].concat(r.trust || []).map(String)}; return }
  if (m.op == 'dialog') { const d = DLG.get(m.did); DLG.delete(m.did); if (d) try { m.ok ? d.ok(String(m.text == null ? '' : m.text)) : d.cancel() } catch (e) {} return }
  /* (1.6.1: blurred first: after a click into a tab the shell still had the desktop as its focused element while the keyboard was the
     tab's, so focus() did nothing and what was typed next went on to the website, not to Oracle's find bar or address box) */
  if (m.op == 'blur') { desk.blur(); desk.focus(); return }
  if (m.op == 'unfs') { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); return }   // 1.5.8: Task Manager, the power dialog
  if (m.op == 'dark') { const on = !!m.on; if (on === DARK) return; DARK = on; for (const t of TABS.values()) t.f.executeScript({code: darkJS(on)}).catch(() => {}); return }
  if (m.op == 'ruffle') { const r = m.cfg || {}; RUFFLE = {on: !!r.on, urls: [].concat(r.urls || []).filter(u => /^https?:\/\//.test(u)).slice(0, 4), config: Object.assign({}, r.config || {})}; return }
  if (m.op == 'perm') { const p = PERM.get(m.pid); PERM.delete(m.pid); if (p) try { m.allow ? p.allow() : p.deny() } catch (e) {} return }
  if (m.op == 'clear') {
    const f = document.createElement('controlledframe'); f.setAttribute('partition', partName(m.part)); f.style.display = 'none'; document.body.appendChild(f);
    const done = ok => { f.remove(); toDesk({rudolfShell: 'cleared', id: m.id, ok}) };
    try { f.clearData({since: 0}, {appcache: true, cache: true, cookies: true, fileSystems: true, indexedDB: true, localStorage: true, persistentCookies: true, sessionCookies: true, webSQL: true}).then(() => done(true), () => done(false)) } catch (e) { done(false) }
    return;
  }
  const t = TABS.get(String(m.tid));
  if (m.op == 'open') return TAB_OPS.open(m);
  if (t && TAB_OPS[m.op]) try { TAB_OPS[m.op](m, t) } catch (e) {}
}

const handlers = {
  ready: () => { ready = true; clearInterval(helloTimer) },
  lock: async (m, reply) => { if (m.debug) lockDebug = 20; try { await desk.requestPointerLock(); reply({rudolfShell: 'locked', id: m.id, ok: true}) } catch (e) { reply({rudolfShell: 'locked', id: m.id, ok: false, error: String(e && e.message || e)}) } },
  unlock: () => { if (document.pointerLockElement) document.exitPointerLock() },
  ping: (m, reply) => reply({rudolfShell: 'pong', id: m.id}),
  tab: m => onTab(m),
  /* 1.5.9 (12.3c): Oracle's own window on the native desktop: its title is the page's, and it closes with the app */
  oa: m => { if (!DESK_HASH) return; if (m.op === 'title') document.title = String(m.t || '').slice(0, 200) || 'Rudolf OS'; else if (m.op === 'close') window.close() },
};
addEventListener('message', e => {
  if (e.origin !== DESK_ORIGIN || e.source !== desk.contentWindow) return;
  const m = e.data; if (!m || typeof m.rudolfShell !== 'string' || !Object.hasOwn(handlers, m.rudolfShell)) return;
  handlers[m.rudolfShell](m, r => toDesk(r));
});

desk.src = DESK_SRC;
