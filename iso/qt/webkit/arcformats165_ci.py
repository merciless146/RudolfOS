# 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 9): archives other than ZIP in Archive Manager on the Lite
# desktop: the real desktop page (iso/www) in rudolf-webkit (WebKitGTK, the engine of Lite and Native) on a virtual screen, the same steps
# as iso/qt/shell2/arcformats165_t.js takes in Chromium, the baseline (the steps are iso/qt/shell2/arcformats165_steps.js's): a .TAR, .TAR.GZ,
# .TGZ and .GZ read in the page by WebKit's own DecompressionStream, the others said.   python3 arcformats165_ci.py ./rudolf-webkit
import json, os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, Checks
BIN = sys.argv[1]
SRC = open(os.path.join(HERE, '../shell2/arcformats165_steps.js'), encoding='utf-8').read()
FX = json.loads(re.search(r'^const FX = (\{.*?\});$', SRC, re.M).group(1))
COUNT = int(re.search(r'^const COUNT = (\d+);', SRC, re.M).group(1))
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1).replace('${JSON.stringify(FX)}', json.dumps(FX))
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof archiveApp=='function'&&typeof arcRead=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());window.elevate=async()=>true;window.notify=()=>{};
  if(!node(homePath('DOCUMENTS')))node(homePath())['DOCUMENTS']={};
  await post('up',{ds:typeof DecompressionStream,cs:typeof CompressionStream,ua:navigator.userAgent});
  __arc165def();const r=await __arc165(homePath('DOCUMENTS'));await post('checks',r.checks);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __arc165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8728, None); RES = P.res; p = P.run(BIN)
end = time.time() + 300
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None: time.sleep(0.3)
ok = Checks()
up = RES.get('up') or {}
ok('the desktop is up in WebKit', bool(up), RES.get('error') or RES)
ok('WebKit has DecompressionStream (what reads a .gz in the page)', up.get('ds') == 'function', up)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % COUNT, len(RES.get('checks') or []) == COUNT, RES.get('error') or len(RES.get('checks') or []))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
