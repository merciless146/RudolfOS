(function(){var F=function oraFindFn(o) {
  const F = window.__rudolfFind || (window.__rudolfFind = {q: null, mc: false, r: [], i: -1});
  const HL = typeof CSS != 'undefined' && CSS.highlights && typeof Highlight == 'function';
  const clear = () => { try { if (HL) { CSS.highlights.delete('rudolf-find'); CSS.highlights.delete('rudolf-find-cur') } else if (F.r.length) getSelection().removeAllRanges() } catch (e) {} F.r = []; F.i = -1; F.q = null };
  if (o.stop) { clear(); return {n: 0, i: 0} }
  if (o.sel) { let s = ''; try { s = String(getSelection() || '').trim() } catch (e) {} return {sel: s.length <= 200 && !/\n/.test(s) ? s : ''} }
  const q = String(o.text || '').slice(0, 500); if (!q) { clear(); return {n: 0, i: 0} }
  if (F.q !== q || F.mc !== !!o.mc || !o.again) {
    clear(); F.q = q; F.mc = !!o.mc;
    /* the visible text nodes, joined; a block's edge (or a hidden part) breaks a match, as in Chromium's find */
    const root = document.body || document.documentElement, nodes = [], blk = new Map();
    const blockOf = el => { let e = el; while (e && e !== root) { let b = blk.get(e); if (b === undefined) { let d = ''; try { d = getComputedStyle(e).display } catch (x) {} b = !/^(inline|contents)/.test(d); blk.set(e, b) } if (b) return e; e = e.parentElement } return root };
    if (root) { const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => { const p = n.parentElement;
        if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA|SELECT|OPTION)$/.test(p.tagName) || !n.data) return NodeFilter.FILTER_REJECT;
        if (p.checkVisibility && !p.checkVisibility({visibilityProperty: true})) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT }});
      for (let n = tw.nextNode(), k = 0; n && k < 20000; n = tw.nextNode(), k++) nodes.push(n) }
    let txt = '', at = [], prev = null;
    for (const n of nodes) { const b = blockOf(n.parentElement); if (prev && b !== prev) txt += '\u0000'; prev = b; at.push([txt.length, n]); txt += n.data }
    const hay = F.mc ? txt : txt.toLowerCase(), nd = F.mc ? q : q.toLowerCase(), pos = (k) => { let lo = 0, hi = at.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (at[m][0] <= k) lo = m; else hi = m - 1 } return at[lo] };
    for (let k = hay.indexOf(nd); k >= 0 && F.r.length < 1000; k = hay.indexOf(nd, k + nd.length)) {
      try { const a = pos(k), b = pos(k + nd.length - 1), r = document.createRange(); r.setStart(a[1], k - a[0]); r.setEnd(b[1], k + nd.length - b[0]); F.r.push(r) } catch (e) {} }
    F.i = F.r.length ? (o.back ? F.r.length - 1 : 0) : -1;
    if (HL && F.r.length) { try { if (!document.getElementById('rudolf-find-css')) { const s = document.createElement('style'); s.id = 'rudolf-find-css';
        s.textContent = '::highlight(rudolf-find){background-color:#fde047;color:#111}::highlight(rudolf-find-cur){background-color:#f97316;color:#000}'; (document.head || document.documentElement).appendChild(s) }
      CSS.highlights.set('rudolf-find', new Highlight(...F.r)) } catch (e) {} }
  } else if (F.r.length) F.i = (F.i + (o.back ? F.r.length - 1 : 1)) % F.r.length;
  const r = F.r[F.i];
  if (r) { try { if (HL) CSS.highlights.set('rudolf-find-cur', new Highlight(r)); else { const s = getSelection(); s.removeAllRanges(); s.addRange(r) } } catch (e) {}
    try { const el = r.startContainer.parentElement, b = r.getBoundingClientRect(); if (b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth) el.scrollIntoView({block: 'center', inline: 'nearest'}) } catch (e) {} }
  return {n: F.r.length, i: F.i + 1};
};addEventListener("message",function(e){var d=e.data;if(e.source!==parent||!d||!d.rfind)return;var r;try{r=F(d.rfind)}catch(x){r={n:0,i:0}}parent.postMessage({rfound:r,id:d.id},"*")});addEventListener("keydown",function(e){if(!e.isTrusted)return;var c=e.ctrlKey||e.metaKey,a="";if(c&&!e.shiftKey&&!e.altKey&&e.code=="KeyF")a="cf";else if(!c&&!e.altKey&&e.code=="F3")a=e.shiftKey?"sf3":"f3";else if(c&&!e.altKey&&e.code=="KeyG")a=e.shiftKey?"sf3":"f3";if(a){e.preventDefault();e.stopPropagation();parent.postMessage({rfkey:a},"*")}},true)})()
