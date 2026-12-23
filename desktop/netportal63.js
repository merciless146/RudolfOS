/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 24, items 2, 3, 5 and 6; the owner, 2026-12-04: Oracle's "Connect to network",
   "an issue that needs to be prioritized"): networks that ask you to sign in first (hotels, schools, libraries, cafés, guest
   networks). rudolfd checks (rudolfd-netportal.inc: Firefox's check, Ubuntu's as its back-up) and says what it found (net/portal,
   the event "netportal STATE"); the desktop shows it:
   - the network's taskbar icon gets a blue mark (an arrow), and its tooltip says so;
   - one notification, "This network asks you to sign in" (click: the sign-in window);
   - the network pop-up says so, with Sign in… beside Network Settings…;
   - Sign in… opens the sign-in window: an Oracle window at the page the network sent the check to (else Firefox's own page, which
     a network that asks you to sign in sends to its own), with a part of its own ("priv-signin-…", new each time: in memory, and
     given nothing of this computer: shell.js signinTab, rudolf-webkit's signin_tab), no history, no saved passwords; while it is
     open rudolfd checks every 10 s (fast=1); once the network lets you through it says so and closes itself;
   - Settings › Privacy: the check can be turned off (administrators: the whole computer's).
   On the native desktop the taskbar and its pop-up are rudolf-native's own (the same mark, words and button); this page's part runs
   in the desktop's page and its service page only (np63Mine), and in the sign-in window's own page for its window. ===== */
let NP63 = {state: '', url: '', since: 0, checked: 0, check: true, why: '', network: ''};
const np63Mine = () => !(typeof ONEAPP != 'undefined' && ONEAPP) || (typeof OA_SVC != 'undefined' && OA_SVC);
const NP63_PAGE = 'http://detectportal.firefox.com/canonical.html';
const NP63_SAY = 'This network asks you to sign in';
/* the page to open: the one the network sent the check to (rudolfd keeps it only when it is an http(s) address fit to open), else
   Firefox's own (plain http: the network sends it to its sign-in page) */
function np63Url() { const u = String(NP63.url || ''); return /^https?:\/\/[^\s"'<>\\]{1,1000}$/.test(u) ? u : NP63_PAGE }
async function np63Poll() {
  if (typeof RD == 'undefined' || !RD) return;
  let r; try { r = await rd('net/portal') } catch (e) { return }
  const p = r && r.portal || {}, was = NP63.state;
  const ww = NP63.why, wn = NP63.network;   /* (1.6.4 Part 16: with "none" on a network, the reason: refused, nodns, noroute, timeout; noinet64.js says it) */
  NP63 = {state: ['online', 'signin', 'none', 'off'].includes(p.state) ? p.state : 'none', url: String(p.url || ''), since: +p.since || 0, checked: +p.checked || 0, check: r.check !== false,
    why: ['refused', 'nodns', 'noroute', 'timeout'].includes(p.why) ? p.why : '', network: String(p.network || '')};
  if (NP63.state != was || NP63.why != ww || NP63.network != wn) np63Changed(was);
}
/* the internet, for everything that asks netProbe (base_v24.html): reachable, not, or not known (the check is off, or not made yet;
   on a network rudolfd's "none" always has its reason) */
const np63Inet = () => NP63.state == 'online' ? true : (NP63.state == 'none' && NP63.why) || NP63.state == 'signin' ? false : null;
/* rudolfd asked to check now, and its answer read as it comes (10 s at most). Not more than once a minute unless it is asked for */
let NP63_ASKED = 0;
async function np63Ask() {
  if (typeof RD == 'undefined' || !RD) return; NP63_ASKED = Date.now();
  const s = NP63.state, c = NP63.checked;
  try { await rdPost('net/portal?check=1') } catch (e) { return }
  for (let i = 0; i < 10; i++) { await new Promise(r => setTimeout(r, 1000)); await np63Poll(); if (NP63.checked != c || NP63.state != s || NP63.state == 'off') break }
}
/* something could not reach the internet though the last check said it was there: asked again, so that the taskbar says so soon
   (without this, rudolfd's own next look is up to half an hour away) */
function np63Failed() { if (NP63.state == 'online' && Date.now() - NP63_ASKED > 60000) np63Ask() }
function np63Changed(was) {
  if (typeof NETST != 'undefined' && typeof netUp == 'function') { NETST.inet = netUp() ? np63Inet() : null; try { netPanelRefresh() } catch (e) {} }
  try { if (typeof net31Upd == 'function') net31Upd() } catch (e) {}
  if (NP63.state == 'signin' && np63Mine() && !np63Win()) notify(NP63_SAY, 'Sign in to the network to start using the internet: click here to open its sign-in page.', {app: 'Network', action: () => np63Signin()});
  if (NP63.state == 'online' && was == 'signin') np63Through();
}
/* the sign-in window open in this page */
function np63Win() { return (typeof wins != 'undefined' ? wins : []).find(w => w.signin && w.el && w.el.isConnected) || null }
function np63Signin() {
  const W = np63Win(); if (W) { try { W.focus() } catch (e) {} return W }
  const part = 'priv-signin-' + Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join('');
  return browser(np63Url(), {signin: part});
}
/* browser() says so when its window is a sign-in window (base_v24.html): rudolfd checks every 10 s while it is open */
const NP63_W = new Set();
function np63Opened(W) {
  NP63_W.add(W); const fast = () => { try { rdPost('net/portal?fast=1') } catch (e) {} }; fast();
  const t = setInterval(() => { if (!W.el || !W.el.isConnected) { clearInterval(t); clearInterval(f); NP63_W.delete(W); return } np63Poll() }, 4000), f = setInterval(fast, 5 * 60000);
}
/* the network lets you through: said, and the sign-in window closes itself */
function np63Through() {
  if (np63Mine()) notify('You are online', 'This network let you through: the internet can be used now.', {app: 'Network'});
  NP63_W.forEach(W => { if (!W.el || !W.el.isConnected) return NP63_W.delete(W);
    try { const st = W.body.querySelector('.stat'); if (st) st.textContent = 'You are online: this window closes by itself.' } catch (e) {}
    setTimeout(() => { try { if (W.el && W.el.isConnected) W.close() } catch (e) {} }, 2500) });
}
/* the taskbar's icon: its mark (net31.js draws the rest) */
const NP63_MARK = "<circle cx='19' cy='5' r='4.6' fill='#2563eb'/><path d='M16.6 5h4.4M19.3 3.2L21 5l-1.7 1.8' stroke='#fff' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round' fill='none'/>";
if (typeof net31Upd == 'function') { const _u = net31Upd; net31Upd = function () {
  const r = _u.apply(this, arguments); const B = typeof $ == 'function' ? $('#net') : null;
  if (B && NP63.state == 'signin' && typeof N31 != 'undefined' && N31.cur) {
    const s = B.querySelector('svg'); if (s) { const o = s.querySelector(':scope > circle[cx="19"][cy="5"]'); if (o) { while (o.nextSibling) o.nextSibling.remove(); o.remove() }
      s.append(...[...ttParse(`<svg xmlns='http://www.w3.org/2000/svg'>${NP63_MARK}</svg>`, 'image/svg+xml').documentElement.childNodes].map(n => document.importNode(n, true))) }
    B.title = net31Desc(N31.cur).replace(' — connected', ' — connected, the network asks you to sign in'); B.setAttribute('aria-label', B.title); B.dataset.portal = '1';
  } else if (B) delete B.dataset.portal;
  const p = document.querySelector('.np31'); if (p) np63Fill(p);
  return r } }
/* the network's pop-up: the words, and Sign in… before Network Settings… */
function np63Fill(p) {
  const on = NP63.state == 'signin' && typeof N31 != 'undefined' && !!N31.cur, o = p.querySelector('.npo'); let b = p.querySelector('.npsg');
  if (on) { const s = p.querySelector('.nps'); if (s) s.textContent = 'Connected — ' + NP63_SAY.toLowerCase();
    if (!b && o) { b = document.createElement('button'); b.className = 'npsg'; b.textContent = 'Sign in…'; b.onclick = () => { p.remove(); np63Signin() }; o.before(b) } }
  else if (b) b.remove();
}
if (typeof net31Fill == 'function') { const _f = net31Fill; net31Fill = function (p) { const r = _f.apply(this, arguments); try { np63Fill(p) } catch (e) {} return r } }
/* Settings › Privacy: the check */
function np63Panel(c) {
  const box = document.createElement('div'); box.className = 'np63box'; c.appendChild(box);
  const h = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e };
  const admin = typeof USER != 'undefined' && USER && USER.r == 'admin';
  const draw = () => { box.replaceChildren(h('h4', 'Networks that ask you to sign in', 'sh4'));
    const lb = h('label', null, 'ck'), cb = h('input'); cb.type = 'checkbox'; cb.className = 'np63on'; cb.checked = NP63.check; cb.disabled = !admin;
    lb.append(cb, ' Check whether a network asks you to sign in first'); box.append(lb);
    box.append(h('p', 'When this computer joins a network, and every half hour after, it asks detectportal.firefox.com (Mozilla\'s check; connectivity-check.ubuntu.com when that does not answer) for a known short answer, with no cookies and nothing that names this computer or you. A hotel\'s, school\'s or café\'s network that wants you to sign in first answers instead, and the network icon offers its sign-in page. Turned off, nothing is asked, and such a network\'s page shows only when you open a website.' + (admin ? '' : ' Only an administrator can change this: it is the whole computer\'s.'), 'msg'));
    cb.onchange = async () => { cb.disabled = true; try { await rdPost('net/portal?on=' + (cb.checked ? 1 : 0)) } catch (e) {} await np63Poll(); draw() } };
  draw(); np63Poll().then(draw);
}
if (typeof privPanel == 'function') { const _pp = privPanel; privPanel = function (c) { const r = _pp.apply(this, arguments); try { if (typeof RD != 'undefined' && RD) np63Panel(c) } catch (e) { console.warn('netportal63', e) } return r } }
/* the sign-in window's look: its own colour and mark, as a private window has */
(function () { const s = document.createElement('style'); s.textContent = '.osignin .otabs{background:#1e3a8a!important}.osignin .otab{background:#1d4ed8!important;color:#dbeafe!important}.osignin .otab.on{background:#2563eb!important;color:#fff!important}'
  + '.osignin .ob{background:#1e40af!important;color:#eff6ff}.osignin .ob button{color:#eff6ff}.osignin .ob input{background:#172554!important;color:#eff6ff!important;border-color:#3b82f6!important}.osignin .stat{background:#1e3a8a!important;color:#bfdbfe!important}'
  + '.opsg{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;margin:0 4px;border-radius:999px;background:#2563eb;color:#fff;font-size:12px;font-weight:600;white-space:nowrap}';
  (document.head || document.documentElement).appendChild(s) })();
/* (once the whole page has run: oneapp59.js, later in it, says whose this page is) */
if (typeof RD != 'undefined' && RD) setTimeout(() => {
  if (np63Mine()) { np63Poll(); setInterval(() => { if (!document.hidden) np63Poll() }, 60000) }
  if (typeof evOn == 'function') evOn(t => { if (/^netportal /m.test(t)) np63Poll() });
}, 1500);
