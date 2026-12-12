/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 6, item 2): Inspect in Oracle =====
   Settings › Developer › "Developer tools for websites" (off by default; not shown to Guest) lets F12, Ctrl+Shift+I and the page's
   right-click menu ("Inspect") open the engine's own developer tools for THAT tab only, in a window of their own:
   - Chromium (the Chromium desktop and Native's Oracle): the shell (iso/shell/shell.js, op "inspect") puts a new random word into the
     tab's page, in the shell's own world, and tells rudolf-launch, which opens DevTools for the one tab that holds it, over
     Chromium's private pipe (no debugging port; never the desktop's own page: that stays with the Developer Console).
   - Never in a Tor window or the encrypted setting's windows (an inspector fetches source maps and the like outside the page's
     own rules), never Guest's tabs or a network's sign-in window: refused here, in the shell (whose caps then have no "inspect")
     and, for a Tor window's Chromium, in rudolf-launch; Guest's tabs and the sign-in window's are refused by rudolf-webkit too.
   - Lite (WebKit): rudolf-webkit (op "inspect") turns developer extras on for that tab's view alone, only then (off again when its
     tools close; never the desktop's own page), and shows WebKit's Web Inspector in a window of its own, "Web Inspector — ADDRESS".
     Lite has no Tor window of its own (a Tor window is Rudolf's Chromium on every engine) nor the encrypted setting's separate
     windows (an account's encrypted websites are its tabs in the page, as Standard's in the page are).
   With the switch off, F12 and Ctrl+Shift+I in a website do nothing (the shell stops them before Chromium) and the menu has no
   Inspect. Only textContent and elements are made here (Part 1's Trusted Types). ===== */
const INSP_KEY = 'bd164insp';
const inspOn = () => !!ld(INSP_KEY, false);
const inspGuest = () => typeof USER != 'undefined' && !!USER && USER.r == 'guest';
/* why this real tab (RT's entry) may not be inspected, or '' */
function inspWhyNot(r) {
  if (!inspOn()) return 'off';
  if (inspGuest()) return 'guest';
  if (!(typeof SHELL_CAPS != 'undefined' && SHELL_CAPS.includes('inspect'))) return 'engine';
  if (!r || r.signin) return 'tab';
  if (typeof lmTorWin == 'function' && lmTorWin(r.W)) return 'tor';
  if (typeof ONEAPP == 'object' && ONEAPP && ONEAPP.q && ONEAPP.q.get('enc') == '1') return 'enc';
  return '';
}
const INSP_SAY = {tor: 'Developer tools are not available in a Tor window.', enc: 'Developer tools are not available in this window (its websites are kept encrypted).',
  guest: 'Developer tools are not available to Guest.', engine: 'Developer tools are not available for this tab here.', tab: 'Developer tools are not available for this tab.',
  refused: 'Developer tools are not available for this tab.', none: 'Developer tools could not be opened: Oracle\'s browser does not offer them yet.', page: 'There is no page in this tab to inspect.'};
const inspSay = w => { try { if (typeof notify == 'function') notify('Inspect', INSP_SAY[w] || INSP_SAY.tab, {kind: 'error'}) } catch (e) {} };
let INSP_N = 0;
/* the tools for one real tab: from its keys (F12, Ctrl+Shift+I: quiet while the switch is off) or the menu */
function inspTab(tid, key) {
  const r = RT.get(tid), w = inspWhyNot(r);
  if (w) { if (w != 'off' && !(key && w == 'engine')) inspSay(w); return false }
  rtSend('inspect', tid, {id: ++INSP_N}); return true;
}
/* the shell's answer (tabev inspect {id, ok, why}) */
function inspAnswer(m) { if (m && !m.ok) inspSay(String(m.why || '')) }
/* the menu's item for an Oracle tab (t.rt: its real tab), or null */
function inspItem(t) {
  if (!t || !t.real || !t.rt || !RT.has(t.rt) || inspWhyNot(RT.get(t.rt))) return null;
  const tid = t.rt; return ['Inspect', () => inspTab(tid, 0)];
}
/* Settings › Developer: the switch, under the Developer Console's (tools56.js), and its own line on what it does */
{developerPanel = __after(developerPanel, function (c) {
  try {
    if (inspGuest()) return;
    const d = document.createElement('div'); d.className = 'inspect64';
    const lb = document.createElement('label'), cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'insp64';
    lb.append(cb, ' Developer tools for websites (Inspect in Oracle: F12, Ctrl+Shift+I)');
    const p = document.createElement('p'); p.className = 'msg';
    p.textContent = 'Opens the browser\'s own developer tools for one website\'s tab, in a window of their own (also Inspect in the page\'s right-click menu). Never in a Tor window, the windows of websites kept encrypted, or for Guest.';
    d.append(lb, p);
    cb.checked = inspOn(); cb.onchange = e => { e.stopPropagation(); svj(INSP_KEY, cb.checked) };
    /* (inside the Developer Console's section, so it goes wherever that section is put: dev63.js orders the page's sections) */
    const box = c.querySelector('.devtools56'), foot = c.querySelector(':scope > .sfoot');
    if (box) box.appendChild(d); else if (foot) foot.before(d); else c.appendChild(d);
  } catch (e) { console.warn(e) }
}, "inspect64.js");}
