/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 16, items 2 and 3; the owner, 2026-12-07: the ThinkPad on a phone's hotspot said
   "Connected" while nothing reached the internet): "Connected, no internet", said wherever the network is shown. rudolfd's check
   (rudolfd-netportal.inc) answers "none" with a reason when this computer is on a network and nothing beyond it answers (net/portal's
   "why": refused, nodns, noroute, timeout; netportal63.js keeps it in NP63.why). The desktop then shows:
   - the network's taskbar icon: the amber "!" over the bars (net31.js's "limited" look), its tooltip "Connected to NAME, no internet";
   - the network pop-up: "Connected, no internet", one plain line for the reason, and "Check again" before Network Settings…
     (POST net/portal?check=1, as the sign-in window's own check);
   - one notification when a network that had internet loses it, or one is joined without it (not again every 2 minutes while it
     stays so; none while the network's sign-in window is open: that is netportal63.js's);
   - the Weather widget and app: the same reason in their own line;
   - Settings › Network: the same line at its top ("Connected, no internet." and the reason), with "Check again".
   With the check off (Settings › Privacy) rudolfd says "off" and no reason: "Connected", as before. On the native desktop the
   taskbar, its pop-up, the widgets and Settings are rudolf-native's and rudolf-settings' own (the same words and look); this page's
   notification runs where netportal63.js's does (np63Mine). ===== */
const NP64_WHY = {
  refused: 'This network is not passing traffic to the internet. On a phone\'s hotspot, check that its plan allows hotspot data.',
  nodns: 'This network\'s name service is not answering.',
  noroute: 'This network gave no way out to the internet.',
  timeout: 'Nothing is answering: the signal may be weak, or the network may be blocking this computer.'};
/* no internet on the network in use: rudolfd's "none" with a reason, and a network the taskbar shows as connected */
function np64No() { return typeof NP63 != 'undefined' && NP63.state == 'none' && !!NP64_WHY[NP63.why] && typeof N31 != 'undefined' && !!N31.cur }
const np64Line = () => np64No() ? NP64_WHY[NP63.why] : '';
/* the network's name, as the pop-up's rows name it: Wi-Fi's network, mobile data's carrier, else the cable's adapter */
function np64Name(i) {
  if (!i) return '';
  if (i.cellular) return 'mobile data' + (typeof net31Cell == 'function' && net31Cell(i) ? ' (' + net31Cell(i) + ')' : '');
  if (i.wireless) return i.ssid ? (typeof wfDecode == 'function' ? wfDecode(i.ssid) : i.ssid) : 'Wi-Fi';
  return 'Ethernet (' + i.name + ')';
}
const np64Tip = i => 'Connected to ' + np64Name(i) + ', no internet';
/* Check again: rudolfd checks now (8 s at most), the answer read as it comes */
let NP64_CK = 0;
async function np64Check() {
  if (NP64_CK) return; NP64_CK = Date.now(); np64Redraw();
  try { await rdPost('net/portal?check=1') } catch (e) {}
  for (let i = 0; i < 6; i++) { await new Promise(r => setTimeout(r, 2000)); try { await np63Poll() } catch (e) {} if (!np64No()) break }
  NP64_CK = 0; np64Redraw();
}
function np64Btn(cls) { const b = document.createElement('button'); b.className = cls; b.textContent = NP64_CK ? 'Checking…' : 'Check again'; b.disabled = !!NP64_CK; b.onclick = e => { e.stopPropagation(); np64Check() }; return b }
/* the network's pop-up: its line, the reason under it, and Check again before Network Settings… */
function np64Fill(p) {
  const on = np64No(), s = p.querySelector('.nps'), o = p.querySelector('.npo'); let w = p.querySelector('.npw'), b = p.querySelector('.npck');
  if (on) {
    if (!w && s) { w = document.createElement('div'); w.className = 'npw'; w.style.cssText = 'color:#4b5563;margin:-2px 0 6px'; s.after(w) }
    if (w) w.textContent = np64Line();
    if (b) b.replaceWith(b = np64Btn('npck')); else if (o) { b = np64Btn('npck'); o.before(b) }
  } else { if (w) w.remove(); if (b) b.remove() }
}
if (typeof net31Fill == 'function') { const _f = net31Fill; net31Fill = function (p) { const r = _f.apply(this, arguments); try { np64Fill(p) } catch (e) {} return r } }
/* Settings › Network: the same line at its top, with Check again */
function np64Set(box) {
  box.replaceChildren(); box.hidden = !np64No(); if (box.hidden) return;
  const m = document.createElement('div'), t = document.createElement('b'); m.className = 'msg'; t.textContent = 'Connected, no internet.'; m.append(t, ' ' + np64Line());   /* (the pop-up's words: the network itself is named just below, in Wi-Fi) */
  const r = document.createElement('div'); r.className = 'rmrow'; r.style.justifyContent = 'flex-start'; r.append(np64Btn('np64ck'));
  box.append(m, r);
}
if (typeof netPanelS == 'function') netPanelS = __after(netPanelS, function (c, W) {
  if (typeof RD == 'undefined' || !RD || c.dataset.oracle) return;
  const d = c.querySelector(':scope > .sp25'); if (!d || d.querySelector('.np64s')) return;
  const box = document.createElement('div'); box.className = 'np64s'; d.prepend(box); np64Set(box);
  if (typeof net31Poll == 'function' && !N31.cur) net31Poll().then(() => np64Set(box));
}, 'noinet64.js');
/* the Weather widget's and app's line when they cannot reach Open-Meteo */
const np64Wx = base => { if (typeof np63Failed == 'function') np63Failed(); return np64No() ? base + ' ' + np64Line() : base };
/* everything that shows it, again */
function np64Redraw() {
  try { if (typeof net31Upd == 'function') net31Upd() } catch (e) {}
  document.querySelectorAll('.np64s').forEach(np64Set);
  document.querySelectorAll('[data-wx]').forEach(b => { if (b.dataset.wxerr) b.textContent = np64Wx('Weather needs an internet connection. Trying again…') });
}
/* one notification: a network that had internet loses it, or one is joined without it (NP64_SAID: the network it was said for) */
let NP64_SAID = '';
async function np64Note() {
  if (NP63.state == 'online' || NP63.state == 'signin' || NP63.state == 'off') { NP64_SAID = ''; return }
  if (NP63.state != 'none' || !NP64_WHY[NP63.why] || !NP63.network) return;
  if (NP64_SAID == NP63.network) return; NP64_SAID = NP63.network;
  if (!np63Mine() || (typeof np63Win == 'function' && np63Win())) return;
  if (typeof net31Poll == 'function') try { await net31Poll() } catch (e) {}   /* (the network's name as it is now) */
  const i = typeof N31 != 'undefined' ? N31.cur : null;
  notify(i ? np64Tip(i) : 'Connected, no internet', NP64_WHY[NP63.why], {app: 'Network', action: () => settings('net')});
}
if (typeof np63Changed == 'function') { const _c = np63Changed; np63Changed = function () { const r = _c.apply(this, arguments); try { np64Redraw(); np64Note() } catch (e) {} return r } }
