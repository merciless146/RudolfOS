# 1.6.5 (docs/plan-1.6.5.md Part 18, item 9): Open in Terminal in File Explorer's right-click menu, on the Lite desktop: the real desktop page (iso/www)
# in rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/termat165_t.js takes in Chromium, the baseline (termat165_steps.js), against the
# same stand-in rudolfd (iso/qt/native/same_rd.py, fixtures/hid_rd.py and term_rd.py); then real keys.   python3 termat165_ci.py ./rudolf-webkit
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]; PORT = 8787
SRC = open(os.path.join(HERE, '../shell2/termat165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1); COUNT = int(re.search(r'COUNT: (\d+)', SRC).group(1))
D = tempfile.mkdtemp(prefix='termat165-')
for f in ('diskhome', 'hid', 'term'): open(os.path.join(D, f), 'w').write('1')
open(os.path.join(D, 'ls.json'), 'w').write('{"gen":1,"data":{}}'); open(os.path.join(D, 'keys.json'), 'w').write('{}')
RD = subprocess.Popen(['python3', os.path.join(HERE, '../native/same_rd.py'), str(PORT + 1), D], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def ask(m, w, q, b):
    r = urllib.request.Request('http://127.0.0.1:%d/api/%s%s' % (PORT + 1, w, '?' + q if q else ''), data=b if m == 'POST' else None, method=m, headers={'X-Rudolf-Token': 'tok160same'})
    try:
        with urllib.request.urlopen(r, timeout=30) as a: return a.status, a.headers.get('content-type') or '', a.read()
    except urllib.error.HTTPError as e: return e.code, e.headers.get('content-type') or '', e.read()
class Api:
    def __call__(s, a, q): return None
    def full(s, m, w, q, b):
        """what the page's files and the terminal ask of rudolfd: the stand-in's own answer, as it is"""
        if not re.match(r'(home$|home/|dl/space|test/|fs/|term/|debian/)', w): return None
        try: c, t, body = ask(m, w, q, b)
        except Exception:
            def gone(h): h.close_connection = True; h.connection.shutdown(2)
            return 'stream', gone
        return 'stream', lambda h: h.send(c, body, t or 'application/json')
for i in range(60):
    try: ask('POST', 'test/hid', '', b'{"reset":true}'); break
    except Exception: time.sleep(0.25)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push(Object.assign({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'}),{n:'Bob',h:await pwMake('b1'),r:'user',id:'uBobC3d4'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');
  await until(()=>typeof hdOn=='function'&&hdOn(),30000);await until(()=>USER.chome&&CHOME,60000);await wait(1500);await __ta165def();
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  const r=await __ta165();await post('checks',r.checks);wins.filter(w=>w.term).forEach(w=>w.close());
  await __ta165T({zero:true});await __ta165show();__ta165x().focus();__ta165x().body.querySelector('.xc').focus();await post('keys',true);
  await until(()=>document.querySelector('.cmenu .hi'),15000).catch(()=>{});const h=()=>{const e=document.querySelector('.cmenu .hi span');return e?e.textContent:''};await post('first',h());
  await until(()=>/^Open in Terminal$/.test(h()),15000).catch(()=>{});await post('there',h());
  let o=[];for(let i=0;i<60&&!o.length;i++){await wait(250);o=(await __ta165T()).opened}await wait(700);const w=wins.find(w=>w.term);await post('opened',{o,n:w&&w.term.tabs().length,has:!!w&&w.el.contains(document.activeElement)});await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
async function __ta165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, PORT, Api()); RES = P.res; p = P.run(BIN)
k = 0; end = time.time() + 300
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'keys' in RES and k == 0: k = 1; time.sleep(.5); xdo('key', 'shift+F10')
    if 'first' in RES and k == 1:
        k = 2; time.sleep(.3); shot('termat165-lite.png')
        for i in range(2): xdo('key', 'Down'); time.sleep(.2)
        for i in range(4):
            if 'there' in RES: break
            time.sleep(.4)
            if 'there' not in RES: xdo('key', 'Down')
    if 'there' in RES and k == 2: k = 3; time.sleep(.2); xdo('key', 'Return')
    time.sleep(0.1)
ok = Checks()
ok('the desktop is up in WebKit, the account\'s files on the disk', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % COUNT, len(RES.get('checks') or []) == COUNT, RES.get('error') or len(RES.get('checks') or []))
o = RES.get('opened') or {}
ok('by real keys alone: Shift+F10 opens the selected folder\'s menu, the arrows, Enter; the Terminal in that folder has the keyboard', RES.get('first') == 'Open' and RES.get('there') == 'Open in Terminal' and len(o.get('o') or []) == 1 and o['o'][0].endswith('/Documents/Taxes') and o.get('n') == 1 and o.get('has') is True, [RES.get('first'), RES.get('there'), o, RES.get('error')])
ok('no page errors', not P.errors, P.errors)
P.stop(); RD.kill(); shutil.rmtree(D, ignore_errors=True); sys.exit(ok.end())
