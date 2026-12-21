// 1.6.4 Part 24 (docs/plan-1.6.4.md option 1; docs/plan-1.6.3.md Part 1, items 2, 3 and 6): WordPro reads .DOCX and writes it,
// reads the old binary .DOC (read only) and .ODT (read only, saved as .DOCX); SpreadsheetPro reads .ODS; PresentPro reads .ODP.
// No new library: JSZip is already in the page. Every limit, against ZIP bombs, deep XML, too many parts and looping OLE chains;
// nothing external is fetched (linked images, INCLUDEPICTURE); images come only from blob: URLs; no Trusted Types violation.
// Fixtures: in CI (WORDREAD164_FIX=DIR) made by LibreOffice from one plain source (iso/qt/shell2/wordread164_source.js,
// wordread164_fixtures.js); here, if that is not set, matching plain XML ZIPs and a small OLE .DOC are built in memory
// (nothing binary is committed). The LibreOffice round-trip check runs when soffice is on PATH.
//   node wordread164_t.js      (build iso/www first; port 8648)
const pw = require('playwright'); const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const S = require('./wordread164_source.js');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8648;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1000) : '')) };
const css = S.SOURCE_HTML;
const serve = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8')) }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
/* stored ZIP builder: fixtures and limits made here, nothing binary committed */
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c });
const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0 };
function zip(files, opt) {
  const loc = [], cen = []; let off = 0; opt = opt || {};
  for (const [n, t] of files) { const nb = Buffer.from(n), d = Buffer.from(t), h = Buffer.alloc(30), c = Buffer.alloc(46); const claim = opt.claimUsz || d.length;
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc(d), 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(claim, 22); h.writeUInt16LE(nb.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc(d), 16); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(claim, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
    loc.push(h, nb, d); cen.push(c, nb); off += 30 + nb.length + d.length }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16); return Buffer.concat([...loc, cd, e]);
}
function zipBomb() { return zip(Array.from({length: 5}, (_, i) => ['part' + i + '.txt', 'x']), {claimUsz: 45 * 1024 * 1024}) }
function tooDeep() { const x = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + '<w:p>'.repeat(120) + 'deep' + '</w:p>'.repeat(120) + '</w:body></w:document>'; return zip([['[Content_Types].xml', '<Types/>'], ['word/document.xml', x]]) }
function tooManyParts() { return zip(Array.from({length: 2001}, (_, i) => ['p' + i + '.txt', ''])) }
function badStoredSize() { return zip([['[Content_Types].xml', '<Types/>'], ['word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>x</w:t></w:r></w:p></w:body></w:document>']], {claimUsz: 12345}) }
function loopOle() { const b = Buffer.alloc(1536), h = b.subarray(0, 512); Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]).copy(h); h.writeUInt16LE(0x3E, 24); h.writeUInt16LE(3, 26); h.writeUInt16LE(0xFFFE, 28); h.writeUInt16LE(9, 30); h.writeUInt16LE(6, 32); h.writeUInt32LE(1, 44); h.writeUInt32LE(1, 48); h.writeUInt32LE(4096, 56); h.writeUInt32LE(0xFFFFFFFE, 60); h.writeUInt32LE(0, 64); h.writeUInt32LE(0xFFFFFFFE, 68); h.writeUInt32LE(0, 72);
  for (let i = 1; i < 109; i++) h.writeUInt32LE(0xFFFFFFFF, 76 + i * 4); h.writeUInt32LE(0, 76); b.writeUInt32LE(0xFFFFFFFD, 512); b.writeUInt32LE(1, 516); return b }
