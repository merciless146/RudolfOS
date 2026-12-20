// 1.6.4 (docs/plan-1.6.4.md Part 20, item 12): the HP desktop's second report of 2026-12-19 (Rudolf OS 1.6.3): "Share…" in File Explorer's menu
// read as sharing on the network ("it's not enabled or can't in an obvious way be enabled"); "There is no PDF reader installed"; "No odt or
// doc/docx reader either". In Chromium, Standard's page (the baseline; Native's own run: iso/qt/native/hpcopy164_t.js). The same stand-in
// share as hpcopy164_t.js, read at full speed, with a PDF, a Word .DOCX, an old Word .DOC, an OpenDocument .ODT, an .XLSX and an .EXE.
//   1. the item is "Send a copy to…" for a file; for a folder it is greyed and says why ("files only, not folders");
//   2. the PDF from the share opens in the PDF Viewer, its page drawn;
//   3. the .DOCX, .ODT and .XLSX come in from the share (they were "not recognized" and blocked, so nothing could open them); the .EXE is
//      still blocked;
//   4. the .DOCX opens WordPro, which says it cannot read Word documents yet and that LibreOffice does;
//   5. the .ODT: no app of Rudolf OS's own reads it: said by name (not Notepad showing its bytes), with "Get LibreOffice…" opening the App
//      Store's Linux apps;
//   6. with a Linux app whose launcher takes these types (LibreOffice), the .ODT, the .DOCX and the old .DOC open in it; WordPro's own .DOC
//      still opens in WordPro.
//   node hpdocs164_t.js      (build iso/www first; port 8666, or HPDOCS_PORT)
const pw = require('playwright'); const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = +process.env.HPDOCS_PORT || 8666;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const SP = '/run/rudolf/shares/1001/0123456789abcdef', REAL = fs.mkdtempSync(path.join(os.tmpdir(), 'hpdocs164-'));
const DOC = path.join(REAL, 'Documents'); fs.mkdirSync(path.join(DOC, 'Letters'), {recursive: true});
const zip = (files) => { /* a stored (uncompressed) zip, made here: nothing binary is committed */
  const loc = [], cen = []; let off = 0; const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c });
  const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0 };
  for (const [n, t] of files) { const nb = Buffer.from(n), d = Buffer.from(t), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc(d), 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(nb.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc(d), 16); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
    loc.push(h, nb, d); cen.push(c, nb); off += 30 + nb.length + d.length }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16); return Buffer.concat([...loc, cd, e]) };
