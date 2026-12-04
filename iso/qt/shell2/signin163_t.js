// 1.6.3 (docs/plan-1.6.3.md Part 24, item 3): the sign-in window's partition in the Chromium shell (iso/shell/shell.js) and the
// page's side (desktop/tabs26.js rtOpen), read from their sources: a "priv-signin-…" part is the sign-in window's (signinTab), kept
// in memory (partName: no persist:), never saved passwords (pwPrivate); its tabs' permission requests (downloads, camera,
// microphone, location, full screen, pointer lock) are refused before anything else is looked at; the page opens a sign-in window's
// tab only with a part of that exact form, and an ordinary or private window's as before. (The real shell, with a real Chromium,
// gets the window with the page's part: Part 24's next PR. Lite's: iso/qt/webkit/signin163_ci.py.)   node signin163_t.js
const fs = require('fs'), path = require('path'); const ROOT = path.join(__dirname, '../../..');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 400) : '')) };
const sh = fs.readFileSync(path.join(ROOT, 'iso/shell/shell.js'), 'utf8'), tb = fs.readFileSync(path.join(ROOT, 'desktop/tabs26.js'), 'utf8');
const pick = (src, re) => { const m = re.exec(src); return m ? m[0] : '' };
const code = [pick(sh, /^const signinTab = [^\n]*\n/m), pick(sh, /^const partName = [^\n]*\n/m), pick(sh, /^const pwPrivate = [^\n]*\n/m)].join('');
const {signinTab, partName, pwPrivate} = new Function(code + 'return {signinTab, partName, pwPrivate}')();
const S = {part: 'priv-signin-abc123'};
ok('1. a "priv-signin-…" part is the sign-in window\'s; an account\'s, a private window\'s or a look-alike are not',
  signinTab(S) && !signinTab({part: 'u1'}) && !signinTab({part: 'priv-u1-x1'}) && !signinTab({part: 'xpriv-signin-a'}) && !signinTab({part: 'signin-abc'}) && !signinTab(null) && !signinTab({}));
ok('2. ...in memory (no persist: partition), with no saved passwords', partName(S.part) == 'web-priv-signin-abc123' && pwPrivate(S) && partName('u1') == 'persist:web-u1');
const pr = pick(sh, /f\.addEventListener\('permissionrequest', e => \{\n[^\n]*\n[^\n]*\n/);
ok('3. its tabs\' permission requests (download, media, location, full screen, pointer lock) refused before any other is looked at', /const p = e\.permission;\n\s*if \(signinTab\(t\)\) \{ try \{ e\.request\.deny\(\) \} catch \(x\) \{\} return \}/.test(pr), pr);
const nw = pick(sh, /f\.addEventListener\('newwindow', e => \{[\s\S]*?\n  \}\);/);
ok('4. a window its page opens is a tab of the same part (the sign-in window\'s too)', /makeTab\('n' \+ \(\+\+NEWN\) \+ '-' \+ t\.tid, t\.part\)/.test(nw), nw);
// the page's side: rtOpen's part
const ro = pick(tb, /^function rtOpen\(url, where, h, adopt\) \{\n[\s\S]*?\n\}\n/m);
const sent = []; const run = where => { sent.length = 0; new Function('RT', 'rtFw', 'rtRuffle', 'rtSend', 'rtLoop', 'rtPrivPart', 'rtPart', 'RT_N', ro + 'return rtOpen')(new Map(), () => {}, () => {}, (op, tid, o) => sent.push(o.part), () => {}, () => 'priv-u1-zz', () => 'u1', 0)('https://x/', where, {}); return sent[0] };
ok('5. the page: a sign-in window\'s tab gets its part; a part not of that exact form is not used (the account\'s, or a private one\'s)',
  run({signin: 'priv-signin-abc123'}) == 'priv-signin-abc123' && run({signin: 'u1'}) == 'u1' && run({signin: 'priv-signin-../x'}) == 'u1' && run({signin: 'persist:web-u1'}) == 'u1' && run({priv: 1}) == 'priv-u1-zz' && run(null) == 'u1',
  [run({signin: 'priv-signin-abc123'}), run({signin: 'u1'}), run({priv: 1}), run(null)]);
console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
