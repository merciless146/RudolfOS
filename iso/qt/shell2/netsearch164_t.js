// 1.6.4 (docs/plan-1.6.4.md Part 21 item 16): Rudolf OS's own web search gives its results. shares62.js's netParse (a share's
// address) had replaced the web search's netParse (base_v24.html), so netSearch's items were null for every provider. In the
// desktop page (iso/www/index.html, built by build19.py) in Chromium, the search service a stand-in.
//   node netsearch164_t.js [CHROME]     (port 8617, or NETSEARCH_PORT)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../www'), PORT = +process.env.NETSEARCH_PORT || 8617;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || d === undefined ? '' : ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600))) };
const T = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm', '.json': 'application/json'};
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  const f = path.join(WWW, u == '/' ? 'index.html' : path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  // the search services, stood in for: Wikipedia's, DuckDuckGo's and a custom one's answers, as they give them
  await p.route(/wikipedia\.org\/w\/api\.php/, r => r.fulfill({contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify({query: {search: [{title: 'Reindeer', snippet: 'The <span>reindeer</span> is a deer.'}, {title: 'Antler', snippet: 'Antlers are bone.'}]}})}));
  await p.route(/api\.duckduckgo\.com/, r => r.fulfill({contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify({Heading: 'Reindeer', AbstractURL: 'https://example.org/reindeer', AbstractText: 'A deer of the north.', RelatedTopics: [{Text: 'Caribou - the same animal', FirstURL: 'https://example.org/caribou'}]})}));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof netSearch == 'function' && typeof netShareParse == 'function', null, {timeout: 40000});
  const q = s => p.evaluate(s);
  await q("(()=>{window.netUp=()=>true;return 1})()");
  for (const [prov, first, n] of [['wikipedia', 'Reindeer', 2], ['ddg', 'Reindeer', 2]]) {
    const r = await q(`(async()=>{NETC.search.prov='${prov}';NETC.search.relay='off';return await netSearch('reindeer antlers')})()`);
    ok(`1. a web search with ${prov}: its results come back as a list (title, address, text)`, r && r.ok && Array.isArray(r.items) && r.items.length == n && r.items[0].t == first && /^https:\/\//.test(r.items[0].u) && r.items[0].s && !/<span>/.test(r.items[0].s), r) }
  ok('2. a custom service\'s answer is read too', await q("JSON.stringify(netParse({results:[{title:'A',url:'https://a.example/',content:'x'},{title:'B',url:'javascript:alert(1)'}]},'custom',5))") == '[{"t":"A","u":"https://a.example/","s":"x"}]');
  const sh = await q("[netShareParse('\\\\\\\\nas\\\\media\\\\films'),netShareParse('smb://ann@nas/media'),netShareParse('reindeer antlers')]");
  ok('3. a share\'s address is still read by the shares\' own function (\\\\nas\\media\\films, smb://ann@nas/media), and words are not one', sh[0] && sh[0].server == 'nas' && sh[0].share == 'media' && sh[1] && sh[1].server == 'nas' && sh[1].share == 'media' && sh[2] === null, sh);
  await b.close(); srv.close(); srv.closeAllConnections && srv.closeAllConnections(); console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('ERROR', e.stack); process.exit(1) });
