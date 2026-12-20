/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 21, item 12): Prefer video formats the graphics card can play =====
   Built by Claude in Freebuff's place (the owner, 2026-12-20). One setting for each account (S.oav1, off by default). It is
   sent to Oracle's tabs as op av1 {cfg: {on}} (iso/shell/shell.js; fp.js gives the AV1 answers when the setting is on, the
   card has no AV1 decoder, or fingerprinting protection is on). It does nothing of its own to websites, and nothing new in
   rudolfd. Settings > Oracle > Video: its switch and one line of help, kept at once with oraAv1Save (as the page's other
   Oracle choices), after Fingerprinting and before Memory. Native Settings draws the same section (settings_web.c). ===== */
function oraAv1On() { return typeof S == 'object' && S && S.oav1 === true }
const ORA_AV1_HELP = 'Off: nothing changes. On: if the graphics card cannot decode AV1, Oracle\'s pages say AV1 cannot be played, so sites send VP9 or H.264. With fingerprinting protection on, Oracle says the same on every computer, whatever the card, so a site learns only that this setting is on. Pages loaded again use the change.';
function oraAv1Save(on) {
  if (typeof S != 'object' || !S) return;
  S.oav1 = !!on;
  if (typeof SC == 'object' && SC) SC.oav1 = S.oav1;
  try { persistS() } catch (e) {}
  oraAv1Send(true);
}
/* what the shell (or rudolf-webkit) is told */
let ORA_AV1_SENT = '';
function oraAv1Send(force) {
  try { if (typeof rtOn != 'function' || !rtOn()) return; const on = oraAv1On(), k = on ? '1' : '0';
    if (k === ORA_AV1_SENT && !force) return; ORA_AV1_SENT = k; shellSend({rudolfShell: 'tab', op: 'av1', cfg: {on}}) } catch (e) {}
}
/* (sent before the first tab, again whenever the shell says hello: a shell started again knows nothing) */
if (typeof rtOpen == 'function') { const _ro = rtOpen; rtOpen = function () { oraAv1Send(); return _ro.apply(this, arguments) } }
addEventListener('message', e => { const m = e.data; if (m && m.rudolfShell == 'hello') ORA_AV1_SENT = '' });
/* (another of the account's windows, or a new sign-in, may have changed S; Native Settings keeps it at once) */
setInterval(() => { try { if (typeof RT != 'undefined' && RT.size) oraAv1Send() } catch (e) {} }, 2000);
/* Settings > Oracle > Video */
function oraAv1Panel(c) {
  const h = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e };
  const box = h('div', null, 'oav1box'); c.appendChild(box);
  box.append(h('h4', 'Video', 'sh4'));
  const lb = h('label', null, 'ck'), cb = h('input');
  cb.type = 'checkbox'; cb.id = 'oav1'; cb.checked = oraAv1On();
  cb.onchange = () => { oraAv1Save(cb.checked); try { logEvt('sys', `${USER ? USER.n : 'Someone'} ${cb.checked ? 'turned on' : 'turned off'} preferring video formats the graphics card can play`) } catch (e) {} };
  lb.append(cb, ' Prefer video formats the graphics card can play');
  box.append(lb, h('div', ORA_AV1_HELP, 'msg'));
}
/* (one per account: userLogin takes the account's saved settings over S key by key, so an account that has never chosen would
   keep the last account's choice; each sign-in starts off, then takes its own) */
if (typeof userLogin == 'function') { const _ul = userLogin; userLogin = function () { try { if (typeof S == 'object' && S) delete S.oav1; if (typeof SC == 'object' && SC) delete SC.oav1 } catch (e) {} return _ul.apply(this, arguments) } }
if (typeof signinPanel == 'function') { const _sp = signinPanel; signinPanel = function (c) { const r = _sp.apply(this, arguments); try { oraAv1Panel(c) } catch (e) { console.warn('oravideo164', e) } return r } }
