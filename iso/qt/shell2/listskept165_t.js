// 1.6.5 (docs/plan-1.6.5.md Part 16, item 8): on Native every app's window is a page with its own copy of what it read when it opened.
// #1529 mended the notifications' list; the same mistake, a window saving its whole older copy over what another window saved since,
// was also in these, each mended here (Standard's one page saves as before):
//   the apps from last time (bd95sess:ID): every app's window saved its own one app over the desktop's list, every 20 s
//   the system settings (bd95sys): who must use two-step sign-in, the guest account, the lock screen and screen saver
//   Messages (bd95msg:ID, or .rudolf/messages.json on the disk): a message another window copied in from the modem or sent
//                                                                                       node listskept165_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) };
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0];
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }
  const f = path.join(WWW, u); if (fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200); return s.end(fs.readFileSync(f)) }
  s.writeHead(404); s.end() }).listen(8647, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const open = async (ctx, hash) => { const p = await ctx.newPage(); await p.goto('http://127.0.0.1:8647/' + hash);
    await p.waitForFunction(() => typeof sysSave == 'function' && typeof msgSave == 'function' && typeof window.__sessionSave == 'function', null, {timeout: 40000});
    await p.evaluate(() => { USER = {n: 'test', id: 'test', r: 'user'} }); return p };
  const sys = p => p.evaluate(() => JSON.parse(localStorage.getItem('bd95sys') || '{}'));
  const msgs = p => p.evaluate(() => { const d = ld('bd95msg:test', {convs: {}}); return Object.entries(d.convs).map(([k, c]) => k + ':' + c.map(e => e.text + (e.unread ? '*' : '') + (e.state ? '/' + e.state : '')).join(',')).join(' ') });
  const nat = await b.newContext(); await nat.addInitScript(() => { window.webkit = {messageHandlers: {rudolfNative: {postMessage() {}}}} });
  const A = await open(nat, '#app=notepad&w=1'), B = await open(nat, '#app=messages&w=2');
  ok('0. both are windows of the native desktop', await A.evaluate(() => !!ONEAPP && oaOut()) && await B.evaluate(() => !!ONEAPP && oaOut()));
  // the apps from last time
  await A.evaluate(() => { localStorage.setItem('bd95sess:test', JSON.stringify(['paint', 'calc', 'notepad'])); window.__sessionSave() });
  ok("1. an app's window leaves the desktop's apps from last time as the service page saved them", await A.evaluate(() => localStorage.getItem('bd95sess:test')) == '["paint","calc","notepad"]', await A.evaluate(() => localStorage.getItem('bd95sess:test')));
  // the system settings: both windows read them before either changes one
  await A.evaluate(() => { SYSC.mfa = 'all'; SYSC.guest = false; sysSave() });
  await B.evaluate(() => { SYSC.ssmin = 30; sysSave() });
  let s = await sys(A); ok('2. a window\'s older copy keeps another\'s change (two-step sign-in for everyone, no guest) and adds its own', s.mfa == 'all' && s.guest === false && s.ssmin == 30, s);
  await wait(300); const sa = await A.evaluate(() => [SYSC.ssmin, SYSC.mfa]), sb = await B.evaluate(() => [SYSC.ssmin, SYSC.mfa, SYSC.guest]);
  ok('3. each window takes the other\'s saved change as it comes', sa[0] == 30 && sa[1] == 'all' && sb[1] == 'all' && sb[2] === false, {sa, sb});
  await B.evaluate(() => { delete SYSC.mfa; sysSave() }); await A.evaluate(() => { SYSC.lockmin = 5; sysSave() });
  s = await sys(A); ok('4. a setting one window removed stays removed when another saves', s.mfa === undefined && s.lockmin == 5 && s.ssmin == 30 && s.sson !== undefined, s);
  await A.evaluate(() => localStorage.setItem('bd95sys', '{broken')); await A.evaluate(() => { SYSC.ssmin = 15; sysSave() });
  s = await sys(B); ok('5. kept settings that cannot be read do not stop a save', s.ssmin == 15 && s.lockmin == 5, s);
  // Messages: both windows read the conversations before either saves
  await A.evaluate(async () => { MSG.db = null; await msgLoad() }); await B.evaluate(async () => { MSG.db = null; await msgLoad() });
  await A.evaluate(async () => { (MSG.db.convs['+15550100'] = MSG.db.convs['+15550100'] || []).push({dir: 'in', text: 'hello', time: 1000, unread: 1}); await msgSave() });
  await B.evaluate(async () => { (MSG.db.convs['+15550100'] = MSG.db.convs['+15550100'] || []).push({dir: 'out', text: 'hi there', time: 2000, state: 'sent', modem: '0', sms: '7'}); await msgSave() });
  let m = await msgs(A); ok("6. a message one window copied in and one another sent: both kept, in time's order", m == '+15550100:hello*,hi there/sent', m);
  await B.evaluate(async () => { const e = MSG.db.convs['+15550100'].find(x => x.text == 'hi there'); e.state = 'delivered'; await msgSave() });
  await A.evaluate(async () => { MSG.db.convs['+15550100'].forEach(e => delete e.unread); (MSG.db.convs['+15550111'] = []).push({dir: 'in', text: 'second', time: 3000, unread: 1}); await msgSave() });
  m = await msgs(B); ok('7. read stays read, delivered is not put back to sent, a new conversation kept', m == '+15550100:hello,hi there/delivered +15550111:second*', m);
  await A.evaluate(async () => { MSG.db = null; await msgLoad() }); await B.evaluate(async () => { MSG.db = null; await msgLoad() });
  await A.evaluate(async () => { MSG.db.convs['+15550111'].push({dir: 'in', text: 'again', time: 5000, unread: 1}); await msgSave() });
  await B.evaluate(async () => { MSG.db.convs['+15550111'].push({dir: 'in', text: 'again', time: 5400, unread: 1}); await msgSave() });
  m = await msgs(A); ok('8. the same message copied in from the modem by two windows at once is kept once', m == '+15550100:hello,hi there/delivered +15550111:second*,again*', m);
  // a home on the disk: another account signs in while the kept messages are being read
  const sw = await A.evaluate(async () => { const was = [rd, USER, HOME, HD.acct, HOMELOCKED], wrote = []; let mid = null;
    rd = async (p, o) => { if (p.startsWith('home/read?')) { if (mid) mid(); return {arrayBuffer: async () => new TextEncoder().encode('{"v":1,"convs":{}}').buffer} } if (p.startsWith('home/write?')) wrote.push(new URLSearchParams(p.split('?')[1]).get('acct')); return {ok: true} };
    USER = Object.assign({}, USER, {disk: true}); HOME = HOME || 'C:\\'; HOMELOCKED = false; HD.acct = 'test'; const on = hdOn(); MSG.db = null; await msgLoad(); MSG.db.convs['+2'] = [{dir: 'in', text: 'mine', time: 9}];
    mid = () => { USER = {n: 'other', id: 'other', r: 'user', disk: true}; HD.acct = 'other' }; await msgSave(); mid = null;
    let no = ''; try { await msgSave() } catch (e) { no = 'refused' }
    [rd, USER, HOME, HD.acct, HOMELOCKED] = was; MSG.db = null; return [on, wrote.join(','), no].join(' ') });
  ok("9. another account signing in during a save: the messages go to their own account's home, and never to the other's", sw == 'true test refused', sw);
  // Standard: one page
  const std = await b.newContext(), P = await open(std, '');
  const st = await P.evaluate(async () => { window.__sessionSave(); const se = localStorage.getItem('bd95sess:test'); SYSC.ssmin = 20; sysSave(); MSG.db = null; await msgLoad(); MSG.db.convs['+1'] = [{dir: 'in', text: 'x', time: 1, unread: 1}]; await msgSave();
    return [se, JSON.parse(localStorage.getItem('bd95sys')).ssmin, ld('bd95msg:test', {}).convs['+1'][0].text].join(' ') });
  ok('10. Standard: its apps from last time, settings and messages saved as before', st == '[] 20 x', st);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
