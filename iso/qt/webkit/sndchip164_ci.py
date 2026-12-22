# 1.6.4 (docs/plan-1.6.4.md Part 19, item 6): "Restart to bring sound back" on the Lite desktop: the real desktop page (iso/www) in
# rudolf-webkit on a virtual screen, as iso/qt/shell2/sndchip164_t.js takes it in Chromium, the baseline. The stand-in rudolfd answers
# events as the real one does (what is queued, once; every answer with "sound":"nochip ID" while the start's marker is there):
#   1-3 the notification (its words, kind error, its own button "Restart to bring sound back", no ⚡ Why?) drawn on the screen
#   4   no restart without the click; 5 the button: the Power dialog's own Restart, one power?action=reboot request
#   6   once per start: the next answers show nothing more; 7 no page errors.      python3 sndchip164_ci.py ./rudolf-webkit
import json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]; ID = 'c0ffee00-1234-4abc-8def-0123456789ab'
S = {'q': '', 'mark': '', 'power': []}
class Api:
    def full(self, m, a, q, b):
        if a == 'events':
            o = {'ok': True, 'events': S['q']}; S['q'] = ''
            if S['mark']: o['sound'] = 'nochip ' + S['mark']
            return (200, o)
        if a == 'power': S['power'].append(m + ' ' + q); return (200, {'ok': True})
        if a == 'test/ev': S['mark'] = ID; S['q'] += 'sound nochip ' + ID + '\n'; return (200, {'ok': True})
        return None
TITLE = 'No sound from the speakers'
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof sndChipSeen=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  await fetch('/api/test/ev',{method:'POST'});
  const T='No sound from the speakers';const d=await until(()=>[...document.querySelectorAll('#ntoasts .ntoast')].find(x=>x.querySelector('.ntx > b').textContent==T),20000);
  const b=d.querySelector('.nbtn'),r=b?b.getBoundingClientRect():null,dr=d.getBoundingClientRect();
  await post('toast',{t:d.querySelector('.ntx > b').textContent,b:d.querySelector('.ntx > div').textContent,k:d.className,btn:b?b.textContent:'',why:!!d.querySelector('.bzwhy'),
   rect:r?[r.left,r.top,r.width,r.height]:null,box:[dr.left,dr.top,dr.width,dr.height]});
  await post('shot',true);await wait(2500);await post('before',true);
  for(let i=0;i<4;i++){await fetch('/api/test/ev',{method:'POST'});await wait(2000)}
  await post('count',NC.filter(n=>n.t==T).length);
  b.click();await wait(4000);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();</script>'''
P = Page(TEST, 8721, Api()); RES = P.res; p = P.run(BIN)
s1 = None; nbefore = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot' in RES and not s1: time.sleep(0.4); s1 = shot('sndchip164-lite.png')
    if 'before' in RES and nbefore is None: nbefore = len(S['power'])
    time.sleep(0.2)
ok = Checks()
t = RES.get('toast') or {}
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
ok('1. "sound nochip": the notification\'s words, kind error', t.get('t') == TITLE and t.get('b') == 'The sound chip did not start with the computer. A restart usually brings it back.' and 'error' in (t.get('k') or ''), t)
ok('2. its own button "Restart to bring sound back", below the text, no ⚡ Why?', t.get('btn') == 'Restart to bring sound back' and not t.get('why') and t.get('rect') and t['rect'][2] > 100 and t['rect'][1] > t['box'][1] + 30, t)
def drawn(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + r[3] / 2))[:3]) for x in range(8, int(r[2]) - 8, 2)]; return max(v) - min(v)
dv = drawn(t.get('rect'))
ok('3. the button is drawn on the screen (its words stand out from it)', dv is not None and dv > 200, dv)
ok('4. no restart without the click', nbefore == 0, {'before': nbefore, 'power': S['power']})
ok('5. the button: the Power dialog\'s own Restart, one power?action=reboot request', len(S['power']) == 1 and S['power'][0].startswith('POST action=reboot&t=files='), S['power'])
ok('6. once per start: the line and the marker again show nothing more', RES.get('count') == 1, RES.get('count'))
ok('7. no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
