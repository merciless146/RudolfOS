/* Oracle's own pages (1.6.3 Part 35): a right-click asks Oracle, outside the frame, for its menu where the pointer is
   ({ctx: [x, y]}, the frame's own coordinates). A sandboxed frame sees its own right-clicks and no other way to say so;
   the page's own menu is never shown, as in the shell's real tabs.
   1.6.4 (docs/plan-1.6.4.md Part 25): it says what was clicked too, as the shell's page script does (iso/shell/shell.js):
   the link (a[href] or area[href], resolved, http/https/mailto/tel/ftp only, at most 2,048 characters), its text (at most
   200), an image's address, and whether a selection is not empty. Trusted clicks only; the desktop checks the address again. */
document.addEventListener('contextmenu', function (e) {
  if (!e.isTrusted) return;
  e.preventDefault();
  var m = {ctx: [e.clientX | 0, e.clientY | 0]};
  var ok = function (u) { return typeof u == 'string' && u.length <= 2048 && /^(https?|mailto|tel|ftp):/i.test(u) };
  /* Oracle's own links carry their address in data-u (frames63/oracle-go.js follows it), their href being '#'; in a
     srcdoc page '#' resolves to the desktop's own address, which is no link at all */
  var a = null, h = '';
  if (e.target && e.target.closest) {
    var d = e.target.closest('a[data-u],area[data-u]');
    if (d) { a = d; h = String(d.getAttribute('data-u') || '') }
    if (!ok(h)) {
      var l = e.target.closest('a[href],area[href]');
      if (l && !/^\s*#/.test(String(l.getAttribute('href') || ''))) { a = l; try { h = String(l.href || '') } catch (x) { h = '' } }
      else { a = null; h = '' }
    }
  }
  if (a && ok(h)) {
    m.lk = h;
    var t = String(a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (t) m.lt = t;
  }
  var im = e.target && e.target.closest && e.target.closest('img');
  if (im) {
    var s = String(im.currentSrc || im.src || '');
    if (s.length <= 2048 && /^https?:\/\//i.test(s)) m.im = s;
  }
  try { if (String(getSelection() || '').trim()) m.sel = 1 } catch (x) {}
  try { parent.postMessage(m, '*') } catch (x) {}
}, true);