/* a small OLE compound file with one compressed text piece, bold run, headings, lists, a table and a picture (1Table) */
function oleDoc() {
  const ss = 512, b = Buffer.alloc(512 + 18 * ss), h = b.subarray(0, 512);
  Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]).copy(h); h.writeUInt16LE(0x3E, 24); h.writeUInt16LE(3, 26); h.writeUInt16LE(0xFFFE, 28); h.writeUInt16LE(9, 30); h.writeUInt16LE(6, 32); h.writeUInt32LE(1, 44); h.writeUInt32LE(1, 48); h.writeUInt32LE(4096, 56); h.writeUInt32LE(0xFFFFFFFE, 60); h.writeUInt32LE(0, 64); h.writeUInt32LE(0xFFFFFFFE, 68); h.writeUInt32LE(0, 72);
  for (let i = 1; i < 109; i++) h.writeUInt32LE(0xFFFFFFFF, 76 + i * 4); h.writeUInt32LE(0, 76);
  const fat = i => 512 + i * 4; for (let i = 0; i < 128; i++) b.writeUInt32LE(0xFFFFFFFF, fat(i));
  b.writeUInt32LE(0xFFFFFFFD, fat(0)); b.writeUInt32LE(0xFFFFFFFE, fat(1));
  for (let i = 2; i <= 9; i++) b.writeUInt32LE(i == 9 ? 0xFFFFFFFE : i + 1, fat(i));
  for (let i = 10; i <= 17; i++) b.writeUInt32LE(i == 17 ? 0xFFFFFFFE : i + 1, fat(i));
  const dir = 1024; const names = [['Root Entry', 5, 0xFFFFFFFE, 0], ['WordDocument', 2, 2, 4096], ['1Table', 2, 10, 4096]];
  names.forEach(([nm, ty, st, sz], i) => { const o = dir + i * 128; for (let k = 0; k < nm.length; k++) b.writeUInt16LE(nm.charCodeAt(k), o + k * 2); b.writeUInt16LE((nm.length + 1) * 2, o + 64); b[o + 66] = ty; b[o + 67] = 1; b.writeUInt32LE(0xFFFFFFFF, o + 68); b.writeUInt32LE(0xFFFFFFFF, o + 72); b.writeUInt32LE(0xFFFFFFFF, o + 76); b.writeUInt32LE(st, o + 116); b.writeUInt32LE(sz, o + 120) });
  const wd = 1536, tb = 5632, textOff = 1024;
  const P = [], add = (text, o) => P.push(Object.assign({text}, o || {}));
  add('Quarterly Report', {h: 1}); add('Intro bold and italic and underlined and struck and coloured.'); add('Details', {h: 2});
  add('First bullet', {list: 1}); add('Second bullet', {list: 1}); add('First number', {list: 2}); add('Second number', {list: 2});
  for (const row of [['Item', 'Amount'], ['Apples', '12'], ['Pears', '7']]) { for (const c of row) add(c, {cell: 1}); add('', {row: 1}) }
  add('Before picture'); add('\x01'); add('After picture'); add('Example link');
  let text = ''; for (const p of P) { p.cp = text.length; text += p.text + (p.cell || p.row ? '\x07' : '\r'); p.fc0 = textOff + p.cp; p.fc1 = textOff + text.length }
  b.writeUInt16LE(0xA5EC, wd); b.writeUInt16LE(0x00C1, wd + 2); b.writeUInt16LE(0x0200, wd + 10); b.writeUInt32LE(text.length, wd + 76);
  Buffer.from(text, 'latin1').copy(b, wd + textOff);
  const cp0 = text.indexOf('bold'), fc0 = textOff + cp0, fc1 = fc0 + 4, po = wd + 2048;
  b[po + 511] = 1; b.writeUInt32LE(fc0, po); b.writeUInt32LE(fc1, po + 4); b[po + 8] = 16; b[po + 32] = 3; b.writeUInt16LE(0x0835, po + 33); b[po + 35] = 1;
  b.writeUInt32LE(0, wd + 250); b.writeUInt32LE(12, wd + 254); b.writeUInt32LE(128, wd + 418); b.writeUInt32LE(21, wd + 422);
  b.writeUInt32LE(0, tb); b.writeUInt32LE(0x7FFFFFFF, tb + 4); b.writeUInt32LE(4, tb + 8);
  b[tb + 128] = 2; b.writeUInt32LE(16, tb + 129); b.writeUInt32LE(0, tb + 133); b.writeUInt32LE(text.length, tb + 137); b.writeUInt16LE(0, tb + 141); b.writeUInt32LE((0x40000000 | (textOff * 2)) >>> 0, tb + 143); b.writeUInt16LE(0, tb + 147);
  /* stylesheet: Normal, Heading 1 and Heading 2 */
  const stsh = Buffer.alloc(512); stsh.writeUInt16LE(18, 0); stsh.writeUInt16LE(3, 2); stsh.writeUInt16LE(10, 4);
  let sp = 20; const mkStd = (sti, base, name) => { const nb = Buffer.from(name, 'utf16le'), std = Buffer.alloc(10 + 4 + nb.length); std.writeUInt16LE(sti, 0); std.writeUInt16LE(((base & 0xFFF) << 4) | 1, 2); std.writeUInt16LE(name.length, 10); nb.copy(std, 12); stsh.writeUInt16LE(std.length, sp); sp += 2; std.copy(stsh, sp); sp += std.length };
  mkStd(0, 0xFFF, 'Normal'); mkStd(1, 0xFFF, 'Heading 1'); mkStd(2, 0xFFF, 'Heading 2');
  stsh.copy(b, tb + 256, 0, sp); b.writeUInt32LE(256, wd + 162); b.writeUInt32LE(sp, wd + 166);
  /* two simple lists: bullet and decimal */
  const lvl = (nfc, tmpl) => { const nb = Buffer.from(tmpl, 'utf16le'), x = Buffer.alloc(28 + 2 + nb.length); x.writeInt32LE(1, 0); x[4] = nfc; x.writeUInt16LE(tmpl.length, 28); nb.copy(x, 30); return x };
  const lv1 = lvl(23, '\u2022'), lv2 = lvl(0, '\u0000.'), lst = Buffer.alloc(2 + 56 + lv1.length + lv2.length); lst.writeUInt16LE(2, 0);
  for (const [i, lsid] of [[0, 1], [1, 2]]) { const o = 2 + i * 28; lst.writeUInt32LE(lsid, o); for (let k = 0; k < 9; k++) lst.writeUInt16LE(0xFFF, o + 8 + k * 2); lst[o + 26] = 1 }
  lv1.copy(lst, 58); lv2.copy(lst, 58 + lv1.length); lst.copy(b, tb + 768); b.writeUInt32LE(768, wd + 738); b.writeUInt32LE(58, wd + 742);
  const lfo = Buffer.alloc(4 + 32 + 8); lfo.writeUInt32LE(2, 0); for (let i = 0; i < 2; i++) lfo.writeUInt32LE(i + 1, 4 + i * 16); lfo.copy(b, tb + 1024); b.writeUInt32LE(1024, wd + 746); b.writeUInt32LE(lfo.length, wd + 750);
  /* paragraph FKPs: all paragraphs in one 512-byte page at WordDocument offset 2560 */
  const n = P.length, papo = wd + 2560, rgbx = (n + 1) * 4; if (rgbx + n * 13 > 505) throw new Error('fixture PAPX FKP overflow');
  P.forEach((p, i) => b.writeUInt32LE(p.fc0, papo + i * 4)); b.writeUInt32LE(P[n - 1].fc1, papo + n * 4); b[papo + 511] = n;
  let dp = rgbx + n * 13; if (dp & 1) dp++;
  P.forEach((p, i) => { let grp = Buffer.alloc(0); if (p.list) grp = Buffer.from([0x0B, 0x46, p.list & 255, (p.list >> 8) & 255, 0x0A, 0x26, 0]); else if (p.row) grp = Buffer.from([0x17, 0x24, 1]); const istd = p.h || 0; if (!grp.length && !istd) return;
    const body = Buffer.concat([Buffer.from([istd & 255, (istd >> 8) & 255]), grp]);
    const rec = body.length % 2 ? Buffer.concat([Buffer.from([(body.length + 1) / 2]), body]) : Buffer.concat([Buffer.from([0, body.length / 2]), body]);
    if (dp + rec.length > 510) throw new Error('fixture PAPX page overflow'); b[papo + rgbx + i * 13] = dp / 2; rec.copy(b, papo + dp); dp += rec.length });
  b.writeUInt32LE(512, wd + 258); b.writeUInt32LE(12, wd + 262); b.writeUInt32LE(0, tb + 512); b.writeUInt32LE(0x7FFFFFFF, tb + 516); b.writeUInt32LE(5, tb + 520);
  return b;
}
function synthOdt() {
  const x = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.3"><office:automatic-styles><style:style style:name="T1" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style><style:style style:name="T2" style:family="text"><style:text-properties fo:font-style="italic"/></style:style><style:style style:name="T3" style:family="text"><style:text-properties style:text-underline-style="solid"/></style:style><style:style style:name="T4" style:family="text"><style:text-properties style:text-line-through-style="solid"/></style:style><style:style style:name="T5" style:family="text"><style:text-properties fo:color="#c00000" fo:font-size="16pt" fo:font-family="Arial"/></style:style><text:list-style style:name="L1"><text:list-level-style-bullet text:level="1" text:bullet-char="•"/></text:list-style><text:list-style style:name="L2"><text:list-level-style-number text:level="1" style:num-format="1"/></text:list-style></office:automatic-styles><office:body><office:text><text:h text:outline-level="1">Quarterly Report</text:h><text:p>Intro <text:span text:style-name="T1">bold</text:span> and <text:span text:style-name="T2">italic</text:span> and <text:span text:style-name="T3">underlined</text:span> and <text:span text:style-name="T4">struck</text:span> and <text:span text:style-name="T5">coloured</text:span>.</text:p><text:h text:outline-level="2">Details</text:h><text:list text:style-name="L1"><text:list-item><text:p>First bullet</text:p></text:list-item><text:list-item><text:p>Second bullet</text:p></text:list-item></text:list><text:list text:style-name="L2"><text:list-item><text:p>First number</text:p></text:list-item><text:list-item><text:p>Second number</text:p></text:list-item></text:list><table:table><table:table-column table:number-columns-repeated="2"/><table:table-row><table:table-cell><text:p>Item</text:p></table:table-cell><table:table-cell><text:p>Amount</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell><text:p>Apples</text:p></table:table-cell><table:table-cell><text:p>12</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell><text:p>Pears</text:p></table:table-cell><table:table-cell><text:p>7</text:p></table:table-cell></table:table-row></table:table><text:p>Before picture</text:p><text:p><draw:frame draw:name="Tiny picture" svg:width="0.556in" svg:height="0.417in"><draw:image xlink:href="Pictures/pixel.png"/></draw:frame></text:p><text:p>After picture</text:p><text:p><text:a xlink:href="https://example.com/report">Example link</text:a></text:p></office:text></office:body></office:document-content>`;
  return zip([['mimetype', 'application/vnd.oasis.opendocument.text'], ['content.xml', x], ['Pictures/pixel.png', Buffer.from(S.PIXEL_PNG_BASE64, 'base64')]]);
}
function synthOds() {
  const x = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.3"><office:body><office:spreadsheet><table:table table:name="Budget"><table:table-column table:number-columns-repeated="2"/><table:table-row><table:table-cell table:number-columns-spanned="2" office:value-type="string"><text:p>Budget</text:p></table:table-cell><table:covered-table-cell/></table:table-row><table:table-row><table:table-cell office:value-type="string"><text:p>Category</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Amount</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell office:value-type="string"><text:p>Apples</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="12"><text:p>12</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell office:value-type="string"><text:p>Pears</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="7"><text:p>7</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell office:value-type="string"><text:p>Total</text:p></table:table-cell><table:table-cell table:formula="of:=SUM([.B3:.B4])" office:value-type="float" office:value="19"><text:p>19</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet></office:body></office:document-content>`;
  return zip([['mimetype', 'application/vnd.oasis.opendocument.spreadsheet'], ['content.xml', x]]);
}
/* the same old .DOC with its WordDocument stream starting at sector 0 (a valid sector: only ENDOFCHAIN and FREESECT end a chain);
   the FAT moved to a new last sector */
