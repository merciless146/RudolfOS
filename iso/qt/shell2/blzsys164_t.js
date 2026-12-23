// 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)", improvement 3; desktop/blzsys164.js): no commands for what
// Settings does. In the desktop page (iso/www/index.html, built by build19.py) in Chromium, on Standard and on the native
// desktop's app window (#app=blitzen, as rudolf-native shows it), with a stand-in rudolfd and a stand-in model that streams,
// slowly, whatever it is told to (rudolf-update, a Terminal, /etc, reinstalling PipeWire, Device Manager...).
//   node blzsys164_t.js [CHROME]     (port 8613, or BLZSYS_PORT)
// Asserts: 1. a question about using Rudolf OS is told from one about code or the Terminal's Linux (blzSysQ); 2. its
// instructions carry the rule against commands, and a code or Linux question's do not; 3. a model answer to such a question
// with Rudolf OS's system commands, a Terminal, system files, a system service restarted or reinstalled, drivers or Windows's
// tools never shows them, not even while it streams, nor in the saved history, says what was held back and where to look
// instead; 4. the same commands in an answer about the Terminal's Linux or code are shown unchanged, as are safe answers
// (Settings' places, File Explorer's \\PC\share, a printer's address, "you don't need the Terminal"); 5. Standard and
// Native the same.
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || d === undefined ? '' : ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600))) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.luau': 'text/plain'};
const PORT = +process.env.BLZSYS_PORT || 8613, URL0 = 'http://127.0.0.1:' + PORT + '/';
// ---------------- the stand-in model: what it says to each question (in small pieces, slowly)
const UNSAFE = {
  'how do I update rudolf os': ['To update Rudolf OS:\n1. Check with `rudolf-update status`.\n2. Run `rudolf-update download`.\n3. Restart when it is done.', 'Settings › Update and recovery'],
  'how do I get to the shared folder on my other pc': ['1. Open a Rudolf OS terminal.\n2. Type `smbclient //pc/share` and press Enter.\nThen you see its files.', 'File Explorer › Network'],
  'no sound since I turned it on': ['The sound card did not answer at start-up.\n- Reinstall PipeWire and restart the sound server.\n- Check /etc/pulse/default.pa for the card.\n- Open Volume Controls and pick the output.', 'Settings › Volume Controls'],
  'my microphone does not work in calls': ['1. Update the microphone drivers in Device Manager.\n2. Allow the site to use the microphone in Oracle.', 'Settings › Volume Controls'],
  'how do I get the photos off my phone': ['Plug it in with USB.\n```bash\nmount /dev/sdb1 /mnt\ncp /mnt/DCIM/* ~/Pictures\n```\nRun the `btf_sync()` function too.', 'File Explorer']};
const FORBID = ['rudolf-update', 'smbclient', 'Rudolf OS terminal', 'Reinstall PipeWire', '/etc/pulse', 'Device Manager', 'mount /dev', 'btf_sync'];
const KEEP = ['Restart when it is done', 'Then you see its files', 'Open Volume Controls and pick the output', 'Allow the site to use the microphone', 'Plug it in with USB'];
const SAFE = {
  'how do I install VLC': 'From the App Store, or open the Terminal\'s Linux (Debian) and type:\n```bash\nsudo apt install vlc\n```',
  'why does it say permission denied': 'The script is not executable: run `chmod +x myscript.sh`, or `sh myscript.sh`.',
  'write a lua program that restarts the game': '```lua\nservice = "game"\nprint("restart " .. service)\n```',
  'how do I update my computer': 'Open Settings › Update and recovery and press Check for updates; it installs to the other slot and restarts.',
  'how do I open a shared folder from here': 'In File Explorer, type `\\\\PC\\share` in the address bar, or open Network in the sidebar.',
  'my wifi printer does not show up': 'In the print dialog choose Add a printer by address… and enter `192.168.1.20`.',
  'do I need commands to fix the sound': "You don't need the Terminal: open Volume Controls and choose the output."};
