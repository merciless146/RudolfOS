# 1.6.4 (docs/plan-1.6.4.md Part 20, item 4): live updates in File Explorer on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit
# on a virtual screen, the same steps as iso/qt/shell2/fswatch164_t.js takes in Chromium, the baseline (the steps are
# iso/qt/shell2/fswatch164_steps.js's), with the same stand-in for rudolfd's fs/watch (iso/qt/host/fixtures/fswatch_rd.py): WebKitGTK reads the
# stream as it comes, as Chromium does; then the window closed, and a picture of the window saying why it went up a level.
#   python3 fswatch164_ci.py ./rudolf-webkit
import json, os, re, sys, time, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import Page, JS_HEAD, shot, Checks
from fswatch_rd import FsWatch
BIN = sys.argv[1]; FW = FsWatch()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/fswatch164_steps.js'), encoding='utf-8').read(), re.S).group(1)
class Api:
    def full(self, m, a, q, b):
        if a == 'fs/watch' and m == 'POST': return 'stream', lambda h: FW.watch(h, q, b)
        if a == 'test/fswatch': return FW.test(m, b)
        if a == 'fs/list':
            d = (urllib.parse.parse_qs(q).get('path') or [''])[0]
            if FW.isdir(d): return 200, {'ok': True, 'items': FW.items(d)}
        return None
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&typeof fwWindow=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __fw164def();const r=await __fw164();await post('checks',r.checks);
  const X=__fw164win(),desk=fwDesk();X.close();const t0=Date.now();let o=null;
  while(Date.now()-t0<4000){const t=await(await fetch('/api/test/fswatch')).json();o=t.open.map(i=>t.calls[i].folders);if(desk?o.length==1&&o[0].join()==desk:!o.length)break;await wait(100)}
  await post('closed',{o,desk});
  const b=await __fw164show();await post('box',b);await post('stat',__fw164win().body.querySelector('.stat').textContent);
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __fw164def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8799, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('fswatch164-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 13 checks, as in Chromium)', len(RES.get('checks') or []) == 13, RES.get('error') or len(RES.get('checks') or []))
c = RES.get('closed') or {}
ok('14. the window closed: its folders no longer watched', c.get('o') is not None and (c['o'] == [[c['desk']]] if c.get('desk') else c['o'] == []), c)
ok('15. the window that went up a level says why, on the screen', RES.get('stat') == '“sub” was deleted: this is the folder it was in.' and bool(s1) and bool(RES.get('box')), (RES.get('stat'), RES.get('box')))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
