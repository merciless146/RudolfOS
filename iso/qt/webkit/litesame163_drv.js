/* 1.6.3 (Lite against Chromium, litesame163_t.js): the steps the test takes in the desktop page, the same in both engines. Chromium
   gets this file as Playwright's init script; Lite's page (rudolf-webkit) gets it from the stand-in rudolfd (same_rd.py, DIR/lite)
   at the top of <head>, before the page's own policy, with window.__LT_POLL set: then it asks the stand-in for each step
   (GET /__lt/cmd, long-polled) and posts the answer back (POST /__lt/res). A step is chosen by name: nothing here runs text it is
   given as code (the page's policy refuses eval, and the test needs none). Test-only: never part of the page. */
(() => {
  const R = e => { if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null };
  const q = s => document.querySelector(s);
  const shown = () => [...document.querySelectorAll('.win')].filter(e => e.offsetParent && e.getBoundingClientRect().width);
  const run = async (op, a) => {
    switch (op) {
      case 'ready': return typeof userLogin == 'function' && !!q('#login') && getComputedStyle(q('#login')).display != 'none';
      case 'focus': { const e = q(a); if (e) e.focus(); return !!e && document.activeElement === e }
      case 'signed': return typeof USER != 'undefined' && !!USER && getComputedStyle(q('#login')).display == 'none';
      case 'clean': {   /* (between cases: no window, menu, dialog or notification left) */
        document.querySelectorAll('.rmodal,.ctx,.np').forEach(e => e.remove());
        if (window.SW) { try { SW._ok = 1; SW.close() } catch (e) {} }
        if (typeof wins != 'undefined') wins.slice().forEach(w => { try { w.close() } catch (e) {} });
        const m = q('#menu'); if (m && m.offsetParent && q('#start')) q('#start').click();
        document.querySelectorAll('.ntoast,#ntoasts>*').forEach(e => e.remove());
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        return shown().length;
      }
      case 'toasts': document.querySelectorAll('.ntoast,#ntoasts>*').forEach(e => e.remove()); if (document.activeElement && document.activeElement !== document.body && !a) document.activeElement.blur(); return 1;
      case 'launch': launch(a); return 1;
      case 'settings': settings(a); return 1;
      case 'start': q('#start').click(); return 1;
      case 'netpop': net31Pop(); return 1;   /* (1.6.4 Part 16: the network's pop-up) */
      case 'flyend': { const n = q('.np31'); if (n) n.scrollTop = n.scrollHeight; return n ? n.scrollTop : -1 }   /* (1.6.4, track M: the network pop-up scrolled to its end) */
      case 'lock': (typeof lockScreen == 'function' ? lockScreen : showLogin)(); return 1;
      case 'ask': docAsk('1 document has changes that are not saved. Close anyway?', 'Close', 'Keep open'); return 1;
      case 'save': fileDlg({mode: 'save', name: 'NOTES.TXT'}); return 1;
      case 'top': { const w = shown().pop(), c = w && w.querySelector('.sc'); if (c) c.scrollTop = 0; return 1 }
      case 'end': { const w = shown().pop(), c = w && w.querySelector('.sc'); if (c) c.scrollTop = c.scrollHeight; return c ? c.scrollTop : -1 }
      case 'boxes': {   /* (each shown element of a part, its place and size: on a failure, the first that differ are said) */
        const v = shown(), w = v.find(e => e.classList.contains('act')) || v[v.length - 1];
        /* (1.6.3 Part 22: Notepad's Save is File Explorer itself now — its picker's window, not the old modal box) */
        const root = {menu: q('#menu'), win: w, dlg: q('.rmodal .rmbox') || (q('.xpk') && q('.xpk').closest('.win')), signbox: q('#lockov .lkbox') || q('#login .lb'), bar: q('#bar'), fly: q('.np31')}[a];
        if (!root) return [];
        return [...root.querySelectorAll('*')].filter(e => e.getClientRects().length).slice(0, 600).map(e => { const r = e.getBoundingClientRect();
          return [e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className == 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''), Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] });
      }
      case 'rects': {
        const v = shown(), w = v.find(e => e.classList.contains('act')) || v[v.length - 1], t = w && w.querySelector('.tb');
        const l = [...document.querySelectorAll('#desk > .ic')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
        const x = l.length ? Math.min(...l.map(r => r.left)) : 0, y = l.length ? Math.min(...l.map(r => r.top)) : 0;
        return {bar: R(q('#bar')), menu: R(q('#menu')), win: R(w), title: w && t ? (r => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(t.getBoundingClientRect().bottom - r.top)])(w.getBoundingClientRect()) : null,
          dlg: R(q('.rmodal .rmbox')) || R(q('.xpk') && q('.xpk').closest('.win')), signbox: R(q('#lockov .lkbox')) || R(q('#login .lb')),
          icons: l.length ? [Math.round(x), Math.round(y), Math.round(Math.max(...l.map(r => r.right)) - x), Math.round(Math.max(...l.map(r => r.bottom)) - y)] : null,
          fly: R(q('.np31')), dark: document.body.className, page: window.SW && SW.k || ''};
      }
    }
    return 'no such step: ' + op;
  };
  window.__ltRun = run;
  if (!window.__LT_POLL) return;
  let n = 0;
  const loop = async () => {
    for (;;) {
      try {
        const r = await fetch('/__lt/cmd?n=' + n); if (r.status != 200) continue;
        const c = await r.json(); n = c.n; let v; try { v = await run(c.op, c.arg) } catch (e) { v = 'ERROR ' + (e && e.message || e) }
        await fetch('/__lt/res', {method: 'POST', body: JSON.stringify({n: c.n, v: v === undefined ? null : v})});
      } catch (e) { await new Promise(r => setTimeout(r, 300)) }
    }
  };
  addEventListener('DOMContentLoaded', loop);
})();
