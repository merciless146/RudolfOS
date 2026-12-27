# 1.6.5 (docs/plan-1.6.5.md Part 18, item 5 a): File Explorer's address as buttons on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on
# a virtual screen, the same steps as iso/qt/shell2/xpath165_t.js takes in Chromium, the baseline (xpath165_steps.js), against the same stand-in
# rudolfd (iso/qt/native/same_rd.py, fixtures/hid_rd.py); then a real mouse and keyboard (xdotool).
#   python3 xpath165_ci.py ./rudolf-webkit
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]; PORT = 8737
SRC = open(os.path.join(HERE, '../shell2/xpath165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1).replace('${N}', re.search(r'const N = (\d+);', SRC).group(1)); COUNT = int(re.search(r'COUNT: (\d+)', SRC).group(1))
D = tempfile.mkdtemp(prefix='xpath165-')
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
  await until(()=>typeof hdOn=='function'&&hdOn(),30000);await until(()=>USER.chome&&CHOME,60000);await wait(1500);await __xp165def();
  Object.keys(HOME).forEach(k=>delete HOME[k]);await homeLoad();if(!CHOME)chAttach();await wait(300);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  const r=await __xp165();await post('checks',r.checks);await post('ms',r.ms);
  await __xp165show('way');const X=__xp165win(),Q=s=>X.body.querySelector(s),mid=e=>{const r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]},st=()=>{const m=__xp165menu(),h=m&&m.querySelector('.hi span');return{at:Q('.ad').xat,a:document.activeElement.className,txt:Q('.xad').classList.contains('txt'),m:m?h&&h.textContent||'-':null}},next=()=>{const n=window.__stage||0;return until(()=>(window.__stage||0)>n,15000).catch(()=>{}).then(()=>wait(300))};
  await post('at1',mid([...X.body.querySelectorAll('.xcb')].find(b=>b.textContent=='Home').nextElementSibling));await next();await post('r1',st());
  await post('at2',mid([...__xp165menu().querySelectorAll('.cmi')].find(e=>/Pictures/.test(e.textContent))));await next();await post('r2',st());
  const v=Q('.xcr').getBoundingClientRect();await post('at3',[v.right-12,v.top+v.height/2]);await next();await post('r3',st());await next();await post('r4',st());
  await __xp165show('list');await post('pic',true);await wait(1500);
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
window.__stage=0;addEventListener('keyup',e=>{if(e.key=='F9')window.__stage++},true);
async function __xp165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, PORT, Api()); RES = P.res; p = P.run(BIN)
end = time.time() + 240; step = 0
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
def click(k): x, y = RES[k]; xdo('mousemove', int(x), int(y)); time.sleep(.2); xdo('click', 1); time.sleep(.5)
def f9(): xdo('key', 'F9')
# each step once its place is known, then F9 (which nothing here takes) to say it was done
def s1(): time.sleep(.5); click('at1'); f9()
def s2(): click('at2'); f9()
def s3(): click('at3'); f9()
def s4(): xdo('type', '--delay', '60', 'Home/Documents/Taxes'); xdo('key', 'Return'); time.sleep(.6); f9()
STEPS4 = [('at1', s1), ('at2', s2), ('at3', s3), ('r3', s4), ('pic', lambda: shot('xpath165-lite.png'))]
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if step < len(STEPS4) and STEPS4[step][0] in RES: STEPS4[step][1](); step += 1
    time.sleep(0.1)
ok = Checks()
ok('the desktop is up in WebKit, the account\'s files on the disk', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % COUNT, len(RES.get('checks') or []) == COUNT, RES.get('error') or len(RES.get('checks') or []))
a, b, c, d = [RES.get('r%d' % i) or {} for i in (1, 2, 3, 4)]
ok('28. a real mouse: the \u203a after Home opens its folders, Documents ticked and the keys at it', a.get('m') == 'Documents', a)
ok('29. ...a click on Pictures: there, the list with the keyboard', b.get('at') == 'Home/Pictures' and b.get('m') is None and 'xc' in b.get('a', '').split(), b)
ok('30. ...a click at the end of the bar: the text box', c.get('txt') is True and c.get('a') == 'ad', c)
ok('31. ...an address typed, Enter: there, the buttons again', d.get('at') == 'Home/Documents/Taxes' and d.get('txt') is False and 'xc' in d.get('a', '').split(), d)
print('ms:', RES.get('ms'))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); RD.terminate(); shutil.rmtree(D, ignore_errors=True); sys.exit(ok.end())
