/* ===== Rudolf OS 1.5.9 (plan 15.2): HTML from a file, made safe before it is shown in the desktop's page
   safeHtml(html): the same HTML with nothing in it that can run. Parsed by the browser itself (DOMParser: an inert
   document, where nothing runs or loads), not by patterns, so the tricks that get past patterns (a slash for a space
   before onerror, entities, upper case, SVG and MathML, nested markup) do not work. Then:
   - elements that run or load things are removed with their contents: script, iframe, frame, frameset, object, embed,
     applet, base, link, meta, noscript, template, portal, SVG's animate, set and animateTransform (they can set an
     href to javascript:), SVG's foreignObject and MathML's annotation-xml (HTML inside them);
   - every attribute whose name begins with "on" is removed, and srcdoc, formaction, action, ping;
   - a link or source (href, src, xlink:href, poster, background, data, srcset, cite, longdesc) is kept only when it is
     relative, an anchor (#), or http, https, mailto, tel, blob, or data: for a picture (not SVG, which can carry script);
   - style attributes with expression(, javascript: or behavior: are removed;
   - the result is parsed and checked again (until nothing changes), so markup that would turn into something else
     when the browser reads it a second time cannot slip through.
   Used by WordPro's clean() (opening a document, pasting) and wherever a file's HTML is shown in the desktop's page. */
const SAFE_DROP = new Set(['SCRIPT','IFRAME','FRAME','FRAMESET','OBJECT','EMBED','APPLET','BASE','LINK','META','NOSCRIPT','TEMPLATE','PORTAL','ANIMATE','SET','ANIMATETRANSFORM','ANIMATEMOTION','FOREIGNOBJECT','ANNOTATION-XML','HANDLER','LISTENER']);
const SAFE_URLA = new Set(['href','src','xlink:href','poster','background','data','srcset','cite','longdesc','lowsrc','dynsrc','codebase','manifest','icon','formaction','action']);
function safeUrl(v) {
  const s = String(v || '').replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\ufeff]/g, '').toLowerCase();
  if (!s || s[0] == '#' || s[0] == '/' || s[0] == '.' || s[0] == '?') return true;
  const m = /^([a-z][a-z0-9+.-]*):/.exec(s); if (!m) return true;   /* (no scheme: relative) */
  if (/^(https?|mailto|tel|blob)$/.test(m[1])) return true;
  if (m[1] == 'file') return /^file:\/\/\/c:\//.test(s);   /* (2026-11-14: a link to a file on C:, Rudolf OS's own files: WordPro, Oracle) */
  return m[1] == 'data' && /^data:image\/(png|jpe?g|gif|webp|bmp|avif|x-icon)[;,]/.test(s);
}
function safeClean(root) {
  let changed = false;
  const all = [...root.querySelectorAll('*')];
  for (const el of all) {
    if (!el.isConnected && el !== root) continue;
    const tag = (el.localName || el.tagName || '').toUpperCase();
    if (SAFE_DROP.has(tag)) { el.remove(); changed = true; continue }
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase(), v = a.value;
      if (n.startsWith('on') || n == 'srcdoc' || n == 'formaction' || n == 'action' || n == 'ping' || n == 'is') { el.removeAttribute(a.name); changed = true; continue }
      if (SAFE_URLA.has(n) || n.endsWith(':href')) {
        const ok = n == 'srcset' ? String(v).split(',').every(x => safeUrl(x.trim().split(/\s+/)[0])) : safeUrl(v);
        if (!ok) { el.removeAttribute(a.name); changed = true }
        continue }
      if (n == 'style' && /expression\s*\(|javascript\s*:|behavior\s*:|-moz-binding/i.test(v)) { el.removeAttribute(a.name); changed = true }
    }
  }
  return changed;
}
function safeHtml(html, opt) {
  let h = String(html == null ? '' : html);
  for (let round = 0; round < 4; round++) {
    const d = ttParse('<!doctype html><body>' + h, 'text/html');   /* (1.6.4 Part 1: tt64.js, an inert document) */
    const changed = safeClean(d.body), out = d.body.innerHTML;
    if (!changed && out == h) {
      /* (1.6.3 Part 20: document mode, below) */
      if (opt && opt.doc && opt.doc.nodeType == 1) { rdocPrepare(d.body, opt.doc); return d.body.innerHTML }
      return out }
    h = out }
  return '';   /* (never settles: not shown) */
}
/* ===== 1.6.3 (docs/plan-1.6.3.md Part 20, items 1 and 2): document mode, for HTML from a file or a message.
   safeHtml(html, {doc: BOX}) cleans as above, then keeps the document to its own box (the element it is shown in):
   - its <style> elements are read by the browser's own CSS parser (a constructable CSSStyleSheet, never applied: replaceSync
     on a sheet that is adopted nowhere) and written again: every selector scoped to the box ([data-rdoc="N"] before it);
     html, body and :root mapped to the box itself, and a rule that reaches the box keeps only what dresses text and colour
     (no position, size, margin, transform or z-index: the box stays where the desktop put it); @import, @namespace, @page,
     @property, @counter-style and the like dropped; @font-face only with a data: font, its family renamed for this
     document; @keyframes renamed for this document; a declaration with url() kept only for data: pictures; anything the
     parser rejects is gone. The document's CSS as written (cleaned, not scoped) is kept on the element (data-rdoc-orig),
     so saving gives back the document's own CSS (docHtml);
   - style attributes lose position: fixed and sticky, and url() as in rules;
   - pictures and media from the internet (src, srcset, poster, background, lowsrc, dynsrc, href of SVG's image and use,
     CSS url()) are not loaded: the address is kept in a data-rdoc-… attribute and never fetched; docBar(BOX) shows "This
     document has pictures from the internet. [Show them] [Not now]" for that document, and only Show them puts them back.
   The box gets data-rdoc (its number), contain: layout paint and isolation: isolate, so nothing in it is drawn outside it.
   docShow(BOX, html) does all of it; docHtml(BOX) is the box's HTML as the document had it (for saving). The desktop's own
   HTML never uses document mode. Used by WordLite, WordPro (opening, pasting) and Oracle's view of a file; the Word readers
   (Part 1) give their HTML to WordPro's loadDoc, which is document mode. */
