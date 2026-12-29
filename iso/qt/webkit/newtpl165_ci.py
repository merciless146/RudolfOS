# 1.6.5 (docs/plan-1.6.5.md Part 18, item 10): New… in File Explorer's right-click menu, on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit
# on a virtual screen, the same steps as iso/qt/shell2/newtpl165_t.js takes in Chromium, the baseline (newtpl165_steps.js), against the same stand-in
# rudolfd (iso/qt/native/same_rd.py, fixtures/hid_rd.py); then real keys.   python3 newtpl165_ci.py ./rudolf-webkit
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]; PORT = 8827
SRC = open(os.path.join(HERE, '../shell2/newtpl165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1); COUNT = int(re.search(r'COUNT: (\d+)', SRC).group(1))
D = tempfile.mkdtemp(prefix='newtpl165-')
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
  await until(()=>typeof hdOn=='function'&&hdOn(),30000);await until(()=>USER.chome&&CHOME,60000);await wait(1500);await __nt165def();
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  const r=await __nt165();await post('checks',r.checks);
  await __nt165F({reset:true,put:{'Templates/Zebra.txt':'stripes'}});await homeLoad();await __nt165go(homePath('DOCUMENTS'));__nt165x().focus();__nt165x().body.querySelector('.xc').focus();await post('keys',true);
  const h=()=>{const e=document.querySelector('.cmenu .hi span');return e?e.textContent:''},on=n=>until(()=>h()==n,15000).catch(()=>{});
  await on('New folder');await post('first',h());await on('New…');await post('row',h());await on('Text file');await post('menu',h());await on('Zebra.txt');await post('letter',h());
  await until(()=>document.activeElement&&document.activeElement.value=='Zebra.txt',15000).catch(()=>{});await post('field',document.activeElement&&document.activeElement.value||'');
  let f={};for(let i=0;i<60&&!('Documents/Quagga.txt' in f&&!('Documents/Zebra.txt' in f));i++){await wait(250);f=(await __nt165F()).files}await post('made',{v:f['Documents/Quagga.txt'],z:'Documents/Zebra.txt' in f,t:f['Templates/Zebra.txt'],has:__nt165x().body.contains(document.activeElement)});await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
async function __nt165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, PORT, Api()); RES = P.res; p = P.run(BIN)
k = 0; end = time.time() + 300
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'keys' in RES and k == 0: k = 1; time.sleep(.5); xdo('key', 'shift+F10')
    if 'first' in RES and k == 1:
        k = 2; time.sleep(.3)
        for i in range(2): xdo('key', 'Down'); time.sleep(.3)
    if 'row' in RES and k == 2: k = 3; time.sleep(.2); xdo('key', 'Return')
    if 'menu' in RES and k == 3: k = 4; time.sleep(.3); shot('newtpl165-lite.png'); xdo('key', 'z')
    if 'letter' in RES and k == 4: k = 5; time.sleep(.2); xdo('key', 'Return')
    if 'field' in RES and k == 5: k = 6; time.sleep(.2); xdo('type', '--delay', '40', 'Quagga'); time.sleep(.2); xdo('key', 'Return')
    time.sleep(0.1)
ok = Checks()
ok('the desktop is up in WebKit, the account\'s files on the disk', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % COUNT, len(RES.get('checks') or []) == COUNT, RES.get('error') or len(RES.get('checks') or []))
m = RES.get('made') or {}
ok('by real keys alone: Shift+F10, the arrows, Enter, a letter, Enter; the new name typed over the old, its ending kept; the list has the keyboard again', [RES.get(x) for x in ('first', 'row', 'menu', 'letter', 'field')] == ['New folder', 'New…', 'Text file', 'Zebra.txt', 'Zebra.txt'] and m == {'v': 'stripes', 'z': False, 't': 'stripes', 'has': True}, [RES.get(x) for x in ('first', 'row', 'menu', 'letter', 'field')] + [m, RES.get('error')])
ok('no page errors', not P.errors, P.errors)
P.stop(); RD.kill(); shutil.rmtree(D, ignore_errors=True); sys.exit(ok.end())
