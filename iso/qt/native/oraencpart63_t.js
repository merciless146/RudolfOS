#!/usr/bin/env node
/* Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 5): where Chromium keeps an account's websites when Oracle's tabs are Controlled
   Frames of the page -- the first of the three things Part 5 must prove before "Keep my websites encrypted with my account"
   can put Oracle back in the page. Part 5's way to have both is a bind mount of the account's encrypted Oracle folder over
   that account's partition inside the desktop's Chromium profile, so what has to be known first is exactly this:
     1. that a partition's cookies, localStorage, IndexedDB, service worker and cache are all under ONE folder of their own
        (so one mount covers all of them), and nothing of them is in the profile's shared files;
     2. what that folder is called (the partition's name is not its folder's name), so rudolfd can mount over it;
     3. where a saved password would go -- the partition's own store, or the profile's one shared store.
   How it is asked: a real Chromium with a profile of its own and an Isolated Web App holding a <controlledframe> with
   partition="persist:web-a1" (as iso/shell's partName makes Oracle's tabs), stand-in sites on 127.0.0.1 that write a cookie
   with a marker in it, a localStorage key, an IndexedDB record, a service worker and a resource to cache. Then every file of
   the profile is read and each marker looked for in it: a marker found anywhere outside its account's folder is a failure
   (that data would be in the clear profile, which the mount cannot cover). A second account's partition on another origin
   must get another folder and hold nothing of the first; a second site of the FIRST account must land in that first
   account's folder too (one mount per account covers all its websites). The folder's name is checked against what it is made
   from -- sha256 of the partition's name without "persist:", its first 6 bytes as upper-case hex, which is what rudolfd
   needs to compute it. Cookie values are encrypted, so the cookie stores are read with sqlite3 instead: the profile's shared
   store must hold neither site, each account's own both. The password store is reported: Chromium's own is the profile's
   (Login Data), and a partition's own would be under its folder -- whichever is found says whether passwords can follow the
   account's key at all. Finally the profile is closed and opened again: the account's cookie and localStorage must still be
   there (the websites kept).
   Needs a display (xvfb-run; HEADLESS=1 draws no window but has no Isolated Web Apps at all, and OFFSCREEN=1 keeps the
   window off a desktop that is in use) and Playwright; CHROME is the Chromium (Playwright's by default; /snap/bin/chromium
   on the runner, the releases' Chromium). Prints PASS when every one of a site's kinds is under one folder of the account's
   own with nothing outside it, the folder's name as computed, and the password store; FAIL otherwise. The readings are also
   printed as one JSON line, for the plan's status.
   1.6.3 (Part 5, proof 2): with MOUNT_FIX (the host test's fixture, iso/qt/host/fixtures/webmount163.c, built by
   oraencmount63_t.sh, which runs this as root in a private mount namespace on an ext4 drive with the encrypt feature) the
   first account (id "1": its partition persist:web-a1) signs in with "Keep my websites encrypted" on and rudolfd's mount is
   made while Chromium runs, after the shell's storage exists and before that account's first tab: every check above then
   holds with the account's folder being its encrypted Oracle folder, and these are added -- the site's data is inside the
   encrypted folder (MOUNT_ORACLE/1/inpage); at sign-out (the tabs closed, then rudolfd's home_lock) the mount is gone and
   sealed, Chromium still holds some of the files (so the desktop's browser is asked to start again: shell-switch), nothing of
   the site is in the profile, and once Chromium has closed the key is wiped (the names unreadable, no marker on the drive);
   signed in again, the site is still signed in. */
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto');
const {execFileSync} = require('child_process');
const {chromium} = require('playwright');
const REPO = path.resolve(__dirname, '../../..'), CHROME = process.env.CHROME || '';
/* (a snap has a private /tmp: the releases' Chromium could not see the app or its profile there, so it gets the home
   folder, as oramem63_t.js does) */
