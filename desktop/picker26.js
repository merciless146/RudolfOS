/* ===== V26 file picker. On Rudolf OS every "choose a file" button (Upload, Open a file, From computer, Import...)
   opens this picker inside the desktop instead of Chromium's own file dialog. Chromium's dialog is a separate
   window, and the desktop runs without a window manager: on some PCs the dialog opened where it could not be seen
   or reached, while the desktop waited for it, so the screen stopped taking clicks and keys. This picker lists the
   real Downloads, Documents and Pictures folders and every drive (USB sticks, other disks), reads the chosen files
   through rudolfd and hands them to the page exactly as the dialog would. In a normal browser nothing changes. ===== */
if (RD) (function () {
  const isFileInput = el => el && el.tagName == 'INPUT' && String(el.type).toLowerCase() == 'file';
  const nativeClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () { if (isFileInput(this)) { rfPick(this); return } return nativeClick.call(this) };
  if (HTMLInputElement.prototype.showPicker) {
    const nativeShow = HTMLInputElement.prototype.showPicker;
    HTMLInputElement.prototype.showPicker = function () { if (isFileInput(this)) { rfPick(this); return } return nativeShow.call(this) };
  }
  // a visible file input clicked (or activated through its label, or Enter/Space): stop Chromium's dialog
  document.addEventListener('click', e => { if (isFileInput(e.target) && !e.target.disabled) { e.preventDefault(); e.stopPropagation(); rfPick(e.target) } }, true);
})();

const RF_MIME = {png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', opus: 'audio/opus',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', mov: 'video/quicktime', mkv: 'video/x-matroska',
  txt: 'text/plain', csv: 'text/csv', html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', xml: 'application/xml', md: 'text/markdown',
  pdf: 'application/pdf', zip: 'application/zip'};
const rfExt = n => (/\.([^.]+)$/.exec(n) || [, ''])[1].toLowerCase();
const rfMime = n => RF_MIME[rfExt(n)] || 'application/octet-stream';
const rfSize = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB';
/* the largest file read into the page at once. 1.6.1 (the owner, 2026-11-20: "add the ability for the limit to follow the
   computer's memory"): a chosen file is held in the page two to three times over while it is handed to the app, and on
   Standard the whole desktop is one page, so too large a file ends the desktop (the memory guard, or Chromium). The limit:
   a sixth of the computer's memory (256 MB at the least), no more than 40% of what is free now (128 MB at the least),
   and never over 2 GB (what one page can hold). The Vivobook (3.3 GB) keeps about 512 MB; 8 GB about 1.2 GB; 16 GB 2 GB.
   Without rudolfd's numbers: 512 MB, as before. */
let RF_MAX = 512 * 1048576;
function rfMaxFor(total, avail) {
  const MB = 1048576; if (!(total > 0)) return 512 * MB;
  let m = Math.max(256 * MB, total / 6.5); if (avail > 0) m = Math.min(m, Math.max(128 * MB, avail / 2.5));
  return Math.floor(Math.min(m, 2048 * MB) / MB) * MB;
}
async function rfMaxNow() { try { const m = await rd('memory'); RF_MAX = rfMaxFor(+m.total, +m.available) } catch (e) {} return RF_MAX }

