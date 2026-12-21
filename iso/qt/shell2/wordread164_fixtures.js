// 1.6.4 Part 24: makes the Word/OpenDocument fixtures on the CI runner with LibreOffice (never shipped, never committed).
//   node wordread164_fixtures.js DIR
// Writes the one plain source (HTML, flat ODS, flat ODP) and pixel.png there, then asks soffice --headless --convert-to
// for source.docx, source.doc, source.odt, source.ods and source.odp.
const fs = require('fs'), path = require('path'), {execFileSync} = require('child_process');
const S = require('./wordread164_source.js');
const dir = path.resolve(process.argv[2] || path.join(require('os').tmpdir(), 'wordread164-fixtures'));
fs.mkdirSync(dir, {recursive: true});
fs.writeFileSync(path.join(dir, 'pixel.png'), Buffer.from(S.PIXEL_PNG_BASE64, 'base64'));
/* (the picture given inline: opened as a Writer document, <img src="pixel.png"> became a link to an outside file, which the readers
   rightly show as "not fetched"; a data: picture is embedded, as a picture in a real document is) */
fs.writeFileSync(path.join(dir, 'source.html'), S.SOURCE_HTML.replace('src="pixel.png"', 'src="data:image/png;base64,' + S.PIXEL_PNG_BASE64 + '"'));
fs.writeFileSync(path.join(dir, 'source.fods'), S.SOURCE_FODS);
fs.writeFileSync(path.join(dir, 'source.fodp'), S.SOURCE_FODP);
const bin = process.env.SOFFICE || process.env.LIBREOFFICE || 'soffice';
const profile = 'file://' + path.join(dir, 'lo-profile').replace(/\\/g, '/');
function convert(file, target) {
  const out = path.join(dir, 'out-' + target.replace(/[^a-z0-9]/gi, '_'));
  fs.mkdirSync(out, {recursive: true});
  /* (an .html opens in Writer/Web, which has no Word or ODF text export -- "no export filter" on GitHub's runner and here: opened as a
     Writer document instead) */
  const inf = /\.html$/.test(file) ? ['--infilter=HTML (StarWriter)'] : [];
  execFileSync(bin, ['--headless', '--nologo', '--nodefault', '--nofirststartwizard', '-env:UserInstallation=' + profile, ...inf, '--convert-to', target, '--outdir', out, path.join(dir, file)], {cwd: dir, stdio: 'inherit', timeout: 120000});
  return out;
}
function take(out, ext, name) {
  const f = path.join(out, path.basename(name, path.extname(name)) + '.' + ext);
  if (!fs.existsSync(f)) throw new Error('LibreOffice did not make ' + f);
  fs.copyFileSync(f, path.join(dir, name));
}
take(convert('source.html', 'docx'), 'docx', 'source.docx');
take(convert('source.html', 'doc'), 'doc', 'source.doc');
take(convert('source.html', 'odt'), 'odt', 'source.odt');
take(convert('source.fods', 'ods'), 'ods', 'source.ods');
take(convert('source.fodp', 'odp'), 'odp', 'source.odp');
console.log('fixtures in ' + dir + ': ' + fs.readdirSync(dir).filter(n => /^source\./.test(n)).join(', '));