const T = fs.mkdtempSync(path.join(/\/snap\//.test(CHROME) ? os.homedir() : os.tmpdir(), 'oraencpart63-')), PROF = path.join(T, 'profile');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ };
const FOUND = m => console.log('FOUND ' + m);
/* (1.6.3 Part 5, proof 2) rudolfd's sign-in, sign-out and mount, from the host test's fixture; the drive's accounts' folder */
const MFIX = process.env.MOUNT_FIX || '', MROOT = process.env.MOUNT_ROOT || '', MKEY = process.env.MOUNT_KEY || '';
const MORA = MROOT ? path.join(path.dirname(MROOT), 'oracle') : '';
const fix = (...steps) => execFileSync(MFIX, [MROOT, ...steps], {env: Object.assign({}, process.env, {WEBPROF: PROF, WEBUID: String(process.getuid())})}).toString();
const mountsAt = dir => fs.readFileSync('/proc/self/mountinfo', 'utf8').split('\n').filter(l => l.split(' ')[4] == dir.replace(/ /g, '\\040'));
/* the two accounts, as iso/shell names their partitions (partName: "persist:web-" + the account's part) */
const A = 'persist:web-a1', B = 'persist:web-a2';
/* the folder an account's websites are in, as rudolfd must compute it: sha256 of the partition's name without "persist:",
   its first 6 bytes as upper-case hex (the account's part inside the shell's own storage folder) */
const bucketOf = part => crypto.createHash('sha256').update(part.replace(/^persist:/, '')).digest('hex').slice(0, 12).toUpperCase();
/* every file under dir, as its path relative to dir (folders end with /) */
function tree(dir) {
  const out = [];
  (function walk(d, rel) { let es; try { es = fs.readdirSync(d, {withFileTypes: true}) } catch (e) { return }
    for (const e of es) { const r = rel ? rel + '/' + e.name : e.name, p = path.join(d, e.name);
      if (e.isDirectory()) { out.push(r + '/'); walk(p, r) } else out.push(r) } })(dir, '');
  return out;
}
const filesIn = dir => tree(dir).filter(x => !x.endsWith('/'));
/* which files hold this marker */
function holds(dir, marker) {
  const m = Buffer.from(marker), hits = [];
  for (const f of filesIn(dir)) { let b; try { b = fs.readFileSync(path.join(dir, f)) } catch (e) { continue }
    if (b.includes(m)) hits.push(f) }
  return hits;
}
/* an account's folder as Chromium lays it out: <profile>/Storage/ext/<the shell's storage key>/<the account's part>. If a
   Chromium moves its sites' folders, the fallback is where the hits actually are, so the test says rather than fails silently */
function rootsOf(hits, part) {
  const b = bucketOf(part), roots = new Set();
  for (const h of hits) { const segs = h.split('/'), i = segs.indexOf(b); if (i > 0) roots.add(segs.slice(0, i + 1).join('/')) }
  if (roots.size) return [...roots];
  const parts = hits.map(h => h.split('/')); let i = 0;
  while (parts.length && parts.every(p => p.length > i + 1 && p[i] == parts[0][i])) i++;
  return [...new Set(parts.map(p => p.slice(0, Math.max(1, i)).join('/')))];
}
const same = (a, b) => a.length == 1 && b.length == 1 && a[0] == b[0];
/* every cookie store in the profile and its hosts (values are encrypted, so the database is read instead) */
function cookieStores() {
  const out = {};
  for (const f of filesIn(PROF).filter(f => /(^|\/)Cookies$/.test(f))) {
    try { out[f] = JSON.parse(execFileSync('python3', ['-c',
      'import sqlite3,sys,json\n' +
      'try:\n db=sqlite3.connect("file:"+sys.argv[1]+"?mode=ro",uri=True)\n hs=sorted({r[0] for r in db.execute("select host_key from cookies")})\n' +
      'except Exception as e:\n hs=["ERR "+str(e)]\nprint(json.dumps(hs))', path.join(PROF, f)]).toString().trim()) } catch (e) { out[f] = ['ERR ' + e.message] }
  }
  return out;
}
/* a shared file's digest, to say what changed while the sites wrote their data */
const sha = f => { try { return crypto.createHash('sha1').update(fs.readFileSync(path.join(PROF, f))).digest('hex').slice(0, 12) } catch (e) { return 'none' } };
const SHARED = ['Network/Cookies', 'Cookies', 'History', 'Login Data', 'Preferences', 'Local Storage/leveldb'];
const sharedNow = () => Object.fromEntries(SHARED.map(f => [f, sha(f)]));
const SW63 = `self.addEventListener('install', e => self.skipWaiting()); self.addEventListener('activate', e => e.waitUntil(self.clients.claim())); self.addEventListener('fetch', e => {});`;
/* the stand-in site: a sign-in page (2026-11-25's finding: Chromium's own password manager never sees a Controlled Frame),
   a script that writes a cookie, a localStorage key, an IndexedDB record, a service worker and a cached resource */
const site = mark => `<!doctype html><meta charset="utf-8"><title>Site ${mark}</title><h1>Site ${mark}</h1>
<form action="/in" method="post"><label>User name <input name="user" autocomplete="username" value="rudolf"></label>
<label>Password <input name="pass" type="password" autocomplete="current-password" value="made-up-${mark}"></label>
<button type="submit">Sign in</button></form><p id="s">${mark}</p>`;
(async () => {
  /* three origins: two accounts, then a second site of the first account (each its own origin, so each its own data) */
  const mk = (mark, port) => http.createServer((q, s) => {
    if (q.url.startsWith('/sw63.js')) { s.writeHead(200, {'Content-Type': 'text/javascript'}); return s.end(SW63) }
    s.writeHead(200, {'Content-Type': 'text/html'}); s.end(site(mark));
  }).listen(port, '127.0.0.1');
  const srv = [mk('RUDOLF63A', 8725), mk('RUDOLF63B', 8726), mk('RUDOLF63C', 8727)];
  const app = path.join(T, 'app'); fs.mkdirSync(path.join(app, '.well-known'), {recursive: true});
  fs.copyFileSync(path.join(REPO, 'iso/shell/icon.png'), path.join(app, 'icon.png'));
  fs.writeFileSync(path.join(app, '.well-known/manifest.webmanifest'), JSON.stringify({name: 'Partition test', short_name: 'Partition', version: '1.0.0',
    start_url: '/', display: 'standalone', icons: [{src: '/icon.png', sizes: '256x256', type: 'image/png'}],
    permissions_policy: {'controlled-frame': ['self'], 'cross-origin-isolated': ['self']}}));
  fs.writeFileSync(path.join(app, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Partition test</title><style>controlledframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style><body></body>`);
  const key = path.join(T, 'test.key'), swbn = path.join(T, 'app.swbn');
  const id = execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'key', key]).toString().trim().split(/\s/)[0];
  execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'build', app, swbn, key]);
  const args = ['--password-store=basic', '--enable-features=IsolatedWebApps,IsolatedWebAppDevMode', '--install-isolated-web-app-from-file=' + swbn,
    '--no-first-run', '--no-default-browser-check'];
  if (process.getuid && process.getuid() == 0) args.push('--no-sandbox');   /* (a root test machine only: the runner is not root) */
  if (process.env.OFFSCREEN == '1') args.push('--window-position=-2400,-1400');   /* (a machine whose desktop is in use) */
  const open = async () => chromium.launchPersistentContext(PROF, Object.assign({headless: process.env.HEADLESS == '1', viewport: {width: 1280, height: 800}, args, env: Object.assign({}, process.env, require('../host/fixtures/chromehome.js')(T))}, CHROME ? {executablePath: CHROME} : {}));
  let ctx = await open();
  const ver = ctx.browser() ? ctx.browser().version() : '';
  const iwaIn = async c => {
    for (let i = 0; i < 20; i++) {
      if (!c.pages().length) await c.newPage();
      const first = c.pages()[0], s = await c.newCDPSession(first);
      try { await s.send('Target.createTarget', {url: 'isolated-app://' + id + '/'}) } catch (e) {}
      await wait(1500); const p = c.pages().find(x => x.url().startsWith('isolated-app://')); if (p) { await first.close().catch(() => {}); return p }
    }
    return null;
  };
  let iwa = await iwaIn(ctx);
  ok(!!iwa, 'the Isolated Web App opens'); if (!iwa) { ctx.close(); srv.forEach(s => s.close()); process.exit(1) }
  /* before any tab: what the profile has, so a folder made later is told from one Chromium made at its start */
  const before = tree(PROF), sharedBefore = sharedNow();
  FOUND(`Chromium ${ver}; ${before.length} entries before any tab; the shell's own storage folder ${before.some(f => /^Default\/Storage\/ext\//.test(f)) ? 'is there at the profile\'s start' : 'appears with its first tab'}`);
  /* what a site writes, in its own account's frame (as the shell's PW_JS and the page's own tabs do) */
  const write = (mark, ck) => `(async () => {
    document.cookie = '${ck}=' + '${mark}' + '; max-age=86400; path=/';
    localStorage.setItem('l63', '${mark}');
    await new Promise(res => { const r = indexedDB.open('d63', 1); r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onsuccess = () => { const db = r.result, tx = db.transaction('s', 'readwrite'); tx.objectStore('s').put('${mark}', 'k63');
        tx.oncomplete = () => { db.close(); res(true) }; tx.onerror = () => res(false) }; r.onerror = () => res(false) });
    try { await navigator.serviceWorker.register('/sw63.js?m=${mark}') } catch (e) {}
    try { await fetch('/cached-${mark}').then(r => r.text()) } catch (e) {}
    return document.cookie;
  })()`;
  let tabN = 0;
  const tab = (part, url) => { const tid = 't' + (++tabN);
    return iwa.evaluate(([part, url, tid]) => new Promise(res => {
      const f = document.createElement('controlledframe'); f.id = tid; f.setAttribute('partition', part);
      document.body.appendChild(f); let done = false; const end = v => { if (!done) { done = true; res(v) } };
      f.addEventListener('loadstop', () => end(true)); setTimeout(() => end('timeout'), 30000); f.src = url;
    }), [part, url, tid]) };
  const run = (tid, code) => iwa.evaluate(([id, code]) => { const f = document.getElementById(id); return f && f.executeScript({code}).then(r => r && r[0]).catch(e => 'error ' + e) }, [tid, code]).catch(e => 'error ' + e);
  /* (proof 2) the first account signs in: its encrypted folder mounted over its partition's folder, while Chromium runs, before its
     first tab */
  let mdir = '';
  if (MFIX) {
    const o = fix(`UNLOCK 1 ${MKEY}`, 'OWS 1 on', 'POST oracle/inpage?acct=1', 'GET oracle/inpage?acct=1');
    const ext = path.join(PROF, 'Default/Storage/ext'), key = tree(ext).filter(f => f.endsWith('/def/')).map(f => f.slice(0, -5));
    mdir = key.length == 1 ? path.join(ext, key[0], bucketOf(A)) : '';
    ok(/"mounted":true/.test(o) && !!mdir && mountsAt(mdir).some(l => / - ext4 /.test(l)), `(proof 2) signed in with the setting on: the account's encrypted folder is mounted over ${mdir ? mdir.slice(PROF.length + 1) : 'its folder'} while Chromium runs (${o.trim().split('\n').pop()})`);
  }
  ok(await tab(A, 'http://127.0.0.1:8725/') === true, `a tab of the first account's partition opens its site (${A})`);
  await run('t1', write('RUDOLF63A', 'c63a')); await wait(4000);
  const hitsA = holds(PROF, 'RUDOLF63A'), rootA = rootsOf(hitsA, A), outA = hitsA.filter(f => !rootA.some(r => f.startsWith(r + '/')));
  FOUND(`the first site's marker is in ${hitsA.length} file(s), under ${rootA.join(' | ') || 'nowhere'}`);
  ok(hitsA.length > 0 && outA.length == 0, `every file holding the first site's data is inside its account's folder (outside: ${outA.slice(0, 4).join(', ') || 'none'})`);
  ok(rootA.length == 1, `it is ONE folder (${rootA.join(', ') || 'none'})`);
  ok(!!rootA[0] && rootA[0].split('/').pop() == bucketOf(A), `the folder's name is what rudolfd can compute from the partition's (${rootA[0] ? rootA[0].split('/').pop() : 'none'} = sha256("web-a1")'s first 6 bytes, upper-case hex: ${bucketOf(A)})`);
  const kinds = root => ['Cookies', 'Local Storage', 'IndexedDB', 'Service Worker', 'Cache', 'Session Storage', 'WebStorage']
    .filter(k => filesIn(PROF).some(f => f.startsWith(root + '/') && f.includes('/' + k)));
  const kindsA = kinds(rootA[0] || '\u0000');
  FOUND(`the kinds found there: ${kindsA.join(', ') || 'none'}`);
  /* the second account: its own folder, nothing of the first */
  ok(await tab(B, 'http://127.0.0.1:8726/') === true, `a tab of the second account's partition opens its own site (${B})`);
  await run('t2', write('RUDOLF63B', 'c63b')); await wait(4000);
  const hitsB = holds(PROF, 'RUDOLF63B'), rootB = rootsOf(hitsB, B);
  ok(hitsB.length > 0 && hitsB.every(f => rootB.some(r => f.startsWith(r + '/'))), `the second site's data is inside an account's folder too (${hitsB.length} file(s))`);
  ok(rootB.length == 1 && !same(rootA, rootB), `the second account has a folder of its own (${rootB.join(' | ') || 'none'} vs ${rootA.join(' | ') || 'none'})`);
  ok(!!rootB[0] && rootB[0].split('/').pop() == bucketOf(B), `and its folder's name is computed the same way (${rootB[0] ? rootB[0].split('/').pop() : 'none'} = ${bucketOf(B)})`);
  /* a second site of the FIRST account: the same account's folder must cover it too, or one mount cannot */
  ok(await tab(A, 'http://127.0.0.1:8727/') === true, 'a second site opens in the same account\'s partition (another origin)');
  await run('t3', write('RUDOLF63C', 'c63c')); await wait(4000);
  const hitsC = holds(PROF, 'RUDOLF63C'), rootC = rootsOf(hitsC, A);
  ok(hitsC.length > 0, `the second site of the first account wrote its data (${hitsC.length} file(s))`);
  ok(same(rootA, rootC), `and it is in that account's folder: one mount covers every website of an account (${rootC.join(' | ') || 'none'})`);
  if (MFIX) {
    const inA = holds(path.join(MORA, '1/inpage'), 'RUDOLF63A'), inC = holds(path.join(MORA, '1/inpage'), 'RUDOLF63C');
    const relA = hitsA.map(h => h.slice((rootA[0] || '').length + 1));
    ok(relA.length > 0 && relA.every(f => inA.includes(f)) && inC.length > 0, `(proof 2) and every file of the account's sites is in its encrypted folder on the drive (${relA.filter(f => inA.includes(f)).length} of ${relA.length} as found in the profile, ${inA.length} there now, and the second site's ${inC.length})`);
    ok(!holds(path.join(MORA, '1/inpage'), 'RUDOLF63B').length, '(proof 2) the second account\'s site is not in the first account\'s encrypted folder');
  }
  /* the profile's shared files, and the cookie stores once Chromium has let go of them */
  const sharedAfter = sharedNow(), changed = SHARED.filter(f => sharedBefore[f] != 'none' && sharedBefore[f] != sharedAfter[f]);
  FOUND(`the profile's shared files: ${SHARED.filter(f => sharedAfter[f] != 'none').map(f => `${f} ${sharedBefore[f] == sharedAfter[f] ? 'unchanged' : 'changed'}`).join('; ') || 'none of them made'}`);
  await ctx.close(); await wait(1500);
  const stores = cookieStores(), rows = f => stores[f] || [];
  FOUND(`the cookie stores: ${Object.keys(stores).map(f => `${f} (${rows(f).join(', ') || 'no rows'})`).join('; ') || 'none found'}`);
  const sharedStore = Object.keys(stores).find(f => /^Default\/Network\/Cookies$/.test(f) || /^Default\/Cookies$/.test(f));
  ok(!sharedStore || !rows(sharedStore).some(h => /127\.0\.0\.1/.test(h)), `the profile's shared cookie store holds neither account's cookies (${sharedStore ? rows(sharedStore).join(', ') || 'no rows' : 'none made'})`);
  ok((rootA[0] || '\u0000').length > 0 && rows(Object.keys(stores).find(f => f.startsWith(rootA[0] + '/')) || '').some(h => /127\.0\.0\.1/.test(h)),
    `the first account's cookies are in its own folder's store (${Object.keys(stores).filter(f => rootA.some(r => f.startsWith(r + '/'))).join(', ') || 'none'})`);
  ok(changed.every(f => !hitsA.concat(hitsB, hitsC).some(h => h.startsWith(f))), `no shared file holds the sites' data (changed: ${changed.join(', ') || 'none'})`);
  /* the password store: the account's own, or the profile's one */
  const logins = filesIn(PROF).filter(f => /(^|\/)Login Data/.test(f));
  FOUND(`the password store(s): ${logins.join(', ') || 'none made yet (nothing has been saved)'}`);
  ok(!logins.some(f => !/^Default\/Login Data/.test(f)), `no account has a password store of its own (${logins.filter(f => !/^Default\/Login Data/.test(f)).join(', ') || 'none'}), so a saved password is the profile's one store`);
  FOUND(`the folders to mount: ${A} -> ${rootA[0] || 'none'}; ${B} -> ${rootB[0] || 'none'}; a mount would be ${rootA[0] ? path.join(PROF, rootA[0]) : 'nowhere'}`);
  /* kept: the profile opened again, the account's cookie and localStorage still there */
  ctx = await open(); iwa = await iwaIn(ctx);
  ok(!!iwa, 'the profile opens again'); if (iwa) {
    await tab(A, 'http://127.0.0.1:8725/'); await wait(2000);
    const ck = await run('t4', 'document.cookie'), lo = await run('t4', "localStorage.getItem('l63')"), ck2 = await run('t4', 'document.cookie');
    ok(String(ck).includes('RUDOLF63A'), `after the restart the first account is still signed in to its site (cookie ${String(ck).slice(0, 60)})`);
    ok(String(lo) == 'RUDOLF63A', `and its localStorage is still there (${String(lo).slice(0, 40)})`);
    ok(!String(ck2).includes('RUDOLF63B'), 'the first account\'s tab did not get the second one\'s cookie');
  }
  /* (proof 2) sign-out: the account's tabs closed, then rudolfd's sign-out; Chromium still running, as the desktop's does */
  let held = null, wiped = null, back = null;
  if (MFIX && iwa) {
    await iwa.evaluate(() => document.querySelectorAll('controlledframe').forEach(f => { if (f.getAttribute('partition') == 'persist:web-a1') f.remove() })); await wait(2000);
    try { fs.rmSync('/run/rudolf/shell-switch', {force: true}) } catch (e) {}
    const o = fix('LOCK 1'); held = fs.existsSync('/run/rudolf/shell-switch');
    const m = mountsAt(mdir);
    ok(m.length == 1 && !/ - ext4 /.test(m[0]) && / ro,/.test(m[0]), `(proof 2) signed out: the mount is gone and a read-only seal is in its place (${m.map(l => l.split(' - ')[1]).join('; ') || 'nothing'})`);
    FOUND(`at sign-out Chromium ${held ? 'still held some of the account\'s files: the desktop\'s browser is asked to start again (shell-switch)' : 'held none of the account\'s files'} (${o.trim()})`);
    ok(!holds(PROF, 'RUDOLF63A').length && !holds(PROF, 'RUDOLF63C').length, '(proof 2) nothing of the account\'s sites is in the profile after sign-out');
    /* the browser started again (here: closed), so it lets go; the key is then wiped by rudolfd's second removal */
    await ctx.close(); await wait(4500);
    wiped = !fs.existsSync(path.join(MORA, '1/inpage')) && !holds(path.dirname(MROOT), 'RUDOLF63A').length;
    ok(wiped, `(proof 2) once Chromium has let go, the account's websites are unreadable on the drive, also to root (names: ${(() => { try { return fs.readdirSync(path.join(MORA, '1')).slice(0, 2).join(', ') } catch (e) { return 'none' } })()})`);
    /* signed in again: the mount replaces the seal, and the site is still signed in */
    ctx = await open(); iwa = await iwaIn(ctx);
    const o2 = fix(`UNLOCK 1 ${MKEY}`, 'POST oracle/inpage?acct=1');
    if (iwa) { await tab(A, 'http://127.0.0.1:8725/'); await wait(2000); back = String(await run('t' + tabN, 'document.cookie')) }
    ok(/ 200 /.test(o2) && String(back).includes('RUDOLF63A'), `(proof 2) signed in again: the site is still signed in, from the encrypted folder (cookie ${String(back).slice(0, 40)})`);
    if (iwa) await iwa.evaluate(() => document.querySelectorAll('controlledframe').forEach(f => f.remove())).catch(() => {});
    await wait(1000); await ctx.close(); fix('LOCK 1'); await wait(4500);
  }
  await ctx.close().catch(() => {}); srv.forEach(s => s.close());
  console.log(JSON.stringify({chromium: ver, mount: MFIX ? {dir: mdir.slice(PROF.length + 1), heldAtSignOut: held, wiped, signedInAgain: String(back || '').includes('RUDOLF63A')} : undefined, folders: {[A]: rootA[0] || null, [B]: rootB[0] || null}, expected: {[A]: bucketOf(A), [B]: bucketOf(B)}, kindsA,
    sharedChanged: changed, loginStores: logins, cookieStores: Object.fromEntries(Object.entries(stores).map(([f, h]) => [f, h.join(',')])), filesA: hitsA.length, filesB: hitsB.length, filesC: hitsC.length}));
  if (!MFIX) fs.rmSync(T, {recursive: true, force: true});   /* (with the mount: the seal is still there; oraencmount63_t.sh removes it all) */
  console.log(fails ? `FAIL ${fails}` : 'PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); try { fs.rmSync(T, {recursive: true, force: true}) } catch (x) {} process.exit(1) });
