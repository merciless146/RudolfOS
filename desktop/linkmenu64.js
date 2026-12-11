/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 25): Oracle's right-click menu on a link =====
   Chrome's order: Open link in new tab · Open link in new window · Open link in new private window · Open link in a Tor
   window | Copy link address · Copy link text | then the page's own items (View page source). On an image: Open image in new
   tab · Copy image address · Save image as…. With a selection: Copy · Search the web for "…". A mailto: or tel: link: copy
   the address and open the account's mail or phone app. No Inspect: Part 10, item 2 builds it; until then the menu has no
   item that does nothing.
   The page says what was clicked (iso/shell/shell.js's PAGE_JS on Chromium and Native's Oracle window; on Lite WebKit's
   own context-menu signal and its hit test, rudolf-webkit.c's on_tab_ctx; Oracle's own pages send it from
   desktop/frames63/oracle-ctx.js): the link resolved (http, https, mailto, tel and ftp only; never javascript: or data:),
   its text, an image's address, and whether a selection is not empty. Only trusted clicks count, and the address is
   checked again here (lmUrl) before it is used.
   A private or Tor window opens the link in its own profile, so nothing of the window it came from goes with it (no cookies;
   no referrer: its frames ask for none, mkTab in base_v24.html), and a Tor window stays Tor for a new tab. In a Tor window
   "Open in new window" and "Open in new private window" are windows outside Tor, and ask first (Claude's review of 1.6.4
   Part 25: the private one used to leave Tor unasked), and there is no "Save image as…" (it fetches outside Tor); a private
   window says its saved image is kept. A Guest account's windows open it the same way, and keep nothing.
   browser()'s viewsource63.js menu (VS.menu) hands every right-click here first, with the tab it came from. */
const LM_N = {n: 0}; const LM_WAIT = new Map();   // a selection asked of a real tab: id -> what to do with the text
/* the address as it may be used, at most 2,048 characters: a link's schemes and an image's, a second check here */
const LM_LK = /^(https?|mailto|tel|ftp):/i, LM_IM = /^https?:\/\//i;
const lmUrl = (u, re) => typeof u == 'string' && u.length <= 2048 && re.test(u);
function lmInfo(o) {
  o = o && typeof o == 'object' ? o : {};
  return {lk: lmUrl(o.lk, LM_LK) ? o.lk : '', lt: typeof o.lt == 'string' ? o.lt.slice(0, 200) : '', im: lmUrl(o.im, LM_IM) ? o.im : '', sel: !!o.sel};
}
function lmCopy(t) {
  t = String(t == null ? '' : t);
  try { const p = navigator.clipboard && navigator.clipboard.writeText(t); if (p && p.catch) p.catch(() => lmCopyBox(t)); return }
  catch (e) { lmCopyBox(t) }
}
function lmCopyBox(t) {   // (no clipboard API: the old way, over the page's own textarea; never the text as HTML)
  try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove() } catch (e) {}
}
const lmTorWin = W => !!(W && (W.tor || (W.el && W.el.classList.contains('otorw'))));
/* a new Oracle window with the link: its own profile when private (nothing of this window goes with it). In a Tor window it
   never makes a window outside Tor, whatever it is asked: tor59.js keeps its new windows in Tor, and lmOut below is the only
   way out -- the answer yes to the question, once. */
function lmOpen(u, priv) {
  /* (on the native desktop a window of its own, as Oracle's other windows) */
  if (typeof oaOut == 'function' && oaOut() && typeof oaPost == 'function') { oaPost({op: 'open', app: 'browser', url: u, priv: priv ? '1' : ''}); return }
  if (typeof browser != 'function') return;
  browser(u, priv ? {priv: 1} : {});
}
/* the answer yes to "Open outside Tor?": the one window outside Tor, through tor59.js's one-shot token (a page without tor59
   has no Tor window to leave, so the plain window) */
