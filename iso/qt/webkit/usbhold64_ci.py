# 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2; built by Claude in Freebuff's place, the owner 2026-12-07): the new keyboard's
# question on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual screen, with a stand-in rudolfd, the
# steps iso/qt/shell2/usbhold64_t.js takes in Chromium (the baseline): the page says it can ask (usb/hold/asker?on=1); rudolfd's
# usb event "ask" brings "A new keyboard was plugged in: allow it?" at the bottom right, the keyboard's name as text; Allow and
# Don't allow answer it; the unlock's line says what was let in. And the box on the screen, white, read from a screenshot.
#   python3 usbhold64_ci.py ./rudolf-webkit
import os, sys, time, json, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]; M = {'ask': None, 'calls': []}
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof usbAskBox=='function'&&typeof lockScreen=='function'&&typeof evDispatch=='function',40000);
  try{svj('bd95setup',1)}catch(e){}const o=document.getElementById('oobe');o&&o.remove();const l=document.getElementById('login');if(l)l.style.display='none';
  wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];await post('up',!!USER);await wait(1200);
  await fetch('/api/test/ask?set=1-7',{method:'POST'});evDispatch('usb {"a":"ask","dev":"1-7"}\n');
  await until(()=>document.querySelector('.usb64q'),6000).catch(()=>0);
  {const b=document.querySelector('.usb64q');const r=b&&b.getBoundingClientRect();
   await post('box',b?{t:b.innerText,x:innerWidth-r.right,y:innerHeight-r.bottom,w:r.width,b:[...b.querySelectorAll('button')].map(x=>x.textContent),bold:!!b.querySelector('b'),foc:b.contains(document.activeElement),
    r:[r.left,r.top,r.width,r.height]}:null)}
  await post('shotbox',true);await wait(1500);
  document.querySelector('.usb64q button.pri').click();await wait(800);
  await post('afterallow',!!document.querySelector('.usb64q'));
  await fetch('/api/test/ask?set=3-1.4',{method:'POST'});evDispatch('usb {"a":"ask","dev":"3-1.4"}\n');
  await until(()=>document.querySelector('.usb64q'),6000).catch(()=>0);
  {const b=document.querySelector('.usb64q button:not(.pri)');b&&b.click()}await wait(800);
  await post('afterdeny',!!document.querySelector('.usb64q'));
  window.__lockDone&&window.__lockDone();await wait(1200);
  await post('line',(document.body.innerText.match(/Plugged in while the screen was locked, now let in: Maker Stick \(USB drive\)\./g)||[]).length);
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();</script>'''
def api(a, q):
    qs = urllib.parse.parse_qs(q or '')
    if a.startswith('usb/hold'): M['calls'].append(a + ('?' + q if q else ''))
    if a == 'test/ask':
        d = qs.get('set', [''])[0]; M['ask'] = {'dev': d, 'name': 'Evil <b>Corp</b> Keys & Co', 'id': '1234:5678:X', 'kind': 'Keyboard'}; return {'ok': True}
    if a == 'usb/hold': return {'ok': True, 'locked': False, 'asker': True, 'keyboard': True, 'held': [], 'ask': M['ask'], 'kept': []}
    if a in ('usb/hold/allow', 'usb/hold/deny'):
        if M['ask'] and M['ask']['dev'] == qs.get('dev', [''])[0]: M['ask'] = None
        return {'ok': True}
    if a == 'usb/hold/unlock': return {'ok': True, 'in': ['Maker Stick (USB drive)'], 'asked': []}
    return None
P = Page(TEST, 8609, api); RES = P.res; p = P.run(BIN)
shots = {}; end = time.time() + 120
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shotbox' in RES and 'shotbox' not in shots: time.sleep(0.8); shots['shotbox'] = shot('usbhold64-box.png')
    time.sleep(0.3)
ok = Checks(); C = M['calls']
ok('0. the desktop is up in WebKit, signed in', RES.get('up') is True, RES.get('error') or RES)
ok('1. the page says it can ask about a new keyboard (POST usb/hold/asker?on=1)', 'usb/hold/asker?on=1' in C, C)
bx = RES.get('box') or {}
ok('2. rudolfd\'s usb event "ask": "A new keyboard was plugged in: allow it?", the name as text (no markup)',
   'A new keyboard was plugged in: allow it?' in (bx.get('t') or '') and 'Evil <b>Corp</b> Keys & Co' in (bx.get('t') or '') and not bx.get('bold'), bx)
ok("3. ...at the bottom right as in Chromium (16 px, 64 px), Don't allow then Allow, the keyboard's focus not taken",
   abs((bx.get('x') or 0) - 16) < 1 and abs((bx.get('y') or 0) - 64) < 1 and (bx.get('w') or 999) <= 374 and bx.get('b') == ["Don't allow", 'Allow'] and not bx.get('foc'), bx)
r = bx.get('r') or [0, 0, 0, 0]; c = px(shots.get('shotbox', ''), int(r[0] + 6), int(r[1] + r[3] / 2)) if r[2] else None
ok('4. ...and on the screen: the white box', bool(c) and min(c) > 245, c)
ok('5. Allow: usb/hold/allow?dev=1-7, the box gone', 'usb/hold/allow?dev=1-7' in C and RES.get('afterallow') is False, [C, RES.get('afterallow')])
ok("6. Don't allow: usb/hold/deny?dev=3-1.4, the box gone", 'usb/hold/deny?dev=3-1.4' in C and RES.get('afterdeny') is False, [C, RES.get('afterdeny')])
ok('7. the unlock: one line says what was let in', RES.get('line') == 1, RES.get('line'))
ok('8. no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
