// 1.6.0 (plan Part 12): the state same_t.js draws with both engines: the fixture's storage (fixtures/deskls.js) with Ann
// and Bob, Ann signed in last, her pinned apps, and each case's settings over the base ones.   (a module of same_t.js)
const fs = require('fs'), path = require('path');
const ACCT = 'uAnnA1b2';
const BASESET = {bs: 'solid', b1: '#1e3a5f', b2: '#000080', tb: 'bottom', accent: '#2563eb', h24: false, df: 'mdy', tz: 'UTC', icons: 'rudolf'};
let GEN = 1000, LS0 = null;
// (1.6.5, track A2 item 16) Light and dark follow the sun by default (S.dm 'auto': dynResolve, by the clock). Chromium's side runs at
// the test's 09:41 UTC (Playwright's clock); Native's only with faketime (same_t.sh's SAME_FAKETIME). Without it Native ran on the real
// clock and drew the page dark after sunset (about 17:00 to 07:00 UTC at the test's place) while Chromium's stayed light: 83 to 93 % of
// the pixels "different" on GitHub at night. So without faketime a case that leaves dm unset gets what 'auto' gives at 09:41: light.
const NOFT = !process.env.SAME_FAKETIME;
function base(D) {
  const ls = JSON.parse(fs.readFileSync(path.join(D, 'ls.base.json')));
  const u = JSON.parse(ls.data.bd95user); u.accts = u.accts.filter(a => a.n == 'Ann' || a.n == 'Bob'); u.accts.forEach(a => a.last = a.n == 'Ann' ? 3000 : 1000); ls.data.bd95user = JSON.stringify(u);
  ls.data['bd95pins:' + ACCT] = JSON.stringify(['explorer', 'notepad', 'calc', 'settings']);
  ls.data['bd95notif:' + ACCT] = JSON.stringify([]);
  return ls;
}
// write DIR/ls.json: the base state with SET's settings (and MORE: other keys of the storage)
function state(D, set, more) {
  if (!fs.existsSync(path.join(D, 'ls.base.json'))) fs.copyFileSync(path.join(D, 'ls.json'), path.join(D, 'ls.base.json'));
  if (!LS0) LS0 = base(D);
  const ls = JSON.parse(JSON.stringify(LS0)); let g = 0; try { g = +JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).gen || 0 } catch (e) {} ls.gen = Math.max(g, ++GEN) + 1; const s = Object.assign({}, BASESET, NOFT ? {dm: 'light'} : {}, process.env.SAME_COMPOS ? {compos: true} : {}, set || {});   /* (1.6.5 Part 13: SAME_COMPOS=1, every case with Native's compositor on) */
  ls.data['bd95set:' + ACCT] = ls.data.bd95set = JSON.stringify(s);
  for (const k in (more || {})) ls.data[k] = JSON.stringify(more[k]);
  try { const T = JSON.parse(fs.readFileSync(path.join(D, 'tm'))); for (const k in (T._ls || {})) if (!(k in (more || {}))) ls.data[k] = JSON.stringify(T._ls[k]) } catch (e) {}   // (settings_rd.json's _ls: the page's storage for a page's stand-in data, Apps' lists)
  const tmp = path.join(D, 'ls.json.' + process.pid + '.t'); fs.writeFileSync(tmp, JSON.stringify(ls)); fs.renameSync(tmp, path.join(D, 'ls.json'));   // (a name of its own: the stand-in rudolfd writes ls.json too, when a page saves)
}
module.exports = {state, ACCT, BASESET};
if (require.main === module) state(process.argv[2], JSON.parse(process.argv[3] || '{}'), JSON.parse(process.argv[4] || '{}'));