/* does a file name match the input's accept="…" list (".png,image/*,audio/mpeg")? */
function rfAccepts(accept, name) {
  const list = String(accept || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return true;
  const ext = '.' + rfExt(name), mime = rfMime(name);
  return list.some(a => a[0] == '.' ? a == ext : a.endsWith('/*') ? mime.startsWith(a.slice(0, -1)) : a == mime);
}

let RF_LAST = '/home/rudolf/Downloads';
/* 1.6.4: rfPick(null, {dir: true, resolve, reject}) chooses a folder instead (rfShowDirectoryPicker, below): only folders are
   listed, a click chooses one, a double-click opens it, and the button takes the folder chosen, else the one open */
function rfPick(input, opt) {
  const dir = !!(opt && opt.dir);
  if (document.querySelector('.rfpick')) { if (dir) opt.reject(new DOMException('A folder chooser is already open.', 'AbortError')); return }
  if (!dir) rfMaxNow();   /* (1.6.1: the limit for this computer's memory, as it is now) */
  const multi = !dir && input.multiple, accept = dir ? '' : input.accept || '';
  const what = dir ? 'a folder' : multi ? 'files' : 'a file';
  const o = document.createElement('div'); o.className = 'rmodal rfpick';
  o.innerHTML = ttUi`<div class='rmbox' role='dialog' aria-modal='true' aria-label='Choose ${what}' style='width:min(680px,calc(94*var(--vw1,1vw)));max-width:none;box-sizing:border-box;max-height:calc(100*var(--vh1,1vh) - 12px);overflow:auto;display:flex;flex-direction:column;gap:8px'>
    <h3 style='margin:0'>Choose ${what}</h3>
    <div class='rfplaces' style='display:flex;flex-wrap:wrap;gap:4px'></div>
    <div style='display:flex;gap:6px;align-items:center'><button class='rfup' title='Up one folder' aria-label='Up one folder'>⬆</button><input class='rfpath' readonly aria-label='Folder' style='flex:1'></div>
    <div class='rflist' role='listbox' ${multi ? ttUi`aria-multiselectable='true'` : ''} tabindex='0' style='height:min(340px,calc(50*var(--vh1,1vh)));overflow:auto;border:1px solid var(--bd,#ccc);background:var(--wbg,#fff)'></div>
    <label style='font-size:12px'><input type='checkbox' class='rfall'> Show all files${accept ? ' (not only ' + accept.replace(/,/g, ', ') + ')' : ''}</label>
    <div class='rmmsg rfmsg' aria-live='polite'></div>
    <div class='rmrow'><button class='rfcancel'>Cancel</button><button class='rfok pri' disabled>${dir ? 'Choose this folder' : 'Open'}</button></div></div>`;
  document.body.appendChild(o);
  const q = s => o.querySelector(s), L = q('.rflist');
  if (!accept) q('.rfall').parentElement.hidden = true;
  let cur = '', items = [], sel = new Set(), done = false;
  const finish = async ok => {
    if (done) return;
    if (dir) { const p = [...sel][0] || cur; if (ok && !p) return; done = true; o.remove();
      if (!ok) opt.reject(new DOMException('The user aborted a request.', 'AbortError')); else { RF_LAST = cur; opt.resolve(p) } return }
    if (!ok) { done = true; o.remove(); input.dispatchEvent(new Event('cancel', {bubbles: false})); return }
    const paths = [...sel]; if (!paths.length) return;
    await rfMaxNow(); if (done) return;
    /* 1.6.1: an input that takes some files by their place on the disk (data-rf-real: a pattern of names; Emu's discs and
       ZIPs, which are too large to read into the page) gets their paths in an "rfreal" event instead, as does any file
       larger than RF_MAX it chose; nothing is read */
    if (input.dataset.rfReal) { let re = null; try { re = new RegExp(input.dataset.rfReal, 'i') } catch (e) {}
      if (re && paths.some(p => re.test(p) || ((items.find(i => cur + '/' + i.name == p) || {}).size > RF_MAX))) {
        done = true; RF_LAST = cur; o.remove(); input.dispatchEvent(new CustomEvent('rfreal', {detail: {paths}})); return } }
    const big = paths.map(p => items.find(i => cur + '/' + i.name == p)).filter(i => i && i.size > RF_MAX);
    if (big.length) { q('.rfmsg').textContent = big[0].name + ' is larger than ' + rfSize(RF_MAX) + ', the most this computer\'s memory lets an app take in at once; copy it in Files instead.'; return }
    done = true; q('.rfok').disabled = true; q('.rfmsg').textContent = 'Reading…';
    try {
      const dt = new DataTransfer();
      for (const p of paths) {
        const r = await fetch('/api/fs/read?path=' + encodeURIComponent(p), {headers: {'X-Rudolf-Token': RD.token}});
        if (!r.ok) throw new Error(p.split('/').pop() + ': could not be read (HTTP ' + r.status + ')');
        const it = items.find(i => cur + '/' + i.name == p) || {};
        const name = p.split('/').pop();
        dt.items.add(new File([await r.blob()], name, {type: rfMime(name), lastModified: it.mtime || Date.now()}));
      }
      RF_LAST = cur; o.remove();
      input.files = dt.files;
      input.dispatchEvent(new Event('input', {bubbles: true}));
      input.dispatchEvent(new Event('change', {bubbles: true}));
    } catch (e) { done = false; q('.rfok').disabled = false; q('.rfmsg').textContent = e.message }
  };
  const draw = () => {
    q('.rfpath').value = cur; L.replaceChildren();
    const all = q('.rfall').checked;
    const shown = items.filter(i => i.dir || (!dir && (all || rfAccepts(accept, i.name)))).sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
    if (!shown.length) L.innerHTML = ttUi`<div class='msg' style='padding:8px'>${dir ? 'No folders here.' : items.length ? 'No matching files here.' : 'This folder is empty.'}</div>`;
    shown.forEach(i => {
      const p = cur + '/' + i.name, r = document.createElement('div');
      r.className = 'pkr'; r.tabIndex = -1; r.setAttribute('role', 'option');
      r.style.cssText = 'display:flex;gap:8px;padding:3px 6px;cursor:default';
      r.innerHTML = ttUi`<span style='flex:1'>${i.dir ? '📁' : '📄'} ${i.name}</span><small>${i.dir ? '' : rfSize(i.size)}</small>`;
      const on = sel.has(p); r.setAttribute('aria-selected', on); if (on) r.style.background = 'var(--sel,#cce4ff)';
      r.onclick = e => {
        if (dir) { sel.clear(); sel.add(p); draw(); return }
        if (i.dir) return;
        if (multi && (e.ctrlKey || e.metaKey || e.shiftKey)) sel.has(p) ? sel.delete(p) : sel.add(p);
        else { sel.clear(); sel.add(p) }
        q('.rfok').disabled = !sel.size; draw();
      };
      r.ondblclick = () => { if (i.dir) show(p); else { sel.clear(); sel.add(p); finish(true) } };
      L.appendChild(r);
    });
    q('.rfok').disabled = dir ? !cur : !sel.size;
  };
  const show = async p => {
    cur = p; sel.clear(); items = []; q('.rfmsg').textContent = ''; L.innerHTML = ttUi`<div class='msg' style='padding:8px'>Reading…</div>`;
    try { items = (await rd('fs/list?path=' + encodeURIComponent(p))).items } catch (e) { q('.rfmsg').textContent = e.message }
    draw();
  };
  // places: the shared folders, then every drive (mounted when chosen)
  const places = [['⬇️ Downloads', '/home/rudolf/Downloads'], ['📄 Documents', '/home/rudolf/Documents'], ['🖼️ Pictures', '/home/rudolf/Pictures']];
  const addPlace = ([label, path, dev, pt]) => {
    const b = document.createElement('button'); b.textContent = label;
    /* (1.6.4 Part 20, track DP: a drive inside this computer opens after the administrator prompt: drvmount64.js) */
    b.onclick = async () => {
      if (dev) { try { path = await drvOpen(pt || {name: dev, mount: path}, {title: label.replace(/^\S+ /, '')}) } catch (e) { q('.rfmsg').textContent = e.message; return } }
      show(path);
    };
    if (pt) drvMark(b, pt);
    q('.rfplaces').appendChild(b);
  };
  places.forEach(addPlace);
  rd('disks').then(r => (r.disks || []).forEach(dk => {
    const own = typeof drvParts == 'function' ? drvParts(dk) : null;   // (1.6.4 Part 20, track DO: of Rudolf OS's own disk only Windows' beside it)
    if (own === null && dk.partitions.some(x => x.label == 'RUDOLFDATA' || x.fs == 'iso9660')) return;   // Rudolf OS's own disk
    (own || dk.partitions).filter(x => x.fs && x.fs != 'swap').forEach(pt => addPlace([(dk.removable ? '🔌 ' : '💽 ') + (pt.label || pt.name), pt.mount || '', pt.name, pt]));
  })).catch(() => {});
  q('.rfup').onclick = () => { const top = /^\/home\/rudolf\/[^/]+$|^\/media\/[^/]+$/.test(cur); if (cur && !top) show(cur.replace(/\/[^/]+$/, '')) };
  q('.rfall').onchange = draw;
  q('.rfok').onclick = () => finish(true);
  q('.rfcancel').onclick = () => finish(false);
  o.addEventListener('keydown', e => { e.stopPropagation(); if (e.key == 'Escape') finish(false); if (e.key == 'Enter' && (sel.size || (dir && cur))) finish(true) });
  show(RF_LAST);
  setTimeout(() => q('.rfcancel').focus(), 0);
}

/* ===== 1.6.4 (the owner, 2026-12-14: File Explorer's "Import a folder…" and "Export selection to a folder…" only showed Chromium's
   "Access to local files on your machine is disabled by your administrator"). Both ask the browser's folder chooser
   (showDirectoryPicker), and Rudolf OS's Chromium policy (AllowFileSelectionDialogs false, for the reason at the top of this file)
   refuses it, so on the Chromium desktop they never worked; Lite (WebKit) has no such chooser, so it did not offer them. On Rudolf
   OS this stands in for it on both: the folder is chosen in this picker (rfPick's folder mode), and the folder's handle reads and
   writes only inside the folder chosen, through rudolfd's own file requests (fs/list, fs/read, fs/write, fs/mkdir), done as the
   signed-in account's Linux user and confined to the places File Explorer may reach (rudolfd-fsuser.inc). Chromium's dialog
   stays off. The native desktop's windows keep their own (oneapp59.js: the native shell's folder dialog). The handles have what
   File Explorer uses of the browser's: name, kind, entries/values/keys, getDirectoryHandle and getFileHandle (with create),
   getFile, and createWritable's write and close. ===== */
const RF_DIR_PIECE = 8 * 1048576;
function rfDirName(x) {
  x = String(x);
  if (!x || x == '.' || x == '..' || /[\/\0]/.test(x)) throw new TypeError('Name is not allowed.');
  return x;
}
function rfFileHandle(path, name) {
  return {kind: 'file', name,
    async getFile() {
      const r = await fetch('/api/fs/read?path=' + encodeURIComponent(path), {headers: {'X-Rudolf-Token': RD.token}});
      if (!r.ok) throw new DOMException(name + ' could not be read (HTTP ' + r.status + ').', 'NotReadableError');
      return new File([await r.blob()], name, {type: rfMime(name)});
    },
    async createWritable() {
      const parts = [];
      return {
        async write(d) { parts.push(d && typeof d == 'object' && 'data' in d && !(d instanceof Blob) ? d.data : d) },
        async close() {
          const u = new Uint8Array(await new Blob(parts).arrayBuffer()), q = 'fs/write?path=' + encodeURIComponent(path);
          if (u.length <= RF_DIR_PIECE) { await rd(q, {method: 'POST', body: u}); return }
          for (let i = 0; i < u.length; i += RF_DIR_PIECE)
            await rd(q + '&part=' + i + (i + RF_DIR_PIECE >= u.length ? '&final=1' : ''), {method: 'POST', body: u.subarray(i, i + RF_DIR_PIECE)});
        },
        async abort() { parts.length = 0 }
      };
    }};
}
function rfDirHandle(path, name) {
  const list = async () => (await rd('fs/list?path=' + encodeURIComponent(path))).items || [];
  const find = async x => (await list()).find(i => i.name == x);
  const h = {kind: 'directory', name,
    async *entries() { for (const i of await list()) yield [i.name, i.dir ? rfDirHandle(path + '/' + i.name, i.name) : rfFileHandle(path + '/' + i.name, i.name)] },
    async *values() { for await (const [, e] of h.entries()) yield e },
    async *keys() { for await (const [k] of h.entries()) yield k },
    async getDirectoryHandle(x, o) {
      x = rfDirName(x); const i = await find(x);
      if (!i) { if (!(o && o.create)) throw new DOMException('A requested file or directory could not be found.', 'NotFoundError'); await rdPost('fs/mkdir?path=' + encodeURIComponent(path + '/' + x)) }
      else if (!i.dir) throw new DOMException('The path supplied exists, but was not an entry of requested type.', 'TypeMismatchError');
      return rfDirHandle(path + '/' + x, x);
    },
    async getFileHandle(x, o) {
      x = rfDirName(x); const i = await find(x);
      if (!i) { if (!(o && o.create)) throw new DOMException('A requested file or directory could not be found.', 'NotFoundError'); await rd('fs/write?path=' + encodeURIComponent(path + '/' + x), {method: 'POST', body: new Uint8Array(0)}) }
      else if (i.dir) throw new DOMException('The path supplied exists, but was not an entry of requested type.', 'TypeMismatchError');
      return rfFileHandle(path + '/' + x, x);
    }};
  h[Symbol.asyncIterator] = h.entries;
  return h;
}
function rfShowDirectoryPicker() {
  return new Promise((resolve, reject) => rfPick(null, {dir: true, resolve, reject}))
    .then(p => rfDirHandle(p, p.split('/').filter(Boolean).pop() || p));
}
rfShowDirectoryPicker.rf = 1;
if (RD) window.showDirectoryPicker = rfShowDirectoryPicker;
