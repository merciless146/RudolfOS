/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 7, steps 3 to 6): extensions, in a Chromium window opened from Oracle.
   Oracle's tabs and the desktop's own Chromium run no extension of the person's (Part 7 step 2's policy). This file:
   - ☰ › Open in a Chromium window: the tab's address in a Chromium of the account's own (rudolfd oracle/extwin, which starts it
     with its own policy: the vetted list, this computer's addresses out of every extension's reach, KeePassXC's host only),
     Chromium's incognito window from a private Oracle window; never from a Tor window or Guest. On Lite it replaces "Open in
     Chromium" (the plan: Lite's "Open in Chromium" is this window; sites WebKit cannot play still open in the browser window).
   - the reminder at every way of trying an extension in Oracle (☰ › Chrome Web Store extensions…, an extension's page on the Chrome Web Store
     opened in an Oracle tab, Settings › Oracle › Extensions), with "Open in a Chromium window" and "Learn more", which opens
     about:safety#extensions-desktop (the owner, 2026-11-24 12:55 CST);
   - Settings › Oracle › Extensions: the list (each one's kind, what it can do in plain words, its memory while running, whether
     it is in this account's window), Get or Manage in the window, and the administrator's switch for any extension from the
     Chrome Web Store (rudolfd oracle/ext). */
const EXW_WINS = [];
/* (each Oracle window says what it is once, to oraclosed61.js: kept here too, so ☰ knows a private or Tor window's tabs) */
if (typeof oraClosed == 'function') { const _oc = oraClosed; oraClosed = function (c) { try { EXW_WINS.push(c); for (let i = EXW_WINS.length - 1; i >= 0; i--) { const w = EXW_WINS[i].W; if (w && w.el && !w.el.isConnected) EXW_WINS.splice(i, 1) } } catch (e) {} return _oc.apply(this, arguments) } }
const exwEsc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const EXW_STORE = 'https://chromewebstore.google.com/category/extensions';
const exwStore = id => 'https://chromewebstore.google.com/detail/' + id;
const exwTorPage = () => typeof torWin == 'function' && torWin();
/* what a tab's window is: {priv, tor} */
function exwKind(tab) { const c = EXW_WINS.find(c => { try { return (c.tabs() || []).includes(tab) } catch (e) { return false } }); return {priv: !!(c && c.priv), tor: !!(c && c.tor) || exwTorPage()} }
async function extwinOpen(u, o) {
  o = o || {}; if (typeof RD == 'undefined' || !RD) return;
  const T = 'Chromium window';
  if (typeof USER == 'undefined' || !USER || USER.r == 'guest') return notify(T, 'Guest has no Chromium window: extensions are for accounts.', {kind: 'error', app: 'Oracle'});
  if (o.tor || exwTorPage()) return notify(T, 'A Tor window never opens a Chromium window: extensions can give away who you are.', {kind: 'error', app: 'Oracle'});
  let href = String(u || EXW_STORE);
  if (!/^chrome:\/\/extensions\/(\?id=[a-p]{32})?$/.test(href)) {
    try { href = new URL(href).href } catch (e) { return }
    if (!/^https?:/i.test(href)) return notify(T, 'Only a web address (http or https) opens in a Chromium window.', {kind: 'error', app: 'Oracle'});
    if (/\.onion\.?$/i.test(new URL(href).hostname)) return notify(T, 'An .onion address opens only in a Tor window.', {kind: 'error', app: 'Oracle'});
    if (window.__sys && typeof fwCheck == 'function') { const g = fwCheck(href); if (g) return notify('Blocked by the firewall', g.why, {kind: 'error'}) }
    href = href.replace(/'/g, '%27').replace(/`/g, '%60').replace(/\$/g, '%24').replace(/\\/g, '%5C').replace(/"/g, '%22');
  }
  try { await rdPost('oracle/extwin?acct=' + encodeURIComponent(USER.id) + '&url=' + encodeURIComponent(href) + (o.priv ? '&private=1' : '')) }
  catch (e) { return notify('The Chromium window could not open', e.message, {kind: 'error', app: 'Oracle'}) }
}
const EXW_WORDS = 'Extensions only run in a Chromium window opened from Oracle (☰ › Open in a Chromium window), never in Oracle\'s tabs or the desktop\'s own Chromium.';
/* the reminder: what it says, and the two ways on */
async function exwRemind(o) {
  o = o || {}; const can = typeof USER != 'undefined' && USER && USER.r != 'guest' && !o.tor && !exwTorPage();
  const v = await sysuDlg('Extensions', `<p class='msg exwmsg'>${EXW_WORDS}</p>${can ? '' : `<p class='msg'>${o.tor || exwTorPage() ? 'A Tor window never opens one: extensions can give away who you are.' : 'Guest has none: extensions are for accounts.'}</p>`}`,
    (can ? [['Open in a Chromium window', 'open', 1]] : []).concat([['Learn more', 'learn'], ['Close', 0]]));
  if (v == 'open') extwinOpen(o.url || EXW_STORE, {priv: o.priv});
  else if (v == 'learn' && typeof browser == 'function') browser('about:safety#extensions-desktop');
}
/* Oracle's ☰: Open in a Chromium window, Chrome Web Store extensions… (Oracle's own "Extensions" item is its built-in ones, about:extensions)
   (Lite's "Open in Chromium" becomes the first) */
{ const o = window.__oracleMenu; window.__oracleMenu = x => {
  let r = o ? o(x) : []; if (typeof RD == 'undefined' || !RD) return r;
  r = r.filter(e => e[0] != 'Open in Chromium'); const u = x && x.url || '', k = exwKind(x && x.tab);
  const add = [];
  if (/^https?:/i.test(u) && !k.tor && typeof USER != 'undefined' && USER && USER.r != 'guest') add.push([k.priv ? 'Open in a Chromium window (incognito)' : 'Open in a Chromium window', () => extwinOpen(u, {priv: k.priv})]);
  add.push(['Chrome Web Store extensions…', () => exwRemind({url: /^https?:/i.test(u) ? u : '', priv: k.priv, tor: k.tor})]);
  return add.concat(r) } }
/* an extension's page on the Chrome Web Store, opened in an Oracle tab: the reminder, once a page */
(function () { let last = ''; addEventListener('message', e => { const m = e.data; if (!m || m.rudolfShell != 'tabev' || m.ev != 'nav') return;
  const u = String(m.url || ''); if (!/^https:\/\/(chromewebstore\.google\.com\/detail\/|chrome\.google\.com\/webstore\/detail\/)/.test(u) || u == last) return; last = u;
  notify('Extensions', EXW_WORDS + ' Learn more: about:safety.', {app: 'Oracle', action: () => exwRemind({url: u})}) }) })();

/* ---- Settings › Oracle › Extensions */
async function exwSection(box) {
  if (typeof RD == 'undefined' || !RD || typeof USER == 'undefined' || !USER) return;
  box.innerHTML = `<h4 class='sh4'>Extensions</h4><p class='msg exwmsg'>${EXW_WORDS} There they never reach this computer's own services or the desktop's pages, never run in Tor windows, and run in incognito windows only if you allow them there (about:safety says why).</p><div class='exwl'></div>`;
  const l = box.querySelector('.exwl');
  if (USER.r == 'guest') { l.innerHTML = `<p class='msg'>Guest has no Chromium window: extensions are for accounts.</p>`; return }
  let s = null; try { s = await rd('oracle/ext?acct=' + encodeURIComponent(USER.id)) } catch (e) { l.innerHTML = `<p class='msg'></p>`; l.firstChild.textContent = 'The extensions could not be read: ' + e.message; return }
  if (!box.isConnected) return;
  const kpxw = v => v.id == 'oboonakemofpalcgghocfoadofidjkkk' ? (s.keepassxc ? ' KeePassXC is installed: they talk directly.' : ' It needs the KeePassXC app (Apps › Flathub).') : '';
  const rows = (s.vetted || []).map((v, i) => `<div class='r2 exwr'><label>${exwEsc(v.name)}</label><div><div class='rmrow' style='justify-content:flex-start'><button class='exwg' data-i='${i}'>${v.installed ? 'Manage' : 'Get'}</button></div><div class='msg'>${exwEsc(v.kind)}${v.installed ? ', in your Chromium window' : ''}. ${exwEsc(v.what)} About ${exwEsc(v.mb)} MB of memory while it runs.${kpxw(v)}</div></div></div>`).join('');
  const adm = typeof isAdmin == 'function' && isAdmin();
  l.innerHTML = rows + `<div class='r2'><label>Any extension</label><div><label class='ck'><input type='checkbox' class='exwany'${s.any ? ' checked' : ''}${adm ? '' : ' disabled'}> Allow any extension from the Chrome Web Store</label><div class='msg'>${s.any ? 'On: any extension can be added in a Chromium window opened from Oracle, on every account of this computer; each still never reaches this computer\'s own services.' : 'Off: only the extensions above can be added.'}${adm ? '' : ' Only an administrator can change this.'}</div></div></div>
<div class='rmrow' style='justify-content:flex-start'><button class='exwo'>Open a Chromium window</button></div>`;
  l.querySelectorAll('.exwg').forEach(b => b.onclick = () => { const v = s.vetted[+b.dataset.i]; extwinOpen(v.installed ? 'chrome://extensions/?id=' + v.id : exwStore(v.id)) });
  l.querySelector('.exwo').onclick = () => extwinOpen(EXW_STORE);
  l.querySelector('.exwany').onchange = async e => { const on = e.target.checked; e.target.checked = !on;
    const cr = await elevate(on ? 'Allow any extension from the Chrome Web Store in Chromium windows opened from Oracle' : 'Allow only the listed extensions in Chromium windows opened from Oracle', {cred: 1}); if (!cr) return;
    try { await rd('oracle/ext?acct=' + encodeURIComponent(USER.id) + '&any=' + (on ? 1 : 0), {method: 'POST', body: JSON.stringify({n: cr.n, p: cr.p})}) } catch (x) { return notify('Extensions', x.message, {kind: 'error'}) }
    try { logEvt('sys', `${cr.n} ${on ? 'allowed' : 'stopped allowing'} any extension from the Chrome Web Store in Chromium windows`) } catch (x) {}
    exwSection(box) };
}
if (typeof signinPanel == 'function') { const _sp = signinPanel; signinPanel = function (c) { const r = _sp.apply(this, arguments); try { const b = document.createElement('div'); b.className = 'exwbox'; c.appendChild(b); exwSection(b) } catch (e) {} return r } }
