/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 17, item 5, the script's half): Oracle's fingerprinting protection's setting =====
   One per account, kept with its other site settings (S.ofp, beside the ad blocker's S.oblock; persistS):
     {m: 'std' | 'strict' | 'off', off: [sites]}   m: Standard (the default), Strict or Off for every site; off: the sites set to Off
                                                   (registrable domains, as fp.js names a site: maps.example.co.uk is example.co.uk)
   It is sent to Oracle's tabs as op fp {cfg} (the shell, iso/shell/shell.js; Lite's rudolf-webkit, the same op), before the first tab
   and again whenever it changes or the shell says hello; there it goes only into the script's own copy, with the window's key, in a
   world no page can reach (the shell's content script, rudolf-webkit's user script), and fp.js works out each frame's mode from it
   for the top frame's site: a page gets only that mode and its site's key, never the setting. A Tor window keeps its uniform answers
   whatever the setting says. A change reaches each tab's next page: whoever changes it reloads the tab it is about.
   For Settings › Oracle › Fingerprinting and the site menu's switch (item 6 and item 5's menu: Freebuff's):
     oraFpSet()                 the setting, checked: {m, off}
     oraFpSave({m, off})        keep it (the account's settings) and send it to the tabs
     oraFpSiteOf(url | host)    the site a page's address belongs to ('' for none: a page that is not http(s))
     oraFpMode(url | host)      what a page there gets: 'std', 'strict' or 'off' (in a Tor window: always 'tor'; pass {tor: true})
     oraFpSiteOff(url | host, on)   set a site to Off (on true) or back to the setting for every site (on false); sends it
   Nothing about the pages you visit leaves this computer: the setting is the account's, and only Oracle's tabs are told. ===== */
const ORA_FP_MODES = ['std', 'strict', 'off'];
const ORA_FP_DOM = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
/* (the registrable domain, as fp.js's siteOf: keep the two the same; orafp64_t.js checks them against each other) */
const ORA_FP_SLD2 = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'co.nz', 'co.jp', 'ne.jp', 'or.jp', 'co.kr', 'com.br', 'com.mx',
  'com.ar', 'com.cn', 'com.tw', 'com.tr', 'co.in', 'co.za', 'com.sg', 'com.hk', 'co.il']);
function oraFpSiteOf(u) {
  let h = String(u || '').trim().toLowerCase();
  if (/^[a-z][a-z0-9+.-]*:/.test(h)) { try { const x = new URL(h); if (!/^https?:$/.test(x.protocol)) return ''; h = x.hostname } catch (e) { return '' } }
  h = h.replace(/\.$/, ''); if (!h || !ORA_FP_DOM.test(h)) return '';
  const p = h.split('.'); if (p.length <= 2 || /^\d+$/.test(p[p.length - 1])) return h;
  const l2 = p.slice(-2).join('.'); return ORA_FP_SLD2.has(l2) ? p.slice(-3).join('.') : l2;
}
const oraFpSet = () => { const o = typeof S == 'object' && S && S.ofp && typeof S.ofp == 'object' ? S.ofp : {};
  return {m: ORA_FP_MODES.includes(o.m) ? o.m : 'std', off: Array.isArray(o.off) ? [...new Set(o.off.map(oraFpSiteOf).filter(Boolean))].slice(0, 2000) : []} };
function oraFpSave(o) {
  if (typeof S != 'object' || !S) return; o = o || {};
  S.ofp = {m: ORA_FP_MODES.includes(o.m) ? o.m : 'std', off: [...new Set((Array.isArray(o.off) ? o.off : []).map(oraFpSiteOf).filter(Boolean))].slice(0, 2000)};
  /* (kept at once, as orasleep63.js keeps its own: the saved settings are SC's, Settings' Apply copy) */
  if (typeof SC == 'object' && SC) SC.ofp = {m: S.ofp.m, off: S.ofp.off.slice()};
  try { persistS() } catch (e) {} oraFpSend(true);
}
function oraFpMode(u, w) { if (w && w.tor) return 'tor'; const s = oraFpSiteOf(u), o = oraFpSet(); return s && o.off.includes(s) ? 'off' : o.m }
function oraFpSiteOff(u, on) {
  const s = oraFpSiteOf(u); if (!s) return false; const o = oraFpSet();
  o.off = on ? o.off.concat([s]) : o.off.filter(x => x !== s); oraFpSave(o); return true;
}
/* what the shell (or rudolf-webkit) is told */
let ORA_FP_SENT = '';
function oraFpSend(force) {
  try { if (typeof rtOn != 'function' || !rtOn()) return; const c = oraFpSet(), k = JSON.stringify(c);
    if (k === ORA_FP_SENT && !force) return; ORA_FP_SENT = k; shellSend({rudolfShell: 'tab', op: 'fp', cfg: c}) } catch (e) {}
}
/* (sent before the first tab, again whenever the shell says hello: a shell started again knows nothing) */
if (typeof rtOpen == 'function') { const _ro = rtOpen; rtOpen = function () { oraFpSend(); return _ro.apply(this, arguments) } }
addEventListener('message', e => { const m = e.data; if (m && m.rudolfShell == 'hello') ORA_FP_SENT = '' });
/* (another of the account's windows, or a new sign-in, may have changed S) */
setInterval(() => { try { if (typeof RT != 'undefined' && RT.size) oraFpSend() } catch (e) {} }, 2000);
