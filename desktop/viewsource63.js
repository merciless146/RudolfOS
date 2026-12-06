/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 35): View page source in Oracle =====
   Ctrl+U, the page's right-click menu ("View page source") and Oracle's ☰ menu open a new tab beside the page, titled
   "view-source: ADDRESS", read only: the page's HTML as it was sent, with line numbers, tags, attributes and comments
   coloured, long lines wrapped behind a switch, Find (Ctrl+F), and links in it that open in a new tab (only http,
   https and relative addresses: never javascript:). Only text (textContent, never a page's HTML put back as HTML:
   Part 0's Trusted Types and htmlsinks.py stay clean); more than 10 MB is cut, and says so.
   - The text is fetched again through the tab's own session: a real tab asks the shell (iso/shell/shell.js's op
     "source"; Lite: rudolf-webkit's), which fetches in the tab's page with the tab's cookies, its proxy (a Tor
     window's through Tor, so nothing leaves outside it) and its HTTP cache. The fetch is a plain GET; a page that
     cannot be fetched again (a form's POST result, a server that refuses a GET) says so, and the form is never sent
     a second time.
   - Oracle's own pages (about:, a file on C:, a site shown in a frame with no shell) are the page Oracle itself holds:
     there is nothing to ask a session for, and its text is what Oracle shows.
   - The tab is Oracle's own page (not the engine's view-source:, which a Controlled Frame may not navigate to and which
     Lite's WebKit draws its own way), so it is the same on Chromium, Lite and Native.
   browser() calls vsSource({W, T, tabs, newTab, say}) once per window; page1() asks vsPage(u, doc, lk, esc) for the
   tab's page; the frame's own script is desktop/frames63/viewsource63.js (a fixed text, listed by hash). ===== */
const VS_MAX = 10 * 1024 * 1024;   /* 10 MB, then the source is cut and the page says so */
const VS_STATE = new Map();        // "view-source:URL" -> {u, text, n, cut, err, how, loading, tab}
const VS_WINS = new Set();         // one vsSource() per Oracle window: whose tabs get the frames' messages
let VS_ID = 0; const VS_WAIT = new Map();
const vsIs = u => /^view-source:/i.test(String(u || ''));
const vsTarget = u => String(u || '').replace(/^view-source:\s*/i, '');
const vsKey = u => 'view-source:' + vsTarget(u);
function vsState(k) { let s = VS_STATE.get(k); if (!s) { s = {u: vsTarget(k), text: null}; VS_STATE.set(k, s) } return s }
/* every tab showing that view-source address gets its text (the frame asks when it starts; the fetch may finish later) */
function vsPush(tabs, k) {
  const s = VS_STATE.get(k); if (!s || typeof s.text != 'string') return 0;
  let n = 0;
  for (const t of tabs()) { try { if (t.h && t.h[t.i] === k && t.fr && t.fr.contentWindow && !t.real) { t.fr.contentWindow.postMessage({vshtml: s.text, cut: !!s.cut, note: s.err || '', n: s.n || 0}, '*'); n++ } } catch (e) {} }
  return n;
}
/* the tab's page (page1 asks; the frame draws it, and fills itself when the text is there) */
function vsPage(u, doc, lk, esc) {
  if (!vsIs(u)) return null;
  const k = vsKey(u), s = vsState(k), a = String(s.u);
  const note = s.err ? esc(s.err) : s.cut ? 'The page is larger than 10 MB: its source is cut after the first 10 MB.' : '';
  const html = `<!doctype html><meta charset='utf-8'><title>${esc('view-source: ' + a)}</title>
<style>html,body{margin:0;height:100%;font:13px/1.45 Tahoma,Arial,sans-serif;color:#111;background:#fff}
body{display:flex;flex-direction:column}
#vst{display:flex;gap:8px;align-items:center;padding:6px 10px;background:#f3f4f6;border-bottom:1px solid #d1d5db;flex-wrap:wrap}
#vst .a{flex:1;min-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#1f2937;font-weight:600}
#vst input[type=search]{width:180px;padding:3px 7px;border:1px solid #9ca3af;border-radius:4px;font:inherit}
#vst label{display:flex;gap:4px;align-items:center;white-space:nowrap}
#vsb{flex:1;overflow:auto;min-height:0;background:#fff}
#vsnote{padding:4px 10px;background:#fffbeb;border-top:1px solid #fde68a;color:#92400e;font-size:12px}
#vsnote:empty{display:none}
.vl{display:flex;white-space:pre;font:12px/1.5 Consolas,"DejaVu Sans Mono",monospace}
.vl .n{flex:none;width:56px;padding:0 8px 0 4px;text-align:right;color:#9ca3af;background:#fafafa;border-right:1px solid #eee;user-select:none}
.vl .c{flex:1;min-width:0;padding-left:6px;white-space:pre}
body.wrap .vl .c{white-space:pre-wrap;word-break:break-word}
.vl.hit{background:#fef3c7}
.t{color:#0b5394}.tn{color:#1e40af}.an{color:#7c3aed}.av{color:#047857}.cm{color:#6b7280;font-style:italic}.u{color:#1d4ed8;text-decoration:underline;cursor:pointer}
.vsm{padding:18px;color:#6b7280}
</style><body>
<div id='vst'><span class='a'></span><label><input type='checkbox' id='vsw'> Wrap long lines</label><input type='search' id='vsq' placeholder='Find in source (Ctrl+F)' aria-label='Find in source' spellcheck='false'><span id='vsn' aria-live='polite'></span></div>
<div id='vsb'><div class='vsm'>Loading the page's source…</div></div>
<div id='vsnote'>${note}</div>
${'<scr' + 'ipt type="application/json" id="vs-meta">' + JSON.stringify({u: a, cut: !!s.cut, n: s.n || 0}).replace(/</g, '\\u003c') + '</scr' + 'ipt>'}
${frameJs('viewsource63')}</body>`;
  return {title: 'view-source: ' + a, html};
}
/* the message the page shows when the text could not be fetched again */
function vsWhy(r) {
  if (!r) return 'This page cannot be fetched again.';
  if (r.why == 'post') return 'This page cannot be fetched again: it was the result of a form, and sending the form a second time could repeat what it did.';
  if (r.why == 'type') return 'This address is not a web page.';
  if (r.status == 405) return 'This page cannot be fetched again: it was the result of a form, and sending the form a second time could repeat what it did.';
  if (r.status) return 'This page cannot be fetched again (the server answered ' + r.status + ').';
  return 'This page could not be fetched again' + (r.why ? ' (' + String(r.why).slice(0, 120) + ')' : '') + '.';
}
/* one Oracle window's View source */
function vsSource(c) {
  const T = c.T, tabs = c.tabs, newTab = c.newTab, say = c.say || (() => {});
  const cur = () => { const t = T(); return t ? (t.real ? (t.ru || t.h[t.i]) : t.h[t.i]) : '' };
  function settle(k, o) {   // the text (or why there is none) goes to every frame showing it, and a new tab gets it at once
    const s = vsState(k);
    if (o && typeof o.text == 'string' && o.text !== '') { s.text = o.text.slice(0, VS_MAX); s.cut = !!o.cut || o.text.length > VS_MAX; s.n = s.text.length; s.err = '' }
    else if (o && o.err) { s.text = ''; s.n = 0; s.cut = false; s.err = o.err }
    else { s.text = ''; s.n = 0; s.cut = false; s.err = 'This page did not give its source again.' }
    s.loading = 0; vsPush(tabs, k);
  }
  async function vsLoad(k) {
    const s = vsState(k), u = s.u, tab = s.tab;
    if (s.loading || typeof s.text == 'string') return;
    s.loading = 1; s.err = '';
    /* Oracle's own page, or a file on C: shown in a frame: its text is the page Oracle has */
    if (tab && !tab.real && typeof tab.src == 'string' && tab.src) return settle(k, {text: tab.src});
    /* a real tab: the shell fetches it again in the tab's own session (its cookies, its proxy, its cache) */
    if (tab && tab.real && tab.rt && typeof rtOn == 'function' && rtOn() && typeof rtCmd == 'function') {
      const id = ++VS_ID;
      const r = await new Promise(res => {
        const tm = setTimeout(() => { if (VS_WAIT.has(id)) { VS_WAIT.delete(id); res({why: 'no answer'}) } }, 20000);
        VS_WAIT.set(id, o => { clearTimeout(tm); res(o) });
        try { rtCmd(tab.rt, 'source', {id}) } catch (e) { clearTimeout(tm); VS_WAIT.delete(id); res({why: 'no shell'}) }
      });
      if (r && r.ok) return settle(k, {text: r.text, cut: r.cut});
      return settle(k, {err: vsWhy(r)});
    }
    /* no shell (a site in a plain frame, or the test page): asked again with the desktop's own session */
    try {
      const r = await fetch(u, {credentials: 'include', cache: 'default'});
      const ct = String(r.headers.get('content-type') || '').toLowerCase();
      if (!r.ok) return settle(k, {err: vsWhy({status: r.status})});
      if (ct && !/html|xml|text\/plain/.test(ct)) return settle(k, {err: vsWhy({why: 'type'})});
      settle(k, {text: await r.text()});
    } catch (e) { settle(k, {err: vsWhy({why: String((e && e.message) || e).slice(0, 100)})}) }
  }
  function open(u, tab) {
    const k = vsKey(u), s = vsState(k);
    s.tab = tab || s.tab; s.u = vsTarget(u); s.err = ''; s.text = null; s.loading = 0;
    vsLoad(k); newTab(k);
  }
  /* Ctrl+U (and ☰ › View source): this tab's page, in a tab beside it */
  function here() {
    const t = T(); if (!t) return 0;
    const u = cur() || '';
    if (/^view-source:/i.test(u)) { say('This is already the page\'s source.'); return 0 }
    if (!/^(https?|file|about):/i.test(u)) { say('There is no source to look at here.'); return 0 }
    open(u, t); return 1;
  }
  /* the page's right-click menu: on a link, an image or a selection the items of 1.6.4's Part 25 (linkmenu64.js);
     elsewhere the tab's keys, and View page source */
  function menu(x, y, o, tab) {
    if (typeof cmenu != 'function') return;
    if (typeof oraCtxMenu == 'function' && oraCtxMenu(x, y, o, tab, win)) return;   /* (1.6.4 Part 25) */
    cmenu(x, y, [['Back', () => key_(c.back), c.canBack && c.canBack()], ['Forward', () => key_(c.fwd), c.canFwd && c.canFwd()],
      ['Reload', () => key_('f5')], '-', ['Copy address', () => { try { navigator.clipboard.writeText(cur()) } catch (e) {} }],
      ['View page source', here]], {title: 'Page'});
  }
  const key_ = a => { try { c.keyTab && c.keyTab(a) } catch (e) {} };
  const win = {here, open, load: vsLoad, menu, tabs, newTab, T, cur, W: c.W, say};
  VS_WINS.add(win);
  return win;
}
/* the shell's answer is for the window whose tab asked (tabs26.js: tabev source → VS_WAIT) */
function vsGot(o) { const w = o && VS_WAIT.get(o.id); if (!w) return 0; VS_WAIT.delete(o.id); w(o); return 1 }
/* the frames' messages: ready (send the text), a link (a new tab), a right-click (the menu) */
addEventListener('message', e => {
  const d = e.data; if (!d || typeof d != 'object') return;
  let owner = null;
  for (const w of VS_WINS) { try { for (const t of w.tabs()) if (t.fr && t.fr.contentWindow === e.source) owner = {w, t} } catch (x) {} }
  if (!owner) owner = {w: VS_WINS.size ? [...VS_WINS][VS_WINS.size - 1] : null, t: null};
  const w = owner.w; if (!w) return;
  if (d.vsready) { const k = vsKey(String(d.u || w.cur())); if (VS_STATE.has(k)) { const s = VS_STATE.get(k); if (typeof s.text != 'string' && !s.loading) w.load(k); vsPush(w.tabs, k) } }
  else if (typeof d.vsopen == 'string') {
    /* (1.6.4 Part 25, Claude's review of it: the same check as {ctx} below -- the source view's own page is a tab of Oracle's,
       with the text as its srcdoc; a website loaded in a frame must not make Oracle open a tab of its choosing) */
    if (!owner.t || owner.t.real || !owner.t.fr || !owner.t.fr.hasAttribute('srcdoc')) return;
    if (/^https?:\/\//i.test(d.vsopen) && !/^\s*javascript:/i.test(d.vsopen)) w.newTab(d.vsopen) }
  else if (Array.isArray(d.ctx)) {
    /* (1.6.4 Part 25, Claude's review of it, item 5: the menu is for Oracle's own page only -- a website loaded in a frame can
       post this too, and it got Oracle's menu (the page's, or a link's of its choosing) with no click at all) */
    if (!owner.t || owner.t.real || !owner.t.fr || !owner.t.fr.hasAttribute('srcdoc')) return;
    let x = +d.ctx[0] || 0, y = +d.ctx[1] || 0;
    { const r = owner.t.fr.getBoundingClientRect(); x += r.left; y += r.top }
    w.menu(x, y, {lk: d.lk, lt: d.lt, im: d.im, sel: d.sel}, owner.t);
  }
});
