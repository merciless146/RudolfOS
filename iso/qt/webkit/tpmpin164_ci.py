# 1.6.4 (docs/plan-1.6.4.md Part 4, item 5; built by Claude in Freebuff's place): Security › Drive encryption's "Unlock with the TPM and a
# PIN" on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual screen, with a stand-in rudolfd, the steps
# iso/qt/shell2/tpmpin164pg_t.js takes in Chromium (the baseline): the row with no PIN (Off, Set a PIN…), Set a PIN… sending
# crypt/tpm-pin with {"k","pin"} in its body, the row drawn again (On, the tries left, Change the PIN…, Stop using the PIN…), then Stop
# using the PIN… sending crypt/tpm-off with {"k"}. The page's own requests are kept by a wrapper around fetch; the row on the screen is
# read from a screenshot.
#   python3 tpmpin164_ci.py ./rudolf-webkit
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]; M = {'tpm': {'chip': True, 'pin': False, 'state': 'none', 'left': -1}}
TEST = '<script>' + JS_HEAD + r'''
window.__req=[];{const f0=window.fetch;window.fetch=function(u,o){try{const s=String(u);if(/\/api\/crypt\//.test(s)&&o&&o.method=='POST')__req.push([s.replace(/^.*\/api\//,''),String(o.body||'')])}catch(e){}return f0.apply(this,arguments)}}
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof fdePinDlg=='function'&&typeof settings=='function',40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
  wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.elevate=async(r,o)=>{window.__el=(window.__el||[]).concat([o&&o.fresh||'']);return true};
  await post('up',!!USER);
  const rows=()=>{const d=document.querySelector('.fde64 .fdetpm');return d?{h:d.querySelector('.fdetpmh').textContent,l:[...d.querySelectorAll('.fdetpml>div')].map(x=>x.textContent),btn:[...d.querySelectorAll('.rmrow button')].map(x=>x.textContent)}:null};
  settings('sec');await until(()=>document.querySelector('.fde64 .fdetpm .fdepin'),10000).catch(()=>0);await wait(800);
  {const b=document.querySelector('.fde64 .fdepin');b&&b.scrollIntoView({block:'center'});await wait(500);const r=b&&b.getBoundingClientRect();
   const pc=b&&b.closest('.fde64').parentElement;await post('r1',Object.assign(rows()||{},{box:r?[r.left,r.top,r.width,r.height]:null,bg:b?getComputedStyle(b).backgroundColor:'',pbg:pc?getComputedStyle(pc).backgroundColor:''}))}
  await post('shot1',true);await wait(1500);
  document.querySelector('.fde64 .fdepin').click();await until(()=>document.querySelector('.fde64n .fdepin1'),6000).catch(()=>0);await wait(300);
  {const W=wins.find(w=>w.el.querySelector('.fde64n'));await post('w',W?{t:W.el.querySelector('.t').textContent,num:W.el.querySelector('.fdepin1').inputMode,max:W.el.querySelector('.fdepin1').maxLength}:null);
   const q=s=>W.el.querySelector(s);q('.fdecur').value='correct horse battery';q('.fdepin1').value='1234';q('.fdepin2').value='1234';q('.fdego').click();await wait(300);
   await post('short',q('.fdem').textContent);
   q('.fdepin1').value='20261211';q('.fdepin2').value='20261211';q('.fdego').click()}
  await until(()=>{const r=rows();return r&&/^On:/.test(r.l[0])},6000).catch(()=>0);await wait(300);
  await post('r2',Object.assign(rows()||{},{open:!!wins.find(w=>w.el.querySelector('.fde64n'))}));
  document.querySelector('.fde64 .fdepinoff').click();await until(()=>document.querySelector('.fde64o .fdecur'),6000).catch(()=>0);await wait(300);
  {const W=wins.find(w=>w.el.querySelector('.fde64o'));W.el.querySelector('.fdecur').value='correct horse battery';W.el.querySelector('.fdego').click()}
  await until(()=>{const r=rows();return r&&/^Off:/.test(r.l[0])},6000).catch(()=>0);await wait(300);
  await post('r3',rows());await post('req',__req);await post('el',window.__el||[]);
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();</script>'''
def api(a, q):
    if a == 'crypt/status': return {'ok': True, 'encrypted': True, 'part': 'nvme0n1p3', 'tpm': M['tpm']}
    if a == 'crypt/tpm-pin': M['tpm'] = {'chip': True, 'pin': True, 'state': 'ok', 'left': 31}; return {'ok': True, 'message': 'set'}
    if a == 'crypt/tpm-off': M['tpm'] = {'chip': True, 'pin': False, 'state': 'none', 'left': -1}; return {'ok': True, 'message': 'off'}
    return None
