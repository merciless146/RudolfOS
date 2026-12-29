/* ===== 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2): USB devices held while the screen is locked (usbhold64).
   The page's lock screen (core25.js lockScreen) tells rudolfd (POST usb/hold/lock): a USB device plugged in while it is
   up waits, with no driver, until the account unlocks (the password, a finger: __lockDone), when rudolfd lets it in
   (POST usb/hold/unlock) and says what it was in System health; the device manager then announces each as when it is
   plugged in. A sign-in lets in anything left held (a page that started again while locked). The native desktop does
   this in rudolfd itself (desktop/lock, desktop/unlock), so its one-app windows (ONEAPP) ask nothing here.
   The question about a new keyboard ("A new keyboard was plugged in: allow it?"; built by Claude in Freebuff's place, the
   owner 2026-12-07): once this page is loaded it tells rudolfd it can ask (POST usb/hold/asker?on=1, again at each sign-in);
   a keyboard that says it is one then waits for the answer, which is asked in a box at the bottom right, as Bluetooth's
   pairing question is (bt51.js), from GET usb/hold's "ask" (looked at when rudolfd's usb event says so, at load, after an
   unlock, and every 3 s while the box is up, so a keyboard unplugged takes its question with it), answered with the pointer
   or a keyboard already in (POST usb/hold/allow|deny?dev=). The page never turns the question off itself: a page that goes
   is followed by the next one, which asks it (a "no one can answer" would let a waiting keyboard in, at every reload), and a
   computer with no keyboard working is never asked (usbhold lets the first keyboard in). The unlock's answer says what was
   let in: one line, "Plugged in while the screen was locked". Text only (textContent): no HTML is made from a device's name.
   ===== */
const usbHoldOn = () => !!RD && !(typeof ONEAPP == 'object' && ONEAPP);
function usbHoldPost(w) { if (!usbHoldOn()) return Promise.resolve(null); return rdPost('usb/hold/' + w).catch(() => null) }
{ const _lock = lockScreen; lockScreen = function () { const was = LOCKED; const r = _lock.apply(this, arguments); if (!was && LOCKED) usbHoldPost('lock'); return r } }
/* the unlock (or a sign-in): what was let in, said once; a keyboard held while locked is asked about now */
function usbHoldUnlock() { return usbHoldPost('unlock').then(r => { usbHeldLine(r); usbAsk(); return r }) }
function usbHeldLine(r) { const n = r && Array.isArray(r.in) ? r.in.filter(x => typeof x == 'string' && x).slice(0, 8) : [];
  if (n.length) notify('USB devices', 'Plugged in while the screen was locked, now let in: ' + n.join(', ') + '.') }
(function () { const o = window.__lockDone; window.__lockDone = () => { try { o && o() } catch (e) {} usbHoldUnlock() } })();
(function () { const o = window.__afterLogin; window.__afterLogin = () => { o && o(); NA.skip = ''; usbHoldPost('asker?on=1').then(usbHoldUnlock) } })();
/* "A new keyboard was plugged in: allow it?" */
let USBQ = null, USBQT = 0;
function usbAskBox(a) { let b = document.querySelector('.usb64q');
  if (!a || !a.dev) { if (b) b.remove(); USBQ = null; clearInterval(USBQT); USBQT = 0; return }
  /* (1.6.5, docs/plan-1.6.5.md Part 22: a USB network adapter asks here too, "net": an administrator's to allow, netadapt165.js naSet) */
  const net = !!a.net, key = (net ? 'n:' : '') + a.dev; if (net && NA.skip === a.dev) return usbAskBox(null);
  if (USBQ === key && b) return; USBQ = key;
  if (!b) { b = document.createElement('div'); b.className = 'usb64q'; b.setAttribute('role', 'alertdialog'); document.body.appendChild(b) }
  b.style.cssText = 'position:fixed;right:16px;bottom:64px;z-index:99990;max-width:340px;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:14px 16px;font-size:14px';
  const el = (t, css, tx) => { const e = document.createElement(t); if (css) e.style.cssText = css; if (tx != null) e.textContent = tx; return e };
  const h = el('div', 'font-weight:600;margin-bottom:6px', net ? '\ud83d\udd0c New network adapter' : '\u2328\ufe0f New keyboard'), ask = net ? 'A new network adapter was plugged in: use it?' : 'A new keyboard was plugged in: allow it?', q = el('div', '', ask),
    nm = el('div', 'font-weight:600;margin:6px 0 2px', String(net ? naName(a) : a.name || 'USB device').slice(0, 80)),
    why = el('div', 'font-size:12px;color:#4b5563;margin-bottom:10px', net ? 'Use it only if you plugged it in yourself: such a device can read or change what is not encrypted. An administrator approves it.' : "Choose Allow only if you plugged in a keyboard just now. A stick that says it is a keyboard can type on its own."),
    bb = el('div', 'display:flex;gap:8px;justify-content:flex-end');
  b.setAttribute('aria-label', ask);
  const btn = (l, w, pri) => { const x = el('button', '', l); if (pri) x.className = 'pri'; x.dataset.a = w;
    x.onclick = async () => { bb.querySelectorAll('button').forEach(y => y.disabled = true); const d = key;
      if (net) { NA.skip = a.dev; usbAskBox(null); const r = await naSet(a, w); naTell(r); if (r.ok) NA.skip = ''; return }   /* (the prompt closed: not asked again until it is plugged in again or the next sign-in; File Explorer has it) */
      try { await rdPost('usb/hold/' + w + '?dev=' + encodeURIComponent(a.dev)) }
      catch (e) { if (!/not asked/.test(e.message || '')) notify('USB devices', (e.message || 'The answer was not taken.'), {kind: 'error'}) }
      if (USBQ === d) usbAskBox(null); usbAsk() };
    bb.appendChild(x) };
  btn(net ? "Don't use" : "Don't allow", 'deny'); btn(net ? 'Use it…' : 'Allow', 'allow', 1);
  b.replaceChildren(h, q, nm, why, bb);
  if (!USBQT) USBQT = setInterval(usbAsk, 3000) }
let USBQ_BUSY = false;
async function usbAsk() { if (!usbHoldOn() || USBQ_BUSY) return; USBQ_BUSY = true;
  try { const r = await rd('usb/hold'); usbAskBox(r && r.ask && typeof r.ask == 'object' ? r.ask : null) } catch (e) {} finally { USBQ_BUSY = false } }
evOn(t => { if (/^usb \{.*"a":"(ask|denied)","net"/m.test(t)) NA.skip = ''; if (/^usb \{.*"a":"(ask|in|denied)"/m.test(t)) usbAsk() });
setTimeout(() => { if (usbHoldOn()) usbHoldPost('asker?on=1').then(usbAsk) }, 0);   /* (once the whole page has run: ONEAPP is set later) */
