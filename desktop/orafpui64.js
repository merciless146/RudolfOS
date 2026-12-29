/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 17, item 5's site menu and item 6): the fingerprinting protection's switch and Settings =====
   Built by Claude in Freebuff's place (the owner, 2026-12-13). Only orafp64.js's functions are used, never the setting's object itself:
   oraFpSet(), oraFpSave({m, off}), oraFpSiteOf(url), oraFpMode(url, {tor}), oraFpSiteOff(url, on). Nothing new in rudolfd.
   - The site menu beside Oracle's address (the shield's, orablock61.js): "Fingerprinting protection: On" (or "On (Strict)", "Off for
     this site", "Off in Settings") and its switch for the site, "Turn fingerprinting protection off (on) for this site": oraFpSiteOff,
     then the tab loaded again (rtCmd(t.rt, 'reload')), as the shield's own switch does. In a Tor window no switch: a line says Tor
     windows always look the same.
   - Settings › Oracle › Fingerprinting: Standard (the default), Strict, Off (one choice, kept at once with oraFpSave, as the page's
     other Oracle choices), a plain line under each; the sites set to Off, each with Remove (oraFpSiteOff(site, false)).
   The three desktops: the same page (Chromium and Lite), and Native's Oracle window is the page's too (its shield and menu); native
   Settings draws the same section (iso/sys/apps/settings_web.c). ===== */
const ORA_FP_WORDS = {
  std: ['Standard (the default)', 'Changes what a site reads (drawing, sound, hardware, screen and fonts) a little, differently for each site and each session, so a site cannot recognise you across sites.'],
  strict: ['Strict', 'Also blanks drawing and sound readback and hides fonts beyond Rudolf OS\'s own. This can break drawing apps and some pages: set those sites to Off from the menu beside the address.'],
  off: ['Off', 'Sites get the real values.']
};
/* the site menu's lines (called by orablock61.js's menu: row(text, f, cls) adds one; o.t the tab, o.u its address, o.tor a Tor window) */
function oraFpMenu(row, o) {
  if (!o || !/^https?:/i.test(o.u || '')) return;
  if (o.tor) { row('Fingerprinting protection: Tor windows always look the same', null, 'oblkn ofpn'); return }
  const site = oraFpSiteOf(o.u); if (!site) return;
  const m = oraFpMode(o.u), all = oraFpSet().m;
  if (all == 'off') { row('Fingerprinting protection: Off in Settings', null, 'oblkn ofpn'); return }
  row('Fingerprinting protection: ' + (m == 'off' ? 'Off for this site' : m == 'strict' ? 'On (Strict)' : 'On'), null, 'oblkn ofpn');
  row(m == 'off' ? 'Turn fingerprinting protection on for this site' : 'Turn fingerprinting protection off for this site', () => {
    oraFpSiteOff(o.u, m != 'off'); const t = o.t; if (t && t.rt) rtCmd(t.rt, 'reload'); if (o.sync) o.sync() }, 'ofps');
}
/* the choice for every site, kept at once (Settings' and, 1.6.5, the setup's: oobe65.js) */
function oraFpPick(k) {
  const x = oraFpSet(); x.m = k; oraFpSave(x);
  try { logEvt('sys', `${USER ? USER.n : 'Someone'} set Oracle's fingerprinting protection to ${ORA_FP_WORDS[k][0].replace(/ \(.*/, '')}`) } catch (e) {}
}
/* Settings › Oracle › Fingerprinting */
function oraFpPanel(c) {
  const box = document.createElement('div'); box.className = 'ofpbox'; c.appendChild(box);
  const h = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e };
  const draw = () => { const o = oraFpSet(); box.replaceChildren();
    box.append(h('h4', 'Fingerprinting', 'sh4'));
    box.append(h('div', 'A website can recognise this computer by how it draws and what it measures (its fingerprint), even without cookies. Pages loaded again use the change; Tor windows always look the same.', 'msg'));
    for (const k of ['std', 'strict', 'off']) {
      const d = h('div'), lb = h('label'), r = h('input'); r.type = 'radio'; r.name = 'ofpm'; r.value = k; r.className = 'ofpm-' + k; r.checked = o.m == k;
      r.onchange = () => { if (r.checked) oraFpPick(k) };
      lb.append(r, ' ' + ORA_FP_WORDS[k][0]); d.append(lb); box.append(d, h('div', ORA_FP_WORDS[k][1], 'msg'));
    }
    box.append(h('div', 'Sites where it is off (from the menu beside the address):', 'msg ofpt'));
    const u = h('div', null, 'ofpl'); if (!o.off.length) u.append(h('div', 'None', 'msg'));
    o.off.forEach(x => { const r = h('div'); r.style.cssText = 'display:flex;gap:8px;align-items:center;padding:3px 0'; const n = h('span', x); n.style.flex = '1';
      const b = h('button', 'Remove'); b.setAttribute('aria-label', 'Remove ' + x); b.dataset.ofprm = x; b.onclick = () => { oraFpSiteOff(x, false); draw() }; r.append(n, b); u.append(r) });
    box.append(u) };
  draw();
}
/* (one per account: userLogin takes the account's saved settings over S key by key, so an account that has never chosen would keep the
   last account's choice and its sites; each sign-in starts from Standard and no sites, then takes its own) */
if (typeof userLogin == 'function') { const _ul = userLogin; userLogin = function () { try { if (typeof S == 'object' && S) delete S.ofp; if (typeof SC == 'object' && SC) delete SC.ofp } catch (e) {} return _ul.apply(this, arguments) } }
if (typeof signinPanel == 'function') { const _sp = signinPanel; signinPanel = function (c) { const r = _sp.apply(this, arguments); try { oraFpPanel(c) } catch (e) { console.warn('orafpui64', e) } return r } }