P = Page(TEST, 8796, api); RES = P.res; p = P.run(BIN)
shots = {}; end = time.time() + 150
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and 'shot1' not in shots: time.sleep(0.8); shots['shot1'] = shot('tpmpin164-row.png')
    time.sleep(0.3)
ok = Checks(); REQ = RES.get('req') or []
ok('0. the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
r1 = RES.get('r1') or {}
ok('1. Security › Drive encryption, no PIN: "Unlock with the TPM and a PIN", Off, what it does, Set a PIN…', r1.get('h') == 'Unlock with the TPM and a PIN' and (r1.get('l') or [''])[0] == 'Off: the passphrase is asked at every start.' and len(r1.get('l') or []) == 2 and r1.get('btn') == ['Set a PIN…'], r1)
bx = r1.get('box') or [0, 0, 0, 0]
c = px(shots.get('shot1', ''), int(bx[0] + 3), int(bx[1] + bx[3] / 2)) if bx[2] else None
# The button's face as the page itself paints it (Chromium, the baseline, draws it rgb(30, 41, 59) in the default dark theme; the first
# version of this case wanted a light face, which neither engine draws), read back from the screen: the face's own colour, not the
# wallpaper's (52, 99, 149), #346395 and not the panel's behind it.
rgb = lambda s: tuple(int(float(x)) for x in __import__('re').findall(r'[\d.]+', s or '')[:3])
near = lambda a, b: bool(a) and len(b) == 3 and all(abs(x - y) <= 10 for x, y in zip(a, b))
bg, pbg = rgb(r1.get('bg')), rgb(r1.get('pbg'))
ok('2. ...Set a PIN… drawn on the screen, inside the window (the button\'s own face, not the desktop\'s wallpaper or the panel behind it)', bool(c) and bx[2] > 40 and bx[1] > 0 and bx[1] + bx[3] < 800 and near(c, bg) and not near(c, (52, 99, 149)) and not near(c, pbg), [c, bx, bg, pbg])
w = RES.get('w') or {}
ok('3. Set a PIN… opens "Set a PIN": the PIN numeric, at most 12 digits', w.get('t') == 'Set a PIN' and w.get('num') == 'numeric' and w.get('max') == 12, w)
ok('4. a PIN of 4 digits: "A PIN is 6 to 12 digits."', RES.get('short') == 'A PIN is 6 to 12 digits.', RES.get('short'))
tp = [x for x in REQ if x[0] == 'crypt/tpm-pin']
ok('5. crypt/tpm-pin with {"k","pin"} in its body, nothing in its address; the administrator asked for crypt/tpm-pin', len(tp) == 1 and '"k":"correct horse battery"' in tp[0][1] and '"pin":"20261211"' in tp[0][1] and (RES.get('el') or [''])[0] == 'crypt/tpm-pin', [REQ, RES.get('el')])
r2 = RES.get('r2') or {}
ok('6. the window closed, the row drawn again: On, the tries left, Change the PIN…, Stop using the PIN…', not r2.get('open') and (r2.get('l') or [''])[0].startswith('On: the PIN is asked at every start.') and (r2.get('l') or ['', ''])[1:] == ['Wrong PINs the TPM still takes before it stops for a while: 31.'] and r2.get('btn') == ['Change the PIN…', 'Stop using the PIN…'], r2)
to = [x for x in REQ if x[0] == 'crypt/tpm-off']
r3 = RES.get('r3') or {}
ok('7. Stop using the PIN…: crypt/tpm-off with {"k"}, the administrator asked for crypt/tpm-off; the row back to Off', len(to) == 1 and '"k":"correct horse battery"' in to[0][1] and (RES.get('el') or ['', ''])[1:] == ['crypt/tpm-off'] and r3.get('btn') == ['Set a PIN…'], [to, RES.get('el'), r3])
ok('8. no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
