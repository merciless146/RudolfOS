# 1.6.5 (docs/plan-1.6.5.md Part 18, item 6): File Explorer's list in groups and the size of its icons on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on
# a virtual screen, the same steps as iso/qt/shell2/xgroup165_t.js takes in Chromium, the baseline (xgroup165_steps.js), against the same stand-in
# rudolfd (iso/qt/native/same_rd.py, fixtures/hid_rd.py); then a real mouse and keyboard (xdotool).
#   python3 xgroup165_ci.py ./rudolf-webkit
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]; PORT = 8773
SRC = open(os.path.join(HERE, '../shell2/xgroup165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1).replace('${N}', re.search(r'const N = (\d+);', SRC).group(1)); COUNT = int(re.search(r'COUNT: (\d+)', SRC).group(1))
D = tempfile.mkdtemp(prefix='xgroup165-')
for f in ('diskhome', 'hid'): open(os.path.join(D, f), 'w').write('1')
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
        if not re.match(r'(home$|home/|dl/space|test/hid|fs/)', w): return None
        try: c, t, body = ask(m, w, q, b)
        except Exception:   # (none where it gives none: a connection closed)
            def gone(h): h.close_connection = True; h.connection.shutdown(2)
            return 'stream', gone
        def raw(h): h.send(c, body, t or 'application/json')
        return 'stream', raw
for i in range(60):
    try: ask('POST', 'test/hid', '', b'{"reset":true}'); break
    except Exception: time.sleep(0.25)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push(Object.assign({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'}),{n:'Bob',h:await pwMake('b1'),r:'user',id:'uBobC3d4'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');
  await until(()=>typeof hdOn=='function'&&hdOn(),30000);await until(()=>USER.chome&&CHOME,60000);await wait(1500);await __xg165def();
  Object.keys(HOME).forEach(k=>delete HOME[k]);await homeLoad();if(!CHOME)chAttach();await wait(300);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  const r=await __xg165();await post('checks',r.checks);await post('ms',r.ms);
  const X=__xg165win(),row=n=>X.body.querySelector('.xc [data-n="'+n+'"]'),head=t=>[...X.body.querySelectorAll('.xgh button')].find(b=>b.querySelector('.xgt').textContent==t),mid=e=>{const r=e.getBoundingClientRect();return[r.left+Math.min(60,r.width/2),r.top+r.height/2]},st=()=>{const a=document.activeElement;return{a:a.dataset.g||a.className,h:[...X.body.querySelectorAll('.xgh button')].map(x=>x.querySelector('.xgt').textContent+(x.getAttribute('aria-expanded')=='false'?' -':'')),s:X.body.querySelector('.stat').textContent,z:ld('bd95xico:'+uid(),100)}},next=()=>{const n=window.__stage;return until(()=>window.__stage>n,20000)};
  X.el.style.left='0px';X.el.style.top='10px';X.el.style.width='683px';X.el.style.height='600px';await __xg165show('type');let n=next();await post('at1',mid(head('Text file')));await n;await wait(200);await post('r1',st());
  head('Text file').focus();n=next();await post('k2',true);await n;await wait(200);await post('r2',st());await post('pic1',true);await wait(1200);
  await __xg165show('date');n=next();await post('at3',mid(row('b.txt')));await n;await wait(300);await post('r3',st());
  n=next();const z=X.body.querySelector('.xzs').getBoundingClientRect();await post('at4',[z.right-4,z.top+z.height/2]);await n;await wait(300);await post('r4',st());
  await __xg165show('thumbs');await post('pic',true);await wait(1500);
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
window.__stage=0;addEventListener('keyup',e=>{if(e.key=='F9')window.__stage++},true);
async function __xg165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, PORT, Api()); RES = P.res; p = P.run(BIN)
end = time.time() + 240; step = 0
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
def click(k): x, y = RES[k]; xdo('mousemove', int(x), int(y)); time.sleep(.2); xdo('click', 1); time.sleep(.5)
def f9(): xdo('key', 'F9')
# each step once its place is known, then F9 (which nothing here takes) to say it was done
def s1(): time.sleep(.5); click('at1'); f9()
def s2():
    for k in ('Up', 'space'): xdo('key', k); time.sleep(.3)
    f9()
def s3():
    x, y = RES['at3']; xdo('mousemove', int(x), int(y)); time.sleep(.2); xdo('keydown', 'ctrl')
    for k in range(2): xdo('click', 4); time.sleep(.3)
    xdo('keyup', 'ctrl'); time.sleep(.2); f9()
def s4(): click('at4'); f9()
STEPS4 = [('at1', s1), ('k2', s2), ('pic1', lambda: shot('xgroup165-lite.png')), ('at3', s3), ('at4', s4), ('pic', lambda: shot('xgroup165-lite-thumbs.png'))]
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if step < len(STEPS4) and STEPS4[step][0] in RES: STEPS4[step][1](); step += 1
    time.sleep(0.1)
ok = Checks()
ok('the desktop is up in WebKit, the account\'s files on the disk', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % COUNT, len(RES.get('checks') or []) == COUNT, RES.get('error') or len(RES.get('checks') or []))
a, b, c, d = [RES.get('r%d' % i) or {} for i in (1, 2, 3, 4)]
ok('33. a real mouse: a heading folds its group, and the list has the keyboard', a.get('h') == ['Folders', 'CSV file -', 'Text file -'] and 'xc' in a.get('a', ''), a)
ok('34. a real keyboard on a heading: Up, then Space unfolds the one before', b.get('h') == ['Folders', 'CSV file', 'Text file -'] and b.get('a') == 't:CSV file', b)
ok('35. Ctrl and a real wheel, two notches: the icons two sizes larger', c.get('z') == 160, c)
ok('36. the slider clicked at its end: the largest', d.get('z') == 300, d)
print('ms:', RES.get('ms'))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); RD.terminate(); shutil.rmtree(D, ignore_errors=True); sys.exit(ok.end())
