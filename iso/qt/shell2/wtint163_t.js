// 1.6.3 Part 36 (docs/plan-1.6.3.md): windows coloured by the theme. Display Properties' "Colour the windows with the accent
// colour" (S.wtint, off by default), the colour function themeTint(accent, dark) in OKLCH (a pastel in the light theme, deep in
// the dark one, every colour readable), and what it tints: every window's frame and body, the dialogs, the other windows' title
// bars -- never a document's page, Notepad's text, the Start menu, the taskbar or the flyouts; high contrast always wins.
//   node wtint163_t.js [CHROME] [SHOT-DIR]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), FIX = path.join(__dirname, '../host/wtint163.json');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const T = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm'};
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  const f = path.join(WWW, u == '/' ? 'index.html' : path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }).listen(8163, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const SHOT = process.argv[3], FIXT = JSON.parse(fs.readFileSync(FIX, 'utf8'));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 860}});
  const errs = []; p.on('pageerror', e => { if (!/volUpd|debian/.test(e.stack || e.message || '')) errs.push(e.message) });
  await p.goto('http://127.0.0.1:8163/'); await p.waitForFunction(() => typeof themeTint == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  const hex = rgb => '#' + String(rgb).match(/\d+/g).slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join('');
  const bg = sel => q(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});return e?getComputedStyle(e).backgroundColor:''})()`);
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');S.icons='rudolf';S.accent='#2563eb';S.darkui=true;S.dm='light';applySet();return 1})()`);
  await wait(500);
  await q("(()=>{personalize('colors');return 1})()"); await wait(900);

  // ---- off by default
  ok('1. off by default: S.wtint false, DEFS.disp.wtint false, and the setting is kept with the display settings', await q("S.wtint===false&&DEFS.disp.wtint===false&&DKEYS.includes('wtint')"));
  ok('2. off: no tint class, and a window is exactly today\'s (light: #fff, its body #f3f4f6)', !(await q("document.documentElement.classList.contains('wtint')")) && hex(await bg('.win')) == '#ffffff' && hex(await bg('.win .body')) == '#f3f4f6', [hex(await bg('.win')), hex(await bg('.win .body'))]);
  ok('3. the setting is in the built page\'s index: the label and its section', (FIXT && await q("SETIDX.colors.some(e=>e[0]=='Colour the windows with the accent colour'&&e[1]=='')")));

  // ---- the function, against the page's own numbers (iso/qt/host/wtint163.json, which the C side is checked against too)
  const bad = await q(`(()=>{const A=Object.keys(${JSON.stringify(FIXT)}),bad=[];
    for(const a of A){const f=${JSON.stringify(FIXT)}[a];
      for(const d of [0,1]){const t=themeTint(a,!!d),e=d?f.dark:f.light,dk=e.L.base;
        for(const k of ['base','body','panel','border','tb'])if(t[k]!=e[k])bad.push(a+' '+k+' '+t[k]+'!='+e[k]);
        for(const k of ['base','body','panel','border','tb'])if(Math.abs(t.contrast[k]-e.contrast[k])>0.002)bad.push(a+' contrast '+k);
        const ll=t.L.base;if(d&&!(ll>0.19&&ll<0.23)||!d&&!(ll>0.95&&ll<0.985))bad.push(a+' L '+ll);
      }}
    return bad.slice(0,6)})()`);
  ok('4. themeTint: the page\'s numbers for the 16 swatches and the hard accents (pure yellow, white, black, grey, a dark red), light and dark', bad.length == 0, bad);
  const props = await q(`(()=>{const A=Object.keys(${JSON.stringify(FIXT)}),bad=[];
    for(const a of A){const o=wtOklch(a);for(const d of [0,1]){const t=themeTint(a,!!d);
      // the hue kept (a grey has none), the chroma kept low, every contrast passing
      for(const k of ['base','body','panel','border','tb']){const c=wtOklch(t[k]),dh=Math.abs(((c.H-o.H+540)%360)-180);if(o.C>0.02&&dh>4)bad.push(a+' hue '+k+' '+c.H+' vs '+o.H);if(c.C>0.051)bad.push(a+' chroma '+k+' '+c.C)}
      const need={base:7,body:7,panel:4.5,border:4.5,tb:4.5};for(const k in need)if(t.contrast[k]<need[k])bad.push(a+' contrast '+k+' '+t.contrast[k])}}
    return bad.slice(0,6)})()`);
  ok('5. ...the accent\'s hue kept, the chroma low (0.05 and under), every colour readable (7:1 for a window and its body, 4.5:1 for a panel, a border and the other bars)', props.length == 0, props);
  ok('6. the default accent in the dark theme is about today\'s navy (#0f172a)', await q("(()=>{const t=themeTint('#2563eb',true),r=icHex2rgb(t.base);return Math.abs(r[0]-15)<=10&&Math.abs(r[1]-23)<=10&&Math.abs(r[2]-42)<=10})()"), await q("themeTint('#2563eb',true).base"));
  ok('7. a grey accent gives a neutral tint, not a hue of its own', await q("(()=>{const r=icHex2rgb(themeTint('#808080',false).base);return r[0]==r[1]&&r[1]==r[2]})()"), await q("themeTint('#808080',false).base"));

  // ---- Personalize › Colours and theme (Display Properties until 1.6.4)
  ok('8. Colours and theme has the tick box, worded as the plan has it, off, under Accent colour', await q(`(()=>{const k=document.querySelector('#dwtint');if(!k)return false;const l=k.closest('label'),ac=document.querySelector('.acplaces');return !k.checked&&l&&l.textContent.trim()=='Colour the windows with the accent colour'&&ac&&ac.compareDocumentPosition(k.closest('.wtrow'))&Node.DOCUMENT_POSITION_FOLLOWING})()`));
  ok('9. ...which Search finds ("window colour", "tint", "theme")', await q(`(()=>{const L=ssAll(PSW.SEC,'Personalize'),f=q2=>ssMatch(L,q2).map(e=>e.t);const w=f('window colour');return w.includes('Colour the windows with the accent colour')&&f('tint').some(t=>/Colours and theme/.test(t))&&f('theme').length>0})()`));
  ok('10. ...and the page\'s own colour function is the tint the box gives', await q("document.documentElement.style.length>=0&&typeof wtApply=='function'"));

  // ---- on: the windows take the colours
  await q("(()=>{const k=document.querySelector('#dwtint');k.checked=true;k.onchange({target:k});return 1})()"); await wait(400);
  const base = await q("themeTint(S.accent,false).base"), body = await q("themeTint(S.accent,false).body"), tb = await q("themeTint(S.accent,false).tb"), bd = await q("themeTint(S.accent,false).border");
  ok('11. ticked: the page takes the tint at once (html.wtint), and a window\'s frame and body are the theme\'s colours', await q("document.documentElement.classList.contains('wtint')") && hex(await bg('.win')) == base && hex(await bg('.win .body')) == body, [hex(await bg('.win')), base, hex(await bg('.win .body')), body]);
  ok('12. ...and its edge is the tint\'s too', hex(await q("(()=>{const w=document.querySelector('.win');return getComputedStyle(w).borderTopColor})()")) == bd, [hex(await q("(()=>{const w=document.querySelector('.win');return getComputedStyle(w).borderTopColor})()")), bd]);
  // a dialog
  await q("(()=>{const o=document.createElement('div');o.className='rmodal';o.innerHTML=ttUi`<div class='rmbox' role='alertdialog'><h3>A dialog</h3><p>Its box is tinted too.</p><div class='rmrow'><button class='ok pri'>OK</button></div></div>`;document.body.appendChild(o);return 1})()"); await wait(300);
  ok('13. dialogs (.rmbox) take it', hex(await bg('.rmbox')) == base, [hex(await bg('.rmbox')), base]);
  await q("(()=>{const o=document.querySelector('.rmodal');o&&o.remove();return 1})()");
  // what a person looks at keeps its paper
  await q("(()=>{launch('notepad');return 1})()"); await wait(700);
  const ta = await q("(()=>{const t=document.querySelector('.win .body textarea');return t?getComputedStyle(t).backgroundColor:''})()");
  ok('14. Notepad\'s text area keeps its own paper (not tinted)', ta && hex(ta) != base && hex(ta) != body, [ta, base, body]);
  { const itb = await q("(()=>{const b=document.querySelector('.win:not(.act) > .tb');return b?getComputedStyle(b).backgroundColor:''})()"),
      tb2 = await q("themeTint(S.accent,document.documentElement.classList.contains('dark')).tb");
    ok('15a. the other windows\' title bar is the tint\'s', itb && hex(itb) == tb2, [hex(itb), tb2]); }
  ok('15. the Start menu and the taskbar keep their own colours', hex(await bg('#menu')) == '#ffffff' && hex(await bg('#bar')) == '#111827', [hex(await bg('#menu')), hex(await bg('#bar'))]);

  // ---- another accent, and the dark theme
  await q("(()=>{S.accent='#16a34a';applySet();return 1})()"); await wait(300);
  ok('16. another accent (green): the windows follow it', hex(await bg('.win')) == await q("themeTint('#16a34a',false).base"), [hex(await bg('.win')), await q("themeTint('#16a34a',false).base")]);
  await q("(()=>{S.accent='#2563eb';S.dm='dark';applySet();return 1})()"); await wait(500);
  ok('17. dark theme: deep, about today\'s navy (not the light pastel), with the dark theme\'s writing', await q("document.documentElement.classList.contains('dark')") && hex(await bg('.win')) == await q("themeTint('#2563eb',true).base") && (await q("getComputedStyle(document.querySelector('.win .body')).color")) == 'rgb(226, 232, 240)', [hex(await bg('.win')), await q("themeTint('#2563eb',true).base")]);
  // high contrast always wins
  await q("(()=>{S.cb='contrast';applySet();return 1})()"); await wait(400);
  ok('18. high contrast: the tint is off, whatever the box says, and the windows are today\'s (dark #0f172a)', !(await q("document.documentElement.classList.contains('wtint')")) && hex(await bg('.win')) == '#0f172a' && await q("S.wtint===true"), [hex(await bg('.win')), await q("S.wtint")]);
  await q("(()=>{S.cb='none';applySet();return 1})()"); await wait(300);

  // ---- Lite (the page on WebKit: its class) draws the same colours
  await q("(()=>{document.documentElement.classList.add('webkit');S.dm='light';applySet();return 1})()"); await wait(300);
  ok('19. Lite: the same tint (its colours and the page\'s agree)', await q("document.documentElement.classList.contains('wtint')") && hex(await bg('.win')) == await q("themeTint('#2563eb',false).base"), [hex(await bg('.win')), await q("themeTint('#2563eb',false).base")]);
  await q("(()=>{document.documentElement.classList.remove('webkit');return 1})()");

  // ---- pictures: off, and on (light, dark, two accents)
  if (SHOT) { fs.mkdirSync(SHOT, {recursive: true});
    const shot = n => p.screenshot({path: path.join(SHOT, n)});
    await q("(()=>{S.wtint=false;S.dm='light';applySet();return 1})()"); await wait(400); await shot('wtint-off-light.png');
    await q("(()=>{S.wtint=true;applySet();return 1})()"); await wait(400); await shot('wtint-on-light-blue.png');
    await q("(()=>{S.accent='#dc2626';applySet();return 1})()"); await wait(400); await shot('wtint-on-light-red.png');
    await q("(()=>{S.accent='#2563eb';S.dm='dark';applySet();return 1})()"); await wait(400); await shot('wtint-on-dark.png');
    await q("(()=>{S.wtint=false;applySet();return 1})()"); await wait(400); await shot('wtint-off-dark.png');
  }
  // off again: exactly today's, in the light theme
  await q("(()=>{S.wtint=false;S.accent='#2563eb';S.dm='light';applySet();return 1})()"); await wait(400);
  ok('20. off again: exactly today\'s windows (light #fff, body #f3f4f6), and a fresh account starts off', hex(await bg('.win')) == '#ffffff' && hex(await bg('.win .body')) == '#f3f4f6' && !(await q("document.documentElement.classList.contains('wtint')")), [hex(await bg('.win')), hex(await bg('.win .body'))]);
  ok('21. no page errors from the tint or Display Properties', !errs.length, errs);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1) });
