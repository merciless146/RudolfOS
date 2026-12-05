/* Oracle's View page source (1.6.3 Part 35): the tab's page, drawn from the text the window sends it.
   The text comes as a message ({vshtml: text}) and is only ever put in as textContent: no HTML of a page is made
   HTML again here. Lines are numbered; tags, attributes (name and value), comments and bare addresses are coloured;
   an address, or a link's href/src, opens in a new tab ({vsopen}) only when it is http, https or relative. Wrap long
   lines is the toolbar's switch; Find (Ctrl+F, Enter, Shift+Enter) goes through the text and marks its line. */
(function () {
  var M = (function () { try { return JSON.parse(document.getElementById('vs-meta').textContent) || {} } catch (e) { return {} } })();
  var $ = function (i) { return document.getElementById(i) };
  var say = function (m) { try { parent.postMessage(m, '*') } catch (e) {} };
  var SPANS = 0, MAXSP = 60000;           /* past this many coloured pieces the rest is plain text (a 10 MB page stays quick) */
  var text = '', lineAt = [], hits = [], hi = -1, q = '';
  $('vst').querySelector('.a').textContent = String(M.u || '');
  $('vsw').onchange = function () { document.body.classList.toggle('wrap', this.checked) };
  function addr(v) {   /* a link only when it is http, https or relative: never javascript:, data: or an engine's own */
    v = String(v == null ? '' : v).trim();
    if (!v) return null;
    if (/^(javascript|data|vbscript|blob|filesystem|about|chrome|chrome-extension|view-source):/i.test(v)) return null;
    if (/^https?:\/\//i.test(v)) return v;
    if (/^\/\//.test(v)) return 'https:' + v;
    if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return null;
    try { var u = new URL(v, M.u); return /^https?:$/i.test(u.protocol) ? u.href : null } catch (e) { return null }
  }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }
  function link(v, label) { var u = addr(v); if (!u) return el('span', 'av', label == null ? v : label);
    var a = el('a', 'u', label == null ? v : label); a.href = '#'; a.onclick = function (e) { e.preventDefault(); say({vsopen: u}) }; return a }
  /* one run of a line: a tag (with its attribute names and values), a comment, a bare address, or plain text */
  function tag(h, s) {
    var m = /^(<\/?)([A-Za-z][\w:-]*)/.exec(s);
    if (!m) { h.appendChild(el('span', 't', s)); return }
    h.appendChild(el('span', 't', m[1])); h.appendChild(el('span', 'tn', m[2]));
    var rest = s.slice(m[0].length), re = /([^\s=>\/"']+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s>]+)|(\/?>)|([\s\S])/g, a;
    while ((a = re.exec(rest))) {
      if (a[1]) {
        h.appendChild(el('span', 'an', a[1])); h.appendChild(document.createTextNode(a[2]));
        var v = a[3], isUrl = /^(href|src|action|poster|data|cite|formaction)$/i.test(a[1]);
        if (isUrl && v && !/^["']?\s*(javascript|data|vbscript|blob|about|chrome|view-source):/i.test(v)) {
          var quote = /^["']/.test(v) ? v[0] : '', inner = quote ? v.slice(1, -1) : v;
          if (quote) h.appendChild(el('span', 'av', quote));
          h.appendChild(link(inner, inner));
          if (quote) h.appendChild(el('span', 'av', quote));
        } else h.appendChild(el('span', 'av', v));
      } else if (a[4]) h.appendChild(el('span', 't', a[4]));
      else h.appendChild(el('span', 't', a[5]));
    }
  }
  function draw() {
    var b = $('vsb'); b.textContent = ''; lineAt = []; SPANS = 0;
    if (!text) { b.appendChild(el('div', 'vsm', $('vsnote').textContent || (M.n ? 'This page has no source to show.' : 'Loading the page\'s source…'))); return }
    var frag = document.createDocumentFragment(), i = 0, n = 0, L = text.split('\n');
    for (; i < L.length; i++) {
      lineAt.push(n);
      var raw = L[i], row = el('div', 'vl'), num = el('span', 'n', String(i + 1)), code = el('span', 'c');
      row.appendChild(num); row.appendChild(code); frag.appendChild(row);
      if (raw.length > 8192 || SPANS > MAXSP) { code.textContent = raw; n += raw.length + 1; continue }   /* very long lines, and the tail of a huge page: plain */
      var p = 0, open = false;
      while (p < raw.length) {
        var c = raw.indexOf('<!--', p), t2 = raw.indexOf('<', p), u2 = raw.search(/https?:\/\//);
        var at = -1, kind = '';
        if (c >= 0) { at = c; kind = 'cm' }
        if (t2 >= 0 && (at < 0 || t2 < at)) { at = t2; kind = 'tag' }
        var um = /https?:\/\/[^\s<>"']+/.exec(raw.slice(p));
        if (um) { var ua = p + um.index; if (at < 0 || ua < at) { at = ua; kind = 'url' } }
        if (at < 0) { code.appendChild(document.createTextNode(raw.slice(p))); break }
        if (at > p) code.appendChild(document.createTextNode(raw.slice(p, at)));
        if (kind == 'cm') {
          var end = raw.indexOf('-->', at + 4), seg = end < 0 ? raw.slice(at) : raw.slice(at, end + 3);
          code.appendChild(el('span', 'cm', seg)); SPANS++; p = at + seg.length; continue;
        }
        if (kind == 'url') { var u2s = /https?:\/\/[^\s<>"']+/.exec(raw.slice(at))[0]; code.appendChild(link(u2s, u2s)); SPANS++; p = at + u2s.length; continue }
        var gt = raw.indexOf('>', at), tseg = gt < 0 ? raw.slice(at) : raw.slice(at, gt + 1);
        if (gt < 0) { code.appendChild(el('span', 't', tseg)); break }
        tag(code, tseg); SPANS++; p = at + tseg.length;
      }
      n += raw.length + 1;
    }
    b.appendChild(frag);
    if (hi >= 0) mark(hi);
  }
  function mark(i) {
    var rows = $('vsb').querySelectorAll('.vl');
    for (var j = 0; j < rows.length; j++) rows[j].classList.remove('hit');
    var r = rows[i]; if (r) { r.classList.add('hit'); r.scrollIntoView({block: 'center'}) }
  }
  function find(back) {
    q = $('vsq').value; hits = []; hi = -1;
    if (!q || !text) { $('vsn').textContent = ''; return }
    var low = text.toLowerCase(), ql = q.toLowerCase(), p = 0, m;
    while ((m = low.indexOf(ql, p)) >= 0 && hits.length < 5000) { hits.push(m); p = m + Math.max(1, ql.length) }
    if (!hits.length) { $('vsn').textContent = 'No results'; return }
    if (back) hi = hits.length - 1; else hi = 0;
    show();
  }
  function step(d) { if (!hits.length) { find(d < 0); return } hi = (hi + d + hits.length) % hits.length; show() }
  function show() {
    if (hi < 0) { $('vsn').textContent = ''; return }
    var pos = hits[hi], lo = 0, hiL = lineAt.length - 1, mid = 0;
    while (lo <= hiL) { mid = (lo + hiL) >> 1; if (lineAt[mid] <= pos) { if (mid == lineAt.length - 1 || lineAt[mid + 1] > pos) break; lo = mid + 1 } else hiL = mid - 1 }
    mark(mid); $('vsn').textContent = (hi + 1) + ' of ' + hits.length;
  }
  $('vsq').addEventListener('keydown', function (e) {
    if (e.key == 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1) }
    else if (e.key == 'Escape') { this.value = ''; find(0); this.blur() }
    e.stopPropagation();
  });
  $('vsq').addEventListener('input', function () { find(0) });
  addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code == 'KeyF') { e.preventDefault(); $('vsq').focus(); $('vsq').select() }
    else if (!e.ctrlKey && !e.metaKey && e.key == 'F3') { e.preventDefault(); step(e.shiftKey ? -1 : 1) }
  });
  addEventListener('message', function (e) {
    if (e.source !== parent || !e.data) return;
    if (typeof e.data.vshtml == 'string') {
      text = e.data.vshtml;
      $('vsnote').textContent = e.data.note || (e.data.cut ? 'The page is larger than 10 MB: its source is cut after the first 10 MB.' : '');
      draw(); if (q) find(0);
    }
  });
  say({vsready: 1, u: M.u || ''});
})();
