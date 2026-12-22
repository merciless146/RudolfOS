// 1.6.4 (the owner, 2026-12-21: "Line/wireframe icons need to be set as a separate category next to Rudolf and Emoji icons, not as a
// sub-option of Rudolf icons. They're stylistically different"): Personalize › Text and icons › Icons offers three kinds side by side,
// Rudolf icons, Line icons and Emoji (S.icons 'rudolf' | 'line' | 'emoji'); Icon style lists Rudolf icons' own styles only and shows
// only with Rudolf icons. An account that chose the Line (wireframe) style before (S.icstyle 'line') has Line icons after its next
// sign-in, its Rudolf style back to the default, drawn pixel for pixel as before; Emoji stays Emoji; Search finds "Line icons".
//   node ickinds164_t.js [CHROME]   (build iso/www first; port 8647)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = process.env.WWWDIR || path.join(__dirname, '../../../iso/www'), PORT = 8647;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
// main's icSvg for every key in the Line (wireframe) style (S.icstyle 'line'), before this change, hashed as icline164_t.js hashes
// the styles (keys sorted): plain, and with Icon colours matched to a light and a dark wallpaper
const MAIN_LINE = '6fd9b446bb45628fb27dc1911d8f47a686deae7cd813cbe97a9d806d2ae1782d', MAIN_LINE_DYN = '7e78d11d613fac0ad51565e4304a6d46a193814d429eabe6fb51730b19966d4a';
const KEYS = "[...new Set([...Object.keys(IC_G),...Object.values(EMO2IC)])].sort()";
const ALL_PLAIN = `(()=>{const d=S.icdyn,y=ICDYN;S.icdyn=false;ICDYN=null;const r=${KEYS}.map(k=>[k,icSvg(k)]);S.icdyn=d;ICDYN=y;return r})()`;
const ALL_DYN = `(()=>{const d=S.icdyn,y=ICDYN;S.icdyn=true;const r=[];for(const w of [{h:205,dark:false,primary:'#346395',key:'tl'},{h:40,dark:true,primary:'#8a6d2f',key:'td'}]){ICDYN=w;for(const k of ${KEYS})r.push([w.key+k,icSvg(k)])}S.icdyn=d;ICDYN=y;return r})()`;
const sha = arr => { const c = crypto.createHash('sha256'); for (const [k, v] of arr) c.update(k + '=' + v + '\n'); return c.digest('hex') };
const T = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm', '.json': 'application/json'};
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  const f = path.join(WWW, u == '/' ? 'index.html' : path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 760}});
  const errs = []; p.on('pageerror', e => { if (!/volUpd|debian/.test(e.stack || e.message || '')) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`);
  await p.waitForFunction(() => typeof icSvg == 'function' && typeof personalize == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin',id:'uA'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');S.icons='rudolf';S.icstyle='rudolf';S.icdyn=false;applySet();persistS();return 1})()`);
  await wait(800);
  // (the desktop's icons, as Chromium draws them: a picture of each icon's image, compared pixel for pixel in the page)
  const deskPics = async () => { await q("iconsApply();icRedraw();1"); await wait(500);
    const els = await p.$$('#desk > .ic img.ico'); const out = [];
    for (const e of els) out.push((await e.screenshot({omitBackground: false})).toString('base64')); return out };
  const samePixels = (a, b2) => q(`(async()=>{const A=${JSON.stringify(a)},B=${JSON.stringify(b2)};if(A.length!=B.length)return {n:[A.length,B.length]};let diff=0,px=0;
    const img=s=>new Promise((r,j)=>{const i=new Image();i.onload=()=>r(i);i.onerror=j;i.src='data:image/png;base64,'+s});
    for(let k=0;k<A.length;k++){const[x,y]=[await img(A[k]),await img(B[k])];if(x.width!=y.width||x.height!=y.height)return {size:k};const c=document.createElement('canvas');c.width=x.width;c.height=x.height;const g=c.getContext('2d');
     g.drawImage(x,0,0);const da=g.getImageData(0,0,c.width,c.height).data;g.clearRect(0,0,c.width,c.height);g.drawImage(y,0,0);const db=g.getImageData(0,0,c.width,c.height).data;
     for(let i=0;i<da.length;i+=4){px++;if(da[i]!=db[i]||da[i+1]!=db[i+1]||da[i+2]!=db[i+2]||da[i+3]!=db[i+3])diff++}}return {diff,px,n:A.length}})()`);
  const relogin = async stored => q(`(async()=>{const st=Object.assign(cln(SC||S),${JSON.stringify(stored)});userLogout();localStorage.setItem('bd95set:uA',JSON.stringify(st));
    ['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`).then(() => wait(1200));
  const deskRudolf = await q("[...document.querySelectorAll('#desk > .ic img.ico')].map(i=>i.getAttribute('src')).join('|')"), rudolfSvg = sha(await q(ALL_PLAIN)), menuRudolf = await q("[...document.querySelectorAll('#menu li img.ico')].map(i=>i.getAttribute('src')).join('|')");

  // 1. the three kinds, in order; Icon style with Rudolf icons' own styles, shown with Rudolf icons
  await q("personalize('text');PSW.show('text',1)"); await wait(900);
  const vis = s => q(`!!(document.querySelector("${s}")&&document.querySelector("${s}").getClientRects().length)`);
  const kinds = await q("[...document.querySelectorAll('#dic option')].map(o=>o.value+'='+o.textContent).join(',')"), sts = await q("[...document.querySelectorAll('#dis option')].map(o=>o.value).join(',')");
  ok('1. Icons offers Rudolf icons, Line icons and Emoji side by side; Icon style lists Rudolf icons\' eight styles, no Line', kinds == 'rudolf=Rudolf icons,line=Line icons,emoji=Emoji' && sts == 'rudolf,flat,circle,outline,glyph,glass,retro,sticker' && await q("document.querySelector('#dic').value") == 'rudolf', {kinds, sts});
  const rowsOf = () => q("[...document.querySelector('#dic').closest('.r2').children].filter(e=>e.getClientRects().length&&e.tagName=='LABEL').map(e=>e.textContent.trim()).join(',')");
  ok('2. with Rudolf icons: Icons, Icon style (with its preview), Icon colours', await rowsOf() == 'Icons,Icon style,Icon colours' && await vis('.icprev'), await rowsOf());
  const choose = async v => { await q(`(()=>{const s=document.querySelector('#dic');s.value='${v}';s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`); await wait(700) };
  await choose('line');
  ok('3. Line icons: S.icons is line, Rudolf icons\' style kept; Icon style and its preview hidden', await q("S.icons=='line'&&S.icstyle=='rudolf'") && await rowsOf() == 'Icons,Icon colours' && !(await vis('.icprev')) && !(await vis('#dis')), await rowsOf());
  await choose('emoji');
  ok('4. Emoji: Icon style hidden too; the desktop shows the emoji (no pictures)', await q("S.icons=='emoji'") && await rowsOf() == 'Icons,Icon colours' && await q("!document.querySelector('#desk > .ic img.ico')&&!document.documentElement.classList.contains('svgicons')"), await rowsOf());
  await choose('rudolf');
  const rows5 = await rowsOf(), desk5 = await q("[...document.querySelectorAll('#desk > .ic img.ico')].map(i=>i.getAttribute('src')).join('|')"), svg5 = sha(await q(ALL_PLAIN)), menu5 = await q("[...document.querySelectorAll('#menu li img.ico')].map(i=>i.getAttribute('src')).join('|')");
  ok('5. back to Rudolf icons: Icon style shown again, and the desktop\'s and Start menu\'s pictures exactly as before', rows5 == 'Icons,Icon style,Icon colours' && desk5 == deskRudolf && svg5 == rudolfSvg && menu5 == menuRudolf, {rows5, desk: desk5 == deskRudolf, svg: svg5 == rudolfSvg, menu: menu5 == menuRudolf});
  await q("PSW&&PSW.close&&PSW.close();1"); await wait(300);

  // 6-9. an account with the Line (wireframe) style from before: its icons as main drew them, then moved to Line icons at sign-in
  await q("S.icons='rudolf';S.icstyle='line';applySet();1"); await wait(600);
  const before = await deskPics(), bSvg = sha(await q(ALL_PLAIN)), bDyn = sha(await q(ALL_DYN));
  ok('6. before the move, the style from before (S.icstyle line) draws exactly what main drew (every key, plain and wallpaper-matched)', bSvg == MAIN_LINE && bDyn == MAIN_LINE_DYN && before.length > 5, {bSvg, bDyn});
  await relogin({icons: 'rudolf', icstyle: 'line'});
  const kept = await q("JSON.parse(localStorage.getItem('bd95set:uA')||'{}')");
  ok('7. at sign-in it becomes Line icons, Rudolf icons\' style back to the default, and is kept at once', await q("S.icons=='line'&&S.icstyle=='rudolf'&&SC.icons=='line'&&SC.icstyle=='rudolf'") && kept.icons == 'line' && kept.icstyle == 'rudolf', kept);
  const after = await deskPics(), cmp = await samePixels(before, after);
  ok('8. the desktop\'s icons after the move are the same pictures, pixel for pixel (and the same icSvg for every key)', cmp.diff === 0 && cmp.n == before.length && sha(await q(ALL_PLAIN)) == MAIN_LINE && sha(await q(ALL_DYN)) == MAIN_LINE_DYN, cmp);
  await relogin({});
  ok('9. once: the next sign-in leaves it as it is', await q("S.icons=='line'&&S.icstyle=='rudolf'"));
  // 10-11. Emoji with the old style stays Emoji; a Rudolf style other than Line is untouched
  await relogin({icons: 'emoji', icstyle: 'line'});
  ok('10. an account with Emoji (and the Line style from before) keeps Emoji', await q("S.icons=='emoji'&&S.icstyle=='rudolf'&&!document.querySelector('#desk > .ic img.ico')"), await q("({i:S.icons,s:S.icstyle})"));
  await relogin({icons: 'rudolf', icstyle: 'flat'});
  ok('11. an account with another Rudolf style keeps it', await q("S.icons=='rudolf'&&S.icstyle=='flat'"), await q("({i:S.icons,s:S.icstyle})"));

  // 12. Search in Settings and in Personalize finds "Line icons"
  await q("settings();1"); await wait(900); await q("personalize();1"); await wait(900);
  const hit = await q("(()=>{const r=ssMatch(ssAll(SW.SEC),'line icons');return r.slice(0,3).map(e=>[e.t,e.p,e.app||''])})()");
  const hitP = await q("(()=>{const r=ssMatch(ssAll(PSW.SEC,'Personalize'),'line icons');return r.slice(0,3).map(e=>[e.t,e.p])})()");
  ok('12. Search finds "line icons": Personalize › Text and icons, its Icons (in Settings and in Personalize)', hit.length && hit[0][0] == 'Icons' && /Personalize › Text and icons/.test(hit[0][1]) && hitP.length && hitP[0][0] == 'Icons', {hit, hitP});
  ok('13. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1) });
