// 1.6.4 (docs/plan-1.6.4.md Part 18, item 2): the DVD or CD drive in File Explorer (desktop/files25.js) in Chromium, with a
// stand-in rudolfd answering GET discs as rudolfd-discs.inc does (the drives and what is in each, set per case). Checks: the
// drive and the disc's name and kind for every kind (DVD-Video, an audio CD, a data disc, a blank disc, a disc neither way, no
// disc), a data disc opened read-only as a USB stick's pane (its files, and nothing that would write to it), ⏏ Eject as a button
// and in the menu (POST eject?dev=srN), the disc Rudolf OS started from (never ejected), no drive at all with rudolfd's why line,
// the places redrawn when a disc goes in, and no page errors.
//   node disc164fe_t.js [CHROME]        (port 8781; build the page first: python3 desktop/build19.py iso/www/index.html)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), PORT = 8781;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
// what is in the drive, as devplug tells rudolfd (GET discs); the stand-in answers with this, and the disc's files are in FILES
let DRIVES = [], WHY = '';
const drive = (kind, label, extra) => Object.assign({dev: 'sr0', model: 'hp DVD-RAM GH60L', usb: false, media: kind == 'none' ? '' : 'disc', kind, label: label || '',
  fs: kind == 'data' || kind == 'dvd-video' ? 'iso9660' : '', path: kind == 'data' || kind == 'dvd-video' ? '/media/sr0' : '', bytes: 4400000, audio: 0, datatracks: 0, boot: false}, extra || {});
