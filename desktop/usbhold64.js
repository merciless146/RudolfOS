/* ===== 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2): USB devices held while the screen is locked (usbhold64).
   The page's lock screen (core25.js lockScreen) tells rudolfd (POST usb/hold/lock): a USB device plugged in while it is
   up waits, with no driver, until the account unlocks (the password, a finger: __lockDone), when rudolfd lets it in
   (POST usb/hold/unlock) and says what it was in System health; the device manager then announces each as when it is
   plugged in. A sign-in lets in anything left held (a page that started again while locked). The native desktop does
   this in rudolfd itself (desktop/lock, desktop/unlock), so its one-app windows (ONEAPP) ask nothing here.
   The question about a new keyboard ("A new keyboard was plugged in: allow it?") is the desktop's dialog (Freebuff's
   half: GET usb/hold's "ask", POST usb/hold/allow|deny?dev=, and POST usb/hold/asker?on=1 once the dialog is loaded);
   until it is there nothing is asked, and a keyboard held while locked is let in at unlock as everything else.
   ===== */
const usbHoldOn = () => !!RD && !(typeof ONEAPP == 'object' && ONEAPP);
function usbHoldPost(w) { if (!usbHoldOn()) return Promise.resolve(null); return rdPost('usb/hold/' + w).catch(() => null) }
{ const _lock = lockScreen; lockScreen = function () { const was = LOCKED; const r = _lock.apply(this, arguments); if (!was && LOCKED) usbHoldPost('lock'); return r } }
(function () { const o = window.__lockDone; window.__lockDone = () => { try { o && o() } catch (e) {} usbHoldPost('unlock') } })();
(function () { const o = window.__afterLogin; window.__afterLogin = () => { o && o(); usbHoldPost('unlock') } })();
