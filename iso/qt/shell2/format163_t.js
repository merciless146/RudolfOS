// 1.6.3 Part 16 (the owner, 2026-11-30): Format a USB stick — the page's dialogs and menus (Chromium mode and Lite; the
// same page is Native's File Explorer, and Native Settings draws its own copy in settings_stor.c). rudolfd's answers are
// given here, with three drives (an internal SSD the page never offers, a 16 GB SanDisk that is a Rudolf OS stick, a 2 GB
// card that may not be formatted, and a stick another job is copying to):
//  1. File Explorer's Drives: a right-click offers Format… on a USB stick, never on the internal drive;
//  2. Settings › Storage and backup › Drives lists the removable drives, not the internal one or the one Rudolf OS runs from;
//  3. Make a Rudolf OS USB stick offers Format… ("Make it an ordinary stick again") on a stick that holds a Rudolf OS;
//  4. the Guest session is offered none of the three;
//  5. can:false shows rudolfd's own why, and no Format;
//  6. a job running says to wait, and Format stays off;
//  7. the kinds are stick.kinds, the suggested one chosen, each with its one line;
//  8. the name's limit is labelMax[kind], and FAT32's are capitals as typed;
//  9. Quick is the default; Erase every byte can be chosen;
// 10. the name typed again; Format stays off until it matches;
// 11. Format carries dev, fs, label and mode, after closing the page's own File Explorer windows on that drive;
// 12. PROGRESS lines drive the bar and the time left;
// 13. READY opens File Explorer at /media/PART;
// 14. a job in use (4) says so; a failure (11) says "Format it again.";
// 15. a POST error shows rudolfd's sentence; a 409 "need":"rescue" asks its question — No sends nothing, Yes sends
//     confirm=rescue.
//   NODE_PATH=... node format163_t.js   (it builds nothing: the page from iso/www, served on port 8746)
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const ROOT = path.resolve(__dirname, '../../..'), PORT = +(process.env.FMT_PORT || 8746), BASE = 'http://127.0.0.1:' + PORT;
const wait = ms => new Promise(r => setTimeout(r, ms));
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'fmt163-'));
cp.execFileSync('node', [path.join(ROOT, 'iso/qt/host/fixtures/deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]);
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const RD = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore', cwd: ROOT});
const DISKS = {disks: [
  {name: 'sda', removable: false, bytes: 256e9, model: 'Internal SSD', partitions: [{name: 'sda1', fs: 'vfat', label: 'DATA', bytes: 256e9}]},
  {name: 'sdb', removable: true, bytes: 16e9, model: 'SanDisk Ultra', partitions: [{name: 'sdb1', fs: 'iso9660', label: 'RUDOLF', bytes: 16e9}, {name: 'sdb2', fs: 'vfat', label: 'RUDOLFDATA', bytes: 3e9}]},
  {name: 'sdc', removable: true, bytes: 2e9, model: 'Great Wall', partitions: [{name: 'sdc1', fs: 'vfat', label: 'CARD', bytes: 2e9}]},
  {name: 'sdd', removable: true, bytes: 32e9, model: 'Kingston', partitions: [{name: 'sdd1', fs: 'vfat', label: 'COPY', bytes: 32e9}]}]};
const stick = (o) => Object.assign({dev: 'sdb', bytes: 16e9, model: 'SanDisk Ultra', can: true, why: '', table: 'dos', rudolf: true, image: false,
  parts: [{dev: 'sdb1', bytes: 16e9, fs: 'iso9660', label: 'RUDOLF', mounted: false}, {dev: 'sdb2', bytes: 3e9, fs: 'vfat', label: 'RUDOLFDATA', mounted: false}],
  kinds: ['fat32', 'exfat', 'ntfs', 'ext4'], suggest: 'fat32', labelMax: {fat32: 11, exfat: 11, ntfs: 32, ext4: 16}}, o);
const S = {stick: stick(), busy: '', post: null, log: [], status: 0, reqs: [], posts: [], readyDelay: 2};
(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(200) } }
  const br = await chromium.launch(); const ctx = await br.newContext({viewport: {width: 1600, height: 1000}, timezoneId: 'UTC'});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const j = (r, o, st) => r.fulfill({status: st || 200, contentType: 'application/json', body: JSON.stringify(Object.assign({ok: !st || st == 200}, o))});
  let jobT = 0;
  await ctx.route(/\/api\/(info|disks|drives\/format-info|drives\/format|job|storage|sys\/status)(\?|$)/, r => {
    const u = new URL(r.request().url()), w = u.pathname.replace('/api/', ''), qs = Object.fromEntries(u.searchParams); S.reqs.push(w + u.search);
    if (w == 'info') return j(r, {persistent: true, mediaDev: '/dev/sda1', bootSecure: 1});
    if (w == 'disks') return j(r, DISKS);
    if (w == 'sys/status') return j(r, {booted: 'disc'});
    if (w == 'storage') return j(r, {result: {time: Date.now() / 1000, disk: {used: 1, total: 2, free: 1}, items: {}, accounts: []}});
    if (w == 'drives/format-info') return j(r, {guest: false, busy: S.busy, can: S.stick.can, why: S.stick.why, stick: S.stick});
    if (w == 'drives/format') {
      S.posts.push(qs);
      if (S.post && !qs.confirm) return j(r, S.post.body, S.post.status);
      jobT = Date.now(); return j(r, {});
    }
    if (w == 'job') { const n = Math.min(S.log.length, S.readyDelay + Math.floor((Date.now() - jobT) / 900)); const done = n >= S.log.length;
      return j(r, {name: 'format', running: !done, status: done ? S.status : -1, log: S.log.slice(0, n).join('\n') + (n ? '\n' : '')});
    }
    return j(r, {});
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(800); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
  await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2000);
  const ev = (f, a) => p.evaluate(f, a);
  const dlgText = () => ev(() => { const d = document.querySelector('.fdlg'); return d ? d.textContent.replace(/\s+/g, ' ').trim() : '' });

  /* ---- 1. File Explorer's Drives ---- */
  const ctxItems = await ev(async () => { explorer(); let items = [];   // (until both are there: the drives come from rudolfd a moment after the window)
    for (let i = 0; i < 100 && !(/CARD/.test(items.map(x => x.textContent)) && /DATA/.test(items.map(x => x.textContent))); i++) { await new Promise(r => setTimeout(r, 100)); items = [...document.querySelectorAll('.xside .xsi')].filter(x => /CARD|COPY|DATA/.test(x.textContent)) }
    const names = items.map(x => x.textContent.trim());
    const menu = async (el) => { document.querySelectorAll('.rctx,.ctx,.cmenu').forEach(x => x.remove());
      el.dispatchEvent(new MouseEvent('contextmenu', {clientX: 120, clientY: 200, bubbles: true, cancelable: true}));
      await new Promise(r => setTimeout(r, 150)); const t = document.body.innerText; return {has: /Format…/.test(t), t: t.slice(-400)} };
    const usb = items.find(x => /CARD/.test(x.textContent)), own = items.find(x => /DATA/.test(x.textContent));
    const a = usb ? await menu(usb) : {has: false}, b = own ? await menu(own) : {has: true};
    return {names, usb: a.has, internal: b.has, sample: a.t};
  });
  ok('1. File Explorer: a USB stick in Drives offers Format… on a right-click, the internal drive does not', ctxItems.usb && !ctxItems.internal, ctxItems);
  await ev(() => { document.querySelectorAll('.rctx,.ctx,.cmenu').forEach(x => x.remove()); });

  /* ---- 2. Storage and backup › Drives ---- */
  const stor = await ev(async () => { settings('stor'); await new Promise(r => setTimeout(r, 1600));
    const b = document.querySelector('.f16'); return {there: !!b, hidden: !!(b && b.hidden), text: b ? b.textContent.replace(/\s+/g, ' ') : '',
      rows: b ? [...b.querySelectorAll('.acr')].map(x => x.textContent.replace(/\s+/g, ' ').trim()) : [], btns: b ? b.querySelectorAll('.ffm').length : 0};
  });
  ok('2. Storage and backup has Drives: the removable drives with Format…, not the internal one or the running drive',
    stor.there && !stor.hidden && stor.btns == 3 && /sdb/.test(stor.text) && !/sda/.test(stor.text), stor);
  ok('2b. each drive named with its model and size', /SanDisk Ultra/.test(stor.text) && /2\.0 GB/.test(stor.text) && /a Rudolf OS stick/.test(stor.text), stor.rows);

  /* ---- 4. Guest sees none of them ---- */
  const guest = await ev(async () => { USER.r = 'guest'; settings('stor'); await new Promise(r => setTimeout(r, 1200));
    const b = document.querySelector('.f16'); explorer(); await new Promise(r => setTimeout(r, 0));
    const item = [...document.querySelectorAll('.xside .xsi')].find(x => /RUDOLF/.test(x.textContent));
    item && item.dispatchEvent(new MouseEvent('contextmenu', {clientX: 90, clientY: 180, bubbles: true, cancelable: true})); await new Promise(r => setTimeout(r, 120));
    const menu = /Format…/.test(document.body.innerText), g = fmtGuest();
    USER.r = 'admin'; return {menu, guestHidden: !b || b.hidden, g};
  });
  ok('3. the Guest session is offered no Format… (the Storage section hidden, no right-click item)', guest.g && guest.guestHidden && !guest.menu, guest);
  await ev(() => { document.querySelectorAll('.rctx,.ctx,.cmenu').forEach(x => x.remove()); });

  /* ---- 3. Make a Rudolf OS USB stick ---- */
  S.stick = stick(); const mk = await ev(async () => { settings('upd'); await new Promise(r => setTimeout(r, 1800));
    const b = [...document.querySelectorAll('.stk30 .acr')].find(x => /sdb/.test(x.textContent));
    const f = b && b.querySelector('.ffm');
    return {there: !!f, title: f ? f.title : '', text: f ? f.textContent : '', onInternal: !![...document.querySelectorAll('.stk30 .acr .ffm')].find(x => /sda/.test(x.parentNode.textContent)), n: document.querySelectorAll('.stk30 .ffm').length};
  });
  ok('4. Make a Rudolf OS USB stick: Format… on a stick holding a Rudolf OS, titled "Make it an ordinary stick again"',
    mk.there && mk.title == 'Make it an ordinary stick again' && mk.text == 'Format…' && !mk.onInternal, mk);

  /* ---- 5, 6, 7, 8, 9, 10: the dialog ---- */
  const open = async (info) => { S.stick = info || stick(); await ev(() => { document.querySelectorAll('.natdlg').forEach(x => x.remove()); window.__d = fmtDlg('sdb', {label: 'RUDOLF'}); }); await wait(400); return dlgText() };
  const closeDlg = () => ev(() => { const c = document.querySelector('.fdlg .c'); c && c.click(); });
  S.stick = stick({can: false, why: 'This drive holds this computer’s files (RUDOLFDATA): it may not be formatted.'}); S.busy = '';
  await open(S.stick);
  const denied = await ev(() => { const d = document.querySelector('.fdlg'); return {t: d.textContent.replace(/\s+/g, ' '), go: !!d.querySelector('.fgo') && !d.querySelector('.fgo').hidden, kinds: d.querySelectorAll('input[name=fmtkind]').length, out: document.querySelectorAll('.natdlg').length}; });
  ok('5. can:false: rudolfd\'s why exactly, and no kind, name or Format', /holds this computer’s files/.test(denied.t) && denied.kinds == 0 && denied.out == 1, denied);
  await closeDlg();
  S.busy = 'copying files to the drive'; S.stick = stick(); await open(S.stick); S.busy = '';
  const busy = await ev(() => { const d = document.querySelector('.fdlg'); return {t: d.textContent.replace(/\s+/g, ' '), go: d.querySelector('.fgo').disabled}; });
  ok('6. a job running: "Wait until Rudolf OS has finished “copying files to the drive”.", Format off', /Wait until Rudolf OS has finished “copying files to the drive”\./.test(busy.t) && busy.go, busy);
  await closeDlg();
  S.busy = ''; await open(stick({kinds: ['exfat', 'ntfs'], suggest: 'exfat'}));
  const kinds = await ev(() => { const d = document.querySelector('.fdlg'); return {vals: [...d.querySelectorAll('input[name=fmtkind]')].map(i => i.value),
    on: [...d.querySelectorAll('input[name=fmtkind]')].filter(i => i.checked).map(i => i.value), t: d.textContent.replace(/\s+/g, ' '), max: d.querySelector('.fname').maxLength}; });
  ok('7. the kinds are stick.kinds, stick.suggest chosen, each with its one line',
    JSON.stringify(kinds.vals) == '["exfat","ntfs"]' && kinds.on[0] == 'exfat' && /large files; Windows, macOS and most TVs/.test(kinds.t) && /NTFS — Windows/.test(kinds.t) && !/no file over 4 GB/.test(kinds.t) && !/Linux only/.test(kinds.t), kinds);
  ok('8a. the name limit is labelMax[kind] (exFAT 11)', kinds.max == 11 && /On it: sdb1 “RUDOLF”/.test(kinds.t) && /This is a Rudolf OS stick\./.test(kinds.t), kinds);
  await closeDlg(); await open(stick({kinds: ['fat32', 'exfat', 'ntfs', 'ext4'], suggest: 'fat32'}));
  const nameTest = await ev(() => { const d = document.querySelector('.fdlg'), n = d.querySelector('.fname');
    const set = v => { n.value = v; n.dispatchEvent(new Event('input', {bubbles: true})) };
    const r = {}; const k = v => d.querySelector(`input[name=fmtkind][value=${v}]`).click();
    n.value = 'usb stick'; n.dispatchEvent(new Event('input', {bubbles: true}));
    k('ntfs'); r.ntfs = n.maxLength; r.kept = n.value;
    n.value = 'my.stick'; n.dispatchEvent(new Event('input', {bubbles: true})); k('ext4'); r.ext4 = n.maxLength;
    k('fat32'); r.fat32 = n.maxLength; set('my stick'); r.upper = n.value; r.confirm = d.querySelector('.fconfn').textContent;
    return r; });
  ok('8b. labelMax per kind (NTFS 32, ext4 16, FAT32 11) and FAT32 in capitals as typed',
    nameTest.ntfs == 32 && nameTest.ext4 == 16 && nameTest.fat32 == 11 && nameTest.upper == 'MY STICK' && nameTest.confirm == 'MY STICK', nameTest);
  const modes = await ev(() => { const d = document.querySelector('.fdlg'); return {t: d.textContent.replace(/\s+/g, ' '),
    on: d.querySelector('input[name=fmtmode]:checked').value, all: [...d.querySelectorAll('input[name=fmtmode]')].map(i => i.value)}; });
  ok('9. Quick is the default, Erase every byte offered with its line', modes.on == 'quick' && JSON.stringify(modes.all) == '["quick","zero"]' && /for a stick being given away: slow/.test(modes.t), modes);
  const conf = await ev(() => { const d = document.querySelector('.fdlg'), c = d.querySelector('.fconf'), g = d.querySelector('.fgo');
    const before = g.disabled; c.value = 'my stic'; c.dispatchEvent(new Event('input', {bubbles: true})); const wrong = g.disabled;
    c.value = 'my stick'; c.dispatchEvent(new Event('input', {bubbles: true})); return {before, wrong, right: g.disabled}; });
  ok('10. the name typed again: Format stays off until it matches', conf.before && conf.wrong && !conf.right, conf);

  /* ---- 11, 12, 13: Format, the bar, READY ---- */
  await ev(() => { explorer({remote: {dev: 'sdb1', root: '/media/sdb1', path: '/media/sdb1', label: 'RUDOLF'}}); explorer(); });
  await wait(900);
  const before = await ev(() => window.XFDEV ? [...window.XFDEV.values()].filter(f => f('sdb')).length : -1);
  S.log = ['Step 1/3: making the partition table', 'Step 2/3: making exFAT', 'PROGRESS 5000000000 16000000000 120', 'Step 3/3: checking', 'READY sdb1', '"MY STICK" is ready: exFAT, 16.0 GB.']; S.status = 0; S.readyDelay = 2;
  await ev(() => { document.querySelector('.fdlg .fgo').click(); });
  let midway = null, midOnDrive = -1;
  for (let i = 0; i < 30 && !midway; i++) { await wait(200);
    const r = await ev(() => { const d = document.querySelector('.fdlg'); return d ? {bar: +d.querySelector('.fbar').value, msg: d.querySelector('.fmsg').textContent,
      onDrive: window.XFDEV ? [...window.XFDEV.values()].filter(f => f('sdb')).length : -1} : null; });
    if (r && /^Erasing every byte: \d+ %/.test(r.msg)) { midway = r; midOnDrive = r.onDrive } }
  await wait(3500);
  const done = await ev(() => { const d = document.querySelector('.fdlg'); return {t: d.textContent.replace(/\s+/g, ' '), bar: +d.querySelector('.fbar').value,
    wins: window.XFDEV ? window.XFDEV.size : -1, at: [...document.querySelectorAll('.xtab span')].map(x => x.textContent)}; });
  const post1 = S.posts[0] || {};
  ok('11a. Format sends dev, fs, label and mode', post1.dev == 'sdb' && post1.fs == 'fat32' && post1.label == 'MY STICK' && post1.mode == 'quick' && !post1.confirm, {post1, before});
  ok('11b. the page\'s File Explorer windows on that drive were closed before the Format', before >= 1 && midOnDrive == 0 && done.wins >= 1, {before, midOnDrive, after: done.wins});
  ok('12. PROGRESS drives the bar and the time left', !!midway && midway.bar >= 30 && midway.bar <= 32 && /Erasing every byte: 31 %/.test(midway.msg) && /about 4 minutes left/.test(midway.msg), midway);
  ok('13. READY opens File Explorer at /media/sdb1, and the job\'s last line is the message',
    done.bar == 100 && /is ready: exFAT, 16\.0 GB\./.test(done.t) && done.at.some(x => /MY STICK/.test(x)), done);

  /* ---- 14. the job statuses ---- */
  const run = async (log, status, want) => { S.posts = []; S.stick = stick(); S.busy = ''; S.log = log; S.status = status; S.readyDelay = 0;
    await ev(() => { document.querySelectorAll('.natdlg').forEach(x => x.remove()); window.__d = fmtDlg('sdb', {}); });
    await p.waitForFunction(() => { const c = document.querySelector('.fdlg .fconf'); return c && !c.hidden }, null, {timeout: 20000});   /* (a fixed 400 ms was sometimes before the drive's answer on a busy runner: the form was filled and pressed before it was there) */
    await ev(() => { const d = document.querySelector('.fdlg'), n = d.querySelector('.fname'), c = d.querySelector('.fconf');
      n.value = 'USB STICK'; n.dispatchEvent(new Event('input', {bubbles: true})); c.value = 'usb stick'; c.dispatchEvent(new Event('input', {bubbles: true}));
      d.querySelector('.fgo').click(); });
    /* (2026-12-09: a fixed 3.2 s was sometimes before the job's last poll on a busy runner, the dialog still "Checking what was
       made": now it waits for the job's final words, up to 12 s) */
    let t = ''; for (let i = 0; i < 60; i++) { await wait(200); t = await dlgText(); if (want.test(t)) break } return t; };
  const inuse = await run(['Step 1/3: making the partition table', 'A file on the drive is still open (/media/sdb1/photo.jpg): close it first.'], 4, /A file on the drive is still open/);
  ok('14a. a file still open (4): the job\'s message', /A file on the drive is still open/.test(inuse), inuse);
  const failed = await run(['Step 1/3: making the partition table', 'Step 3/3: checking', 'The check found the file system does not read back.'], 12, /Format it again\./);
  ok('14b. a failure (12): the last line and "Format it again."', /The check found the file system does not read back\./.test(failed) && /Format it again\./.test(failed), failed);

  /* ---- 15. POST errors, the rescue question ---- */
  S.post = {status: 403, body: {ok: false, error: 'The Guest session may not format a drive.'}};
  await ev(() => { document.querySelectorAll('.natdlg').forEach(x => x.remove()); window.__d = fmtDlg('sdb', {}); }); await wait(400);
  await ev(() => { const d = document.querySelector('.fdlg'), n = d.querySelector('.fname'), c = d.querySelector('.fconf'); n.value = 'USB STICK'; n.dispatchEvent(new Event('input', {bubbles: true}));
    c.value = 'USB STICK'; c.dispatchEvent(new Event('input', {bubbles: true})); d.querySelector('.fgo').click(); });
  await wait(600);
  const err403 = await dlgText();
  ok('15a. a POST error: rudolfd\'s sentence, and nothing changed', /Nothing was changed: The Guest session may not format a drive\./.test(err403), err403);
  S.post = {status: 409, body: {ok: false, need: 'rescue', error: 'This stick can start this computer when its own drive cannot (Recovery mode). Format it anyway?'}};
  S.posts = [];
  await ev(() => { document.querySelectorAll('.natdlg').forEach(x => x.remove()); window.__d = fmtDlg('sdb', {}); }); await wait(400);
  await ev(() => { const d = document.querySelector('.fdlg'), n = d.querySelector('.fname'), c = d.querySelector('.fconf'); n.value = 'USB STICK'; n.dispatchEvent(new Event('input', {bubbles: true}));
    c.value = 'USB STICK'; c.dispatchEvent(new Event('input', {bubbles: true})); d.querySelector('.fgo').click(); });
  await wait(900);
  const q = await ev(() => { const d = [...document.querySelectorAll('.natdlg')].pop(); return {t: d ? d.textContent.replace(/\s+/g, ' ') : '', no: !!(d && d.querySelector('.c')), yes: !!(d && d.querySelector('.y'))}; });
  await ev(() => { const d = [...document.querySelectorAll('.natdlg')].pop(); d.querySelector('.c').click(); }); await wait(500);
  const saidNo = await ev(() => ({t: (document.querySelector('.fdlg .fmsg') || {}).textContent || '', n: 0}));
  ok('15b. a Rudolf OS stick: its question exactly, and No sends nothing', /This stick can start this computer when its own drive cannot \(Recovery mode\)\. Format it anyway\?/.test(q.t) && q.no && q.yes && S.posts.length == 1 && S.posts.every(x => !x.confirm) && /Nothing was changed/.test(saidNo.t), {q, posts: S.posts, saidNo});
  S.status = 0; S.log = ['Step 1/3: making the partition table', 'READY sdb1', '"USB STICK" is ready: FAT32, 16.0 GB.']; S.post = {status: 409, body: {ok: false, need: 'rescue', error: 'This stick can start this computer when its own drive cannot (Recovery mode). Format it anyway?'}};
  S.posts = [];
  await ev(() => { document.querySelectorAll('.natdlg').forEach(x => x.remove()); window.__d = fmtDlg('sdb', {}); }); await wait(400);
  await ev(() => { const d = document.querySelector('.fdlg'), n = d.querySelector('.fname'), c = d.querySelector('.fconf'); n.value = 'USB STICK'; n.dispatchEvent(new Event('input', {bubbles: true}));
    c.value = 'USB STICK'; c.dispatchEvent(new Event('input', {bubbles: true})); d.querySelector('.fgo').click(); });
  await wait(900);
  await ev(() => { const d = [...document.querySelectorAll('.natdlg')].pop(); d.querySelector('.y').click(); });
  await wait(2600);
  ok('15c. Yes sends the same request again with confirm=rescue', S.posts.length == 2 && !S.posts[0].confirm && S.posts[1].confirm == 'rescue', S.posts);

  ok('no page errors', errs.length == 0, errs);
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`);
  await br.close(); RD.kill(); fs.rmSync(D, {recursive: true, force: true});
  process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error('FAIL ' + e.stack); RD.kill(); process.exit(1) });