/* a one-page PDF that says "Hello PDF" */
const pdf = (() => { const st = 'BT /F1 24 Tf 20 100 Td (Hello PDF) Tj ET', o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', '<< /Length ' + st.length + ' >>\nstream\n' + st + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs = []; o.forEach((x, i) => { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + x + '\nendobj\n' }); const x = out.length;
  out += 'xref\n0 6\n0000000000 65535 f \n' + offs.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF\n'; return Buffer.from(out, 'latin1') })();
fs.writeFileSync(path.join(DOC, 'Report.pdf'), pdf);
fs.writeFileSync(path.join(DOC, 'Letter.docx'), zip([['[Content_Types].xml', '<Types/>'], ['word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello DOCX</w:t></w:r></w:p></w:body></w:document>']]));
fs.writeFileSync(path.join(DOC, 'Minutes.odt'), zip([['mimetype', 'application/vnd.oasis.opendocument.text'], ['content.xml', '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"><office:body><office:text/></office:body></office:document-content>']]));
fs.writeFileSync(path.join(DOC, 'Budget.xlsx'), zip([['[Content_Types].xml', '<Types/>'], ['xl/workbook.xml', '<workbook/>']]));
fs.writeFileSync(path.join(DOC, 'Old.doc'), Buffer.concat([Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), Buffer.alloc(504)]));
fs.writeFileSync(path.join(DOC, 'setup.exe'), Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100)]));
const real = p => p && (p == SP || p.startsWith(SP + '/')) && !p.includes('/..') ? REAL + p.slice(SP.length) : null; const calls = [];
let RATE = 64 * 1048576, TREE_MS = 0, OPEN = false;   /* bytes per 100 ms; how long fs/tree takes */
const MIME = f => /\.m?js$/.test(f) ? 'text/javascript' : /\.css$/.test(f) ? 'text/css' : /\.html$/.test(f) ? 'text/html' : 'application/octet-stream';
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const sp = new URLSearchParams(qs || ''); const bs = [];
  q.on('data', d => bs.push(d)); q.on('end', () => { const body = Buffer.concat(bs); const J = (x, st) => { s.writeHead(st || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(x)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (!u.startsWith('/api/')) { const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() } s.writeHead(200, {'content-type': MIME(f)}); return fs.createReadStream(f).pipe(s) }
    const a = u.slice(5); calls.push(q.method + ' ' + a + (qs ? '?' + qs : ''));
    if (q.headers['x-rudolf-token'] != 't' && a != 'events/wait') return J({ok: false, error: 'token'}, 401);
    if (a == 'events/wait') return setTimeout(() => J({ok: true, events: []}), 20000);
    if (a == 'disks') return J({ok: true, disks: []});
    if (a == 'shares/found') return J({ok: true, servers: []});
    if (a == 'shares/open' && q.method == 'GET') return J({ok: true, uid: 1001, shares: OPEN ? [{id: '0123456789abcdef', server: 'DADDIO-MINT.local', share: "John's Stuff", user: 'john', ver: '3', encrypted: true, guest: false, ip: '', path: SP}] : []});
    if (a == 'shares/open') { OPEN = true; return J({ok: true, id: '0123456789abcdef', path: SP, server: sp.get('server'), share: sp.get('share'), ip: '', ver: '3', encrypted: true, kept: false, already: false}) }
    if (a == 'fs/copy' || a == 'fs/move') { const A = real(sp.get('from')), T = real(sp.get('to')); if (!A || !T) return J({ok: false, error: 'not a place this account can reach'}, 403);
      if (fs.existsSync(T)) return J({ok: false, error: 'something with that name is already there'}, 409);
      if (a == 'fs/move') { fs.renameSync(A, T); return J({ok: true, message: 'moved'}) }
      /* (rudolfd's fs/copy: one answer once the whole file is there, as slow as the share) */
      const n = fs.statSync(A).size; return setTimeout(() => { fs.copyFileSync(A, T); J({ok: true, message: 'copied', size: n}) }, Math.round(n / RATE * 100)) }
    const P = sp.get('path'), F = real(P);
    if (/^fs\//.test(a) && !F) return J({ok: false, error: 'not a place this account can reach'}, 403);
    try {
      if ((a == 'fs/list' || a == 'fs/tree') && /Locked one/.test(F)) return J({ok: false, error: 'this account may not open that folder'}, 403);
      if (a == 'fs/list') return fs.statSync(F).isDirectory() ? J({ok: true, items: fs.readdirSync(F).filter(n => !n.startsWith('.')).map(n => { const st = fs.statSync(path.join(F, n)); return {name: n, dir: st.isDirectory(), size: st.isDirectory() ? 0 : st.size, mtime: Math.round(st.mtimeMs)} })}) : J({ok: false, error: 'no such folder'}, 404);
      if (a == 'fs/tree') { const out = []; const walk = (d, rel) => fs.readdirSync(d).forEach(n => { const f = path.join(d, n), st = fs.statSync(f), p = rel ? rel + '/' + n : n; out.push({p, dir: st.isDirectory(), size: st.isDirectory() ? 0 : st.size, mtime: Math.round(st.mtimeMs)}); if (st.isDirectory()) walk(f, p) }); walk(F, ''); return setTimeout(() => J({ok: true, items: out}), TREE_MS) }
      if (a == 'fs/read') { const b = fs.readFileSync(F); s.writeHead(200, {'content-type': 'application/octet-stream', 'content-length': b.length}); let o = 0;
        const go = () => { if (s.destroyed) return; if (o >= b.length) return s.end(); s.write(b.subarray(o, o + RATE)); o += RATE; setTimeout(go, 100) }; s.on('close', () => { o = b.length + 1 }); return go() }
      if (a == 'fs/hash') return J({ok: true, sha256: crypto.createHash('sha256').update(fs.readFileSync(F)).digest('hex')});
      if (a == 'fs/mkdir') { fs.mkdirSync(F, {recursive: true}); return J({ok: true, message: 'created'}) }
      if (a == 'fs/write') { /* (rudolfd's: NAME.rudolf-tmp, pieces at part=OFFSET, put in place with final=1 or a whole write) */
        const T = F + '.rudolf-tmp', pt = sp.get('part'), fin = sp.get('final') == '1', off = pt ? +pt : 0;
        if (pt && off && (!fs.existsSync(T) || fs.statSync(T).size != off)) return J({ok: false, error: 'a piece is missing: start again'}, 409);
        if (pt && off) fs.appendFileSync(T, body); else fs.writeFileSync(T, body);
        if (pt && !fin) return J({ok: true, message: 'piece', size: off + body.length});
        fs.renameSync(T, F); const mt = +sp.get('mtime'); if (mt > 0) fs.utimesSync(F, new Date(mt), new Date(mt)); return J({ok: true, message: 'saved', size: fs.statSync(F).size, mtime: Math.round(fs.statSync(F).mtimeMs)}) }
      if (a == 'fs/delete') { fs.statSync(F).isDirectory() ? fs.rmdirSync(F) : fs.unlinkSync(F); return J({ok: true, message: 'deleted'}) }
    } catch (e) { return J({ok: false, error: 'not found'}, 404) }
    if (/^fs\//.test(a)) return J({ok: false, error: 'not in this test'}, 404);
    if (a == 'home') return J({ok: true, supported: false, accounts: []});
    if (/^sys\//.test(a)) return J({ok: false, error: 'not in this test'}, 404);
    return J({ok: true, message: 'done'}) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(pg, js, ms) { const t = Date.now() + (ms || 8000); for (;;) { let v; try { v = await pg.evaluate(js) } catch (e) { v = null } if (v || Date.now() > t) return v; await wait(100) } }
const ADDR = v => `(()=>{const a=[...document.querySelectorAll('.xp25 .ad')].pop();a.value=${JSON.stringify(v)};a.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));return 1})()`;
/* the transfer window: its texts, its bar, where it is */
const XW = `(()=>{const w=wins.filter(x=>x.xfer&&x.el.isConnected).pop();if(!w)return null;const q=s=>(w.body.querySelector(s)||{}),r=w.el.getBoundingClientRect();
  return {title:w.el.querySelector('.t')?w.el.querySelector('.t').textContent:'',t:q('.xft').textContent,n:q('.xfn').textContent,c:q('.xfc').textContent,b:q('.xfb').textContent,e:q('.xfe').textContent,bar:q('.xfbar').value,x:q('.xfx').textContent,xd:!!q('.xfx').disabled,d:q('.xfd').hidden===false?q('.xfd').textContent:'',bytes:w.xfer.bytes,total:w.xfer.total,
   r:[r.left,r.top,r.right,r.bottom].map(Math.round),vw:innerWidth,vh:innerHeight}})()`;
const sel = (p, name) => p.evaluate(`(()=>{const t=[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>t.offsetParent&&t.textContent.includes(${JSON.stringify(name)}));if(!t)return 0;t.scrollIntoView({block:'center'});const r=t.getBoundingClientRect();return [r.x+40,r.y+r.height/2]})()`);
async function pick(p, name) { let at = 0; for (let i = 0; i < 50 && !(at = await sel(p, name)); i++) await wait(100); if (!at) return false; await wait(600);
  return p.evaluate(`(()=>{const t=[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>t.offsetParent&&t.textContent.includes(${JSON.stringify(name)}));if(!t)return false;t.click();return true})()`) }
/* the toolbar's Copy and Paste, clicked with the mouse */
const tb = async (p, c) => { await wait(300); const at = await p.evaluate(`(()=>{const b=[...document.querySelectorAll('.xp25 button.${c}')].find(b=>b.offsetParent);if(!b)return 0;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (at) await p.mouse.click(at[0], at[1]); return !!at };
/* (the address typed: the share's sign-in box each time, as it asks; signed in again) */
const goShare = async (p, sub) => { await p.evaluate(ADDR("\\\\DADDIO-MINT.local\\John's Stuff\\Documents" + (sub ? '\\' + sub : '')));
  if (await until(p, `!!document.querySelector('.rmodal input[type=password]')`, 1500)) { await p.fill('.rmodal input[autocomplete=username]', 'john'); await p.fill('.rmodal input[type=password]', 'share-pw'); await p.evaluate(`[...document.querySelector('.rmodal').querySelectorAll('button')].pop().click()`) }
  return until(p, `(()=>{const v=[...document.querySelectorAll('.xp25 .ad')].pop().value;return /${sub || 'Documents'}$/.test(v)&&document.querySelectorAll('.xp25 tr[data-k]').length>0})()`, 8000) };
const goDocs = async p => { await p.evaluate(`(()=>{const a=[...document.querySelectorAll('.xp25 .ad')].pop();a.value=homePath('DOCUMENTS').join('\\\\');a.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));return 1})()`); await wait(500) };
const inPage = w => w && w.r[0] >= 0 && w.r[1] >= 0 && w.r[2] <= w.vw && w.r[3] <= w.vh;
const clickX = async p => { const at = await p.evaluate(`(()=>{const w=wins.filter(x=>x.xfer&&x.el.isConnected).pop();const b=w&&w.body.querySelector('.xfx');if(!b)return 0;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (at) await p.mouse.click(at[0], at[1]); return !!at };
const MB = s => { const m = /([\d.,]+)\s*(B|KB|MB|GB)/.exec(s || ''); return m ? parseFloat(m[1].replace(',', '')) * {B: 1, KB: 1024, MB: 1048576, GB: 1073741824}[m[2]] : -1 };
(async () => {
  const errs = []; const b = await pw.chromium.launch(); const p = await (await b.newContext({viewport: {width: 1400, height: 900}})).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof acctNew == 'function' && typeof explorer == 'function' && typeof xfRun == 'function', null, {timeout: 30000});
  await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];saveUser();USER=a;await userLogin(a,'pw-one');fsSave();await new Promise(r=>setTimeout(r,800))})()`);
  await p.evaluate(`(()=>{wins.slice().forEach(w=>w.close());const W=explorer();W.el.style.cssText='left:20px;top:20px;width:900px;height:600px';window.WA=W;return 1})()`); await wait(800);
  // 1. the menu's item, for a file and for a folder (right-clicked with the mouse in Documents)
  await p.evaluate(`(()=>{const d=node(homePath('DOCUMENTS'));d['NOTE.TXT']='hello';d['TRIP']={};fsSave();EXPL.forEach(f=>f());return 1})()`); await goDocs(p);
  const menu = async name => { let at = 0; for (let i = 0; i < 40 && !(at = await sel(p, name)); i++) await wait(100); await wait(300); at = await sel(p, name); await p.mouse.click(at[0], at[1]); await p.mouse.click(at[0], at[1], {button: 'right'}); await wait(300);
    const r = await p.evaluate(`JSON.stringify([...document.querySelectorAll('.cmenu .cmi')].filter(d=>/Send a copy|Share/.test(d.textContent)).map(d=>[d.textContent.trim(),d.getAttribute('aria-disabled')=='true']))`); await p.keyboard.press('Escape'); await wait(200); return JSON.parse(r) };
  const mf = await menu('NOTE.TXT'), md = await menu('TRIP');
  ok('1. "Send a copy to…" for a file; for a folder greyed, saying why ("files only, not folders"); no "Share…"', JSON.stringify(mf) == '[["📤Send a copy to…",false]]' && JSON.stringify(md) == '[["📤Send a copy to… (files only, not folders)",true]]', [mf, md]);
  /* (signed in to the share once, as he did) */
  await p.evaluate(ADDR("\\\\DADDIO-MINT.local\\John's Stuff\\Documents")); await until(p, `!!document.querySelector('.rmodal input[type=password]')`, 8000);
  await p.fill('.rmodal input[autocomplete=username]', 'john'); await p.fill('.rmodal input[type=password]', 'share-pw'); await p.evaluate(`[...document.querySelector('.rmodal').querySelectorAll('button')].pop().click()`);
  await until(p, `!document.querySelector('.rmodal')&&document.querySelectorAll('.xp25 tr[data-k]').length>2`, 8000);
  const dbl = async name => { let at = 0; for (let i = 0; i < 40 && !(at = await sel(p, name)); i++) await wait(100); await wait(300); at = await sel(p, name); if (at) await p.mouse.dblclick(at[0], at[1]); return !!at };
  const winsNow = () => p.evaluate(`JSON.stringify(wins.filter(w=>w.el.isConnected&&w!==WA&&!w.xfer).map(w=>w.el.querySelector('.t')?w.el.querySelector('.t').textContent:''))`);
  const closeOthers = () => p.evaluate(`(()=>{document.querySelectorAll('.rmodal').forEach(x=>x.remove());wins.filter(w=>w!==WA&&w.el.isConnected).forEach(w=>w.close());return 1})()`);
  const stat = () => p.evaluate(`(document.querySelector('.xp25 .stat')||{}).textContent`);
  // 2. the PDF
  await dbl('Report.pdf'); const pv = await until(p, `(()=>{const w=wins.find(w=>w.app=='pdf'&&w.el.isConnected);if(!w)return null;const c=w.body.querySelector('canvas');return /PDF Viewer - REPORT\\.PDF/.test(w.el.querySelector('.t').textContent)&&c&&c.width>100&&c.getAttribute('aria-label')?{t:w.el.querySelector('.t').textContent,s:w.body.querySelector('.stat').textContent,txt:c.getAttribute('aria-label')}:null})()`, 10000);
  ok('2. the PDF from the share opens in the PDF Viewer, its page drawn', pv && /Hello PDF/.test(pv.txt), [pv, await winsNow(), await stat()]);
  await closeOthers();
  // 3. in from the share: the .DOCX, the .ODT, the .XLSX; the .EXE still blocked
  const imp = async name => { await p.evaluate(`(()=>{const t=[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>t.textContent.includes(${JSON.stringify(name)}));t.click();return 1})()`); await wait(200);
    await p.evaluate(`(()=>{const b=[...document.querySelectorAll('.xp25 .rim')].find(b=>b.offsetParent);b&&b.click();return 1})()`); await until(p, `(()=>{const w=wins.filter(x=>x.xfer&&x.el.isConnected).pop();return w&&w.xfer.end})()`, 6000); await wait(300);
    const r = [await stat(), await p.evaluate(`Object.keys(node(downloadsPath())||{}).join(',')`)]; await p.evaluate(`(()=>{wins.filter(w=>w.xfer).forEach(w=>w.close());return 1})()`); return r };
  const iD = await imp('Letter.docx'), iO = await imp('Minutes.odt'), iX = await imp('Budget.xlsx'), iE = await imp('setup.exe');
  ok('3. the .DOCX, the .ODT and the .XLSX come in from the share (they were "not recognized" and blocked); the .EXE is still blocked', /LETTER\.DOCX/.test(iD[1]) && /MINUTES\.ODT/.test(iO[1]) && /BUDGET\.XLSX/.test(iX[1]) && !/SETUP\.EXE/.test(iE[1]) && /can run programs/.test(iE[0]), [iD, iO, iX, iE]);
  await p.evaluate(`(()=>{const d=node(downloadsPath());Object.keys(d).forEach(k=>delete d[k]);fsSave();return 1})()`);   /* (each opened afresh below, under its own name) */
  // 4. the .DOCX: WordPro says it cannot read it yet, and that LibreOffice does
  await dbl('Letter.docx'); const wd = await until(p, `(()=>{const t=document.body.innerText;return /LETTER\\.DOCX is a Word document \\(\\.DOCX\\)\\. WordPro cannot read Word documents yet[^]*LibreOffice reads it: App Store › Linux apps\\./.test(t)?wins.filter(w=>w.el.isConnected).map(w=>w.app).join():null})()`, 8000);
  ok('4. the .DOCX opens WordPro, which says it cannot read Word documents yet, and that LibreOffice does', wd && /wordpro/.test(wd), [wd, await winsNow()]);
  await closeOthers();
  // 5. the .ODT, with no app for it
  await dbl('Minutes.odt'); const no = await until(p, `(()=>{const o=document.querySelector('.rmodal [aria-label="No app opens this file"]');return o?{t:o.innerText,ae:document.activeElement.textContent,notepad:wins.some(w=>w.app=='notepad'&&w.el.isConnected)}:null})()`, 8000);
  if (no) await p.click('.rmodal .dng'); const st = await until(p, `(()=>{const w=wins.find(w=>w.app=='store'&&w.el.isConnected);const b=w&&w.body.querySelector(".tmtabs button[data-t='linux']");return b&&b.classList.contains('on')?'linux':null})()`, 6000);
  ok('5. the .ODT: no app of Rudolf OS\'s own reads it: said by name (not Notepad showing its bytes); "Get LibreOffice…" opens the App Store\'s Linux apps', no && /No app on this computer opens “MINUTES\.ODT”/.test(no.t) && /OpenDocument text \(\.ODT\)/.test(no.t) && /LibreOffice reads it/.test(no.t) && !no.notepad && no.ae == 'Close' && st == 'linux', [no, st]);
  await closeOthers();
  // 6. LibreOffice from the App Store (its launcher stands in): it opens them
  await p.evaluate(`(()=>{LX.inst=[{id:'org.libreoffice.LibreOffice',name:'LibreOffice',launchers:[{desktop:'org.libreoffice.LibreOffice.writer',name:'LibreOffice Writer',icon:'',mime:'application/vnd.oasis.opendocument.text;application/msword;application/vnd.openxmlformats-officedocument.wordprocessingml.document;',wmclass:'',cats:''}]}];lxOpeners();window.LXOPENED=[];lxOpenFile=(x,p)=>{LXOPENED.push(x.desktop+' '+p.at(-1))};
    const d=node(downloadsPath());d['MINE.DOC']='<!--wp:{}-->\\n<p>my letter</p>';fsSave();return 1})()`);
  await p.evaluate(`(()=>{const d=node(downloadsPath());Object.keys(d).forEach(k=>delete d[k]);fsSave();return 1})()`);
  await dbl('Minutes.odt'); await wait(1500); await dbl('Letter.docx'); await wait(1500); await dbl('Old.doc'); await wait(1500);
  const lo = await p.evaluate(`JSON.stringify(LXOPENED)`); await closeOthers();
  await p.evaluate(`(()=>{const d=node(downloadsPath());d['MINE.DOC']='<!--wp:{}-->\\n<p>my letter</p>';fsSave();openPath([...downloadsPath(),'MINE.DOC']);return 1})()`); const mine = await until(p, `wins.some(w=>w.app=='wordpro'&&w.el.isConnected&&/MINE\\.DOC/.test(w.el.querySelector('.t').textContent))`, 6000);
  ok('6. with LibreOffice (a Linux app whose launcher takes them), the .ODT, the .DOCX and the old .DOC open in it; WordPro\'s own .DOC still opens in WordPro', lo == JSON.stringify(['org.libreoffice.LibreOffice.writer MINUTES.ODT', 'org.libreoffice.LibreOffice.writer LETTER.DOCX', 'org.libreoffice.LibreOffice.writer OLD.DOC']) && mine, [lo, mine, await winsNow()]);
  ok('no page error', !errs.length, errs);
  await b.close(); srv.close(); fs.rmSync(REAL, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); fs.rmSync(REAL, {recursive: true, force: true}); process.exit(1) });
