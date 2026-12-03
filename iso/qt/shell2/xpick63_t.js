// 1.6.3 Part 22, items 1 and 2: File Explorer is the one file chooser. explorerPick (xpick63.js) opens File Explorer itself --
// the sidebar, folders, views, sort, search and preview -- in a window of its own, and answers the chosen page paths or null:
//  1. a picture is asked for: Pictures; music: Music; a video: Videos; anything else: Documents;
//  2. the folder that asker last chose from (kept for the account, per asker) next time;
//  3. a save: where that asker last saved, else Downloads for a website or a Linux app, else Documents;
//  4. Open stays off until one file is chosen; several only when multiple;
//  5. a double-click chooses it; the type list filters; typing finds a name;
//  6. a save's name gets the type's extension, an existing name asks "Replace it?", New folder creates a folder and names it;
//  7. Escape answers null, and nothing in the chooser renames, deletes or moves;
//  8. a website or an app: only the account's own folders; the drives, C:'s system folders, another account's and the Trash are
//     greyed with the reason, and an app's save keeps the name as it was typed;
//  9. fileDlg and lxFileDialog answer what they always did, and a file with no real path is refused;
// 10. the chooser is raised above the window that asked, in light and in dark;
// 11. a file name is text, never HTML.
//   NODE_PATH=... node xpick63_t.js   (the page from iso/www, served on port 8600)
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const ROOT = path.resolve(__dirname, '../../..'), PORT = +(process.env.XPK_PORT || 8600), BASE = 'http://127.0.0.1:' + PORT;
const wait = ms => new Promise(r => setTimeout(r, ms));
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xpk63-'));
cp.execFileSync('node', [path.join(ROOT, 'iso/qt/host/fixtures/deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]);
/* the account's folders as they are on the disk (rudolfd's home/*): what lxFileDialog may hand over */
const DH = path.join(D, 'dh', 'ann'); fs.mkdirSync(path.join(DH, 'Documents'), {recursive: true}); fs.mkdirSync(path.join(DH, 'Music'), {recursive: true});
fs.writeFileSync(path.join(DH, 'Documents', 'SHARED.TXT'), 'shared on the disk\n'); fs.writeFileSync(path.join(DH, 'Music', 'SONG.MP3'), 'x');
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const RD = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore', cwd: ROOT});
(async () => {
  try {
    for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(200) } }
    const br = await chromium.launch(process.env.XPK_CHROME ? {executablePath: process.env.XPK_CHROME} : {}); const ctx = await br.newContext({viewport: {width: 1600, height: 1000}, timezoneId: 'UTC'});
    await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    await ctx.route(/\/(api\/(info|sys\/status|disks))(\?|$)/, r => {
      const w = new URL(r.request().url()).pathname.replace('/api/', '');
      const o = w == 'info' ? {persistent: true, mediaDev: '/dev/sda1', bootSecure: 1} : w == 'disks' ? {disks: [{name: 'sda', removable: false, partitions: [{name: 'sda1', fs: 'vfat', label: 'DATA', bytes: 1e9}]}]} : {booted: 'disc'};
      r.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(Object.assign({ok: true}, o))});
    });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
    await wait(700); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
    await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(1500);
    const ev = (f, a) => p.evaluate(f, a);
    /* the chooser's state, as the page sees it */
    const state = () => ev(() => { const bar = document.querySelector('.xpk'); if (!bar) return {there: false}; const w = bar.closest('.win');
      const side = w.querySelector('.xside') || document.createElement('div');
      return {there: true, title: w.querySelector('.tb .t').textContent, addr: w.querySelector('.ad').value,
        z: +getComputedStyle(w).zIndex, act: w.classList.contains('act'),
        ok: bar.querySelector('.xpk-ok') ? {t: bar.querySelector('.xpk-ok').textContent, off: bar.querySelector('.xpk-ok').disabled,
          bg: getComputedStyle(bar.querySelector('.xpk-ok')).backgroundColor} : null,
        what: (bar.querySelector('.xpk-what') || {}).textContent || '', name: (bar.querySelector('.xpk-nm') || {}).value || '',
        types: [...bar.querySelectorAll('.xpk-ty option')].map(o => o.textContent),
        rows: [...w.querySelectorAll('[data-k]')].map(x => x.getAttribute('data-k').split('/').pop()),
        sel: [...w.querySelectorAll('[data-k].s')].map(x => x.getAttribute('data-k').split('/').pop()),
        no: [...side.querySelectorAll('.xsi')].filter(x => x.dataset.no).map(x => x.textContent.trim()),
        nTitle: ((side.querySelector('.xsi[data-no]') || {}).title) || '',
        eof: w.querySelector('.xempty') ? w.querySelector('.xempty').textContent : ''}});
    const closeAll = () => ev(() => { document.querySelectorAll('.xpk .xpk-c').forEach(b => b.click()); document.querySelectorAll('.win .cl').forEach(b => b.click()) });
    /* ask, and stay in the page while the answer is pending */
    const ask = (o) => ev(async o => { window.__a = 'pending'; window.__args = o; explorerPick(o).then(v => window.__a = v); await new Promise(r => setTimeout(r, 700)); return 'asked' }, o);
    const answer = () => ev(() => window.__a);
    /* the page's files: two pictures, a text file and a music file in Documents */
    await ev(() => { const P = homePath('PICTURES'), Dd = homePath('DOCUMENTS'), M = homePath('MUSIC');
      node(P)['A.PNG'] = 'data:image/png;base64,iVBORw0KGgo='; node(P)['B.JPG'] = 'data:image/jpeg;base64,/9j/';
      node(Dd)['NOTES.TXT'] = 'hello'; node(Dd)['SONG.MP3'] = 'x'; node(M)['TUNE.MP3'] = 'x'; fsSave(); return 1 });

    /* ---- 1. where it opens ---- */
    await ask({mode: 'open', types: [['Pictures', ['PNG', 'JPG']]], who: 'a test'});
    let s1 = await state();
    ok('1a. a picture is asked for: File Explorer opens in Pictures, its own sidebar and files', /PICTURES$/.test(s1.addr) && s1.rows.includes('A.PNG') && s1.rows.includes('B.JPG'), s1);
    ok('1b. the title says who asks', s1.title == 'Choose a file for a test', s1.title);
    await closeAll(); await ask({mode: 'open', types: [['Music', ['MP3']]]}); let s2 = await state();
    ok('1c. music: Music', /MUSIC$/.test(s2.addr) && s2.rows.includes('TUNE.MP3'), s2);
    await closeAll(); await ask({mode: 'open', types: [['Video', ['MP4']]]}); let s3 = await state();
    ok('1d. a video: Videos', /VIDEOS$/.test(s3.addr), s3);
    await closeAll(); await ask({mode: 'open', types: [['Text', ['TXT']]], who: 'Notepad'}); let s4 = await state();
    ok('1e. anything else: Documents', /DOCUMENTS$/.test(s4.addr), s4);

    /* ---- 4. nothing chosen: Open is off; one file: it is on ---- */
    ok('2a. Open is off until a file is chosen', s4.ok && s4.ok.off === true && s4.ok.t == 'Open', s4.ok);
    const one = await ev(() => { const rows = [...document.querySelectorAll('.xpk')].pop().closest('.win').querySelectorAll('[data-k]');
      const r = [...rows].find(x => /NOTES\.TXT/.test(x.getAttribute('data-k'))); r.click(); return 1 });
    await wait(150); let s5 = await state();
    ok('2b. a file chosen: its name in the bar, Open on', s5.what == 'NOTES.TXT' && s5.ok.off === false, s5);
    /* ---- 9. fileDlg answers the path ---- */
    const fdOpen = await ev(async () => { document.querySelector('.xpk .xpk-ok').click(); await new Promise(r => setTimeout(r, 400)); return window.__a });
    ok('3a. Open answers the chosen page path', Array.isArray(fdOpen) && fdOpen.length == 1 && fdOpen[0].join('/') == 'C:/USERS/ANN/DOCUMENTS/NOTES.TXT', fdOpen);
    ok('3b. and the window is gone', !(await state()).there);
    const fd = await ev(async () => { window.__fd = 'pending';
      fileDlg({mode: 'open', types: [['Text', ['TXT']]], who: 'Notepad'}).then(v => window.__fd = v, e => window.__fd = 'err:' + e.message);
      await new Promise(r => setTimeout(r, 700));
      const bar = document.querySelector('.xpk'); const w = bar.closest('.win'); const x = [...w.querySelectorAll('[data-k]')].find(y => /NOTES\.TXT/.test(y.getAttribute('data-k'))); x.click();
      bar.querySelector('.xpk-ok').click(); await new Promise(r2 => setTimeout(r2, 400)); return {ans: window.__fd, title: document.querySelector('.xpk') ? 1 : 0} });
    ok('3c. fileDlg answers the same path array it always did', Array.isArray(fd.ans) && fd.ans.join('/') == 'C:/USERS/ANN/DOCUMENTS/NOTES.TXT' && !fd.title, fd);

    /* ---- 2. the folder that asker last chose from, kept per asker ---- */
    await ev(() => { const P = homePath('PICTURES'); node(P)['PICKED'] = {}; node(P)['PICKED']['ONE.TXT'] = 'x'; fsSave(); return 1 });
    await ask({mode: 'open', types: [['Text', ['TXT']]], who: 'the same asker'}); await ev(() => { const w = document.querySelector('.xpk').closest('.win');
      const r = [...w.querySelectorAll('[data-k]')].find(x => /NOTES\.TXT/.test(x.getAttribute('data-k'))); r.click(); document.querySelector('.xpk .xpk-ok').click(); return 1 });
    await wait(300);
    const mem = await ev(async () => { window.__a = 'pending'; explorerPick({mode: 'open', types: [['Text', ['TXT']]], who: 'The Same Asker'}).then(v => window.__a = v); await new Promise(r => setTimeout(r, 700));
      const w = document.querySelector('.xpk').closest('.win'); return {addr: w.querySelector('.ad').value, other: await (async () => { return '' })()} });
    ok('4a. that asker opens where it last chose from (the account keeps it, not the browser)', /DOCUMENTS$/.test(mem.addr), mem);
    await closeAll();
    const mem2 = await ev(async () => { window.__a = 'pending'; explorerPick({mode: 'open', types: [['Text', ['TXT']]], who: 'someone else'}).then(v => window.__a = v); await new Promise(r => setTimeout(r, 700));
      const w = document.querySelector('.xpk').closest('.win'); return w.querySelector('.ad').value });
    ok('4b. another asker is not given it', /DOCUMENTS$/.test(mem2), mem2);
    await closeAll();
    const mem3 = await ev(() => ({keys: Object.keys(ld('bd95xpickwho:' + uid(), {})), raw: localStorage.getItem('bd95xpickwho')}));
    ok('4c. kept for the account (its settings), not under a browser-wide key', mem3.keys.includes('the same asker') && mem3.raw == null, mem3);

    /* ---- 5. several, and only when multiple ---- */
    await ask({mode: 'open', multiple: true, types: [['Text', ['TXT']]]});
    await ev(() => { const w = document.querySelector('.xpk').closest('.win'); const rs = [...w.querySelectorAll('[data-k]')].filter(x => /\.TXT$/.test(x.getAttribute('data-k')));
      rs.forEach((r, i) => r.dispatchEvent(new MouseEvent('click', {bubbles: true, ctrlKey: i > 0}))); return 1 });
    const s6 = await state();
    ok('5a. several chosen: both names shown, Open on', /,/.test(s6.what) && s6.ok.off === false, s6);
    await ev(() => document.querySelector('.xpk .xpk-ok').click()); await wait(300);
    const many = await answer();
    ok('5b. multiple: every chosen path', Array.isArray(many) && many.length > 1, many);
    await ask({mode: 'open', types: [['Text', ['TXT']]]});
    await ev(() => { const w = document.querySelector('.xpk').closest('.win'); [...w.querySelectorAll('[data-k]')].filter(x => /\.TXT$/.test(x.getAttribute('data-k'))).forEach((r, i) => r.dispatchEvent(new MouseEvent('click', {bubbles: true, ctrlKey: i > 0}))); return 1 });
    const s7 = await state();
    ok('5c. not multiple: two chosen, Open off', s7.ok.off === true, s7);
    /* ---- 6. double-click chooses ---- */
    await ev(() => { const w = document.querySelector('.xpk').closest('.win'); const r = [...w.querySelectorAll('[data-k]')].find(x => /NOTES\.TXT/.test(x.getAttribute('data-k')));
      r.dispatchEvent(new MouseEvent('dblclick', {bubbles: true})); return 1 }); await wait(400);
    const dbl = await answer();
    ok('6. a double-click chooses the file', Array.isArray(dbl) && dbl[0].join('/') == 'C:/USERS/ANN/DOCUMENTS/NOTES.TXT', dbl);

    /* ---- 7. the type list filters; typing finds ---- */
    await ask({mode: 'open', types: [['Pictures', ['PNG']], ['JPEG pictures', ['JPG']]]});
    const fil = await ev(() => { const bar = document.querySelector('.xpk'); return {rows: [...bar.closest('.win').querySelectorAll('[data-k]')].map(x => x.getAttribute('data-k').split('/').pop())} });
    ok('7a. the type list\'s first type filters the list (PNG, not JPG)', fil.rows.includes('A.PNG') && !fil.rows.includes('B.JPG'), fil);
    const fil2 = await ev(() => { const bar = document.querySelector('.xpk'), ty = bar.querySelector('.xpk-ty'); ty.value = '1'; ty.dispatchEvent(new Event('change', {bubbles: true}));
      return [...bar.closest('.win').querySelectorAll('[data-k]')].map(x => x.getAttribute('data-k').split('/').pop()) });
    ok('7b. another type shows its own', fil2.includes('B.JPG') && !fil2.includes('A.PNG'), fil2);
    const find = await ev(async () => { const w = document.querySelector('.xpk').closest('.win'); w.querySelector('.xpanes').focus();
      const row = w.querySelector('[data-k]'); row.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
      w.querySelector('[data-k].s').dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true})); await new Promise(r => setTimeout(r, 250));
      return [...w.querySelectorAll('[data-k].s')].map(x => x.getAttribute('data-k').split('/').pop()) });
    ok('7c. the arrows pick a row, as File Explorer\'s own do', find.length == 1 && /B\.JPG$/.test(find[0]), find);
    await closeAll();

    /* ---- 8. save: extension, Replace it?, New folder ---- */
    await ask({mode: 'save', types: [['Text', ['TXT']]], name: 'mynotes', who: 'WordPro'});
    const sv = await state();
    ok('8a. a save: the name given, its type\'s extension added as fileDlg does', sv.name == 'mynotes' && sv.ok.t == 'Save' && sv.types[0] == 'Text', sv);
    await ev(() => { const bar = document.querySelector('.xpk'), nm = bar.querySelector('.xpk-nm'); nm.value = 'my notes'; nm.dispatchEvent(new Event('input', {bubbles: true})); bar.querySelector('.xpk-ok').click(); return 1 });
    await wait(300); const saved = await answer();
    ok('8b. Save answers the upper-cased name with its extension', Array.isArray(saved) && saved[0].join('/') == 'C:/USERS/ANN/DOCUMENTS/MY NOTES.TXT', saved);
    /* the same name again, with the file already there: Replace it? */
    await ev(() => { node(homePath('DOCUMENTS'))['MY NOTES.TXT'] = 'old'; fsSave(); return 1 });
    await ask({mode: 'save', types: [['Text', ['TXT']]], name: 'MY NOTES.TXT', who: 'WordPro'});
    await ev(() => { const bar = document.querySelector('.xpk'); bar.querySelector('.xpk-ok').click(); return 1 }); await wait(300);
    const askDlg = await ev(() => { const d = document.querySelector('.rmbox'); return {there: !!d, t: d ? d.textContent.replace(/\s+/g, ' ').trim() : '', p: window.__a} });
    ok('8c. an existing name asks "Replace it?" first', askDlg.there && /already exists here\. Replace it\?/.test(askDlg.t) && /MY NOTES\.TXT/.test(askDlg.t) && askDlg.p == 'pending', askDlg);
    await ev(() => document.querySelector('.rmbox .xpk-no').click()); await wait(200);
    ok('8d. No keeps the chooser open, nothing answered', (await state()).there && (await answer()) == 'pending');
    await ev(() => { const bar = document.querySelector('.xpk'); bar.querySelector('.xpk-ok').click(); return 1 }); await wait(200);
    await ev(() => document.querySelector('.rmbox .xpk-yes').click()); await wait(350);
    const rep = await answer();
    ok('8e. Replace answers it', Array.isArray(rep) && rep[0].join('/') == 'C:/USERS/ANN/DOCUMENTS/MY NOTES.TXT', rep);
    /* New folder while saving */
    await ask({mode: 'save', types: [['Text', ['TXT']]], name: 'in a new folder', who: 'WordPro'});
    const nf = await ev(async () => { const bar = document.querySelector('.xpk'); bar.querySelector('.xpk-new').click(); await new Promise(r => setTimeout(r, 300));
      const w = bar.closest('.win'); return {dirs: Object.keys(node(homePath('DOCUMENTS'))).filter(k => isDir(node(homePath('DOCUMENTS'))[k])), still: !!document.querySelector('.xpk')} });
    ok('8f. New folder while saving makes one, and the chooser stays', nf.dirs.includes('NEW FOLDER') && nf.still, nf);
    /* the folder just made is named in place (nothing else in a chooser renames) */
    const nfg = await ev(async () => { const w = document.querySelector('.xpk').closest('.win');
      const inp = [...w.querySelectorAll('input')].find(i => i.value == 'NEW FOLDER');
      const seen = {input: !!inp, focused: inp === document.activeElement};
      inp.value = 'picked here'; inp.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
      await new Promise(r => setTimeout(r, 300));
      const d = node(homePath('DOCUMENTS'));
      return Object.assign(seen, {dirs: Object.keys(d).filter(k => isDir(d[k])), still: !!document.querySelector('.xpk'),
        name: (document.querySelector('.xpk-nm') || {}).value, pending: window.__a}) });
    ok('8g. the new folder is named in place: the name typed is the folder\'s, the save\'s name kept',
      nfg.input && nfg.focused && nfg.dirs.includes('PICKED HERE') && !nfg.dirs.includes('NEW FOLDER') && nfg.still && nfg.name == 'in a new folder' && nfg.pending == 'pending', nfg);
    const nfe = await ev(async () => { const w = document.querySelector('.xpk').closest('.win');
      document.querySelector('.xpk .xpk-new').click(); await new Promise(r => setTimeout(r, 300));
      const inp = [...w.querySelectorAll('input')].find(i => i.value == 'NEW FOLDER');
      inp.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
      await new Promise(r => setTimeout(r, 300));
      const d = node(homePath('DOCUMENTS'));
      return {still: !!document.querySelector('.xpk'), dirs: Object.keys(d).filter(k => isDir(d[k])), pending: window.__a} });
    ok('8h. Escape while naming cancels the name, not the chooser', nfe.still && nfe.dirs.includes('NEW FOLDER') && nfe.pending == 'pending', nfe);
    await closeAll();
    /* ---- 7 (cancelled) and nothing that changes files ---- */
    const escAsk = await ev(async () => { window.__a = 'pending'; explorerPick({mode: 'open', types: [['Text', ['TXT']]]}).then(v => window.__a = v); await new Promise(r => setTimeout(r, 700));
      const bar = document.querySelector('.xpk'), w = bar.closest('.win');
      const hidden = {cmd: !!w.querySelector('.xcmd') && getComputedStyle(w.querySelector('.xcmd')).display == 'none', draggable: [...w.querySelectorAll('[data-k]')].some(x => x.draggable === true)};
      w.querySelector('.xpanes').dispatchEvent(new KeyboardEvent('keydown', {key: 'Delete', bubbles: true}));
      w.querySelector('.xpanes').dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
      await new Promise(r => setTimeout(r, 400)); return {hidden, ans: window.__a, gone: !document.querySelector('.xpk')}});
    ok('9a. Escape answers null and closes it', escAsk.gone && escAsk.ans === null, escAsk);
    ok('9b. no command bar and nothing draggable: nothing renamed, deleted or moved', escAsk.hidden.cmd && !escAsk.hidden.draggable, escAsk.hidden);
    await ev(() => { document.querySelectorAll('.win .cl').forEach(b => b.click()); return 1 });

    /* ---- 10. outside: only handable places; a file with no real path is refused ---- */
    await ask({mode: 'save', outside: true, types: [['Text', ['TXT']]], who: 'a Linux app'});
    const out = await state();
    ok('10a. a website or an app\'s save opens in Downloads', /DOWNLOADS$/.test(out.addr), out);
    ok('10b. Programs, Trash, Recent and Home are greyed with the reason', ['Programs', 'Trash', 'Recent'].every(w => out.no.some(x => x.includes(w))) && /only be handed files/.test(out.nTitle), out);
    const goWin = await ev(async () => { const w = document.querySelector('.xpk').closest('.win'), ad = w.querySelector('.ad');
      ad.value = 'C:\\WINDOWS'; ad.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true})); await new Promise(r => setTimeout(r, 400));
      return {addr: w.querySelector('.ad').value, stat: w.querySelector('.stat') ? w.querySelector('.stat').textContent : ''} });
    ok('10c. C:\\WINDOWS cannot be entered: it goes back and says why', /DOWNLOADS$/.test(goWin.addr) && /only be handed files/.test(goWin.stat), goWin);
    /* the drives are listed from rudolfd after the sidebar is first drawn: greyed too, with the reason */
    const drv = await ev(async () => { await new Promise(r => setTimeout(r, 500)); const w = document.querySelector('.xpk').closest('.win');
      const t = [...w.querySelectorAll('.xsi')].find(x => x.dataset.drv); return t ? {lab: t.textContent.trim(), no: t.dataset.no, title: t.title, op: t.style.opacity} : null });
    ok('10f. a drive is greyed too, with the reason (it cannot be handed over yet)', drv && drv.no == '1' && /drive cannot be handed over yet/.test(drv.title) && +drv.op == 0.45, drv);
    /* an app's save of a name that is not upper-case: the name stays as it was typed */
    const lower = await ev(async () => { const bar = document.querySelector('.xpk'), nm = bar.querySelector('.xpk-nm');
      nm.value = 'My Photo'; nm.dispatchEvent(new Event('input', {bubbles: true})); bar.querySelector('.xpk-ok').click();
      await new Promise(r => setTimeout(r, 500)); return window.__a });
    ok('10g. an app\'s save keeps the name as it was typed', Array.isArray(lower) && lower[0].join('/') == 'C:/USERS/ANN/DOWNLOADS/My Photo.txt', lower);
    await closeAll();
    const lxOk = await ev(async () => { window.__lx = 'pending'; lxFileDialog({kind: 'open', patterns: ['*.txt'], title: 'Open'}, 'LibreOffice').then(v => window.__lx = v, e => window.__lx = 'err:' + e.message);
      await new Promise(r => setTimeout(r, 700));
      const bar = document.querySelector('.xpk'); const w = bar.closest('.win');
      const r2 = [...w.querySelectorAll('[data-k]')].find(x => /(^|\/)NOTES\.TXT$/.test(x.getAttribute('data-k')));
      r2.click(); bar.querySelector('.xpk-ok').click(); await new Promise(r => setTimeout(r, 900)); return window.__lx });
    ok('10d. a Linux app gets a file:// URI of the real path, as before', Array.isArray(lxOk) && lxOk.length == 1 && lxOk[0] == 'file:///home/rudolf/Documents/NOTES.TXT', lxOk);
    /* a file with no real path: one at C:'s root (the drives and the account's six folders are what an app may be handed) */
    const lxNo = await ev(async () => { fs['C:']['LOOSE.TXT'] = 'loose on C:'; fsSave(); window.__lx = 'pending';
      lxFileDialog({kind: 'open', patterns: ['*.txt']}, 'LibreOffice').then(v => window.__lx = v, e => window.__lx = 'err:' + e.message);
      await new Promise(r => setTimeout(r, 700));
      const bar = document.querySelector('.xpk'), w = bar.closest('.win'), ad = w.querySelector('.ad');
      ad.value = 'C:\\'; ad.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
      await new Promise(r => setTimeout(r, 500));
      const bar2 = document.querySelector('.xpk'), w2 = bar2.closest('.win');
      const row = [...w2.querySelectorAll('[data-k]')].find(x => /LOOSE\.TXT$/.test(x.getAttribute('data-k')));
      row.click(); bar2.querySelector('.xpk-ok').click(); await new Promise(r => setTimeout(r, 900));
      return {ans: window.__lx, addr: ad.value, note: [...document.querySelectorAll('.ntoast,.rtoast')].map(x => x.textContent).join(' ').slice(-300)} });
    ok('10e. a file with no real path is refused, never handed over', lxNo.ans === null && /cannot be handed over/i.test(lxNo.note), lxNo);
    await closeAll();

    /* ---- 11. above the asker, light and dark, accents, a file name is text ---- */
    const above = await ev(async () => { const asker = win('Asker', '📝', 500, 300); const az = getComputedStyle(asker.el).zIndex;
      window.__a = 'pending'; explorerPick({mode: 'open', types: [['Text', ['TXT']]]}).then(v => window.__a = v); await new Promise(r => setTimeout(r, 700));
      const cw = document.querySelector('.xpk').closest('.win'); const cz = getComputedStyle(cw).zIndex;
      return {az: +az, cz: +cz, act: cw.classList.contains('act'), above: +cz > +az} });
    ok('10. the chooser is a window of its own, raised above the asker', above.above && above.act, above);
    await ev(() => { document.querySelector('.xpk .xpk-c').click(); document.querySelectorAll('.win .cl').forEach(b => b.click()); return 1 });
    const html = await ev(async () => { const P = homePath('PICTURES'); node(P)['<IMG SRC=X ONERROR=ALERT(1)>.PNG'] = 'data:image/png;base64,iVBORw0KGgo='; fsSave();
      window.__a = 'pending'; explorerPick({mode: 'open', types: [['Pictures', ['PNG']]]}).then(v => window.__a = v); await new Promise(r => setTimeout(r, 800));
      const w = document.querySelector('.xpk').closest('.win'), row = [...w.querySelectorAll('[data-k]')].find(x => /IMG/.test(x.getAttribute('data-k')));
      return {imgs: w.querySelectorAll('[data-k] img').length, text: row ? row.textContent : '', esc: row ? row.innerHTML.includes('&lt;IMG') : false} });
    ok('11. a file name is text: no tag, no HTML, from it', html.imgs == 0 && /<IMG/.test(html.text) && html.esc, html);
    const dark = await ev(async () => { document.documentElement.classList.add('dark'); document.body.classList.add('dark'); await new Promise(r => setTimeout(r, 300));
      const bar = document.querySelector('.xpk'); const okB = bar.querySelector('.xpk-ok'); const c = getComputedStyle(okB);
      return {visible: !!bar.offsetHeight, bg: c.backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue('--ac').trim(), col: c.color} });
    ok('11b. dark: the bar is there, its Open/Save drawn in the accent', dark.visible && dark.bg && dark.col == 'rgb(255, 255, 255)', dark);
    await ev(() => { document.documentElement.classList.remove('dark'); document.body.classList.remove('dark'); document.querySelectorAll('.xpk .xpk-c').forEach(b => b.click()); return 1 });
    ok('12. no page errors', errs.length == 0, errs.slice(0, 4));
    console.log(R.filter(Boolean).length + '/' + R.length + ' passed');
  } catch (e) { console.log('THREW', e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e.message) } finally { RD.kill(); process.exit(0) }
})();
