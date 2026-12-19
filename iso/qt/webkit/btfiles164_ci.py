# 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a
# virtual screen, the same steps as iso/qt/shell2/btfiles164_t.js takes in Chromium, the baseline (the steps are
# iso/qt/shell2/btfiles164_steps.js's), with the same stand-in for rudolfd's bt/files requests (iso/qt/host/fixtures/btfiles_rd.py); then the
# question about a file offered (the page's own box on Lite, as on Chromium), read back from the screen.   python3 btfiles164_ci.py ./rudolf-webkit
import json, os, re, sys, tempfile, time, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import Page, JS_HEAD, shot, px, Checks
from btfiles_rd import BtFiles
BIN = sys.argv[1]; BT = BtFiles(tempfile.mkdtemp(prefix='btf164-'))
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/btfiles164_steps.js'), encoding='utf-8').read(), re.S).group(1)
class Api:
    def full(self, m, a, q, b):
        if a == 'test/btfiles': return BT.test(m, b)
        if a in ('bt', 'bt/files') or a.startswith('bt/files/') or a in ('fs/read', 'fs/delete') or a in ('fs/list', 'fs/tree') and (urllib.parse.parse_qs(q).get('path') or [''])[0].startswith('/media/btstick'):
            c, o = BT.handle(m, a, q, b)
            return (404, {'ok': False, 'error': 'not found'}) if c == 'raw' else (c, o)   # (no home on the disk here: nothing received is read)
        return None
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&typeof btfWin=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __bt164def();const r=await __bt164();await post('checks',r.checks);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.ntoast,.rtoast,.toast').forEach(x=>x.remove());
  await fetch('/api/test/btfiles',{method:'POST',body:JSON.stringify({reset:true})});await fetch('/api/test/btfiles',{method:'POST',body:JSON.stringify({offer:{id:'0000c001',name:'holiday.jpg',size:2400000,device:'Pixel 8'}})});
  evDispatch('btfile {"id":"0000c001","dir":"in","state":"asking"}');await until(()=>document.querySelector('.btf64q'),8000);await wait(600);
  const q=document.querySelector('.btf64q'),t=q.children[1],qr=q.getBoundingClientRect(),tr=t.getBoundingClientRect();
  await post('box',{box:[qr.left,qr.top,qr.width,qr.height],text:[tr.left,tr.top,tr.width,tr.height],say:t.textContent,vw:innerWidth,vh:innerHeight});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __bt164def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8794, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 300
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('btfiles164-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 16 checks, as in Chromium)', len(RES.get('checks') or []) == 16, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
# (the question's box: at the bottom right as in Chromium, white, its words standing out from it)
def contrast(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + r[3] / 2))[:3]) for x in range(int(r[2] * .1), int(r[2] * .9), 2)]; return max(v) - min(v)
c, bx = contrast(b.get('text')), b.get('box')
ground = sum(px(s1, int(bx[0] + 6), int(bx[1] + bx[3] / 2))[:3]) if bx and s1 else None
ok('17. the question about a file offered, on the screen: "Accept “holiday.jpg” (2.29 MB) from Pixel 8?", at the bottom right, white, its words drawn', b.get('say') == 'Accept “holiday.jpg” (2.29 MB) from Pixel 8?' and bx and abs(bx[0] + bx[2] - (b['vw'] - 16)) <= 1 and abs(bx[1] + bx[3] - (b['vh'] - 64)) <= 1 and ground is not None and ground > 750 and c is not None and c > 150, {'box': b, 'contrast': c, 'ground': ground})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