let RDOC_N = 0;
const RDOC_ATTR = ['src', 'srcset', 'poster', 'background', 'lowsrc', 'dynsrc', 'href', 'xlink:href'];
const RDOC_HOLD = RDOC_ATTR.map(a => '[data-rdoc-' + a.replace(':', '-') + ']').join(',') + ',[data-rdoc-style],style[data-rdoc-css]';
/* what a rule reaching the box itself may set: how text and colour look, never where the box is or how big */
const RDOC_ROOTOK = /^(color|background(-color|-image|-repeat|-position(-x|-y)?|-size|-attachment|-clip|-origin)?|font(-[a-z-]+)?|line-height|letter-spacing|word-spacing|text-[a-z-]+|white-space|tab-size|hyphens|quotes|list-style(-[a-z]+)?|caret-color|accent-color|direction|unicode-bidi|writing-mode|padding(-[a-z]+)?|column-[a-z-]+|columns|--.*)$/;
function rdocRemote(v) { const s = String(v || '').replace(/[\u0000- ]/g, '').toLowerCase(); return /^(https?:)?\/\//.test(s) }
function rdocDataPic(v) { return /^data:image\/(png|jpe?g|gif|webp|bmp|avif|x-icon)[;,]/i.test(String(v || '').trim()) }
/* a selector list split at its top-level commas */
function rdocSplit(s) {
  const out = []; let d = 0, q = '', cur = '';
  for (const ch of String(s)) {
    if (q) { cur += ch; if (ch == q) q = ''; continue }
    if (ch == '"' || ch == "'") { q = ch; cur += ch; continue }
    if (ch == '(' || ch == '[') d++; else if (ch == ')' || ch == ']') d--;
    if (ch == ',' && d == 0) { out.push(cur); cur = ''; continue }
    cur += ch }
  out.push(cur); return out.map(x => x.trim()).filter(Boolean);
}
/* one selector, scoped: [S] ITS-REST, or the box itself for html/body/:root (root: true) */
function rdocScope(sel, S) {
  let s = sel.replace(/^\[data-rdoc(?:="[^"]*")?\]\s*/, '');
  const m = /^(?:(?:html|body|:root)(?![\w-])(?:\s*>?\s*)?)+/i.exec(s);
  if (m && /(?:html|body|:root)(?![\w-])/i.test(m[0])) { const rest = s.slice(m[0].length); const root = !rest || /^[.#\[:]/.test(rest);
    return {sel: S + (rest && !/^[.#\[:]/.test(rest) ? ' ' : '') + rest, root} }
  return {sel: S + ' ' + s, root: false};
}
/* the declarations of one rule: {safe, full} (full keeps the remote url() ones, for Show them) */
function rdocDecl(st, root, ren) {
  let safe = '', full = '';
  for (let i = 0; i < st.length; i++) {
    const p = st[i]; let v = st.getPropertyValue(p); const imp = st.getPropertyPriority(p) ? ' !important' : '';
    if (root && !RDOC_ROOTOK.test(p)) continue;
    if (p == 'position' && /fixed|sticky/i.test(v)) continue;
    if (/image-set\(|(^|[^a-z-])src\(/i.test(v)) continue;
    if (p == 'font-family' || p == 'font') v = v.replace(/"([^"]+)"|'([^']+)'|([^,\s"'][^,]*)/g, (a, x, y, z) => { const f = (x || y || z || '').trim(); return ren.fonts[f] ? '"' + ren.fonts[f] + '"' : a });
    if (p == 'animation-name' || p == 'animation') v = v.replace(/[\w-]+/g, w => ren.keys[w] || w);
    const urls = [...v.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)].map(m => m[2]);
    const line = p + ':' + v + imp + ';';
    if (!urls.length) { safe += line; full += line; continue }
    if (urls.every(rdocDataPic)) { safe += line; full += line; continue }
    if (urls.every(u => rdocDataPic(u) || rdocRemote(u))) full += line;   /* (kept aside: only Show them adds it) */
  }
  return {safe, full};
}
/* a style sheet's rules written again for the box S: {safe, full, orig} */
function rdocSheet(text, S, ren) {
  let sh; try { sh = new CSSStyleSheet(); sh.replaceSync(String(text)) } catch (e) { return {safe: '', full: '', orig: ''} }
  const first = rules => { for (const r of rules) {
    if (r.constructor.name == 'CSSFontFaceRule') { const src = r.style.getPropertyValue('src'), fam = r.style.getPropertyValue('font-family').replace(/^["']|["']$/g, '').trim();
      const u = [...src.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)].map(m => m[2]);
      if (fam && u.length && u.every(x => /^data:(font|application)\/[\w.+-]+[;,]/i.test(x)) && !/local\(/i.test(src)) ren.fonts[fam] = 'rdoc' + ren.n + '-' + fam.replace(/[^\w -]/g, '') }
    else if (r.constructor.name == 'CSSKeyframesRule') ren.keys[r.name] = 'rdoc' + ren.n + '-' + String(r.name).replace(/[^\w-]/g, '');
    else if (r.cssRules) first(r.cssRules) } };
  first(sh.cssRules);
  const walk = (rules, scope) => { let safe = '', full = '', orig = '';
    for (const r of rules) { const k = r.constructor.name;
      if (k == 'CSSStyleRule') {
        let sels = rdocSplit(r.selectorText), root = false;
        if (scope) sels = sels.map(x => { const o = rdocScope(x, S); if (o.root) root = true; return o.sel });
        if (root && scope) { /* (a list mixing the box and its contents: split, so the contents keep every declaration) */
          const inner = rdocSplit(r.selectorText).map(x => rdocScope(x, S)), rs = inner.filter(o => o.root).map(o => o.sel), cs = inner.filter(o => !o.root).map(o => o.sel);
          const dr = rdocDecl(r.style, true, ren), dc = cs.length ? rdocDecl(r.style, false, ren) : {safe: '', full: ''};
          safe += rs.join(',') + '{' + dr.safe + '}' + (cs.length ? cs.join(',') + '{' + dc.safe + '}' : ''); full += rs.join(',') + '{' + dr.full + '}' + (cs.length ? cs.join(',') + '{' + dc.full + '}' : '') }
        else { const d = rdocDecl(r.style, false, ren), n = r.cssRules && r.cssRules.length ? walk(r.cssRules, false) : {safe: '', full: ''};
          safe += sels.join(',') + '{' + d.safe + n.safe + '}'; full += sels.join(',') + '{' + d.full + n.full + '}' }
        const o = rdocDecl(r.style, false, {fonts: {}, keys: {}}); orig += r.selectorText + '{' + o.full + '}';
      } else if (/^CSS(Media|Supports|Container|LayerBlock|StartingStyle)Rule$/.test(k) && r.cssRules) {
        const head = r.cssText.slice(0, r.cssText.indexOf('{')); const n = walk(r.cssRules, scope);
        safe += head + '{' + n.safe + '}'; full += head + '{' + n.full + '}'; orig += head + '{' + n.orig + '}';
      } else if (k == 'CSSFontFaceRule') { const fam = r.style.getPropertyValue('font-family').replace(/^["']|["']$/g, '').trim();
        if (!ren.fonts[fam]) continue;
        const t = '@font-face{font-family:"' + ren.fonts[fam] + '";' + [...r.style].filter(p => p != 'font-family').map(p => p + ':' + r.style.getPropertyValue(p) + ';').join('') + '}';
        safe += t; full += t; orig += r.cssText;
      } else if (k == 'CSSKeyframesRule') { let t = '@keyframes ' + ren.keys[r.name] + '{', tf = t;
        for (const f of r.cssRules) { const d = rdocDecl(f.style, false, ren); t += f.keyText + '{' + d.safe + '}'; tf += f.keyText + '{' + d.full + '}' }
        safe += t + '}'; full += tf + '}'; orig += r.cssText }
      /* (anything else: @import, @namespace, @page, @property, @counter-style, @font-feature-values, @layer statements, @scope: dropped) */
    }
    return {safe, full, orig} };
  return walk(sh.cssRules, true);
}
/* a style attribute, in document mode: {safe, full} */
function rdocStyleAttr(el, ren) { const d = rdocDecl(el.style, false, ren); return d }
function rdocPrepare(body, box) {
  const id = box.dataset.rdoc || String(++RDOC_N); box.dataset.rdoc = id;
  const S = '[data-rdoc="' + id + '"]', ren = {n: id, fonts: {}, keys: {}};
  for (const st of [...body.querySelectorAll('style')]) {
    if (st.hasAttribute('data-wp')) continue;   /* (WordPro's own, made from its metadata) */
    const src = st.hasAttribute('data-rdoc-orig') ? st.getAttribute('data-rdoc-orig') : st.textContent;
    const o = rdocSheet(src, S, ren);
    [...st.attributes].forEach(a => { if (a.name != 'media') st.removeAttribute(a.name) });
    st.textContent = o.safe; st.setAttribute('data-rdoc-orig', o.orig);
    if (o.full != o.safe) st.setAttribute('data-rdoc-css', o.full);
  }
  for (const el of [...body.querySelectorAll('*')]) {
    const tag = (el.localName || '').toLowerCase();
    for (const a of RDOC_ATTR) {
      if (!el.hasAttribute(a)) continue;
      if ((a == 'href' || a == 'xlink:href') && (tag == 'a' || tag == 'area')) continue;   /* (links stay links: they load nothing until clicked) */
      const v = el.getAttribute(a), remote = a == 'srcset' ? String(v).split(',').some(x => rdocRemote(x.trim().split(/\s+/)[0])) : rdocRemote(v);
      if (remote) { el.setAttribute('data-rdoc-' + a.replace(':', '-'), v); el.removeAttribute(a) }
    }
    if (el.hasAttribute('style')) { const d = rdocStyleAttr(el, ren); if (d.full != d.safe) el.setAttribute('data-rdoc-style', d.full); el.setAttribute('style', d.safe); if (!d.safe) el.removeAttribute('style') }
  }
}
/* the box made a document's own: contained, drawn in a layer of its own */
function rdocBox(box) { box.style.contain = 'layout paint'; box.style.isolation = 'isolate' }
/* the document's HTML into its box, made safe and kept to it; the internet asked first */
function docShow(box, html) { box.innerHTML = ttDoc(html, {doc: box}); rdocBox(box); docBar(box); return box }
/* "This document has pictures from the internet. [Show them] [Not now]", above the box, once for it */
function docBar(box) {
  const old = box.__rdocBar; if (old) { old.remove(); box.__rdocBar = null }
  if (!box.querySelector(RDOC_HOLD) || !box.parentNode) return null;
  const b = document.createElement('div'); b.className = 'rdoc-bar'; b.setAttribute('role', 'status');
  b.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 8px;background:#fff7d6;color:#3b3000;border-bottom:1px solid #e0c96b;font:12px Tahoma,Arial,sans-serif;flex:none';
  const t = document.createElement('span'); t.textContent = 'This document has pictures from the internet.'; t.style.flex = '1';
  const sh = document.createElement('button'); sh.textContent = 'Show them'; const no = document.createElement('button'); no.textContent = 'Not now';
  sh.addEventListener('click', () => { docUnhold(box); b.remove(); box.__rdocBar = null });
  no.addEventListener('click', () => { b.remove(); box.__rdocBar = null });
  b.append(t, sh, no); box.parentNode.insertBefore(b, box); box.__rdocBar = b; return b;
}
/* what was kept aside put back (Show them, or saving): the addresses as the document had them, checked again */
function docUnhold(root) {
  for (const el of [...root.querySelectorAll(RDOC_HOLD)]) {
    for (const a of RDOC_ATTR) { const k = 'data-rdoc-' + a.replace(':', '-'); if (!el.hasAttribute(k)) continue;
      const v = el.getAttribute(k); el.removeAttribute(k);
      const ok = a == 'srcset' ? String(v).split(',').every(x => safeUrl(x.trim().split(/\s+/)[0])) : safeUrl(v);
      if (ok) el.setAttribute(a, v) }
    if (el.hasAttribute('data-rdoc-style')) { el.setAttribute('style', el.getAttribute('data-rdoc-style')); el.removeAttribute('data-rdoc-style') }
    if (el.localName == 'style' && el.hasAttribute('data-rdoc-css')) { el.textContent = el.getAttribute('data-rdoc-css'); el.removeAttribute('data-rdoc-css') }
  }
}
/* the box's HTML as the document had it, for saving: what was held put back, its own CSS (not scoped) */
function docClone(box) {
  const c = box.cloneNode(true); docUnhold(c);
  c.querySelectorAll('style[data-rdoc-orig]').forEach(s => { s.textContent = s.getAttribute('data-rdoc-orig'); s.removeAttribute('data-rdoc-orig') });
  c.removeAttribute('data-rdoc'); return c;
}
function docHtml(box) { return docClone(box).innerHTML }
