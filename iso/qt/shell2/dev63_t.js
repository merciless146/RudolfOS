// 1.6.3 (docs/plan-1.6.3.md Part 15): Settings › Developer, rudolfd stood in. Its sections in the plan's order (your publisher
// key, Developer mode, trusted package keys, the development link, the developer tools, Blitzen's, the desktop page), gone
// from User Settings, Security, Apps and About (each says where they went; Security keeps one line with Developer mode's
// state); "Use my own publisher key" in Developer mode's dialog; trusting a package key here (the administrator's name and
// password sent to rudolfd); a standard account sees everything, disabled, with one line; User Settings lists the old
// "Security key" row only when there is an old key.   node dev63_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const KEY = 'kRBDN3Ys6i49gblu504quUt7NZHGZj/kexNTb6uoenY=';
const M = {posts: []};
const api = (a, q, m, body) => {
  if (m == 'POST') M.posts.push([a + (q ? '?' + q : ''), body]);
  if (a == 'sys/status') return {ok: true, persistent: true, developer: false, signer: 'official', current: {serial: 1, version: '1.6.3'}, state: {}, slots: {}};
  if (a == 'pkg/status') return {ok: true, keys: 2, sources: [], installed: []};
  if (a == 'devlink') return {ok: true, available: true, allowed: false, on: false};
  if (a == 'ai/dev') return {ok: true, repo: '', base: 'main', github: false, devlink: ''};
  return {ok: true};
};
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); let body = '';
  q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"chromium"};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 800);
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5), qs, q.method, body))) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8764, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.goto('http://127.0.0.1:8764/'); await p.waitForFunction(() => typeof window.__dev63 != 'undefined' && typeof developerPanel == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'},{n:'Ben',r:'user',h:'y'}];USER=ACCTS[0];pwCheck=async(a,pw)=>a.n=='Ann'&&pw=='sesame';return 1})()`);
  const open = async k => { await q(`(()=>{wins.slice().forEach(w=>w.close());settings('${k}');return 1})()`); await wait(1800) };
  const has = s => q(`!!document.querySelector('.sc ${s}')`);
  // the list
  await open('dev');
  ok('1. Settings has a Developer page', await q("[...document.querySelectorAll('.sn div')].some(d=>/Developer/.test(d.textContent))"));
  const order = await q(`(()=>{const sel=['.dk59','.devm','.pk63','.dl40','.devtools56','.bdset','.devabout'];const c=document.querySelector('.sc');
    const pos=s=>{const e=c.querySelector(s);if(!e)return null;let x=e;while(x.parentElement!=c)x=x.parentElement;return x.getBoundingClientRect().top};return sel.map(s=>[s,pos(s)])})()`);
  const present = order.filter(x => x[1] !== null), tops = present.map(x => x[1]);
  ok('2. ...its sections in the plan\'s order: publisher key, Developer mode, trusted package keys, development link, tools, Blitzen\'s, the desktop page',
     present.length >= 6 && tops.every((t, i) => i == 0 || t > tops[i - 1]), order);
  ok('...an administrator: nothing disabled by the page, no "Only an administrator" line', !(await has('.dev63adm')) && !(await q("[...document.querySelectorAll('.sc [data-dev63]')].length")));
  // gone from their old places, each saying where
  await open('usr'); ok('3. User Settings: no publisher key; says it is in Developer', !(await has('.dk59')) && /publisher key is now in/i.test(await q("document.querySelector('.sc .dev63moved')?.textContent||''")));
  await open('sec'); const sec = await q("document.querySelector('.sc .dev63sec')?.textContent||''");
  ok('4. Security: no Developer mode or development link section; one line with Developer mode\'s state and the way to Developer', !(await has('.devm')) && !(await has('.dl40')) && /Developer mode is off/.test(sec) && /Settings › Developer/.test(sec), sec);
  await q("document.querySelector('.sc .dev63go').click()"); await wait(1200);
  ok('...its link opens Developer', await q("!!document.querySelector('.sc .pk63')"));
  await open('apps'); ok('5. Apps: no developer tools or Blitzen\'s developer settings; says where they went', !(await has('.devtools56')) && !(await has('.bdset')) && await has('.dev63moved'));
  await open('about'); ok('6. About: no "For developers"; says where it went', !(await has('.aboutdev')) && await has('.dev63moved'));
  // Use my own publisher key
  await q(`dkSet({pub:'${KEY}',fp:'ABCD 1234',made:'2026-11-30'})`); await open('dev');
  await q("document.querySelector('.sc .devm .dvb').click()"); await wait(400);
  await q("document.querySelector('.rmodal .dkown').click()"); await wait(200);
  ok('7. Developer mode\'s dialog: "Use my own publisher key" fills in this account\'s key', (await q("document.querySelector('.rmodal .dk').value")) == KEY);
  await q("document.querySelector('.rmodal .n').click()");
  // a package key trusted here
  M.posts = []; await q(`(()=>{document.querySelector('.sc .pk63k').value='${KEY}';document.querySelector('.sc .pk63a').click();return 1})()`); await wait(400);
  await p.type('.rmodal .ep', 'sesame'); await p.keyboard.press('Enter'); await wait(1000);
  const kp = M.posts.find(x => x[0].startsWith('pkg/key'));
  ok('8. Trusted package keys: the key sent to rudolfd with the administrator\'s name and password', kp && kp[0] == 'pkg/key?v=' + encodeURIComponent(KEY) && /"n":"Ann"/.test(kp[1]) && /"p":"sesame"/.test(kp[1]), M.posts);
  ok('...the count of trusted keys shown', /2 keys are trusted/.test(await q("document.querySelector('.sc .pk63n')?.textContent||''")));
  // a standard account
  await q('USER=ACCTS[1];window.__elevTrust=0'); await open('dev');
  const st = await q(`(()=>{const c=document.querySelector('.sc');const all=[...c.querySelectorAll('input,button,select,textarea')];return {n:all.length,on:all.filter(e=>!e.disabled).map(e=>e.className||e.textContent),line:c.querySelector('.dev63adm')?.textContent||'',key:!!c.querySelector('.dk59'),devm:c.querySelector('.devm')?.textContent||''}})()`);
  ok('9. a standard account sees the page and what is on it (its key, Developer mode\'s state)', st.key && /Developer mode/.test(st.devm), st);
  ok('...every button, switch and field disabled, with one line saying so', st.n > 3 && st.on.length == 0 && /Only an administrator can change these/.test(st.line), st);
  await q("(()=>{const o=document.querySelector('.sc .devm .dvb');const n=o.cloneNode(true);n.disabled=false;o.replaceWith(n);return 1})()"); await wait(300);
  ok('...and a control a section draws again is disabled again', await q("document.querySelector('.sc .devm .dvb').disabled"));
  // sign-in options without the duplicate
  await q('USER=ACCTS[0];delete USER.pk'); await open('usr');
  ok('10. User Settings › Sign-in options: no old "Security key" row without an old key', !(await q("[...document.querySelectorAll('.sc label')].some(l=>l.textContent.trim()=='Security key'&&l.offsetParent)")));
  await q("USER.pk={id:'x'}"); await open('usr');
  ok('...with one, it is listed as "Older security key"', await q("[...document.querySelectorAll('.sc label')].some(l=>l.textContent.trim()=='Older security key'&&l.offsetParent)"));
  ok('11. no page errors', errs.length == 0, errs);
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
