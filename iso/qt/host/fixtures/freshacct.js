// 1.6.4 (docs/plan-1.6.4.md Part 12, step 2): an lsync body made from rudolfd's copy as it is now (LS.json), the accounts' record
// changed as the page changes it (core25.js pwMake, acct50.js acctNew's id), for fresh164_t.sh.
//   node freshacct.js LS.json full|part OP [ARGS...] > body
// OP: same (only another key changes) | make NAME PW ROLE | remove NAME | role NAME ROLE | pw NAME NEWPW | rename NAME NEW
//     | setup NAME NEW PW (a11y25.js's first account: renamed, its password and an id, in one save)
//     | last NAME (a sign-in's own update) | drop (no record) | legacy NAME PW (the page's older hash: SHA-256 of "bd95:" + PW)
//     | first NAME (moved to the front of the record: oobe65.js's everyday account)
//     | noid (every account's id taken away: accounts from before ids)
// The other key "bd95note" is always set too, so a held record can be told from a refused request.
const {webcrypto: c, createHash} = require('crypto'), fs = require('fs'); const s = c.subtle;
const b64e = u => Buffer.from(u instanceof ArrayBuffer ? new Uint8Array(u) : u).toString('base64'), b64d = x => new Uint8Array(Buffer.from(x, 'base64'));
const bits = async (pw, salt) => s.deriveBits({name: 'PBKDF2', salt: b64d(salt), iterations: 210000, hash: 'SHA-256'}, await s.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']), 256);
const pwMake = async pw => { const sl = b64e(c.getRandomValues(new Uint8Array(16))); const h = 'p2$' + sl + '$' + b64e(await bits(pw, sl)); MADE.push({h, p: pw}); return h };
const MADE = [];   /* (1.6.5: what was made, for accounts/newpw: LS.json.pw, a line each) */
const hsh = pw => createHash('sha256').update('bd95:' + pw).digest('hex');
(async () => {
  const [file, mode, op, ...a] = process.argv.slice(2);
  const L = JSON.parse(fs.readFileSync(file, 'utf8')), data = L.data || {};
  const rec = data.bd95user ? JSON.parse(data.bd95user) : {accts: []}, A = rec.accts || [rec];
  const find = n => { const x = A.find(y => y.n == n); if (!x) throw new Error('no account ' + n); return x };
  let drop = false;
  if (op == 'make') A.push({n: a[0], h: await pwMake(a[1]), r: a[2], id: 'u' + b64e(c.getRandomValues(new Uint8Array(6))).replace(/[^a-z0-9]/gi, ''), ks: 'AAAAAAAAAAAAAAAAAAAAAA=='});
  else if (op == 'remove') A.splice(A.indexOf(find(a[0])), 1);
  else if (op == 'role') find(a[0]).r = a[1];
  else if (op == 'pw') find(a[0]).h = await pwMake(a[1]);
  else if (op == 'legacy') find(a[0]).h = hsh(a[1]);
  else if (op == 'rename') find(a[0]).n = a[1];
  else if (op == 'setup') { const x = find(a[0]); x.n = a[1]; x.h = await pwMake(a[2]); x.id = 'u' + Date.now().toString(36) }
  else if (op == 'last') { const x = find(a[0]); x.last = Date.now(); x.ks = b64e(c.getRandomValues(new Uint8Array(16))) }
  else if (op == 'first') { const x = find(a[0]); A.splice(A.indexOf(x), 1); A.unshift(x) }
  else if (op == 'noid') A.forEach(x => delete x.id);
  else if (op == 'drop') drop = true;
  else if (op != 'same') throw new Error('op ' + op);
  const user = JSON.stringify({accts: A}), note = 'n' + Date.now() + Math.random(), gen = (L.gen || 0) + 1;
  let body;
  if (mode == 'full') { const d = {...data, bd95note: note}; if (drop) delete d.bd95user; else d.bd95user = user; body = {gen, data: d} }
  else { body = {gen, part: 1, set: {bd95note: note}, del: []}; if (drop) body.del.push('bd95user'); else if (op != 'same') body.set.bd95user = user }
  process.stdout.write(JSON.stringify(body)); fs.writeFileSync(file + '.note', note); fs.writeFileSync(file + '.pw', MADE.map(x => JSON.stringify(x) + '\n').join(''));
})().catch(e => { console.error(e.message); process.exit(1) });