function sector0Doc() {
  const ss = 512, a = oleDoc(), b = Buffer.alloc(a.length + ss); a.copy(b);
  const off = i => 512 + i * ss, fatAt = off(18);
  b.copy(b, fatAt, off(0), off(0) + ss);   // the FAT to sector 18
  a.copy(b, off(0), off(2), off(2) + ss);   // WordDocument's first sector to sector 0
  b.fill(0, off(2), off(2) + ss);
  const fat = (i, v) => b.writeUInt32LE(v >>> 0, fatAt + i * 4);
  fat(0, 3); fat(2, 0xFFFFFFFF); fat(18, 0xFFFFFFFD);
  b.writeUInt32LE(18, 76);   // the header's first FAT sector
  b.writeUInt32LE(0, 1024 + 128 + 116);   // WordDocument (the directory's second entry) starts at 0
  return b;
}
/* a sheet whose row is one cell of 5 repeated three times, then LibreOffice's empty filler; and one with 10,001 merges */
function repeatOds() {
  const x = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.3"><office:body><office:spreadsheet><table:table table:name="R"><table:table-row><table:table-cell table:number-columns-repeated="3" office:value-type="float" office:value="5"><text:p>5</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="9"><text:p>9</text:p></table:table-cell><table:table-cell table:number-columns-repeated="1020"/></table:table-row><table:table-row table:number-rows-repeated="1048575"><table:table-cell table:number-columns-repeated="1024"/></table:table-row></table:table></office:spreadsheet></office:body></office:document-content>`;
  return zip([['mimetype', 'application/vnd.oasis.opendocument.spreadsheet'], ['content.xml', x]]);
}
function mergesOds(n) {
  const row = '<table:table-row>' + '<table:table-cell table:number-columns-spanned="2" office:value-type="float" office:value="1"><text:p>1</text:p></table:table-cell><table:covered-table-cell/>'.repeat(10) + '</table:table-row>';
  const x = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.3"><office:body><office:spreadsheet><table:table table:name="M">${row.repeat(Math.ceil(n / 10))}</table:table></office:spreadsheet></office:body></office:document-content>`;
  return zip([['mimetype', 'application/vnd.oasis.opendocument.spreadsheet'], ['content.xml', x]]);
}
function synthOdp() {
  const x = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3"><office:body><office:presentation><draw:page draw:name="Slide 1"><draw:frame presentation:class="title" svg:x="0.7in" svg:y="0.7in" svg:width="7in" svg:height="1in"><draw:text-box><text:p>Quarterly Report</text:p></draw:text-box></draw:frame><draw:frame svg:x="0.7in" svg:y="2in" svg:width="7in" svg:height="1.5in"><draw:text-box><text:p>First bullet</text:p><text:p>Second bullet</text:p></draw:text-box></draw:frame><draw:frame svg:x="6in" svg:y="4in" svg:width="1in" svg:height="0.75in" draw:name="Tiny picture"><draw:image xlink:href="Pictures/pixel.png"/></draw:frame><presentation:notes><text:p>Speaker note</text:p></presentation:notes></draw:page><draw:page draw:name="Slide 2"><draw:frame svg:x="0.7in" svg:y="0.7in" svg:width="7in" svg:height="1in"><draw:text-box><text:p>Second Slide</text:p></draw:text-box></draw:frame></draw:page></office:presentation></office:body></office:document-content>`;
  return zip([['mimetype', 'application/vnd.oasis.opendocument.presentation'], ['content.xml', x], ['Pictures/pixel.png', Buffer.from(S.PIXEL_PNG_BASE64, 'base64')]]);
}
function externalDocx() {
  const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const doc = `<w:document ${ns}><w:body><w:p><w:r><w:t>Link test</w:t></w:r></w:p><w:p><w:r><w:drawing><wp:inline><wp:extent cx="952500" cy="952500"/><wp:docPr id="1" name="Ext" descr="External picture"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="ext.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:link="rIdExt"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="952500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p><w:p><w:fldSimple w:instr=" INCLUDEPICTURE &quot;http://127.0.0.1:${PORT}/ext.png&quot; \\d "><w:r><w:t>field result</w:t></w:r></w:fldSimple></w:p></w:body></w:document>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdExt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="http://127.0.0.1:${PORT}/ext.png" TargetMode="External"/></Relationships>`;
  return zip([['[Content_Types].xml', '<Types/>'], ['word/document.xml', doc], ['word/_rels/document.xml.rels', rels]]);
}
function externalOdt() {
  const x = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3"><office:body><office:text><text:p>Link test</text:p><text:p><draw:frame draw:name="External picture" svg:width="0.5in" svg:height="0.5in"><draw:image xlink:href="http://127.0.0.1:${PORT}/ext.png"/></draw:frame></text:p></office:text></office:body></office:document-content>`;
  return zip([['mimetype', 'application/vnd.oasis.opendocument.text'], ['content.xml', x]]);
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(pg, js, ms) { const t = Date.now() + (ms || 8000); for (;;) { let v; try { v = await pg.evaluate(js) } catch (e) { v = null } if (v || Date.now() > t) return v; await wait(120) } }
const b64url = (buf, mime) => `data:${mime};base64,${buf.toString('base64')}`;
function sofficeRoundTrip(dir, origDocx, roundDocx) {
  try { cp.execFileSync('soffice', ['--version'], {stdio: 'ignore', timeout: 15000}) } catch (e) { return null }
  const prof = 'file://' + path.join(dir, 'lo-profile').replace(/\\/g, '/');
  const conv = file => { const out = path.join(dir, 'txt-' + path.basename(file, '.docx')); fs.mkdirSync(out, {recursive: true}); cp.execFileSync('soffice', ['--headless', '--nologo', '--nodefault', '--nofirststartwizard', '-env:UserInstallation=' + prof, '--convert-to', 'txt:Text', '--outdir', out, file], {stdio: 'ignore', timeout: 120000}); return fs.readFileSync(path.join(out, path.basename(file, '.docx') + '.txt'), 'utf8') };
  const norm = s => s.replace(/\r/g, '').split('\n').map(l => l.replace(/^\s*(?:[•·*-]|\d+[.)])\s+/, '').replace(/\t+/g, ' ').trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return [norm(conv(origDocx)), norm(conv(roundDocx))];
}
(async () => {
  const fixDir = process.env.WORDREAD164_FIX; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wordread164-'));
  const b = await pw.chromium.launch(); const ctx = await b.newContext({viewport: {width: 1400, height: 900}}); const p = await ctx.newPage();
  const errs = [], reqs = []; let counting = false;
  p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 500))); p.on('request', r => { if (counting) reqs.push(r.url()) });
  await p.addInitScript(() => { window.__ttv = []; document.addEventListener('securitypolicyviolation', e => window.__ttv.push({d: e.effectiveDirective, u: e.blockedURI})); });
  await p.goto('http://127.0.0.1:' + PORT + '/');
  await p.waitForFunction(() => typeof wordpro == 'function' && typeof wprDocxWrite == 'function' && typeof wpKind == 'function' && typeof JSZip != 'undefined' && typeof openPath == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{w.__force=1;w.close()});node(['C:']).DOCS={};save();return 1})()`);
  // fixtures: LibreOffice's on the CI runner, else the same words built in memory
  let FIX = {};
  const need = ['source.docx', 'source.doc', 'source.odt', 'source.ods', 'source.odp'];
  if (fixDir && need.every(f => fs.existsSync(path.join(fixDir, f)))) { for (const f of need) FIX[f] = fs.readFileSync(path.join(fixDir, f)); console.log('fixtures: LibreOffice in ' + fixDir) }
  else {
    const dataImg = S.SOURCE_HTML.replace('src="pixel.png"', 'src="data:image/png;base64,' + S.PIXEL_PNG_BASE64 + '"');
    const docxB64 = await q(`(async()=>{const bl=await wprDocxWrite(${JSON.stringify(dataImg)},{size:'Letter',land:false,m:{t:1,r:1,b:1,l:1},hdr:'',ftr:'',pn:false});return await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(bl)})})()`);
    FIX['source.docx'] = Buffer.from(docxB64, 'base64'); FIX['source.doc'] = oleDoc(); FIX['source.odt'] = synthOdt(); FIX['source.ods'] = synthOds(); FIX['source.odp'] = synthOdp(); console.log('fixtures: synthetic (WORDREAD164_FIX not set)');
  }
  const put = (name, buf, mime) => q(`(()=>{node(['C:','DOCS'])[${JSON.stringify(name)}]=${JSON.stringify(b64url(buf, mime || 'application/octet-stream'))};save();return 1})()`);
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  for (const [f, mime] of [['source.docx', DOCX], ['source.doc', 'application/msword'], ['source.odt', 'application/vnd.oasis.opendocument.text'], ['source.ods', 'application/vnd.oasis.opendocument.spreadsheet'], ['source.odp', 'application/vnd.oasis.opendocument.presentation']]) await put(f.toUpperCase(), FIX[f], mime);
  const WP = "wins.filter(w=>w.X&&w.X.doSave).at(-1)", D = "document.querySelectorAll('.wp-dlg')";
  const dlgs = () => q(`[...${D}].map(d=>d.textContent).join(' | ')`);
  const closeD = () => q(`(()=>{[...${D}].forEach(d=>{const c=[...d.querySelectorAll('button')].find(b=>/OK|Close/i.test(b.textContent));c?c.click():d.remove()});[...document.querySelectorAll('.rmodal')].forEach(x=>x.remove());return 1})()`);
  const closeWins = () => q(`(()=>{wins.slice().forEach(w=>{if(w.__force===undefined)w.__force=1;try{w.close()}catch(e){}});document.querySelectorAll('.wp-dlg').forEach(d=>d.remove());document.querySelectorAll('.rmodal').forEach(x=>x.remove());return 1})()`);
  const openWord = async (name, expectText) => { await closeWins(); await q(`wordpro(['C:','DOCS',${JSON.stringify(name)}])`); let okw = await until(p, `(()=>{const w=${WP};if(!w)return 0;const X=w.X;return X.path&&X.path.at(-1)==${JSON.stringify(name)}&&X.ed.textContent.includes(${JSON.stringify(expectText)})?1:0})()`, 12000); return okw };
  const wordUI = () => q(`(()=>{const X=${WP}.X,ed=X.ed;const T=s=>[...ed.querySelectorAll(s)].map(e=>e.textContent.trim());return{path:X.path&&X.path.slice(),html:ed.innerHTML,text:ed.textContent,h1:T('h1'),h2:T('h2'),ul:T('ul>li'),ol:T('ol>li'),td:T('td,th'),imgs:[...ed.querySelectorAll('img')].map(i=>({src:i.getAttribute('src'),ok:i.complete&&i.naturalWidth>0})),placeholders:[...ed.querySelectorAll('.wp-imgph')].map(e=>e.textContent.trim()),b:T('b'),i:T('i'),u:T('u'),s:T('s'),links:[...ed.querySelectorAll('a')].map(a=>[a.textContent.trim(),a.getAttribute('href')]),dlg:[...${D}].map(d=>d.textContent).join(' | '),title:${WP}.el.querySelector('.t')?${WP}.el.querySelector('.t').textContent:''}})()`);
  const hasAllText = (txt) => S.SOURCE_TEXT.every(t => txt.includes(t));
  const featureCheck = (ui, label, old) => {
    const heads = ui.h1.some(x => x.includes('Quarterly Report')) && ui.h2.some(x => x.includes('Details'));
    const lists = ui.ul.includes('First bullet') && ui.ul.includes('Second bullet') && ui.ol.includes('First number') && ui.ol.includes('Second number');
    const tbl = S.SOURCE_TABLE.flat().every(x => ui.td.includes(x));
    if (old) {
      const im = ui.placeholders.length == S.SOURCE_IMAGES && ui.placeholders.every(x => /Picture/.test(x)) && !ui.imgs.length;
      return ok(label + ': text, headings, list items, table cells, image count (placeholder) and bold match the source', hasAllText(ui.text) && heads && lists && tbl && im && ui.b.includes('bold') && !ui.imgs.length, {text: ui.text.slice(0, 300), b: ui.b, ph: ui.placeholders, h1: ui.h1, h2: ui.h2, ul: ui.ul, ol: ui.ol, td: ui.td});
    }
    const im = ui.imgs.length == 1 && /^blob:/.test(ui.imgs[0].src);
    const fmt = ui.b.includes('bold') && ui.i.includes('italic') && ui.u.includes('underlined') && ui.s.includes('struck') && /c00000|192,\s*0,\s*0/i.test(ui.html) && /16pt/i.test(ui.html);
    const link = ui.links.some(([t, h]) => t == 'Example link' && h == 'https://example.com/report');
    return ok(label + ': text, headings, list items, table cells, image (blob:), bold/italic/underline/strike, colour, size, hyperlink match the source', hasAllText(ui.text) && heads && lists && tbl && im && fmt && link && !ui.dlg, ui);
  };
  const parseSavedDocx = async (name) => { const data = await q(`node(['C:','DOCS',${JSON.stringify(name)}])`); const b64 = String(data).split(',')[1]; return q(`(async()=>{const bin=atob(${JSON.stringify(b64)});const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const z=await JSZip.loadAsync(u);const names=Object.keys(z.files);const r=await wprDocxRead(u);return{names,html:r.html,meta:r.meta,counts:r.counts}})()`).then(r => Object.assign({b64}, r)); };
  // 1. WordPro opens .DOCX: everything kept
  ok('1a. .DOCX opens in WordPro from C:', await openWord('SOURCE.DOCX', 'Quarterly Report'));
  await until(p, `(()=>{const i=${WP}.X.ed.querySelector('img');return i&&i.complete&&i.naturalWidth>0})()`, 5000);
  featureCheck(await wordUI(), '1b. .DOCX from source');
  // 2. .DOCX saved by WordPro: same content; no macro part; LibreOffice opens it (CI) with the same text
  await q(`${WP}.X.doSave()`); await wait(600);
  const saved = await parseSavedDocx('SOURCE.DOCX');
  const savedText = saved.html.replace(/<[^>]*>/g, ' ');
  ok('2a. .DOCX written by WordPro: no vbaProject.bin/macros part, contains word/document.xml, keeps all words, headings, lists, table cells, image, link', saved.names.includes('word/document.xml') && saved.names.includes('word/styles.xml') && !saved.names.some(n => /vba|macro|activeX/i.test(n)) && S.SOURCE_TEXT.every(t => savedText.includes(t)) && /<h1>/.test(saved.html) && /<ul>/.test(saved.html) && /<ol>/.test(saved.html) && /<table/.test(saved.html) && /<img src="blob:/.test(saved.html) && /<a href="https:\/\/example.com\/report">Example link<\/a>/.test(saved.html), {names: saved.names, html: saved.html.slice(0, 300)});
  const roundFile = path.join(tmp, 'round.docx'), origFile = path.join(tmp, 'orig.docx');
  fs.writeFileSync(roundFile, Buffer.from(saved.b64, 'base64'));
  if (fixDir && fs.existsSync(path.join(fixDir, 'source.docx'))) { fs.copyFileSync(path.join(fixDir, 'source.docx'), origFile); const rt = sofficeRoundTrip(tmp, origFile, roundFile);
    if (rt) ok('2b. round trip .DOCX -> WordPro -> .DOCX -> LibreOffice -> text is the same as the source .DOCX -> LibreOffice -> text', rt[0] == rt[1] && hasAllText(rt[1]), rt);
    else ok('2b. round trip .DOCX -> WordPro -> .DOCX -> LibreOffice -> text (soffice not on PATH; skipped, CI runs it)', true) }
  else ok('2b. round trip .DOCX -> WordPro -> .DOCX -> LibreOffice -> text (no LibreOffice fixture locally; internal round trip checked in 2a; CI runs LibreOffice)', true);
  // 3. .ODT opens in WordPro; Save says .ODT is not written and saves .DOCX instead
  await put('MINUTES.ODT', FIX['source.odt'], 'application/vnd.oasis.opendocument.text');
  const odtBefore = await q("node(['C:','DOCS','MINUTES.ODT'])");
  ok('3a. .ODT opens in WordPro from C:', await openWord('MINUTES.ODT', 'Quarterly Report'));
  await until(p, `(()=>{const i=${WP}.X.ed.querySelector('img');return i&&i.complete&&i.naturalWidth>0})()`, 5000);
  featureCheck(await wordUI(), '3b. .ODT from source');
  await q(`${WP}.X.doSave()`); await wait(500);
  const dlg3 = await q(`(()=>{const n=document.querySelector('.xpk .xpk-note');const nm=document.querySelector('.xpk .xpk-nm');return{note:n?n.textContent:'',name:nm?nm.value:''}})()`);
  ok('3c. the Save dialog for an .ODT says it will be saved as .DOCX, default name MINUTES.DOCX', /does not write \.ODT files/.test(dlg3.note) && /\.DOCX/.test(dlg3.note) && dlg3.name == 'MINUTES.DOCX', dlg3);
  await q("document.querySelector('.xpk .xpk-ok').click()"); await wait(700);
  const odtAfter = await q("node(['C:','DOCS','MINUTES.ODT'])"), odtSaved = await parseSavedDocx('MINUTES.DOCX');
  ok('3d. it saves MINUTES.DOCX (a real .DOCX WordPro wrote) and leaves MINUTES.ODT untouched', odtAfter == odtBefore && odtSaved.names.includes('word/document.xml') && S.SOURCE_TEXT.every(t => odtSaved.html.includes(t)) && odtSaved.html.includes('https://example.com/report'), {untouched: odtAfter == odtBefore, names: odtSaved.names, html: odtSaved.html.slice(0, 200)});
  // 4. old binary .DOC: read only; note once; bold kept; save redirects to .DOCX
  const docBefore = await q("node(['C:','DOCS','SOURCE.DOC'])");
  ok('4a. old .DOC opens in WordPro from C:', await openWord('SOURCE.DOC', 'Quarterly Report'));
  const ui4 = await wordUI();
  featureCheck(ui4, '4b. old .DOC', true);
  ok('4c. old .DOC says once that it came from an older Word format, with the Save .DOCX hint', /Opened from an older Word format/.test(ui4.dlg) && /Save it as \.DOCX or \.RDOC/.test(ui4.dlg), ui4.dlg);
  await closeD(); await q(`${WP}.X.doSave()`); await wait(500);
  const dlg4 = await q(`(()=>{const n=document.querySelector('.xpk .xpk-note');const nm=document.querySelector('.xpk .xpk-nm');return{note:n?n.textContent:'',name:nm?nm.value:''}})()`);
  ok('4d. Save for the old .DOC says it does not write the old format, default SOURCE.DOCX', /old Word \.DOC format/.test(dlg4.note) && dlg4.name == 'SOURCE.DOCX', dlg4);
  await q("document.querySelector('.xpk .xpk-ok').click()"); await wait(300);
  ok('4d2. saving over an existing SOURCE.DOCX asks to replace it first', await q("!!document.querySelector('.xpk-yes')"));
  await q("document.querySelector('.xpk-yes').click()"); await wait(700);
  const docAfter = await q("node(['C:','DOCS','SOURCE.DOC'])"), oldSaved = await parseSavedDocx('SOURCE.DOCX');
  ok('4e. it writes SOURCE.DOCX with the old document\'s words, headings, lists, table, picture placeholder and bold, leaves SOURCE.DOC untouched', docAfter == docBefore && S.SOURCE_TEXT.every(t => oldSaved.html.replace(/<[^>]*>/g, ' ').includes(t)) && /<h1>.*Quarterly Report.*<\/h1>/.test(oldSaved.html) && /<h2>.*Details.*<\/h2>/.test(oldSaved.html) && /<ul>.*First bullet.*Second bullet/.test(oldSaved.html) && /<ol>.*First number.*Second number/.test(oldSaved.html) && /<table/.test(oldSaved.html) && /old Word picture/.test(oldSaved.html) && /<b>bold<\/b>/.test(oldSaved.html), {untouched: docAfter == docBefore, html: oldSaved.html.slice(0, 300)});
  // 4f-4g (Claude's fixes): sector 0 is a sector; the old .DOC text limit
  await closeWins(); await put('SECTOR0.DOC', sector0Doc());
  ok('4f. an old .DOC whose WordDocument stream starts at sector 0 opens with all its words', await openWord('SECTOR0.DOC', 'Quarterly Report') && await q("(()=>{const w=wins.find(w=>w.X&&w.el.isConnected);return !!w&&/Quarterly Report/.test(w.X.ed.textContent)&&/Second number/.test(w.X.ed.textContent)})()"));
  await closeWins(); await q('WPR_LIMITS.text=200');
  const big = await q("wprDocRead(offBytes(node(['C:','DOCS','SOURCE.DOC']))).then(()=>'opened',e=>e.message)"); await q('WPR_LIMITS.text=20000000');
  ok('4g. an old .DOC over the text limit (20 million characters; 200 for this check) is refused in one line', /too large to open \(more than 20 million characters\)\. Nothing was opened\./.test(big), big);
  // 5. .ODS in SpreadsheetPro (default app)
  await closeWins(); await q("openPath(['C:','DOCS','SOURCE.ODS'])"); const so = await until(p, `(()=>{const w=wins.find(w=>w.sp&&w.el.isConnected&&w.sp.file&&w.sp.file.at(-1)=='SOURCE.ODS');if(!w)return null;if(w.sp.book.sheets.length==1&&w.sp.book.sheets[0].name=='Sheet1'&&!w.sp.text('A1'))return null;   /* (the window has its file's name before its file is read: a real .ODS, larger, takes a moment) */const sp=w.sp,sh=sp.book.sheets[0];return{app:w.app,sheets:sp.book.sheets.map(s=>s.name),A1:sp.text('A1'),A2:sp.text('A2'),B2:sp.text('B2'),A3:sp.text('A3'),B3:sp.value('B3'),A4:sp.text('A4'),B4:sp.value('B4'),A5:sp.text('A5'),B5:sp.value('B5'),B5f:sp.cell('B5')&&sp.cell('B5').f,merges:sh.merges,rendered:sh.el&&sh.el.textContent.includes('Apples')}})()`, 10000);
  ok('5a. .ODS opens in SpreadsheetPro by default: sheet Budget, values, formula =SUM(B3:B4) = 19, merged cells', so && so.app == 'sheet' && so.sheets.join() == 'Budget' && so.A1 == 'Budget' && so.A2 == 'Category' && so.B2 == 'Amount' && so.A3 == 'Apples' && so.B3 == 12 && so.A4 == 'Pears' && so.B4 == 7 && so.A5 == 'Total' && so.B5 == 19 && /SUM\(B3:B4\)/i.test(so.B5f || '') && so.merges.some(m => m.r0 == 0 && m.c0 == 0 && m.c1 == 1), so);
  await q("(()=>{void wins.find(w=>w.sp&&w.el.isConnected).sp.doSave();return 1})()"); await wait(600);
  const dlg5 = await q(`(()=>{const nm=document.querySelector('.rmbox .n');return nm?nm.value:''})()`);
  ok('5b. Save for an .ODS redirects to a new .XLSX name (SOURCE.XLSX), never back over the .ODS', dlg5 == 'SOURCE.XLSX', dlg5);
  await q("(()=>{const c=document.querySelector('.rmbox .c');if(c)c.click();document.querySelectorAll('.rmodal').forEach(x=>x.remove());return 1})()");
  // 5c. .ODP in PresentPro (default app)
  await closeWins(); await q("openPath(['C:','DOCS','SOURCE.ODP'])"); const po = await until(p, `(()=>{const w=wins.find(w=>w.pp&&w.el.isConnected&&w.pp.file&&w.pp.file.at(-1)=='SOURCE.ODP');if(!w)return null;const d=w.pp.deck;if(d.slides.length==1&&!d.slides[0].objs.some(o=>String(o.html||'').replace(/<[^>]*>/g,'').trim()))return null;   /* (likewise: the blank deck until the file is read) */const txt=d.slides.map(s=>s.objs.map(o=>String(o.html||'').replace(/<[^>]*>/g,' ')).join(' ')).join(' ');return{app:w.app,slides:d.slides.length,texts:txt,notes:d.slides.map(s=>s.notes),imgs:d.slides.flatMap(s=>s.objs).filter(o=>o.t=='img').map(o=>o.img),rendered:w.body.textContent.includes('Quarterly Report')}})()`, 10000);
  ok('5c. .ODP opens in PresentPro by default: 2 slides, text, image from blob:, speaker note', po && po.app == 'deck' && po.slides == 2 && po.texts.includes('Quarterly Report') && po.texts.includes('First bullet') && po.texts.includes('Second bullet') && po.texts.includes('Second Slide') && po.imgs.length == 1 && /^blob:/.test(po.imgs[0]) && po.notes[0] == 'Speaker note' && po.rendered, po);
  await q("(()=>{void wins.find(w=>w.pp&&w.el.isConnected).pp.doSave();return 1})()"); await wait(600);
  const dlg5d = await q(`(()=>{const nm=document.querySelector('.rmbox .n');return nm?nm.value:''})()`);
  ok('5d. Save for an .ODP redirects to a new .PPTX name (SOURCE.PPTX), never back over the .ODP', dlg5d == 'SOURCE.PPTX', dlg5d);
  await q("(()=>{const c=document.querySelector('.rmbox .c');if(c)c.click();document.querySelectorAll('.rmodal').forEach(x=>x.remove());return 1})()");
  await put('REPEAT.ODS', repeatOds()); await put('MERGES.ODS', mergesOds(10001));
  const rp = await q("wprOdsRead(offBytes(node(['C:','DOCS','REPEAT.ODS']))).then(b=>{const v=[...b.sheets[0].cells.values()];return{fives:v.filter(c=>c.v===5).length,nine:v.filter(c=>c.v===9).length,n:v.length}},e=>({err:e.message}))");
  ok('5e. .ODS: a cell repeated three times is three cells (then the 9 in the fourth column); LibreOffice\'s empty filler adds nothing', rp && rp.fives == 3 && rp.nine == 1 && rp.n == 4, rp);
  const mg = await q("wprOdsRead(offBytes(node(['C:','DOCS','MERGES.ODS']))).then(()=>'opened',e=>e.message)");
  ok('5f. .ODS with more than 10,000 merged cells: refused in one line', /more than 10,000 merged cells\. Nothing was opened\./.test(mg), mg);
  const shd = await q("wprDocxWrite('<p><span style=\"background-color:#3366cc\">blue</span></p>',null).then(async z=>{const zz=await JSZip.loadAsync(z instanceof Blob||z instanceof Uint8Array||z instanceof ArrayBuffer?z:await z.generateAsync({type:'uint8array'}));return zz.file('word/document.xml').async('string')})");
  ok('5g. a text background colour is saved as that colour\'s shading, not a yellow highlight', /<w:shd w:val="clear" w:color="auto" w:fill="3366CC"\/>/.test(shd || '') && !/w:highlight/.test(shd || ''), (shd || '').slice(0, 300));
  // 6. default apps and LibreOffice kept as an "Open with" choice
  const op = await q(`(()=>{const g=e=>openersFor(['C:','DOCS','X.'+e]).map(o=>o[0]);return{odt:g('ODT'),ods:g('ODS'),odp:g('ODP')}})()`);
  ok('6a. File Explorer openers: .ODT -> WordPro, .ODS -> SpreadsheetPro, .ODP -> PresentPro are the defaults', op.odt[0] == 'wordpro' && op.ods[0] == 'sheet' && op.odp[0] == 'deck' && op.odt.includes('wordpro') && op.ods.includes('sheet') && op.odp.includes('deck'), op);
  // 7. external image + INCLUDEPICTURE fetch nothing (count every request)
  await put('EXT.DOCX', externalDocx(), DOCX); await put('EXT.ODT', externalOdt(), 'application/vnd.oasis.opendocument.text');
  reqs.length = 0; counting = true;
  await openWord('EXT.DOCX', 'Link test'); await wait(700); const uix = await wordUI();
  await openWord('EXT.ODT', 'Link test'); await wait(700); const uiy = await wordUI();
  await wait(500); counting = false;
  ok('7a. an external image and an INCLUDEPICTURE field show placeholders, not fetched; no request made', /Linked picture|External picture|not fetched/.test(uix.html) && /Linked object|not fetched/.test(uix.html) && !/<img/.test(uix.html) && /External picture|not fetched/.test(uiy.html) && !/<img/.test(uiy.html) && reqs.length === 0, {reqs, x: uix.html.slice(0, 300), y: uiy.html.slice(0, 300)});
  ok('7b. every request count during the external files was zero', reqs.length === 0, reqs);
  // 8. limits: each refused with a one-line message, nothing opened, no page error
  const limit = async (name, buf, re, label) => {
    await closeWins(); await put(name, buf); await q(`wordpro(['C:','DOCS',${JSON.stringify(name)}])`);
    const d = await until(p, `(()=>{const t=[...${D}].map(x=>x.textContent).join(' | ');return t?t:null})()`, 6000);
    const st = await q(`(()=>{const w=${WP};return w?{path:w.X.path&&w.X.path.slice(),text:w.X.ed.textContent,title:w.el.querySelector('.t')?w.el.querySelector('.t').textContent:''}:null})()`);
    const oneLine = d && !/[\r\n]/.test(d.trim());
    ok(label, d && re.test(d) && /Nothing was opened\./.test(d) && oneLine && st && st.title.startsWith('Untitled') && (!st.path || st.path.at(-1) == 'Untitled'), [d, st]);
    await closeWins();
  };
  await limit('BOMB.DOCX', zipBomb(), /more than 200 MB \(a ZIP bomb\)/, '8a. ZIP bomb (five parts claiming 45 MB each): refused, "expands to more than 200 MB (a ZIP bomb)", nothing opened');
  await limit('DEEP.DOCX', tooDeep(), /nested too deeply/, '8b. too deep (120 nested elements): refused, "nested too deeply", nothing opened');
  await limit('PARTS.DOCX', tooManyParts(), /more than 2,000 parts/, '8c. too many parts (2001): refused, "more than 2,000 parts", nothing opened');
  await limit('LOOP.DOC', loopOle(), /looping sector chain/, '8d. .DOC with a looping OLE sector chain: refused, "looping sector chain", nothing opened');
  await limit('SIZE.DOCX', badStoredSize(), /ZIP file is damaged/, '8e. stored ZIP part whose real size differs from its header: refused as damaged, nothing opened');
  // 9. Trusted Types and page errors
  await wait(400);
  const ttv = await q('window.__ttv');
  ok('9a. no Trusted Types violation', Array.isArray(ttv) && ttv.length === 0, ttv);
  ok('9b. no page errors', errs.length === 0, errs);
  await b.close(); serve.close(); fs.rmSync(tmp, {recursive: true, force: true});
  const n = R.filter(Boolean).length; console.log(`\n${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error('FAIL (exception)', e.stack); try { serve.close() } catch (x) {} process.exit(1) });