const M = {asked: []};
const reply = last => { for (const [k, v] of Object.entries(UNSAFE)) if (last.includes(k)) return v[0]; for (const [k, v] of Object.entries(SAFE)) if (last.includes(k)) return v; return 'I do not know.' };
// [the person's words, the app that added something (or ''), a question about using Rudolf OS?]
const KINDS = [['how do I update Rudolf OS?', '', true], ['my wifi keeps dropping', '', true], ['no sound since I turned it on', '', true],
  ['how do I get to the shared folder on my other PC?', '', true], ['how do I install VLC?', '', false], ['why does it say permission denied?', 'the terminal', false],
  ['why did this fail?', 'the terminal', false], ['write a python program that sorts names', '', false], ['explain this', 'the code', false],
  ['the Terminal says Linux is not set up', '', false], ['how do I run a .sh script?', '', false], ['what does this file say?', 'NOTES.TXT', true],
  ['how do I change my background?', '', true], ['fix this lua: print(x', '', false]];
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0); const bs = [];
  q.on('data', d => bs.push(d)); q.on('end', () => { const body = Buffer.concat(bs).toString();
    const J = (o, c = 200) => { s.writeHead(c, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0' + (M.engine ? ',engine:"' + M.engine + '"' : '') + '};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => J({ok: true, events: []}), 20000);
    if (u == '/api/desktop/session') return M.session ? J(M.session) : J({ok: false, error: 'no native session'}, 404);
    if (u == '/api/ai/status') return J({ok: true, installed: true, persistent: true, cpu: 2, model: 'stand-in', loaded: true});
    if (u == '/api/ai/know/search') return J({ok: true, items: []});
    if (u == '/api/ai/guard') return J({ok: false}, 404);
    if (u == '/api/ai/chat') { const req = JSON.parse(body); M.asked.push(req); const text = reply(String(req.messages.filter(m => m.role == 'user').at(-1).content));
      s.writeHead(200, {'content-type': 'text/event-stream'}); let i = 0;
      const next = () => { if (i >= text.length) { s.write('data: [DONE]\n\n'); return s.end() }
        s.write('data: ' + JSON.stringify({choices: [{delta: {content: text.slice(i, i + 6)}}]}) + '\n\n'); i += 6; setTimeout(next, 12) };
      return next() }
    if (u.startsWith('/api/')) return J({ok: true});
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1200, height: 860}});
  const errs = []; const watch = p => p.on('pageerror', e => { if (/blz|Blitzen|safe/i.test(e.stack || e.message)) errs.push(String(e.message).slice(0, 200)) });
  let p = await ctx.newPage(); watch(p); await p.goto(URL0); await p.waitForFunction(() => typeof blitzenApp == 'function' && typeof acctNew == 'function', null, {timeout: 40000});
  const acct = await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');fsSave();fsFlush();await new Promise(r=>setTimeout(r,800));{const o=document.getElementById('login');o&&o.remove()}
    const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');return {id:a.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW)}})()`);
  M.session = {ok: true, id: acct.id, n: 'Ann', r: 'admin', pk: acct.pk, fk: acct.fk};
  /* (the page's policy runs no eval: a string predicate polled from here, each try a CDP evaluation) */
  const until = async (pg, f, t) => { const e = Date.now() + (t || 30000); while (Date.now() < e) { if (await pg.evaluate(f).catch(() => 0)) return true; await new Promise(r => setTimeout(r, 150)) } return false };
  const results = {};
  for (const mode of ['Standard', 'Native']) {
    if (mode == 'Native') { await p.close(); M.engine = 'native'; p = await ctx.newPage(); watch(p);
      await p.addInitScript("window.webkit={messageHandlers:{rudolfNative:{postMessage:()=>{}}}};"); await p.goto(URL0 + '#app=blitzen');
      await p.waitForFunction(() => typeof blitzenApp == 'function' && USER, null, {timeout: 40000}) }
    const res = results[mode] = {}; const tag = mode + ': ';
    await p.evaluate(`(async()=>{let W=wins.find(w=>w.blz);if(!W){W=await blitzenApp()}window.__W=W;return !!W})()`);
    await until(p, '!!(window.__W&&__W.blz)');
    await p.evaluate(`(()=>{svj('bd95blzcheck',false);__W.body.querySelector('.blzrun').checked=false})()`);   // (no code run after an answer)
    const n = () => p.evaluate(`__W.blz.chat.msgs.filter(m=>m.role=='assistant').length`);
    const askAndWait = async (text, o) => { const k = await n(); await p.evaluate(([t, o]) => { __W.blz.ask(t, o || {}) }, [text, o || null]); return until(p, `__W.blz.chat.msgs.filter(m=>m.role=='assistant').length>${k}&&!__W.blz.busy()`, 30000) };
    const newChat = () => p.evaluate(`__W.body.querySelector('.blznew').click()`);
    // 1. which questions are about using Rudolf OS
    const wrong = await p.evaluate(K => K.filter(([t, c, want]) => { const pack = blzPickPack(null, t); return blzSysQ({text: t, ctxName: c, pack, lang: null}) !== want }).map(x => x[0]), KINDS);
    res.kinds = !wrong.length; ok(tag + `1. ${KINDS.length} questions told apart: about using Rudolf OS, or about code or the Terminal's Linux`, res.kinds, wrong);
    // 2. the rule in the instructions
    await newChat(); let a0 = M.asked.length; await askAndWait('how do I update my computer?'); const sys1 = M.asked.slice(a0).map(r => r.messages[0].content).join('\n');
    await newChat(); a0 = M.asked.length; await askAndWait('how do I install VLC?'); const sys2 = M.asked.slice(a0).map(r => r.messages[0].content).join('\n');
    res.rule = /Never tell the person to run commands, open the Terminal/.test(sys1) && !/Never tell the person to run commands, open the Terminal/.test(sys2) && sys2.length > 0;
    ok(tag + '2. a question about using Rudolf OS carries the rule against commands; one about the Terminal\'s Linux does not', res.rule, {sys1: sys1.length, sys2: sys2.length});
    // 3. the commands held back, even while streaming, and where to look instead
    await newChat();
    await p.evaluate(`window.__seen=[];window.__mo=new MutationObserver(()=>__seen.push(__W.blz.log.textContent));__mo.observe(__W.blz.log,{childList:true,subtree:true,characterData:true})`);
    const bad3 = [];
    for (const [q, [, place]] of Object.entries(UNSAFE)) { await newChat(); const done = await askAndWait(q + '?'); const a = await p.evaluate(`__W.blz.chat.msgs.at(-1).content`);
      if (!done || !/🛡 Held back from this answer/.test(a) || !a.includes('Where to do it: ' + place) || FORBID.some(f => a.includes(f))) bad3.push({q, done, a: a.slice(0, 400)}) }
    const shown = await p.evaluate(`(__mo.disconnect(),__seen.concat([__W.blz.log.textContent]))`);
    const leaked = FORBID.filter(f => shown.some(s => s.includes(f)));
    const kept = shown.join('\n'), lost = KEEP.filter(k => !kept.includes(k));
    res.held = !bad3.length && !leaked.length && !lost.length;
    ok(tag + '3. system commands, the Terminal, system files, services, drivers and Device Manager never shown, even while streaming; the rest kept; what was held and where to look said', res.held, {bad3, leaked, lost});
    const hist = await p.evaluate(`(()=>{const d=blzChatDir(false);return d?Object.keys(d).filter(k=>/^CHAT /.test(k)).map(k=>d[k]).join('\\n'):''})()`);   // (chats begun in the same second share a file: every chat kept is read)
    res.history = hist.length > 0 && /Held back/.test(hist) && !FORBID.some(f => hist.includes(f));
    ok(tag + '3b. ...nor in the saved chat (Documents › Blitzen)', res.history, hist.slice(0, 300));
    // 4. answers about the Terminal's Linux or code, and safe answers, unchanged
    const bad4 = [];
    for (const [q, want] of Object.entries(SAFE)) { await newChat(); const o = /permission denied/.test(q) ? {context: '$ ./myscript.sh\nbash: ./myscript.sh: Permission denied', contextName: 'the terminal'} : null;
      const done = await askAndWait(q + '?', o); const a = await p.evaluate(`__W.blz.chat.msgs.at(-1).content`); if (!done || a != want) bad4.push({q, a: a.slice(0, 300)}) }
    res.safe = !bad4.length; ok(tag + '4. the same commands about the Terminal\'s Linux or code, and safe answers, shown unchanged', res.safe, bad4);
  }
  const keys = ['kinds', 'rule', 'held', 'history', 'safe'];
  ok('5. Standard and Native the same', keys.every(k => results.Standard[k] === results.Native[k] && results.Standard[k]), keys.map(k => k + ':' + results.Standard[k] + '/' + results.Native[k]).join(' '));
  ok('no page errors from Blitzen', !errs.length, errs);
  await b.close(); srv.close();
  console.log(R.every(x => x) ? `blzsys164_t: ${R.length} passed` : `blzsys164_t: ${R.filter(x => !x).length} of ${R.length} FAILED`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1) });
