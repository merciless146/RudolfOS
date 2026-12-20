// 1.6.3 Part 1 (Files: Word compatibility, item 1): WordPro's own format is .RDOC, and what a file is comes from its
// bytes, never its name. An old .DOC that WordPro saved opens, and is saved as .RDOC from then on (said once); .RDOC
// round trips byte for byte; a Word .DOCX (a zip holding word/document.xml) and an old Word .DOC (an OLE compound file)
// are recognised under misleading names and answered with a clear "not readable yet", the window left as it was;
// the Save dialog's four types in order, WordLite's three unchanged; .RDOC, .DOC and .DOCX open with WordPro.
//   node rdoc163_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8')) }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8631, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
// an OLE compound file's first sector: the signature, then the header's fixed fields (nothing binary is committed)
const ole = (() => { const b = Buffer.alloc(512); Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]).copy(b); b.writeUInt16LE(0x3E, 24); b.writeUInt16LE(3, 26); b.writeUInt16LE(0xFFFE, 28); b.writeUInt16LE(9, 30); return b })();
const OLD = '<!--wp:' + encodeURIComponent(JSON.stringify({size: 'A4', land: false, m: {t: 1, r: 1, b: 1, l: 1}, hdr: 'Head', ftr: '', pn: true})) + '--><style data-wp></style><h1>Minutes</h1><p>We met on <b>Tuesday</b>.</p>';
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const p = await b.newPage({viewport: {width: 1280, height: 900}}); const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.goto('http://127.0.0.1:8631/'); await p.waitForFunction(() => typeof wordpro == 'function' && typeof wpKind == 'function' && typeof fileDlg == 'function' && typeof JSZip != 'undefined', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  const docx = await q("(async()=>{const z=new JSZip();z.file('[Content_Types].xml','<Types/>');z.file('word/document.xml','<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body></w:document>');return z.generateAsync({type:'base64'})})()");
  const zip = await q("(async()=>{const z=new JSZip();z.file('notes.txt','hello');return z.generateAsync({type:'base64'})})()");
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{w.__force=1;w.close()});
    node(['C:']).DOCS={'OLD.DOC':${JSON.stringify(OLD)},'WORDFILE.TXT':'data:text/plain;base64,${docx}','REPORT.RDOC':'data:application/octet-stream;base64,${ole.toString('base64')}',
      'PACK.DOCX':'data:application/zip;base64,${zip}','REAL.DOCX':'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${docx}','PLAIN.TXT':'line one\\nline two'};save();return 1})()`);
  const W = "wins.filter(w=>w.X&&w.X.doSave).at(-1)", dlgText = "[...document.querySelectorAll('.wp-dlg')].map(d=>d.textContent).join(' | ')", closeDlgs = "document.querySelectorAll('.wp-dlg').forEach(d=>d.remove())";
  // 1. the Save dialog's types: exactly the four, in order; WordLite keeps its own three
  ok('1. FD_DOC: WordPro document (.RDOC), Word document (.DOCX), Web page (.HTM), Text (.TXT), in that order',
    JSON.stringify(await q("FD_DOC.map(t=>[t[0],t[1][0]])")) == JSON.stringify([['WordPro document', 'RDOC'], ['Word document', 'DOCX'], ['Web page', 'HTM'], ['Text', 'TXT']]), await q("JSON.stringify(FD_DOC)"));
  await q(`(()=>{const X=${W};return 1})()`);
  await q("wordpro()"); await wait(500);
  await q(`${W}.X.ed.innerHTML=ttUi\`<p>New</p>\`;${W}.X.doSave()`); await wait(200);
  /* 1.6.3 Part 22, items 1-2: the Save and Open dialogs are File Explorer's own chooser (desktop/xpick63.js: the types in its
     `.xpk-ty` list, the name in `.xpk-nm`, Save/Open `.xpk-ok`, Cancel `.xpk-c`, a folder reached through the address bar `.ad`
     and its rows chosen by their `data-k`), so this reads and drives those. What it asks of WordPro is what it always asked. */
  const st = await q("[...document.querySelectorAll('.xpk .xpk-ty option')].map(o=>o.textContent)");
  const nm = await q("(document.querySelector('.xpk .xpk-nm')||{}).value");
  ok('...and the Save dialog shows them (with All files last), a new document named LETTER.RDOC', st.length == 5 && st[0] == 'WordPro document' && st[1] == 'Word document' && /^Web page/.test(st[2]) && st[3] == 'Text' && st[4] == 'All files' && nm == 'LETTER.RDOC', [st, nm]);
  // 1.6.4 Part 24: .DOCX is now written: a .DOCX chosen in this step saves LETTER.DOCX as a real Word document
  await q("(()=>{const b=document.querySelector('.xpk'),s=b.querySelector('.xpk-ty');s.value=1;s.dispatchEvent(new Event('change',{bubbles:true}));b.querySelector('.xpk-ok').click();return 1})()"); await wait(700);
  const saved2 = await q("node(['C:','DOCS','LETTER.DOCX'])||node([...homePath('DOCUMENTS'),'LETTER.DOCX'])||node(['C:','USERS','LETTER.DOCX'])");
  ok('2. saving as .DOCX writes LETTER.DOCX (a real Word document), no refusal, the window holds it', typeof saved2 == 'string' && /^data:application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document;base64,/.test(saved2) && (await q(`${W}.X.path`)) && (await q(`${W}.X.path`)).at(-1) == 'LETTER.DOCX' && !(await q(dlgText)), [String(saved2).slice(0, 80), await q(`${W}.X.path`), await q(dlgText)]);
  await q(closeDlgs); await q(`wins.filter(w=>w.X&&w.X.doSave).forEach(w=>{w.__force=1;w.close()})`); await wait(200);
  ok('...WordLite: its own three types, unchanged', JSON.stringify(await q("FD_LITE.map(t=>t[0])")) == JSON.stringify(['Rich document', 'Web page', 'Text (no formatting)']));
  // 3. an old .DOC (WordPro's own HTML) opens, by its content
  await q("wordpro(['C:','DOCS','OLD.DOC'])"); await wait(600);
  const o3 = await q(`(()=>{const X=${W}.X;return[X.ed.querySelector('h1')&&X.ed.querySelector('h1').textContent,X.ed.querySelector('b')&&X.ed.querySelector('b').textContent,X.meta.size,X.meta.hdr,X.path&&X.path.join('\\\\')]})()`);
  ok('3. an old .DOC opens: its heading, its bold word, its page setup', o3[0] == 'Minutes' && o3[1] == 'Tuesday' && o3[2] == 'A4' && o3[3] == 'Head' && o3[4] == 'C:\\DOCS\\OLD.DOC', o3);
  // 4. saved: as OLD.RDOC, the same bytes the page writes, the .DOC left as it was, said once
  await q(`${W}.X.doSave()`); await wait(300);
  const r4 = await q("node(['C:','DOCS','OLD.RDOC'])"), d4 = await q(dlgText);
  ok('4. its first save writes OLD.RDOC (the page\'s own header and HTML) and says so once', typeof r4 == 'string' && r4.startsWith('<!--wp:') && /<h1>Minutes<\/h1>/.test(r4) && /<b>Tuesday<\/b>/.test(r4) && /Saved as OLD\.RDOC/.test(d4) && /OLD\.DOC is left as it was/.test(d4), [d4, String(r4).slice(0, 200)]);
  ok('...OLD.DOC is untouched, and the window now holds OLD.RDOC', (await q("node(['C:','DOCS','OLD.DOC'])")) == OLD && (await q(`${W}.X.path.at(-1)`)) == 'OLD.RDOC' && /^OLD\.RDOC - WordPro$/.test(await q(`${W}.title||${W}.el.querySelector('.t').textContent`)), await q(`${W}.el.querySelector('.t').textContent`));
  await q(closeDlgs); await q(`${W}.X.ed.querySelector('p').append(' Again.')`); await q(`${W}.X.doSave()`); await wait(300);
  ok('...a second save says nothing more', !/RDOC now/.test(await q(dlgText)) && /Again\./.test(await q("node(['C:','DOCS','OLD.RDOC'])")));
  await q(`wins.filter(w=>w.X&&w.X.doSave).forEach(w=>{w.__force=1;w.close()})`); await wait(200);
  // 5. .RDOC round trips byte for byte
  const before = await q("node(['C:','DOCS','OLD.RDOC'])");
  await q("wordpro(['C:','DOCS','OLD.RDOC'])"); await wait(500); await q(`${W}.X.doSave()`); await wait(300);
  ok('5. .RDOC opens and saves back byte for byte, with no note', (await q("node(['C:','DOCS','OLD.RDOC'])")) == before && !/RDOC now/.test(await q(dlgText)));
  await q(closeDlgs); await q(`wins.filter(w=>w.X&&w.X.doSave).forEach(w=>{w.__force=1;w.close()})`); await wait(200);
  // 6. a Word .DOCX named .TXT, an OLE file named .RDOC, a plain zip named .DOCX: told apart by their bytes
  const kinds = await q("['WORDFILE.TXT','REPORT.RDOC','PACK.DOCX','REAL.DOCX','OLD.DOC','PLAIN.TXT'].map(n=>wpKind(node(['C:','DOCS',n])).k)");
  ok('6. wpKind reads the bytes: zip, OLE, zip, zip, WordPro\'s own, text', JSON.stringify(kinds) == JSON.stringify(['zip', 'doc97', 'zip', 'zip', 'rdoc', 'text']), kinds);
  ok('...and a zip holding word/document.xml is a Word document, another zip is not', JSON.stringify(await q("Promise.all(['WORDFILE.TXT','PACK.DOCX'].map(n=>wpZipKind(node(['C:','DOCS',n]))))")) == JSON.stringify(['docx', 'zip']));
  const tryOpen = async (n, re, label) => {
    await q(`wordpro(['C:','DOCS','${n}'])`); await wait(600);
    const s = await q(`(()=>{const X=${W}.X;return[X.path,X.ed.textContent,${W}.el.querySelector('.t').textContent]})()`), d = await q(dlgText);
    ok(label, re.test(d) && s[0] === null && !/PK|ÐÏ|word\/document|data:/.test(s[1]) && /^Untitled - WordPro$/.test(s[2]), [d, s]);
    await q(closeDlgs); await q(`wins.filter(w=>w.X&&w.X.doSave).forEach(w=>{w.__force=1;w.close()})`); await wait(200) };
  await q("wordpro(['C:','DOCS','WORDFILE.TXT'])"); await wait(700);
  const s7 = await q(`(()=>{const X=${W}.X;return[X.path&&X.path.slice(),X.ed.textContent,${W}.el.querySelector('.t').textContent,${dlgText}]})()`);
  ok('7. a .DOCX renamed .TXT opens in WordPro by its bytes: its text shown, no message', s7[0] && s7[0].at(-1) == 'WORDFILE.TXT' && s7[1].includes('Hello') && s7[2] == 'WORDFILE.TXT - WordPro' && !s7[3], s7);
  await q(closeDlgs); await q(`wins.filter(w=>w.X&&w.X.doSave).forEach(w=>{w.__force=1;w.close()})`); await wait(200);
  await tryOpen('REPORT.RDOC', /This Word document is damaged\. Nothing was opened\./, '8. an OLE file renamed .RDOC (header only): "This Word document is damaged. Nothing was opened.", nothing opened');
  await tryOpen('PACK.DOCX', /PACK\.DOCX is a ZIP archive, not a document/, '9. a zip that holds no word/document.xml, named .DOCX: "a ZIP archive, not a document"');
  // 10. the Open dialog: every document WordPro reads listed first, the old .DOC among them
  await q("wordpro()"); await wait(400); await q(`${W}.X.openDlg()`); await wait(200);
  await q("(()=>{const w=document.querySelector('.xpk').closest('.win'),ad=w.querySelector('.ad');ad.value='C:\\\\DOCS';ad.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return 1})()"); await wait(400);
  const ol = await q("[document.querySelector('.xpk .xpk-ty').options[0].textContent,[...document.querySelector('.xpk').closest('.win').querySelectorAll('[data-k]')].map(r=>r.getAttribute('data-k').split('/').pop())]");
  ok('10. Open lists Documents first (.rdoc, .doc, .docx, .htm, .html, .txt), the old .DOC among them', ol[0] == 'Documents' && ol[1].includes('OLD.DOC') && ol[1].includes('OLD.RDOC') && ol[1].includes('REAL.DOCX'), ol);
  // opening a Word file through the dialog: it opens and shows its text
  await q("(()=>{const b=document.querySelector('.xpk'),w=b.closest('.win');const r=[...w.querySelectorAll('[data-k]')].find(x=>/REAL\\.DOCX$/.test(x.getAttribute('data-k')));r.click();b.querySelector('.xpk-ok').click();return 1})()"); await wait(700);
  ok('...REAL.DOCX chosen there opens in WordPro with its text, no message', !!(await q(`${W}.X.path`)) && (await q(`${W}.X.path`)).at(-1) == 'REAL.DOCX' && (await q(`${W}.X.ed.textContent`)).includes('Hello') && !(await q(dlgText)), [await q(`${W}.X.path`), await q(`${W}.X.ed.textContent`), await q(dlgText)]);
  await q(closeDlgs); await q(`wins.filter(w=>w.X&&w.X.doSave).forEach(w=>{w.__force=1;w.close()})`); await wait(200);
  // 11. Import… reads a file's bytes too (an OLE file brought in as .txt), and a WordPro document still imports
  await q("wordpro()"); await wait(400);
  /* (1.6.3 Part 22: Import… asks File Explorer's own chooser now (importFile calls explorerPick), not a browser file input, so
     the file is put on C: and chosen there -- what the test asks of WordPro, its bytes read and the same messages, is the same.) */
  const imp = async (name, buf) => {
    await q(`(()=>{node(['C:','DOCS'])[${JSON.stringify(name)}]='data:application/octet-stream;base64,${buf.toString('base64')}';save();return 1})()`);
    await q(`(()=>{const X=${W};X.el.querySelectorAll('.wp-mb button').forEach(b=>{if(b.textContent=='File')b.click()});setTimeout(()=>{const it=[...document.querySelectorAll('*')].filter(e=>e.children.length<3&&/^Import text or HTML file/.test(e.textContent)).at(-1);it&&it.click()},100);return 1})()`);
    await wait(700);
    const there = await q("(()=>{const b=document.querySelector('.xpk');if(!b)return 'no chooser';const w=b.closest('.win'),ad=w.querySelector('.ad');ad.value='C:\\\\DOCS';ad.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return 1})()");
    await wait(500);
    const picked = await q(`(()=>{const b=document.querySelector('.xpk');if(!b)return 'gone';const w=b.closest('.win');const r=[...w.querySelectorAll('[data-k]')].find(x=>(x.getAttribute('data-k')||'').split('/').pop()==${JSON.stringify(name)});if(!r)return 'no row';r.click();b.querySelector('.xpk-ok').click();return 1})()`);
    await wait(700); if (there !== 1 || picked !== 1) console.log('import:', name, JSON.stringify({there, picked}));
    return there === 1 && picked === 1 };
  let impOk = await imp('notes.txt', ole);
  ok('11. Import…: an OLE file named notes.txt (header only) is refused as a damaged Word file, never imported as text', impOk && /This Word document is damaged\. Nothing was opened\./.test(await q(dlgText)) && !/ÐÏ/.test(await q(`${W}.X.ed.textContent`)), [await q(dlgText), await q(`${W}.X.ed.textContent`)]);
  await q(closeDlgs);
  impOk = impOk && await imp('min.doc', Buffer.from(OLD));
  ok('...an old WordPro .DOC imports as before (its heading and bold)', impOk && (await q(`${W}.X.ed.querySelector('h1')&&${W}.X.ed.querySelector('h1').textContent`)) == 'Minutes' && (await q(`!!${W}.X.ed.querySelector('b')`)));
  await q(closeDlgs); await q(`wins.filter(w=>w.X&&w.X.doSave).forEach(w=>{w.__force=1;w.close()})`); await wait(200);
  // 12. .RDOC, .DOC and .DOCX open with WordPro; the names File Explorer shows; Settings' Default apps; the Office line
  const op = await q("['OLD.RDOC','OLD.DOC','REAL.DOCX'].map(n=>openersFor(['C:','DOCS',n]).map(o=>o[0]).includes('wordpro'))");
  ok('12. File Explorer offers WordPro for .RDOC, .DOC and .DOCX', op.every(Boolean), op);
  await q("openPath(['C:','DOCS','OLD.RDOC'])"); await wait(600);
  ok('...and opens .RDOC in WordPro by default', (await q(`(${W}||{X:{}}).X.path&&${W}.X.path.at(-1)`)) == 'OLD.RDOC');
  await q(`wins.filter(w=>w.X&&w.X.doSave).forEach(w=>{w.__force=1;w.close()})`); await wait(200);
  await q(closeDlgs); await q("openPath(['C:','DOCS','REAL.DOCX'])"); await wait(1600);
  const r12 = await q(`(()=>{const w=${W};return{path:w&&w.X.path&&w.X.path.slice(),text:w&&w.X.ed.textContent,dlg:${dlgText}}})()`);
  ok('...a .DOCX opens WordPro by default with its text', r12.path && r12.path.at(-1) == 'REAL.DOCX' && r12.text.includes('Hello') && !r12.dlg, r12);
  await q(closeDlgs); await q(`wins.filter(w=>w.X&&w.X.doSave).forEach(w=>{w.__force=1;w.close()})`); await wait(200);
  ok('...File Explorer\'s type names', JSON.stringify(await q("['A.RDOC','A.DOCX','A.DOC'].map(n=>fType(n,''))")) == JSON.stringify(['WordPro document', 'Word document', 'Document']));
  ok('...the Office group\'s line names .RDOC and .DOCX', /\.RDOC, \.DOCX/.test(await q("OFFICE_APPS[0][3]")));
  await q("settings&&settings('apps')"); await wait(600);
  const da = await q("[...document.querySelectorAll('.da tbody tr')].map(r=>r.textContent)");
  ok('...Settings › Apps › Default apps lists .RDOC and .DOCX', da.some(t => /^\.rdoc.*WordPro/.test(t)) && da.some(t => /^\.docx.*WordPro/.test(t)), da.slice(0, 20));
  ok('13. no page errors', errs.length == 0, errs);
  console.log(`\n${R.filter(Boolean).length} passed, ${R.filter(x => !x).length} failed`);
  await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1)
})().catch(e => { console.log('FAIL (exception)', e.stack); process.exit(1) });
