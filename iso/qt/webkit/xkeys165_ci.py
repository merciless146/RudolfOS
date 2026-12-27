# 1.6.5 (docs/plan-1.6.5.md Part 18, item 5 b and c): File Explorer by the keyboard on the Lite desktop: the real desktop page (iso/www) in
# rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/xkeys165_t.js takes in Chromium, the baseline (xkeys165_steps.js), against the
# same stand-in rudolfd (iso/qt/native/same_rd.py, fixtures/xlist_rd.py); then a real keyboard (xdotool).
#   python3 xkeys165_ci.py ./rudolf-webkit
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]; PORT = 8733
SRC = open(os.path.join(HERE, '../shell2/xkeys165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1).replace('${N}', re.search(r'const N = (\d+);', SRC).group(1)); COUNT = int(re.search(r'COUNT: (\d+)', SRC).group(1))
D = tempfile.mkdtemp(prefix='xkeys165-')
for f in ('diskhome', 'xlist'): open(os.path.join(D, f), 'w').write('1')
open(os.path.join(D, 'ls.json'), 'w').write('{"gen":1,"data":{}}'); open(os.path.join(D, 'keys.json'), 'w').write('{}')
RD = subprocess.Popen(['python3', os.path.join(HERE, '../native/same_rd.py'), str(PORT + 1), D], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def ask(m, w, q, b, head={}):
    r = urllib.request.Request('http://127.0.0.1:%d/api/%s%s' % (PORT + 1, w, '?' + q if q else ''), data=b if m == 'POST' else None, method=m, headers=dict(head, **{'X-Rudolf-Token': 'tok160same'}))
    try:
        with urllib.request.urlopen(r, timeout=30) as a: return a.status, a.headers.get('content-type') or '', a.read()
    except urllib.error.HTTPError as e: return e.code, e.headers.get('content-type') or '', e.read()
class Api:
    def __call__(s, a, q): return None
    def full(s, m, w, q, b):
        """what the page's files and the status line ask of rudolfd: the stand-in's own answer, as it is"""
        if not re.match(r'(home$|home/|dl/space|test/xlist|fs/)', w): return None
        c, t, body = ask(m, w, q, b)
        def raw(h): h.send(c, body, t or 'application/json')
        return 'stream', raw
for i in range(60):
    try: ask('POST', 'test/xlist', '', b'{"reset":true}'); break
    except Exception: time.sleep(0.25)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push(Object.assign({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'}),{n:'Bob',h:await pwMake('b1'),r:'user',id:'uBobC3d4'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');
  await until(()=>typeof hdOn=='function'&&hdOn(),30000);await until(()=>USER.chome&&CHOME,60000);await wait(1500);await __xk165def();await __xk165files();
  Object.keys(HOME).forEach(k=>delete HOME[k]);await homeLoad();if(!CHOME)chAttach();await wait(300);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  const r=await __xk165();await post('checks',r.checks);await post('ms',r.ms);
  await __xk165show();const X=__xk165win(),st=()=>{const pn=X.__ph.tabs()[0].panes[0];return{sel:[...pn.sel].map(k=>k.split('/').at(-1)),a:document.activeElement.className,tabs:X.__ph.tabs().length}};
  await post('show',st());for(const k of ['keys1','keys2','keys3']){const n=window.__stage||0;await until(()=>(window.__stage||0)>n,15000).catch(()=>{});await wait(300);await post(k,st())}
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
window.__stage=0;addEventListener('keyup',e=>{if(e.key=='F9')window.__stage++},true);
async function __xk165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, PORT, Api()); RES = P.res; p = P.run(BIN)
end = time.time() + 240; step = 0
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
# the real keyboard: each group of keys, then F9 (which nothing here takes) to say it was pressed
KEYS = [('show', ['Home', 'shift+Down', 'shift+Down', 'ctrl+End', 'ctrl+space']), ('keys1', ['Escape', 'n']), ('keys2', ['ctrl+t', 'ctrl+Tab', 'ctrl+w'])]
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if step < len(KEYS) and KEYS[step][0] in RES:
        if step == 0: time.sleep(0.5); shot('xkeys165-lite.png')
        for k in KEYS[step][1]: xdo('key', k); time.sleep(.12)
        xdo('key', 'F9'); step += 1
    time.sleep(0.2)
ok = Checks()
ok('the desktop is up in WebKit, the account\'s files on the disk', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % COUNT, len(RES.get('checks') or []) == COUNT, RES.get('error') or len(RES.get('checks') or []))
a, b, c = [RES.get('keys%d' % i) or {} for i in (1, 2, 3)]
ok('41. a real keyboard: Home, Shift+Down twice, Ctrl+End, Ctrl+Space: four chosen', len(a.get('sel', [])) == 4 and a.get('a') == 'xc', a)
ok('42. ...Escape, then n: Notes.txt', b.get('sel') == ['Notes.txt'], b)
ok('43. ...Ctrl+T, Ctrl+Tab, Ctrl+W: one tab again, the list with the keyboard', c.get('tabs') == 1 and c.get('a') == 'xc', c)
print('in a folder of 20,001 items, ms (mean, most):', RES.get('ms'))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); RD.terminate(); shutil.rmtree(D, ignore_errors=True); sys.exit(ok.end())
