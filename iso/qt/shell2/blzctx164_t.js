// 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)", improvement 12; desktop/blzctx164.js): long chats, and only the
// log lines about a message. In the desktop page (iso/www/index.html, built by build19.py) in Chromium, on Standard and on the
// native desktop's app window (#app=blitzen), with a stand-in rudolfd and a stand-in engine that refuses, as llama-server does,
// a request longer than 8192 tokens (counted at 3.6 characters a token; at 2.6 when a chat says DENSE).
//   node blzctx164_t.js [CHROME]     (port 8615, or BLZCTX_PORT)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || d === undefined ? '' : ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700))) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2', '.json': 'application/json'};
const PORT = +process.env.BLZCTX_PORT || 8615, URL0 = 'http://127.0.0.1:' + PORT + '/'; const M = {asked: [], refused: 0};
const now = Math.floor(Date.now() / 1000), H = (n, k, m) => JSON.stringify({t: now - n, k, m});
const HEALTH = [H(500, 'account', "This account's folder has more than 200,000 files and folders, so File Explorer shows only part of the largest folders in it"), H(400, 'network', 'connected to the network (Home-5G)'), H(300, 'memory', 'closed a page of 1882 MB to free memory')].join('\n');
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), bs = [];
  q.on('data', d => bs.push(d)); q.on('end', () => { const J = (o, c = 200) => { s.writeHead(c, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0' + (M.engine ? ',engine:"native"' : '') + '};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => J({ok: true, events: []}), 20000);
    if (u == '/api/desktop/session') return M.session ? J(M.session) : J({ok: false, error: 'no native session'}, 404);
    if (u == '/api/ai/status') return J({ok: true, installed: true, persistent: true, cpu: 2, model: 'stand-in', loaded: true});
    if (u == '/api/ai/know/search') return J({ok: true, items: []});
    if (u == '/api/ai/guard') return J({ok: false}, 404);
    if (u == '/api/ai/facts') return J({ok: true, version: '1.6.4', uptime: 900, health: HEALTH, rudolfd: 'rudolfd: listening\ndownloads: open /home/x/Downloads/setup.deb: not found\n'});
    if (u == '/api/ai/chat') { const m = JSON.parse(Buffer.concat(bs).toString()).messages, all = m.map(x => x.content).join(''), t = Math.ceil(all.length / (/DENSE/.test(all) ? 2.6 : 3.6));
      if (t > 8192) { M.refused++; return J({error: {code: 400, message: `the request exceeds the available context size, try increasing it (${t} tokens)`, type: 'exceed_context_size_error'}}, 400) }
      M.asked.push(m); s.writeHead(200, {'content-type': 'text/event-stream'}); s.write('data: ' + JSON.stringify({choices: [{delta: {content: 'Reply ' + M.asked.length + '.'}}]}) + '\n\n'); s.write('data: [DONE]\n\n'); return s.end() }
    if (u.startsWith('/api/')) return J({ok: true});
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1200, height: 860}});
  const errs = []; const watch = p => p.on('pageerror', e => { if (/blz|Blitzen|bz[A-Z]/i.test(e.stack || e.message)) errs.push(String(e.message).slice(0, 200)) });
  let p = await ctx.newPage(); watch(p); await p.goto(URL0); await p.waitForFunction(() => typeof blitzenApp == 'function' && typeof acctNew == 'function', null, {timeout: 40000});
  const acct = await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');fsSave();fsFlush();await new Promise(r=>setTimeout(r,800));{const o=document.getElementById('login');o&&o.remove()}
    const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');return {id:a.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW)}})()`);
  M.session = {ok: true, id: acct.id, n: 'Ann', r: 'admin', pk: acct.pk, fk: acct.fk};
  const until = async (f, t) => { const e = Date.now() + (t || 30000); while (Date.now() < e) { if (await p.evaluate(f).catch(() => 0)) return true; await new Promise(r => setTimeout(r, 150)) } return false };
  for (const mode of ['Standard', 'Native']) {
    if (mode == 'Native') { await p.close(); M.engine = 'native'; p = await ctx.newPage(); watch(p); await p.goto(URL0 + '#app=blitzen') }
    else await p.evaluate('blitzenApp()&&1');
    const N = n => mode + ': ' + n;
    if (!await until("[...BLZ.wins].some(w=>w.blz)")) { ok(N('Blitzen opens'), false); continue }
    const ask = async (q, c, name) => { M.asked.length = 0; M.refused = 0; await p.evaluate(async ([q, c, n]) => { const w = [...BLZ.wins].find(w => w.blz); await w.blz.ask(q, c ? {context: c, contextName: n} : {}); return 1 }, [q, c || null, name || '']);
      return {m: M.asked.at(-1) || [], refused: M.refused, err: await p.evaluate("[...document.querySelectorAll('.blzerr')].map(x=>x.textContent).join('|')")} };
    const fresh = () => p.evaluate("(()=>{const w=[...BLZ.wins].find(w=>w.blz);w.el.querySelector('.blznew').click();return 1})()");
    const L = m => m.slice(1), J = m => L(m).map(x => x.content).join('\n');
    // 1. a short chat is sent as it was
    await fresh(); await ask('Good morning, I use an HP desktop.'); let r = await ask('And what is a taskbar?');
    ok(N('1. a short chat is sent whole and unchanged'), L(r.m).length == 3 && L(r.m)[0].content == 'Good morning, I use an HP desktop.' && !/Earlier in this chat/.test(J(r.m)), L(r.m));
    // 2. what was said first is still known after many questions
    for (let i = 1; i <= 9; i++) await ask('Question number ' + i + ' about colours?'); r = await ask('Which computer do I use?');
    ok(N('2. after eleven questions, what was said first is still sent, as a line of the person\'s own'), /Earlier in this chat I said[\s\S]*HP desktop/.test(J(r.m)) && L(r.m).at(-1).content == 'Which computer do I use?', L(r.m).slice(0, 2));
    ok(N('3. ...at most 13 messages, the person\'s first, and Blitzen\'s and the person\'s take turns'), L(r.m).length <= 13 && L(r.m).every((x, i) => x.role == (i % 2 ? 'assistant' : 'user')), L(r.m).map(x => x.role));
    // 4. long files in one chat
    await fresh(); const f1 = 'ALPHA line of the first file.\n'.repeat(330), f2 = 'BRAVO line of the second file.\n'.repeat(330);
    await ask('What is in this?', f1, 'ONE.TXT'); r = await ask('And in this?', f2, 'TWO.TXT');
    ok(N('4. two long files in one chat: the second question is answered, not refused'), r.refused == 0 && !r.err && L(r.m).length, r);
    ok(N('5. ...the newest file whole; the older one cut short, its marks kept'), J(r.m).split('BRAVO').length == 331 && J(r.m).split('ALPHA').length < 40 && /characters left out/.test(J(r.m)) && (J(r.m).match(/<<untrusted data: /g) || []).length == (J(r.m).match(/<<end of untrusted data: /g) || []).length, J(r.m).length);
    r = await ask('Which one says BRAVO?'); ok(N('6. ...and a question after them still has the newest file whole'), r.refused == 0 && !r.err && J(r.m).split('BRAVO').length > 325, [r.err, J(r.m).length]);
    // 7. one file longer than Blitzen can hold
    await fresh(); r = await ask('Summarize this', 'START ' + 'CHARLIE words go here. '.repeat(1800) + ' FINISH', 'BIG.TXT');
    ok(N('7. a file too long to hold is cut in its middle: the question, its start, its end and its marks stay'), r.refused == 0 && !r.err && /^Summarize this\n/.test(L(r.m)[0].content) && /START/.test(J(r.m)) && /FINISH/.test(J(r.m)) && /<<end of untrusted data: BIG\.TXT>>$/.test(L(r.m)[0].content) && /characters left out/.test(J(r.m)), [r.err, J(r.m).slice(0, 200)]);
    // 8. text that takes more tokens than reckoned
    await fresh(); r = await ask('Read this', 'DENSE ' + '{"a":1},'.repeat(3000), 'D.JSON');
    ok(N('8. when the engine still says it is too long, it is asked once more with less, and answers'), r.refused == 1 && !r.err && M.asked.length == 1, [r.refused, r.err]);
    // 9. a chat's kept file is whole: only what is sent is shortened
    ok(N('9. the chat itself keeps everything the person gave'), await p.evaluate("[...BLZ.wins].find(w=>w.blz).blz.chat.msgs[0].content.split('{\"a\":1}').length") == 3001);
  }
  // the ⚡ Why? button: only the lines about the message
  const why = async (what, detail) => { await p.evaluate(([w, d]) => { document.querySelectorAll('.rmodal').forEach(o => o.remove()); bzWhy(w, {detail: d}); return 1 }, [what, detail]); await until("!!document.querySelector('.bzrev')");
    const t = await p.evaluate("[...document.querySelectorAll('.bzrev .bzparts > div')].map(d=>d.querySelector('b').textContent+'\\n'+d.querySelector('pre').textContent).join('\\n')"); await p.evaluate("(()=>{document.querySelector('.bzrev .no').click();return 1})()"); return t };
  let w = await why('Emu — GAME (USA).TAR.GZ is a GZ archive, not a game file. The archives Emu opens are ZIP, RAR and 7-Zip files.', 'Emu\nGAME (USA).TAR.GZ is a GZ archive, not a game file.');
  ok('10. Why? on Emu\'s message: the account\'s 200,000 files and the closed page are not given as its cause', /What failed/.test(w) && !/200,000/.test(w) && !/1882 MB/.test(w) && /No line in the logs is about this message/.test(w), w);
  w = await why('Download not found — setup.deb could not be opened', 'Download not found\nsetup.deb could not be opened');
  ok('11. Why? on a download: its own log line is given, the others are not', /setup\.deb: not found/.test(w) && !/200,000/.test(w), w);
  ok('12. the diagnosis is told that the message\'s own reason is the cause', await p.evaluate("/that is the cause/.test(BLZ_PACKS.diag)&&/Never tell the person to run commands/.test(BLZ_PACKS.diag)"));
  ok('13. no error of Blitzen\'s in the page', !errs.length, errs);
  await b.close(); srv.close(); srv.closeAllConnections && srv.closeAllConnections(); console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('ERROR', e.stack); process.exit(1) });