const MP = '/media/sr0';
const FILES = {'/media/sr0/hello.txt': 'a disc made in CI from nothing\n', '/media/sr0/TRIP/note-1.txt': 'note 1\n'};
const DIRS = new Set([MP, MP + '/TRIP']);
const items = d => [...new Set([...Object.keys(FILES), ...DIRS])].filter(k => path.posix.dirname(k) == d && k != d).map(k => ({name: path.posix.basename(k), dir: DIRS.has(k), size: DIRS.has(k) ? 0 : FILES[k].length, mtime: 1}));
const POSTS = [];
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'), u = decodeURIComponent(u0), Q = new URLSearchParams(qs || '');
  q.on('data', () => 0); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    const J = (st, j) => { s.writeHead(st, {'content-type': 'application/json'}); s.end(JSON.stringify(j)) };
    const a = u.replace(/^\/api\//, '');
    if (a == 'events/wait') return setTimeout(() => J(200, {ok: true, events: ''}), 20000);
    if (a == 'info') return J(200, {ok: true, live: false, media: 'disk', boot: 'uefi'});
    if (a == 'discs') return J(200, {ok: true, drives: DRIVES, ports: [], controllers: [], why: DRIVES.length ? '' : WHY});
    if (a == 'disks') return J(200, {ok: true, disks: [{name: 'sdb', bytes: 32e9, removable: true, model: 'SanDisk Ultra', partitions: [{name: 'sdb1', bytes: 32e9, fs: 'vfat', label: 'PHOTOS', mount: '/media/sdb1'}]}]});
    if (a == 'fs/list') { const d = Q.get('path'); if (!DIRS.has(d)) return J(404, {ok: false, error: 'no such folder'}); return J(200, {ok: true, items: items(d)}) }
    if (a == 'discs/info') return J(409, {ok: false, error: 'no disc'});
    if (a == 'eject') { POSTS.push('eject ' + Q.get('dev')); return J(200, {ok: true, msg: 'safe to remove'}) }
    return J(200, {ok: true});
  }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); const errs = [], tt = [];
  p.on('pageerror', e => errs.push(String(e.stack || e.message).slice(0, 300))); p.on('console', m => { if (/TrustedHTML|Trusted Type/i.test(m.text())) tt.push(m.text()) });
  await p.goto(`http://127.0.0.1:${PORT}/`);
  await p.waitForFunction(() => typeof explorer == 'function' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{try{w.close()}catch(e){}});USER=USER||ACCTS[0];USER.r='admin';if(!HOME){HOME={DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}return 1})()");
  const until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await wait(100) } return false };
  const openX = async () => { await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});explorer();return 1})()"); await wait(400) };
  const side = () => q("(()=>{const W=wins.find(w=>w.app=='explorer');if(!W)return 'no window';return [...W.body.querySelectorAll('.xside .xsi')].map(d=>({t:d.querySelector('span').textContent,title:d.title,ej:!!d.querySelector('.xej'),boot:!!d.dataset.boot}))})()");
  const row = async lab => (await side()).find(r => r.t == lab);
  const why = () => q("(()=>{const W=wins.find(w=>w.app=='explorer');if(!W)return '';const w=W.body.querySelector('.xside .xwhy');return w?w.textContent:''})()");
  const click = async lab => q(`(()=>{const W=wins.find(w=>w.app=='explorer');const d=[...W.body.querySelectorAll('.xside .xsi')].find(x=>x.querySelector('span').textContent==${JSON.stringify(lab)});if(!d)return 0;d.click();return 1})()`);
  const stat = () => q("(()=>{const W=wins.find(w=>w.app=='explorer');return W?W.body.querySelector('.stat').textContent:''})()");

  // ---- a DVD-Video
  DRIVES = [drive('dvd-video', 'HOMEMOVIE')]; await openX();
  ok('1. the drive is in the places with the disc\'s name and kind: "HOMEMOVIE — DVD-Video (sr0)"', !!(await row('HOMEMOVIE — DVD-Video (sr0)')), await side());
  ok('2. ...with ⏏ Eject beside it, and the drive\'s model in its tooltip', (await row('HOMEMOVIE — DVD-Video (sr0)')).ej && (await row('HOMEMOVIE — DVD-Video (sr0)')).title == 'hp DVD-RAM GH60L', await side());
  ok('3. ...and the USB stick of the same computer is still listed (both lists)', (await side()).some(r => /^PHOTOS \(/.test(r.t)), await side());
  // ---- the kinds
  DRIVES = [drive('audio', '', {audio: 2})]; await openX();
  ok('4. an audio CD: "audio CD (sr0)"', !!(await row('audio CD (sr0)')), await side());
  DRIVES = [drive('blank')]; await openX();
  ok('5. a blank disc: "blank disc (sr0)"', !!(await row('blank disc (sr0)')), await side());
  DRIVES = [drive('unknown')]; await openX();
  ok('6. a disc Rudolf OS can read neither way: said so', !!(await row('a disc Rudolf OS cannot read (sr0)')), await side());
  DRIVES = [drive('none')]; await openX();
  ok('7. no disc in it: "Disc drive (sr0)", and its tooltip says so', (await row('Disc drive (sr0)')).title.includes('no disc in it'), await side());
  await click('Disc drive (sr0)');
  ok('8. ...a click opens the Media Player\'s Disc view, which says there is no disc', await until(async () => (await q("(()=>{const W=wins.find(w=>w.body&&w.body.querySelector('.mp-dlist'));return W?W.body.querySelector('.mp-dlist').innerText:''})()")).includes('No disc in the drive.'), 8000), await q("(()=>{const W=wins.find(w=>w.body&&w.body.querySelector('.mp-dlist'));return W?W.body.querySelector('.mp-dlist').innerText:''})()"));
  // ---- a data disc: opened read-only, like a stick
  DRIVES = [drive('data', 'DATADISC')]; POSTS.length = 0; await openX();
  ok('9. a data disc: "DATADISC — data disc (sr0)"', !!(await row('DATADISC — data disc (sr0)')), await side());
  await click('DATADISC — data disc (sr0)'); await wait(600);
  const pane = () => q(`(()=>{const W=wins.find(w=>w.app=='explorer');if(!W)return null;const rows=[...W.body.querySelectorAll('tr[data-k]')].map(t=>t.textContent.trim());
    const b=W.body.querySelector('.xrb');return {rows,tab:[...W.body.querySelectorAll('.xtab span')].map(s=>s.textContent),bar:b?[...b.querySelectorAll('button')].filter(x=>x.style.display!='none').map(x=>x.textContent):[],
    stat:W.body.querySelector('.stat').textContent}})()`);
  let P = await pane();
  ok('10. ...it opens on the disc: its files listed, its name in the tab', P && P.rows.length == 2 && P.rows.some(t => /hello\.txt/.test(t)) && P.rows.some(t => /TRIP/.test(t)) && P.tab[0] == 'DATADISC — data disc (sr0)', P);
  ok('11. ...read-only, as a stick\'s pane is: Copy into Rudolf OS there, and no Upload, New folder, Delete, Copy to another drive or Safely remove', P && P.bar.some(b => b.includes('Copy selected into Rudolf OS'))
    && !P.bar.some(b => /Upload|New folder|Delete|another drive|Safely remove/.test(b)), P && P.bar);
  ok('12. ...and files can be opened from it (the pane says it is on the disc)', /item\(s\) on DATADISC — data disc \(sr0\)/.test(P.stat), P.stat);
  ok('13. ...the disc is asked for by its mount point, never mounted again', await q("!!1") && !POSTS.length, POSTS);
  // ---- ⏏ Eject: the button
  DRIVES = [drive('dvd-video', 'HOMEMOVIE')]; POSTS.length = 0; await openX();
  await q("(()=>{const W=wins.find(w=>w.app=='explorer');const d=[...W.body.querySelectorAll('.xside .xsi')].find(x=>x.querySelector('span').textContent=='HOMEMOVIE — DVD-Video (sr0)');d.querySelector('.xej').click();return 1})()"); await wait(400);
  ok('14. ⏏ Eject: POST eject?dev=sr0, and the status line says the disc is coming out', POSTS.join() == 'eject sr0' && /The disc is coming out of hp DVD-RAM GH60L\./.test(await stat()), [POSTS, await stat()]);
  // ---- ⏏ Eject: the menu
  POSTS.length = 0; await openX();
  const menu = async lab => { await q(`(()=>{const W=wins.find(w=>w.app=='explorer');const d=[...W.body.querySelectorAll('.xside .xsi')].find(x=>x.querySelector('span').textContent==${JSON.stringify(lab)});
    d.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:60,clientY:200}));return 1})()`); await wait(200);
    return q("(()=>{const m=[...document.querySelectorAll('.ctx,.cmenu')].pop();if(!m)return null;return{title:(m.querySelector('.cmh')||{}).textContent||'',items:[...m.querySelectorAll('.cmi span')].map(x=>x.textContent)}})()") };
  let items2 = await menu('HOMEMOVIE — DVD-Video (sr0)');
  ok('15. the drive\'s menu: its name, Open and Eject', items2 && items2.title == 'HOMEMOVIE — DVD-Video (sr0)' && items2.items.includes('Open') && items2.items.includes('Eject'), items2);
  await q("(()=>{const m=[...document.querySelectorAll('.ctx,.cmenu')].pop();const e=[...m.querySelectorAll('.cmi')].find(x=>x.querySelector('span').textContent=='Eject');e&&e.click();return 1})()"); await wait(400);
  ok('16. ...Eject in the menu does the same: POST eject?dev=sr0', POSTS.join() == 'eject sr0', POSTS);
  // ---- the disc Rudolf OS started from: never ejected
  DRIVES = [drive('data', 'RUDOLFOS', {boot: true})]; await openX();
  ok('17. the disc Rudolf OS started from is listed, and offered no Eject; its tooltip says why', !!(await row('RUDOLFOS — data disc (sr0)')) && !(await row('RUDOLFOS — data disc (sr0)')).ej && (await row('RUDOLFOS — data disc (sr0)')).title.includes('started from'), await side());
  // ---- no drive at all: rudolfd's reason
  DRIVES = []; WHY = "No DVD or CD drive is connected: check the drive's cable and the firmware setup (Storage › Device Configuration)."; await openX();
  ok('18. no drive: rudolfd\'s why line is shown, in his words', await until(async () => (await why()).includes('Device Configuration'), 5000), await why());
  ok('19. ...and no disc drive row is made up', !(await side()).some(r => /sr0/.test(r.t)), await side());
  // ---- a disc going in: the places are redrawn
  DRIVES = [drive('none')]; await openX(); await wait(200);
  DRIVES = [drive('dvd-video', 'HOMEMOVIE2')];
  await q("dispatchEvent(new CustomEvent('rudolf-drive',{detail:{a:'disc',t:'disc',dev:'sr0',kind:'dvd-video',label:'HOMEMOVIE2'}}));1");
  ok('20. a disc going in redraws the places: the new disc shows without reopening the window', await until(async () => !!(await row('HOMEMOVIE2 — DVD-Video (sr0)')), 5000), await side());
  // ---- a disc taken out
  DRIVES = [drive('none')]; await q("dispatchEvent(new CustomEvent('rudolf-drive',{detail:{a:'disc',t:'disc',dev:'sr0',kind:'none'}}));1");
  ok('21. a disc taken out: the drive stays, with no disc', await until(async () => !!(await row('Disc drive (sr0)')), 5000), await side());
  ok('22. no page errors, no Trusted Types refusals', !errs.length && !tt.length, errs.concat(tt));
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
