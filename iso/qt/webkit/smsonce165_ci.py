# 1.6.5 (docs/plan-1.6.5.md Part 16, item 14): Messages on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual screen, the
# same steps as iso/qt/shell2/smsonce165_t.js takes in Chromium, the baseline (iso/qt/shell2/smsonce165_steps.js); then "This may have been sent" with
# its two buttons, read back from the screen.   python3 smsonce165_ci.py ./rudolf-webkit
import os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/smsonce165_steps.js'), encoding='utf-8').read(), re.S).group(1)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof messagesApp=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __sms165def();const r=await __sms165();await post('checks',r.checks);
  document.querySelectorAll('.toast').forEach(x=>x.remove());await __sms165show();const q=MSG.W.body.querySelector('.msgq'),at=e=>{const x=e.getBoundingClientRect();return[x.left,x.top,x.width,x.height]};
  await post('box',{again:at(q.querySelector('.msgre')),leave:at(q.querySelector('.msglv')),text:q.parentNode.querySelector('.msgst').textContent});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __sms165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8834); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('smsonce165-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 17 checks, as in Chromium)', len(RES.get('checks') or []) == 17, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
# (each button drawn on the message's blue, its words standing out from it)
def contrast(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + r[3] / 2))[:3]) for x in range(4, int(r[2]) - 4, 1)]; return max(v) - min(v)
def both(): return [contrast(b.get('again')), contrast(b.get('leave'))]
c = both(); end = time.time() + 10   # (a busy machine may paint later: looked at again, 10 s at most)
while 'done' in RES and not all(x and x > 200 for x in c) and time.time() < end and p.poll() is None: time.sleep(0.4); s1 = shot('smsonce165-lite.png'); c = both()
ok('18. on the screen: This may have been sent, with its two buttons', b.get('text') == 'This may have been sent' and all(x and x > 200 for x in c), {'box': b, 'contrast': c})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
