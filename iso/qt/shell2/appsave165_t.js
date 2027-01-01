// 1.6.5 Part 27 (the owner, 2027-01-01): what an app saves goes where a person expects it, in every engine (desktop/appsave165.js,
// iso/www/lib/pkgsave.js). The account's folders are on the disk (same_rd.py). No download may start for any of these.
//   NODE_PATH=... node appsave165_t.js   [SVW_PORT=8612] [SVW_BROWSER=webkit]
const pw = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const ROOT = path.resolve(__dirname, '../../..'), PORT = +(process.env.SVW_PORT || 8612), BASE = 'http://127.0.0.1:' + PORT, ENG = process.env.SVW_BROWSER || 'chromium';
const wait = ms => new Promise(r => setTimeout(r, ms));
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(JSON.stringify(d)).slice(0, 700) : '')) };
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'svw65-'));
cp.execFileSync('node', [path.join(ROOT, 'iso/qt/host/fixtures/deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]);
const DH = path.join(D, 'dh', 'uAnnA1b2'); for (const k of ['Documents', 'Music', 'Pictures', 'Videos', 'Downloads', 'Documents/Songs']) fs.mkdirSync(path.join(DH, k), {recursive: true});
fs.writeFileSync(path.join(DH, 'Music', 'old.mp3'), 'old'); fs.writeFileSync(path.join(DH, 'Documents', 'a.txt'), 'a'); fs.writeFileSync(path.join(DH, 'Documents', 'Songs', 'b.txt'), 'b');
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw;
fs.writeFileSync(path.join(D, 'diskhome'), '');   /* (the account's home is on the disk) */
/* the package's page as rudolfd answers it: its policy, and the script at the start of its head (rudolfd.c serve_fd_x) */
const RUDC = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd.c'), 'utf8'), CSP = (RUDC.match(/Content-Security-Policy: (sandbox allow-scripts[^\\]*)\\r\\n/) || [])[1];
const PS = ((RUDC.match(/static const char PS\[\] = "(.*?)";/) || [])[1] || '').replace(/\\"/g, '"');
const APP = `<!doctype html><html><head><meta charset=utf-8><title>Sequencer</title></head><body><a id=l>x</a><script>
window.said=[];function dl(t,n,ty){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:ty}));a.download=n;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},10)}
addEventListener('message',e=>{const m=e.data;if(m.go)dl(m.t,m.go,m.ty);if(m.data)Object.assign(document.createElement('a'),{href:'data:text/plain;base64,aGk=',download:m.data}).click();if(m.api)window.rudolfSave(new Blob(['x']),m.api).then(r=>parent.postMessage({apisaid:r},'*'))});</script></body></html>`;
const RD = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore', cwd: ROOT});
const disk = k => fs.existsSync(path.join(DH, k)) ? fs.readdirSync(path.join(DH, k)).sort() : [];
const until = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(120) } return false };
(async () => {
  try {
    for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(200) } }
    const br = await pw[ENG].launch(ENG == 'chromium' ? {args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests']} : {}); const ctx = await br.newContext({viewport: {width: 1500, height: 950}, timezoneId: 'UTC'});
    await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    await ctx.route(/\/pkg\/rudolf-sequencer\/www\/index\.html/, r => r.fulfill({status: 200, headers: {'content-type': 'text/html', 'access-control-allow-origin': '*', 'content-security-policy': CSP}, body: APP.replace('<head>', '<head>' + PS)}));
    await ctx.route(/\/api\/pkg\/status/, r => r.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({ok: true, installed: [{name: 'rudolf-sequencer', kind: 'webapp', title: 'Sequencer', icon: '🎹', version: '1', mounted: true, signed: 'library'}], available: [], sources: []})}));
    const p = await ctx.newPage(); const errs = [], dls = []; p.on('pageerror', e => errs.push(e.message)); p.on('download', d => dls.push(d.suggestedFilename()));
    await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
    await wait(700); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
    await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(1500);
    const ev = (f, a) => p.evaluate(f, a);
    await ev(() => { window.__n = []; const n = notify; notify = (t, b, o) => { __n.push(t + ': ' + b); return n(t, b, o) }; window.__api = []; addEventListener('message', e => { if (e.data && e.data.apisaid) __api.push(e.data.apisaid) }) });
    ok('1. rudolfd starts a package\'s page with the desktop\'s own script', /src="\/lib\/pkgsave\.js"/.test(PS) && CSP && !/same-origin/.test(CSP), [PS, CSP]);
    await ev(() => pkgOpen('rudolf-sequencer')); await p.waitForSelector('iframe[src^="/pkg/rudolf-sequencer"]', {state: 'attached'}); await wait(1200);
    const app = m => ev(m => document.querySelector('iframe[src^="/pkg/"]').contentWindow.postMessage(m, '*'), m);
    const bar = () => ev(() => { const b = document.querySelector('.xpk'); if (!b) return null; const w = b.closest('.win'); return {t: w.querySelector('.tb .t').textContent, ad: w.querySelector('.ad').value, nm: b.querySelector('.xpk-nm').value, note: (b.querySelector('.xpk-note') || {}).textContent || ''} });
    const ask = async () => (await until(async () => !!(await bar()), 6000)) ? (await wait(500), await bar()) : null, press = s => ev(s => document.querySelector('.xpk ' + s).click(), s), gone = () => until(async () => !(await bar()));
    const mode = n => ev(n => svj(svwK(), n), n), said = () => ev(() => __n.splice(0).join(' | '));
    /* 1: ask */
    await app({go: 'First-steps.mp3', t: 'ID3song', ty: 'audio/mpeg'}); let a = await ask();
    ok('2. as it comes, a song from Sequencer: File Explorer\'s Save window for Sequencer, in Music, with its name', a && /Sequencer/.test(a.t) && /MUSIC/i.test(a.ad) && a.nm == 'First-steps.mp3', a);
    await press('.xpk-ok'); await gone();
    ok('3. it is on the disk in Music, its name as the app wrote it, whole', await until(() => disk('Music').includes('First-steps.mp3')) && fs.readFileSync(path.join(DH, 'Music', 'First-steps.mp3'), 'latin1') == 'ID3song', disk('Music'));
    ok('4. a notice says where', /Saved: First-steps\.mp3 is in Music/.test(await said()));
    await app({go: 'pic.png', t: 'x', ty: 'image/png'}); a = await ask(); ok('5. a picture of the same app starts in Pictures, not where its song went', a && /PICTURES/i.test(a.ad), a);
    await press('.xpk-c'); await gone(); ok('6. cancelled: nothing is saved', !disk('Pictures').length && !/Saved/.test(await said()), disk('Pictures'));
    await app({api: 'x.mp3'}); a = await ask(); await press('.xpk-c'); await until(async () => (await ev(() => __api.length)) > 0); ok('7. an app that asks itself is told "cancelled"', (await ev(() => __api[0])) == 'cancelled', await ev(() => __api));
    await ev(() => xpickMemoSet('sequencer \u00b7 music', 'save', homePath('DOCUMENTS').concat(Object.keys(node(homePath('DOCUMENTS'))).find(k => /songs/i.test(k)))));
    await app({go: 'two.mp3', t: '2', ty: 'audio/mpeg'}); a = await ask(); ok('8. asked again: the folder this app last saved a song into', a && /songs/i.test(a.ad), a); await press('.xpk-c'); await gone();
    /* 2: by kind */
    await mode(2); await said();
    await app({go: 'two.mp3', t: '2', ty: 'audio/mpeg'}); await app({go: 'First-steps.mp3', t: 'again', ty: 'audio/mpeg'}); await app({go: 'p.png', t: 'x', ty: 'image/png'}); await app({go: 'v.webm', t: 'x', ty: 'video/webm'}); await app({data: 'n.txt'});
    await until(() => disk('Documents').includes('n.txt') && disk('Videos').includes('v.webm'), 20000);
    ok('9. "Save it in the folder that fits": Music, Pictures, Videos and Documents, without a question', !(await bar()) && disk('Music').includes('two.mp3') && disk('Pictures').includes('p.png') && disk('Videos').includes('v.webm') && disk('Documents').includes('n.txt'), [disk('Music'), disk('Pictures'), disk('Videos'), disk('Documents')]);
    ok('10. a song of a name that is there already: kept beside it, the old one as it was', disk('Music').includes('First-steps (2).mp3') && fs.readFileSync(path.join(DH, 'Music', 'First-steps.mp3'), 'latin1') == 'ID3song', disk('Music'));
    await app({go: 'game-save.json', t: '{}', ty: 'application/json'}); a = await ask(); ok('11. a game\'s save fits no folder: asked', a && a.nm == 'game-save.json', a); await press('.xpk-c'); await gone();
    await said(); await ev(() => { const o = document.createElement('div'); o.className = 'rmodal'; o.id = 'rk'; document.body.appendChild(o); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['key'], {type: 'text/plain'})); a.download = 'Rudolf OS recovery key.txt'; a.click() });
    a = await ask(); ok('12. a recovery key is asked about, with why, whatever is chosen', a && a.nm == 'Rudolf OS recovery key.txt' && /USB drive/.test(a.note) && await ev(() => { const b = document.querySelector('.xpk-ok'), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + 9, r.top + 9)) && getComputedStyle(rk).visibility == 'hidden' }), a); await press('.xpk-ok'); await gone();
    ok('13. and the folder it went to is not remembered; the dialog it was asked from is back', await ev(() => { const v = getComputedStyle(rk).visibility; rk.remove(); return v == 'visible' }) && await until(() => disk('Documents').includes('Rudolf OS recovery key.txt')) && !(await ev(() => JSON.stringify(xpickMemo()))).match(/rudolf os|recovery/i), [disk('Documents'), await ev(() => xpickMemo())]);
    await said(); await ev(() => { launch('paint') }); await wait(900); await ev(() => [...document.querySelectorAll('.win')].at(-1).querySelector('.ex').click());
    ok('14. Paint\'s Export PNG: in Pictures', await until(() => disk('Pictures').includes('picture.png')), disk('Pictures'));
    await ev(() => { saveOut('Book1.xlsx', new Blob(['x']), '') }); ok('15. a table of Rudolf\'s own apps (saveOut): in Documents, its capitals kept', await until(() => disk('Documents').includes('Book1.xlsx')), disk('Documents'));
    await ev(() => { saveOut('First-steps.mp3', new Blob(['x']), '', {ask: 1}) }); a = await ask(); ok('16. File Explorer\'s own Download asks where the copy goes', !!a, a); await press('.xpk-c'); await gone();
    /* 3: the first time */
    await mode(3); await ev(() => svj(xpickK(), {})); await app({go: 'c.mp3', t: '1', ty: 'audio/mpeg'}); a = await ask(); await press('.xpk-ok'); await gone(); await until(() => disk('Music').includes('c.mp3'));
    await app({go: 'd.mp3', t: '1', ty: 'audio/mpeg'}); ok('17. "Ask the first time": asked once, then saved there', a && await until(() => disk('Music').includes('d.mp3')) && !(await bar()), [a, disk('Music')]);
    await app({go: 'evil.exe', t: 'MZ', ty: 'application/octet-stream'}); a = await ask(); await press('.xpk-ok'); await gone(); await wait(600); ok('18. a program file is refused as before', /Not saved: evil\.exe/.test(await said()) && !disk('Documents').includes('evil.exe'));
    await app({go: '../../x?y.mp3', t: '1', ty: 'audio/mpeg'}); ok('19. a name cannot lead out of its folder', await until(() => disk('Music').some(n => /x_y\.mp3$/.test(n))), disk('Music'));
    await mode(1); await ev(() => { for (let i = 0; i < 6; i++) document.querySelector('iframe[src^="/pkg/"]').contentWindow.postMessage({go: 's' + i + '.mp3', t: '1', ty: 'audio/mpeg'}, '*') }); let asks = 0; while (await ask()) { asks++; await press('.xpk-c'); await gone(); await wait(200); if (asks > 8) break }
    ok('20. an app that saves over and over: three questions, one after another, no more', asks == 3, asks);
    await ev(() => window.postMessage({rudolfSave: 1, id: 1, name: 'z.mp3', blob: new Blob(['x'])}, '*')); await wait(700); ok('21. a message from anything but an app\'s frame is ignored', !(await bar()));
    /* Settings */
    await ev(() => settings('stor')); await p.waitForSelector('.svws', {timeout: 15000});
    await p.selectOption('.svws', '2'); ok('22. Settings \u203a Storage and backup: the drop-down, three choices, kept for the account', (await ev(() => [document.querySelectorAll('.svws option').length, svwMode(), svwK().includes(uid()), (document.querySelector('.svws').closest('.svw65').previousElementSibling || {}).className])).join() == '3,2,true,tra56', await ev(() => [svwMode(), svwK()]));
    ok('23. nothing went into Downloads, and no download was started', !disk('Downloads').length && !dls.length, [disk('Downloads'), dls]);
    await ev(() => { const a = document.createElement('a'); a.href = '/lib/pkgsave.js'; a.download = 'site.js'; a.click() }); ok('24. a link to an address, not a file of the page\'s own, downloads as before', await until(() => dls.includes('site.js')), dls);
    ok('25. no page errors', !errs.length, errs);
    await br.close();
  } catch (e) { ok('the test ran to its end', false, e.stack) }
  RD.kill(); fs.rmSync(D, {recursive: true, force: true}); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})();
