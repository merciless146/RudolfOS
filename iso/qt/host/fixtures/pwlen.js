// 1.6.5 (docs/plan-1.6.5.md Part 9, item 1): the page's rule for a new password (desktop/pwlen65.js) and rudolfd's and the native
// Settings' (iso/sys/rudolf-pwlen.h, compiled: argument 1) on the same list: how many characters, long enough or not, the hint's word;
// and the count against what the browser itself calls a character (Intl.Segmenter).   node pwlen.js PROGRAM
const fs = require('fs'), vm = require('vm'), path = require('path'), cp = require('child_process');
const X = {RD: null, S: {}, window: {}, document: {}, console}; X.window = X; vm.createContext(X);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../../../desktop/pwlen65.js'), 'utf8') + ';this.F={pwChars,pwLong,pwHint,PW_SAY,PW_SHORT}', X); const F = X.F;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
// [password, characters as a person counts them, the account's name, the hint: 0 too short, 1 weak, 2 fair, 3 good, 4 strong]
const woman = '\u{1F469}\u200D\u{1F4BB}', fam = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}', L = [
  ['', 0, '', 0], ['abcdefg', 7, '', 0], ['mkptgxw', 7, '', 0], ['mkptgxwa', 8, '', 1], ['        ', 8, '', 1], ['Summer26', 8, '', 2],
  ['contraseñ', 9, '', 2], ['e\u0301'.repeat(7), 7, '', 0], ['e\u0301'.repeat(8), 8, '', 1], ['é'.repeat(7), 7, '', 0], ['ñandúes', 7, '', 0], ['ñandúes!', 8, '', 2],
  [woman.repeat(7), 7, '', 0], [woman.repeat(8), 8, '', 1], [fam + 'abcdefg', 8, '', 1], [fam + 'abcdef', 7, '', 0], ['\u{1F44D}\u{1F3FD}abcdef', 7, '', 0], ['\u{1F1E9}\u{1F1EA}\u{1F1EB}\u{1F1F7}\u{1F1EA}\u{1F1F8}abcd', 7, '', 0],
  ['\u{1F1E9}\u{1F1EA}\u{1F1EB}\u{1F1F7}\u{1F1EA}\u{1F1F8}abcde', 8, '', 1], ['\u2764\uFE0Fabcdef', 7, '', 0], ['\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}abcdef', 7, '', 0],
  ['비밀번호입니다', 7, '', 0], ['비밀번호입니다요', 8, '', 1], ['비밀번호입니다'.normalize('NFD'), 7, '', 0], ['비밀번호입니다요'.normalize('NFD'), 8, '', 1],
  ['パスワードです', 7, '', 0], ['ハ\u309Aスワード長い', 7, '', 0], ['パスワード長いよ', 8, '', 1], ['密码密码密码密码', 8, '', 1], ['надёжный', 8, '', 1], ['наде\u0308жный', 8, '', 1],
  ['password', 8, '', 1], ['Password1', 9, '', 1], ['12345678', 8, '', 1], ['qwertyuiop', 10, '', 1], ['aaaaaaaaaaaaaaaaaaaaaa', 22, '', 1], ['abcabcabcabcabcabcabc', 21, '', 1],
  ['annabelle77', 11, 'Annabelle', 1], ['annabelle77', 11, '', 2], ['iloveyou2', 9, '', 1], ['admin1234', 9, '', 1],
  ['correct horse battery', 21, '', 4], ['horse battery', 13, '', 3], ['river lamp stone', 16, '', 4], ['Tr0ub4dor&3', 11, '', 3], ['xK9#mQ2$vL7!', 12, '', 4], ['a'.repeat(300), 300, '', 1], ['e\u0301x'.repeat(200), 400, '', 1]];
const inp = L.map(x => Buffer.from(x[0]).toString('hex') + '\t' + x[2]).join('\n') + '\n';
const out = cp.execFileSync(process.argv[2], {input: inp}).toString().trimEnd().split('\n').map(l => { const m = /^(\d+) (\d) (.*)$/.exec(l); return m ? [+m[1], +m[2], m[3]] : null });
const seg = new Intl.Segmenter('en', {granularity: 'grapheme'});
const bad = (f) => L.map((x, i) => [x, i]).filter(([x, i]) => !f(x, i)).map(([x, i]) => [x[0].slice(0, 40), F.pwChars(x[0]), F.pwHint(x[0], x[2]), out[i]]);
let b = bad(x => F.pwChars(x[0]) == x[1]); ok(`1. the page counts as a person does (${L.length} passwords: accents typed apart, Korean, Japanese, flags, emoji of several parts)`, !b.length, b);
b = bad(x => [...seg.segment(x[0])].length == x[1]); ok('2. ...as the browser\'s own idea of a character does', !b.length, b);
b = bad((x, i) => out[i] && out[i][0] == x[1]); ok('3. rudolfd counts the same', !b.length, b);
b = bad(x => F.pwLong(x[0]) == (x[1] >= 8)); ok('4. seven refused, eight kept', !b.length, b);
b = bad(x => F.pwHint(x[0], x[2]) == x[3]); ok('5. the hint: too short, weak (also a common word, the keyboard\'s rows, the account\'s own name), fair, good, strong', !b.length, b);
b = bad((x, i) => out[i] && out[i][1] == F.pwHint(x[0], x[2]) && out[i][2] == F.PW_SAY[out[i][1]]); ok('6. ...the native Settings\' the same, in the same words', !b.length, b);
// a few thousand made up, of every kind: the two never disagree (a password the page takes and rudolfd refuses would be a dead end)
const bits = ['a', 'Z', '7', ' ', '-', 'q', 'w', 'é', 'e\u0301', 'ß', '한', '\u1112\u1161\u11AB', '\u{1F600}', woman, fam, '\u{1F1E9}\u{1F1EA}', '\u{1F1E9}', '\u200D', '\uFE0F', '\u0301', 'ก\u0E33', 'pass', 'word', '日', '\u{1F44D}\u{1F3FB}'];
let sd = 7; const rnd = n => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) % n, M = [];
for (let i = 0; i < 4000; i++) { let s = ''; for (let k = rnd(14); k >= 0; k--) s += bits[rnd(bits.length)]; M.push(s) }
const o2 = cp.execFileSync(process.argv[2], {input: M.map(x => Buffer.from(x).toString('hex') + '\t').join('\n') + '\n'}).toString().trimEnd().split('\n');
const d = M.filter((x, i) => o2[i].split(' ').slice(0, 2).join(' ') != F.pwChars(x) + ' ' + F.pwHint(x, '')); ok('7. 4000 more, made up: the page and rudolfd never disagree', !d.length, [d.length, d.slice(0, 3)]);
ok('8. rudolfd refuses in the page\'s own words', fs.readFileSync(path.join(__dirname, '../../../sys/rudolf-pwlen.h'), 'utf8').includes('#define PW_MIN_SAY "' + F.PW_SHORT + '"'));
console.log(`pwlen165: ${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