function lmOut(u, priv) { if (typeof torOutWin == 'function') torOutWin(u, priv); else lmOpen(u, priv) }
/* a Tor window with the link (a fresh one if none is open; Tor is asked for first, as the bookmarks bar's onion does) */
async function lmTorLink(u, say) {
  try { if (typeof rdPost == 'function') await rdPost('tor/start') } catch (e) {}
  if (typeof torOpenWin != 'function') { say('Browse with Tor needs the installed Rudolf OS.'); return }
  try { await torOpenWin([u]) } catch (e) { say('The Tor window could not open: ' + ((e && e.message) || e)) }
}
/* the address asked about itself: a prompt over Oracle's window, as its other questions */
function lmAsk(W, title, msg, yes, label) {
  /* (Claude's review of 1.6.4 Part 25: without the dialog there is no question, so there is no yes either -- a window outside
     Tor was opened by a question nobody was asked; it is not opened now) */
  if (typeof sdlg != 'function') { try { W && W.say && W.say('That question cannot be asked here, so nothing was opened.') } catch (e) {} return 0 }
  sdlg(W, title, msg, [['Cancel', null], [label || 'Continue', yes, 1]]);
  return 1;
}
function lmHost(u) { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.hostname : x.protocol.replace(':', '') + ' link' } catch (e) { return 'Link' } }
/* mailto: the account's mail app (mail25.js: Rudolf OS has no e-mail program of its own) */
function lmMail(u) {
  if (typeof emailCompose != 'function') return;
  const m = /^mailto:([^?]*)(?:\?(.*))?$/i.exec(u) || [], q = new URLSearchParams(m[2] || '');
  let to = m[1] || ''; try { to = decodeURIComponent(to) } catch (e) {}
  emailCompose({to: to, subject: q.get('subject') || ''});
}
/* a selection's words, the menu's labels being one line: at most 200 characters */
const lmSelT = t => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, 200);
/* the selection's text: read where it is (Oracle's own page, a frame) or asked of the tab (its page holds it) */
function lmSelAsk(tab, info, cb) {
  if (!info.sel) return cb('');
  if (!tab || !tab.real) {
    let s = '';
    try { if (tab && tab.fr && tab.fr.contentWindow) s = String(tab.fr.contentWindow.getSelection() || '') } catch (e) {}
    return cb(lmSelT(s));
  }
  if (!tab.rt || typeof rtSend != 'function') return cb('');
  const id = ++LM_N.n, tm = setTimeout(() => { LM_WAIT.delete(id); cb('') }, 1500);
  LM_WAIT.set(id, t => { clearTimeout(tm); cb(lmSelT(t)) });
  try { rtSend('seltext', tab.rt, {id}) } catch (e) { clearTimeout(tm); LM_WAIT.delete(id); cb('') }
}
/* the tab's answer (tabs26.js: tabev sel, base_v24.html's rtH.sel) */
function lmSel(id, text) { const f = LM_WAIT.get(id); if (!f) return 0; LM_WAIT.delete(id); try { f(String(text || '')) } catch (e) {} return 1 }
/* the menu: true when a link, an image or a selection was under the pointer and this built it (else the page's own) */
function oraCtxMenu(x, y, o, tab, win) {
  if (typeof cmenu != 'function' || !win) return false;
  const info = lmInfo(o);
  if (!info.lk && !info.im && !info.sel) return false;
  const W = win.W, say = s => { try { if (win.say) win.say(s) } catch (e) {} };
  lmSelAsk(tab, info, stxt => {
    const it = [], link = info.lk, sch = link ? link.slice(0, link.indexOf(':') + 1).toLowerCase() : '', tor = lmTorWin(W);
    const priv = !tor && !!(W && W.priv);   /* (a private window's downloads are kept: its item says so) */
    if (link) {
      if (sch == 'mailto:' || sch == 'tel:') {
        it.push(['Open with the ' + (sch == 'tel:' ? 'phone' : 'mail') + ' app', () => sch == 'tel:' ? (typeof telOpen == 'function' && telOpen(link)) : lmMail(link)]);
      } else {
        it.push(['Open link in new tab', () => { try { win.newTab(link) } catch (e) {} }]);
        it.push(['Open link in new window', () => {
          if (tor) lmAsk(W, 'Open outside Tor?', 'The site will see your address.', () => lmOut(link, false), 'Open in a normal window');
          else lmOpen(link, false) }]);
        /* (Claude's review of 1.6.4 Part 25, item 1: a private window from a Tor window is outside Tor too, so it is asked about,
           as the normal one; before, it left Tor without a word) */
        it.push(['Open link in new private window', () => {
          if (tor) lmAsk(W, 'Open outside Tor?', 'The site will see your address.', () => lmOut(link, true), 'Open in a private window');
          else lmOpen(link, true) }]);
        it.push(['Open link in a Tor window', () => lmTorLink(link, say)]);
      }
      it.push('-');
      it.push([sch == 'mailto:' ? 'Copy email address' : sch == 'tel:' ? 'Copy phone number' : 'Copy link address', () => lmCopy(link)]);
      if (info.lt && sch != 'mailto:' && sch != 'tel:') it.push(['Copy link text', () => lmCopy(info.lt)]);
    }
    if (info.im) {
      if (it.length) it.push('-');
      it.push(['Open image in new tab', () => { try { win.newTab(info.im) } catch (e) {} }]);
      it.push(['Copy image address', () => lmCopy(info.im)]);
      /* (Claude's review of 1.6.4 Part 25, item 2: this page fetches the image, not the window's own session, so a Tor window
         has no Save image at all -- the site would see this computer's address; and a private window's download stays in the
         account's list, which its item says plainly) */
      if (!tor) it.push([priv ? 'Save image as… (kept in Downloads)' : 'Save image as…', () => { if (typeof dlStart == 'function') dlStart(info.im); else say('This image cannot be saved here.') }]);
    }
    if (stxt) {
      if (it.length) it.push('-');
      it.push(['Copy', () => lmCopy(stxt)]);
      it.push(['Search the web for "' + (stxt.length > 32 ? stxt.slice(0, 32).replace(/\s+\S*$/, '') + '…' : stxt) + '"', () => { try { win.newTab('about:search?q=' + encodeURIComponent(stxt)) } catch (e) {} }]);
    }
    it.push('-');
    it.push(['View page source', () => { try { win.here() } catch (e) {} }]);
    { const ii = typeof inspItem == 'function' ? inspItem(tab) : null; if (ii) it.push(ii) }   /* (1.6.4 Part 6: Inspect) */
    cmenu(x, y, it, {title: link ? lmHost(link) : info.im ? 'Image' : 'Selection'});
  });
  return true;
}
