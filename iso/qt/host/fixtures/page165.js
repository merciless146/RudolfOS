// 1.6.5 (docs/plan-1.6.5.md Part 6, item 5): page165_t.sh's own part; see there.      node page165.js DIR WWW [CHROME]      GPL-2.0-or-later.
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), {spawn, execFileSync} = require('child_process');
const [, , T, WWW, CHR] = process.argv, PORT = +process.env.PAGE165_PORT || 8671, DSP = process.env.PAGE165_DSP || ':98', KEEP = process.env.PAGE165_KEEP;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms)), med = v => [...v].sort((a, b) => a - b)[v.length >> 1], env = {...process.env, DISPLAY: DSP}, I = Math.round;
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0], f = path.join(WWW, path.normalize(u == '/' ? '/index.html' : u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, f.endsWith('.html') ? {'content-type': 'text/html'} : {}); s.end(fs.readFileSync(f)) }).listen(PORT, '127.0.0.1');
const started = []; const stop = () => started.splice(0).reverse().forEach(c => { try { c.kill('SIGKILL') } catch (e) {} }); process.on('exit', stop);
const xdo = lines => new Promise(r => { const s = spawn('xdotool', ['-'], {env, stdio: ['pipe', 'ignore', 'inherit']}); s.on('close', r); s.stdin.end(lines.join('\n') + '\n') });
const probe = a => JSON.parse(execFileSync('sh', ['-c', `${T}/latprobe ${a} || true`], {env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']}).match(/^\{.*\}$/m)[0]);
const cpu = root => {   // the browser's whole family, ms
  const all = fs.readdirSync('/proc').filter(x => /^\d+$/.test(x)).map(x => { try { const t = fs.readFileSync(`/proc/${x}/stat`, 'utf8').replace(/^.*\) /, '').split(' '); return {pid: +x, pp: +t[1], c: +t[11] + +t[12]} } catch (e) { return null } }).filter(Boolean);
  const S = new Set([root]); for (let n = 0; n != S.size;) { n = S.size; all.forEach(p => S.has(p.pp) && S.add(p.pid)) } return all.reduce((a, p) => a + (S.has(p.pid) ? p.c * 10 : 0), 0) };

(async () => {
  started.push(spawn('Xvfb', [DSP, '-screen', '0', '1600x900x24', '-nolisten', 'tcp'], {stdio: 'ignore'})); await wait(1200);
  const ch = spawn(CHR || chromium.executablePath(), ['--no-sandbox', '--kiosk', '--start-fullscreen', '--window-position=0,0', '--window-size=1600,900', '--user-data-dir=' + T + '/prof', '--no-proxy-server', '--disable-background-networking', '--no-first-run',
    '--no-default-browser-check', '--noerrdialogs', '--disable-infobars', '--password-store=basic', '--disable-features=Translate,MediaRouter,Vulkan,WebGPUService,SkiaGraphite,OptimizationGuideOnDeviceModel', '--disable-vulkan-surface',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-compositing', '--disable-gpu-watchdog',   // (the session's GLFLAGS for a desktop drawn by the processor)
    '--remote-debugging-port=' + (PORT + 500), `http://127.0.0.1:${PORT}/`], {env, stdio: 'ignore'}); started.push(ch);
  let b, p; for (let i = 0; i < 100 && !b; i++) { await wait(300); b = await chromium.connectOverCDP('http://127.0.0.1:' + (PORT + 500)).catch(() => null) }
  for (let i = 0; i < 50 && !p; i++) { p = b.contexts()[0].pages().find(x => x.url().includes(':' + PORT)); await wait(200) }
  const q = (f, a) => p.evaluate(f, a), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.waitForFunction(() => typeof wswDraw == 'function' && typeof ACCTS != 'undefined' && ACCTS.length, null, {timeout: 60000});
  await q(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); if (o) o.style.display = 'none'; if (i == 'oobe' && o) o.remove() });
    USER = USER || ACCTS[0]; notify = () => {}; S.trs = S.trm = 'none'; S.tablet = 'off'; tabletApply(); applySet() });
  const LINE = 'The quick brown fox jumps over the lazy dog. '.repeat(3) + '\n';
  const open = async n => { await q(([n, line]) => { wins.slice().forEach(o => { o.onclose = null; o.close() }); const ks = ['explorer', 'settings', 'calc', 'explorer', 'notepad'];
      const put = (k, x, y) => { launch(k); const W = wins[wins.length - 1]; W.el.style.left = x + 'px'; W.el.style.top = y + 'px'; return W }; for (let i = 0; i < n - 1; i++) put(ks[i % 5], 40 + i * 130, 20 + i * 40);
      const W = window.TW = put('notepad', 300, 110); W.el.style.width = '700px'; W.el.style.height = '480px'; const t = W.el.querySelector('textarea'); t.value = line.repeat(60); t.dispatchEvent(new Event('input')); t.scrollTop = 0; t.blur() }, [n, LINE]); await wait(1200) };
  const box = () => q(() => { const d = devicePixelRatio, k = e => { const r = e.getBoundingClientRect(); return {x: r.left * d, y: r.top * d, w: r.width * d, h: r.height * d} }, tb = k(TW.el.querySelector('.tb')); return {...k(TW.el), t: k(TW.el.querySelector('textarea')), tb, hx: tb.x + tb.w * .45, hy: tb.y + tb.h / 2} });
  const held = () => q(() => ({c: TW.el.classList.contains('wdrag'), w: getComputedStyle(TW.el).willChange})), pic = f => execFileSync('import', ['-window', 'root', f], {env});
  const diff = (a, c, g) => +execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image,ImageChops\na,b=[Image.open(f).convert("RGB").crop([int(v) for v in sys.argv[3].split(",")]) for f in sys.argv[1:3]]\nd=ImageChops.difference(a,b).split()\nm=ImageChops.lighter(ImageChops.lighter(d[0],d[1]),d[2])\nprint(sum(m.histogram()[1:]))', a, c, g.join(',')], {encoding: 'utf8'});

  // ---- the drag
  const offs = []; let first;
  for (const sc of [100, 125, 150]) { await q(s => { S.scale = s; applySet() }, sc); await open(3); const g = await box(), x = I(g.hx), y = I(g.hy), step = 40, to = [x + step, y + step]; const D = KEEP || T; if (KEEP) fs.mkdirSync(KEEP, {recursive: true});
    await xdo([`mousemove ${x} ${y} mousedown 1`]); await wait(150); const h0 = await held(); await xdo([`mousemove ${to[0]} ${to[1]}`]); await wait(400); const h = await held(); pic(`${D}/${sc}-held.png`); await xdo(['mouseup 1']); await wait(400); const h1 = await held(); pic(`${D}/${sc}-rest.png`);
    const a = await box(), d = diff(`${D}/${sc}-held.png`, `${D}/${sc}-rest.png`, [0, 0, 1600, 900]); first = first || {h0, h, h1, g, a}; offs.push({sc, d, moved: [a.x - g.x, a.y - g.y], held: [h0, h, h1]}) }
  ok('1. a window is a picture of its own from the press of its title bar until it is let go, and not before or after', offs.every(o => o.held[0].c && o.held[1].w == 'opacity' && !o.held[2].c && o.held[2].w == 'auto'), offs);
  ok('2. ...it goes with the pointer', offs.every(o => o.moved.every(v => Math.abs(v - 40) < 1.6)), offs);
  ok('3. ...and not one point of the screen differs between held and let go, at 100, 125 and 150 %', offs.every(o => o.d == 0), offs.map(o => [o.sc, o.d]));
  await q(() => { S.scale = 100; applySet() }); await open(1); let g = await box();
  await q(() => { const f = window.FX = document.createElement('div'); f.style.cssText = 'position:fixed;left:20px;top:600px;width:60px;height:30px;background:#f0f'; TW.body.append(f) }); await xdo([`mousemove ${I(g.hx)} ${I(g.hy)} mousedown 1 mousemove ${I(g.hx) + 60} ${I(g.hy) + 20}`]); await wait(200);
  const fx = await q(() => { const r = FX.getBoundingClientRect(); return [r.left, r.top] }); await xdo(['mouseup 1']); await wait(100); ok('4. what is fixed to the screen inside an app stays where it is while its window is dragged', fx[0] == 20 && fx[1] == 600, fx);
  g = await box(); await xdo([`mousemove ${I(g.hx)} ${I(g.hy)} mousedown 1`]); await wait(100); const cl = await held(); await q(() => { const b = TW.el.querySelector('.tb'); b.dispatchEvent(new PointerEvent('pointercancel', {pointerId: 1})) }); const cn = await held(); await xdo([`mousemove ${I(g.hx) + 50} ${I(g.hy)}`]); await wait(100); const g2 = await box(); await xdo(['mouseup 1']);
  ok('5. a drag the system takes away ends as one that is let go', cl.c && !cn.c && Math.abs(g2.x - g.x) < 1, {cl, cn, a: g.x, b: g2.x});
  g = await box(); await q(() => TW.el.querySelector('.mx').click()); await wait(200); await xdo([`mousemove ${I(g.hx)} 12 mousedown 1`]); await wait(100); const mx = await held(); await xdo(['mouseup 1']); await q(() => TW.el.querySelector('.mx').click()); ok('6. a maximized one is not dragged', !mx.c, mx);

  // ---- sized, at 125 %; then the page's errors
  const szs = []; for (const sc of [100, 125, 150]) { await q(s => { S.scale = s; applySet() }, sc); await open(1); const g = await box(), x = I(g.x + g.w) - 1, y = I(g.y + g.h) - 1; await xdo([`mousemove ${x} ${y} mousedown 1`]); await wait(100); await xdo([`mousemove ${x + 60} ${y + 50}`]); await wait(200); const a = await box(); await xdo(['mouseup 1']); szs.push([sc, a.w - g.w, a.h - g.h]) }
  ok('7. ...and sized by its corner, the corner goes with the pointer (the first step takes its two borders in, as ever)', szs.every(s => Math.abs(s[1] - 60) < 3 && Math.abs(s[2] - 50) < 3), szs);
  const ics = []; for (const sc of [100, 125, 150]) for (const sel of ['#desk > .ic:not([data-app]):not([data-fn])', '.wgt .wgh']) { await q(s => { wins.slice().forEach(o => { o.onclose = null; o.close() }); S.scale = s; cells = {}; applySet(); layIcons(); if (!WG.length) wgAdd('note') }, sc); await wait(500);
    const at = () => q(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top] }, sel), a = await at(), d = sel[0] == '#' ? 1 : -1, x = I(a[0]) + 20, y = I(a[1]) + 12; await xdo([`mousemove ${x} ${y} mousedown 1`]); await wait(80); await xdo([`mousemove ${x + 20 * d} ${y + 20}`, 'sleep 0.05', `mousemove ${x + 240 * d} ${y + 160}`]); await wait(250); const c = await at(); await xdo(['mouseup 1']); await wait(200); ics.push([sc, sel, c[0] - a[0] - 240 * d, c[1] - a[1] - 160]) }
  ok('8. an icon and a widget go with it too, at each scaling', ics.every(i => Math.abs(i[2]) < 1.6 && Math.abs(i[3]) < 1.6), ics); await q(() => { S.scale = 100; applySet() });
  ok('9. no script error', !errs.length, errs);

  // ---- old and new in turns
  if (!process.env.PAGE165_QUICK) { const N = {}, put = (k, w, v) => ((N[k] = N[k] || {old: [], new: []})[w].push(v));
    await q(() => { const s = window.OLDS = document.createElement('style'); s.textContent = '.win.wdrag{will-change:auto!important}'; document.head.append(s); s.disabled = true; window.way = old => { OLDS.disabled = !old } });
    for (let r = 0; r < (+process.env.PAGE165_TURNS || 2); r++) for (const n of [1, 6]) { await open(n); for (const w of ['old', 'new']) { await q(o => way(o), w == 'old'); g = await box(); const x = I(g.hx), y = I(g.hy), X = I(g.x), Y = I(g.y), M = I(g.w);
        for (let k = 0; k < 2; k++) { const m = ['mousemove ' + x + ' ' + y + ' mousedown 1']; for (let i = 1; i < 240; i++) m.push('sleep 0.016', `mousemove ${x + I(150 * Math.sin(i / 15))} ${y + I(60 * Math.sin(i / 9))}`); const a = cpu(ch.pid); await xdo([...m, `mousemove ${x} ${y}`, 'mouseup 1']); await wait(150); put(`a drag's step, ${n} open: the processor`, w, (cpu(ch.pid) - a) / 240) }
        const d = probe(`--name drag --n 20 --rounds 3 --pre "press ${x} ${y}; wait 200" --region ${X + M + 8},${Y + 60},20,40 --do "move ${x + 40} ${y}" --undo "move ${x} ${y}" --post release`); d.round_p50.forEach(v => put(`a drag's step, ${n} open: on the screen`, w, v));
      } }
    const f = v => `${med(v).toFixed(1)} (${Math.min(...v).toFixed(1)} to ${Math.max(...v).toFixed(1)})`, L = Object.entries(N).map(([k, v]) => `${(k + ', ms').padEnd(74)} old ${f(v.old).padEnd(22)} new ${f(v.new)}`); console.log(L.join('\n')); if (process.env.PAGE165_OUT) fs.writeFileSync(process.env.PAGE165_OUT, L.join('\n') + '\n');
    const less = (k, by) => med(N[k].new) < med(N[k].old) * by; const ks = Object.keys(N).filter(k => k.includes('drag'));
    ok('10. a step of a drag takes the processor less, with one window open and with six, and is on the screen no more than 1 ms and a tenth later (how much sooner is the machine\'s: 0 to 3 ms)', ks.length == 4 && ks.every(k => /processor/.test(k) ? less(k, .95) : med(N[k].new) < med(N[k].old) * 1.1 + 1), ks.map(k => [k, med(N[k].old), med(N[k].new)])) }
  console.log(R.filter(Boolean).length + '/' + R.length); await b.close().catch(() => {}); stop(); await wait(300); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); stop(); process.exit(1) });
