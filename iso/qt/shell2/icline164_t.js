// 1.6.4 (the owner, 2026-12-20): a new icon style, Line (wireframe): generic thin white outline icons
// from Tabler Icons' outline set (@tabler/icons), no tile behind them and the desktop's usual drop
// shadow. It is one more choice in Settings > Personalize > Text and icons > Icon style; every existing
// style and the Rudolf default stay exactly as they were on main; every IC_G key and EMO2IC value draws
// a picture; going back to Rudolf restores the old pictures; Dynamic icon colours colours the lines as
// Symbols only.   node icline164_t.js [CHROME]   (build iso/www first; port 8646)
// (1.6.4, the owner 2026-12-21: Line icons are a kind of icons of their own beside Rudolf icons and Emoji, S.icons 'line', no longer
// an Icon style: this test chooses them there; ickinds164_t.js checks the kinds, the move of the old style and Search)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = process.env.WWWDIR || path.join(__dirname, '../../../iso/www'), PORT = 8646;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
// the 'rudolf' default and the other styles' icSvg output, hashed from main before this change (keys sorted)
const MAIN_SHA = {
  rudolf: 'e6622a161d503de379c16d5c3c4d8f7baea93b9e22c3592d930b4a23507bbc95',
  flat: '21501d8bc45ee4a9388773a90b2bc55f71824389fb5ef72dba91ee419643ab63',
  circle: 'e3d83c4f6c991e2c3c9fca4eea1c2a3ddbeb8236327d72a4eb168eb162bc0a69',
  outline: 'd5c735e5849d2b7d71b34730a819cdb686540f75a84e505be0a97a0fe719d140',
  glyph: 'a55a1145e99c02205bff2efb7e70e41da02e2d0b6a161730e0d0c61b3784bb50',
  glass: '4722e5e45c1d56ec15e247422bbf0f84cc8c2ba34cdb2b99da5f9626f7d0ba00',
  retro: '2096fe9f13d8c17eb1e5b19876d70cf287f0ff3e44ceaf844851f490581eb349',
  sticker: 'fc187b0efb29b24b3464031a9b5999a4937c337cc59b342b98cb4320adcdaf76'
};
const svgOf = src => decodeURIComponent(String(src || '').replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
const isLine = src => {
  const u = svgOf(src);
  return u.includes("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'>") &&
    u.includes("<g transform='translate(24 24) scale(1.6667) translate(-12 -12)' fill='none' stroke='#fff' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'>") &&
    u.includes('<path') && !u.includes('<rect') && !u.includes('<linearGradient') && !u.includes('currentColor');
};
const isOracleMark = src => svgOf(src).includes("viewBox='0 0 1000 1000'");
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
    return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
  if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
    s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(u == '/api/volume' ? {ok: true, volume: 60, muted: 0} : {ok: true})) }
  s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 760}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://127.0.0.1:${PORT}/`);
  await p.waitForFunction(() => typeof icSvg == 'function' && typeof personalize == 'function' && typeof FSLOADED != 'undefined' && FSLOADED, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x',id:'uA'}];USER=ACCTS[0];return 1})()");
  await q("launch('notepad')"); await wait(1200);
  const menuSrc = () => q("(()=>{const l=[...document.querySelectorAll('#menu li')].find(x=>/\\bNotepad\\b/.test(x.textContent));const i=l&&l.querySelector('img.ico');return i?i.getAttribute('src'):''})()");
  const taskSrc = () => q("(()=>{const b=[...document.querySelectorAll('#tasks button')].find(x=>/Notepad/.test(x.textContent));const i=b&&b.querySelector('img.ico');return i?i.getAttribute('src'):''})()");
  const deskSrcs = () => q("Object.fromEntries([...document.querySelectorAll('#desk > .ic')].map(e=>[(e.querySelector('span')||{}).textContent||'',(e.querySelector('img.ico')||{}).src||'']))");
  const initial = {desk: await deskSrcs(), menu: await menuSrc(), task: await taskSrc()};
  // 1. the choice is in Personalize's Icon style list
  await q("personalize('text');PSW.show('text',1)"); await wait(900);
  const opts = await q("[...document.querySelectorAll('#dic option')].map(o=>[o.value,o.textContent])"), sts = await q("[...document.querySelectorAll('#dis option')].map(o=>o.value).join(',')");
  ok('1. "Line icons" is in Personalize\'s Icons list (value line), between Rudolf icons and Emoji; Icon style has Rudolf icons\' own styles only', opts.map(o => o.join('=')).join(',') == 'rudolf=Rudolf icons,line=Line icons,emoji=Emoji' && sts == 'rudolf,flat,circle,outline,glyph,glass,retro,sticker', {opts, sts});
  // 2. choose it through the select
  await q("(()=>{const s=document.querySelector('#dic');s.value='line';s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()"); await wait(800);
  ok('2. choosing Line icons sets the kind, marks the page bare (no tile) and hides Icon style with its preview', await q("S.icons=='line'&&S.icstyle=='rudolf'&&document.documentElement.classList.contains('ics-bare')&&!document.querySelector('#dis').getClientRects().length&&!document.querySelector('.icprev').getClientRects().length&&!document.querySelector(\"label[for='dis']\").getClientRects().length"), await q("({k:S.icons,s:S.icstyle,bare:document.documentElement.classList.contains('ics-bare')})"));
  // 3. the desktop's, the Start menu's and the taskbar's icons changed, and are strokes with no tile
  const d1 = await q(`(()=>{const r=[];document.querySelectorAll('#desk > .ic').forEach(e=>{const im=e.querySelector('img.ico');if(im)r.push([e.querySelector('span').textContent,im.getAttribute('src')])});return r})()`);
  const menu1 = await menuSrc(), task1 = await taskSrc();
  const notOracle = d1.filter(([n]) => n != 'Oracle');
  ok('3. the desktop\'s icons change to line pictures (strokes, no tile); Oracle keeps its own mark', notOracle.length > 5 && notOracle.every(([n, s]) => s != initial.desk[n] && isLine(s)) && d1.find(([n]) => n == 'Oracle')[1] == initial.desk['Oracle'] && isOracleMark(d1.find(([n]) => n == 'Oracle')[1]), {changed: notOracle.filter(([n, s]) => s != initial.desk[n]).length, total: notOracle.length});
  ok('4. the Start menu\'s icons are line pictures too (Notepad changed; Oracle stays its mark)', menu1 != initial.menu && isLine(menu1) && await q("(()=>{const l=[...document.querySelectorAll('#menu li')].filter(x=>x.querySelector('img.ico')&&!/^\\s*Oracle/.test(x.textContent));return l.length>0&&l.every(x=>{const u=decodeURIComponent(x.querySelector('img.ico').src.replace(/^data:image\\/svg\\+xml;charset=utf-8,/,''));return u.includes(\"stroke-width='1.75'\")&&!u.includes('<rect')})})()"), menu1.slice(0, 80));
  ok('5. the taskbar\'s icon changes to its line picture too', task1 != initial.task && isLine(task1) && await q("(()=>{const l=[...document.querySelectorAll('#tasks button img.ico')];return l.length>0&&l.every(i=>{const u=decodeURIComponent(i.src.replace(/^data:image\\/svg\\+xml;charset=utf-8,/,''));return u.includes(\"stroke-width='1.75'\")&&!u.includes('<rect')})})()"), task1.slice(0, 80));
  ok('6. the desktop keeps its usual drop shadow under the white lines', await q("(()=>{const i=document.querySelector('#desk > .ic img.ico');return getComputedStyle(i).filter.includes('drop-shadow')})()"));
  // 7. every IC_G key and every EMO2IC value draws a non-empty picture; every key is mapped (Oracle has its own mark)
  const all = await q(`(()=>{S.icons='line';S.icdyn=false;const keys=[...new Set([...Object.keys(IC_G),...Object.values(EMO2IC)])].sort();
    const missing=keys.filter(k=>k!='oracle'&&(typeof IC_LINE[k]!='string'||!IC_LINE[k].trim()));
    const bad=[];for(const k of keys){const s=icSvg(k),u=decodeURIComponent(String(s||'').replace(/^data:image\\/svg\\+xml;charset=utf-8,/,''));const own=k=='oracle'?u.includes("viewBox='0 0 1000 1000'")&&u.includes('<path'):u.includes('<path')&&u.includes("stroke-width='1.75'")&&u.includes("fill='none'");if(!s||!s.startsWith('data:image/svg+xml;charset=utf-8,')||u.length<80||!own)bad.push(k)}return {n:keys.length,keys,missing,bad}})()`);
  ok('7. every key of IC_G and every EMO2IC value is mapped and gives a non-empty line picture', all.missing.length == 0 && all.bad.length == 0 && all.keys.length >= 48, all);
  // 8. the existing styles' icSvg output is identical to main's (the Rudolf default included)
  const cur = await q(`(()=>{S.icdyn=false;const keys=[...new Set([...Object.keys(IC_G),...Object.values(EMO2IC)])].sort(),r={};S.icons='rudolf';for(const st of ['rudolf','flat','circle','outline','glyph','glass','retro','sticker']){S.icstyle=st;r[st]=keys.map(k=>[k,icSvg(k)])}S.icstyle='rudolf';S.icons='line';return r})()`);
  const diff = [];
  for (const [st, arr] of Object.entries(cur)) { const c = crypto.createHash('sha256'); for (const [k, v] of arr) c.update(k + '=' + v + '\n'); if (c.digest('hex') != MAIN_SHA[st]) diff.push(st) }
  ok('8. every existing style, the Rudolf default included, is unchanged from main (same icSvg output for every key)', diff.length == 0, diff);
  // 9. Dynamic icon colours: the lines take the colour icdyn gives the glyph style's shapes
  const dyn = await q("(()=>{S.icons='line';S.icdyn=true;ICDYN={h:205,dark:false,primary:'#346395',key:'test'};const want=icColors('folder').a,src=icSvg('folder');const u=decodeURIComponent(src.replace(/^data:image\\/svg\\+xml;charset=utf-8,/,''));S.icdyn=false;ICDYN=null;return {want,u:u.includes(\"stroke='\"+want+\"'\")}})()");
  ok('9. Dynamic icon colours: with it on, the lines take the colour icdyn gives the glyph style', dyn.want && dyn.u, dyn);
  // 10. back to Rudolf restores the old pictures
  await q("(()=>{const s=document.querySelector('#dic');s.value='rudolf';s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()"); await wait(800);
  const d2 = await deskSrcs(), menu2 = await menuSrc(), task2 = await taskSrc();
  const sameDesk = Object.keys(initial.desk).every(k => initial.desk[k] == d2[k]) && Object.keys(d2).length == Object.keys(initial.desk).length;
  ok('10. going back to Rudolf icons restores the old desktop, Start menu and taskbar pictures', sameDesk && menu2 == initial.menu && task2 == initial.task && await q("S.icons=='rudolf'&&S.icstyle=='rudolf'&&!document.documentElement.classList.contains('ics-bare')"), {sameDesk, menu: menu2 == initial.menu, task: task2 == initial.task});
  ok('11. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1) });
