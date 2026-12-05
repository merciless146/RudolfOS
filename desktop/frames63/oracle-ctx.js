/* Oracle's own pages (1.6.3 Part 35): a right-click asks Oracle, outside the frame, for its menu where the pointer is
   ({ctx: [x, y]}, the frame's own coordinates). A sandboxed frame sees its own right-clicks and no other way to say so;
   the page's own menu is never shown, as in the shell's real tabs. */
document.addEventListener('contextmenu', function (e) {
  if (!e.isTrusted) return;
  e.preventDefault();
  try { parent.postMessage({ctx: [e.clientX | 0, e.clientY | 0]}, '*') } catch (x) {}
}, true);
