# 1.6.4 (docs/plan-1.6.4.md Part 5, items 1 and 3; built by Claude in Freebuff's place): an encrypted Rudolf OS partition's pages on
# the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual screen, with a stand-in rudolfd, the steps
# iso/qt/shell2/besidecrypt164pg_t.js takes in Chromium (the baseline): Make Rudolf OS larger… asks for the passphrase or the
# recovery key when crypt/status says encrypted, sends it as {"k"}, and says grow.sh's words for status 3 with Try again…;
# Install beside… has "Encrypt Rudolf OS's partition" (off by default; RUDOLFBOOT stays unencrypted), sends encrypt=1 with {"k"},
# then shows the recovery key and checks it through install/recovery-test?disk=D&part=N. The page's own requests are kept by a
# wrapper around fetch, to check what was sent; the window on the screen read from a screenshot.
#   python3 besidecrypt164_ci.py ./rudolf-webkit
import os, sys, time, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]; M = {'status': 0, 'keys': 0}
KEY = '12345-67890-13579-24680-11223-34455-66778-89900'
GPLAN = "part 7 630784000 826034175 190341\nafter 131072\ntable 0d5356b7:d41e85b2\nRudolf OS's partition (RUDOLFDATA, partition 7 of nvme0n1, encrypted) is 185.9 GB.\nThe plan can be done."
BPLAN = ("Install beside the other systems on /dev/nvme0n1: a dry run (nothing is written).\nRudolf OS can take from 16 GB to 92 GB of it.\n"
         "part 5 630784000 631308287 esp RUDOLFBOOT\npart 6 631308288 631570431 linux RUDOLFMEDIA\npart 7 631570432 826034175 linux RUDOLFDATA\n"
         "table 0d5356b7:d41e85b2\nThe plan can be done. Nothing was written.")
TEST = '<script>' + JS_HEAD + r'''
window.__req=[];{const f0=window.fetch;window.fetch=function(u,o){try{const s=String(u);if(/\/api\/(install|crypt)\//.test(s)&&o&&o.method=='POST')__req.push([s.replace(/^.*\/api\//,''),String(o.body||'')])}catch(e){}return f0.apply(this,arguments)}}
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof growDlg=='function'&&typeof besideDlg=='function'&&typeof fdeKeySteps=='function',40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
  wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.elevate=async(r,o)=>o&&o.cred?{n:'Ann',p:'sesame'}:true;
  window.__nn=[];const n0=notify;notify=function(t,m,op){__nn.push([t,m]);return n0.apply(this,arguments)};
  const sd=t=>{const b=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent==t);b&&b.click()};
  await post('up',!!USER);
  /* Make Rudolf OS larger…, encrypted */
  growOpen();await until(()=>document.querySelector('.grkey'),8000).catch(()=>0);await wait(800);
  const G=()=>wins.find(w=>w.el.querySelector('.grplan'));
  {const W=G(),r=W&&W.el.querySelector('.grkeyr'),k=W&&W.el.querySelector('.grkey');const bx=k&&k.getBoundingClientRect(),sx=W&&W.el.querySelector('.grsize').getBoundingClientRect();
   await post('gkey',W?{shown:r.style.display!='none',type:k.type,lbl:r.textContent,r:[bx.left,bx.top,bx.width,bx.height],s:[sx.left,sx.top,sx.width,sx.height]}:null)}
  await post('shotgrow',true);await wait(1500);
  await fetch('/api/test/status?s=3',{method:'POST'});
  G().el.querySelector('.grkey').value='wrong horse';G().el.querySelector('.grsize').value='40';G().el.querySelector('.grgo').click();await wait(400);sd('Make it larger');await wait(2600);
  {const W=G();await post('g3',{k:W.el.querySelector('.grkey').value,m:W.el.querySelector('.grkm').textContent,gt:W.el.querySelector('.grgo').textContent,gd:W.el.querySelector('.grgo').disabled})}
  G().close();await wait(400);
  /* Install beside…, encrypted */
  await fetch('/api/test/status?s=0',{method:'POST'});
  besideDlg('nvme0n1');await until(()=>document.querySelector('.bsenc'),8000).catch(()=>0);await wait(1200);
  const B=()=>wins.find(w=>w.el.querySelector('.bsplan'));
  {const W=B(),e=W&&W.el.querySelector('.bsenc'),r=W&&W.el.querySelector('.bsencrow');await post('b1',W?{on:e.checked,row:r.style.display!='none',t:r.textContent,f:W.el.querySelector('.bsencf').style.display!='none'}:null)}
  {const W=B(),e=W.el.querySelector('.bsenc');e.checked=true;e.onchange();await wait(300);
   const f=W.el.querySelector('.bsp2').getBoundingClientRect(),g=W.el.querySelector('.bsgo').getBoundingClientRect(),t=W.el.querySelector('.bsencboot').getBoundingClientRect(),w=W.el.getBoundingClientRect();
   await post('bbox',{f:[f.left,f.top,f.width,f.height],g:[g.left,g.top,g.width,g.height],t:[t.left,t.top,t.width,t.height],w:[w.left,w.top,w.width,w.height]});await post('shotbeside',true);await wait(1500)}
  {const W=B(),e=W.el.querySelector('.bsenc');W.el.querySelector('.bsp1').value='a stag in the snow';W.el.querySelector('.bsp2').value='a stag in the snow';W.el.querySelector('.bsgo').click()}
  await wait(400);sd('Install beside');
  await until(()=>document.querySelector('.fdekey'),8000).catch(()=>0);await wait(300);
  await post('key',(document.querySelector('.fdekey')||{}).textContent||'');
  document.querySelector('.fdenext').click();await wait(300);
  document.querySelector('.fderk').value='__KEY__';document.querySelector('.fdecheck').click();
  await until(()=>document.querySelector('.fdeok'),6000).catch(()=>0);
  {const W=wins.find(w=>w.el.querySelector('.fdeok'));await post('last',W?W.el.textContent:'')}
  await post('req',__req);await post('nn',__nn);
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();</script>'''.replace('__KEY__', KEY)
def api(a, q):
    qs = urllib.parse.parse_qs(q or '')
    if a == 'test/status': M['status'] = int(qs.get('s', ['0'])[0]); return {'ok': True}
    if a == 'crypt/status': return {'ok': True, 'encrypted': True, 'part': 'nvme0n1p7'}
    if a == 'install/grow-plan': return {'ok': True, 'can': True, 'plan': GPLAN}
    if a in ('install/grow', 'install/beside'): return {'ok': True, 'message': 'started'}
    if a == 'install/beside-plan': return {'ok': True, 'can': True, 'plan': BPLAN}
    if a == 'install/recovery-key': M['keys'] += 1; return {'ok': True, 'key': KEY}
    if a == 'install/recovery-test': return {'ok': True, 'message': 'it opens it'}
    if a == 'job':
        log = "That passphrase or recovery key does not open Rudolf OS's partition. Nothing was changed.\n" if M['status'] == 3 else 'Done.\n'
        return {'ok': True, 'running': False, 'status': M['status'], 'log': log}
    if a == 'disks': return {'ok': True, 'disks': []}
    return None
P = Page(TEST, 8795, api); RES = P.res; p = P.run(BIN)
shots = {}; end = time.time() + 150
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shotgrow' in RES and 'shotgrow' not in shots: time.sleep(0.8); shots['shotgrow'] = shot('besidecrypt164-grow.png')
    if 'shotbeside' in RES and 'shotbeside' not in shots: time.sleep(0.8); shots['shotbeside'] = shot('besidecrypt164-beside.png')
    time.sleep(0.3)
ok = Checks(); REQ = RES.get('req') or []
ok('0. the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
g = RES.get('gkey') or {}
ok('1. Make Rudolf OS larger…, encrypted: "Passphrase or recovery key", a password field', g.get('shown') and g.get('type') == 'password' and 'Passphrase or recovery key' in (g.get('lbl') or ''), g)
r = g.get('r') or [0, 0, 0, 0]; sr = g.get('s') or [0, 0, 0, 0]
c = px(shots.get('shotgrow', ''), int(r[0] + r[2] / 2), int(r[1] + r[3] / 2)) if r[2] else None
cs = px(shots.get('shotgrow', ''), int(sr[0] + sr[2] - 4), int(sr[1] + sr[3] / 2)) if sr[2] else None
ok('2. ...drawn on the screen: the field below the size, the same field colour as the size\'s (the theme\'s), 16em wide', bool(c) and bool(cs) and max(abs(a - b) for a, b in zip(c, cs)) <= 6 and r[1] > sr[1] + sr[3] and r[2] > 150, [c, cs, r, sr])
gr = [x for x in REQ if x[0].startswith('install/grow?')]
ok('3. sent as install/grow?size=40 with {"k"} beside {"n","p"}, never in the address', len(gr) == 1 and gr[0][0] == 'install/grow?size=40' and '"k":"wrong horse"' in gr[0][1] and '"p":"sesame"' in gr[0][1] and 'horse' not in gr[0][0], gr)
g3 = RES.get('g3') or {}
ok("4. status 3: grow.sh's words, the field cleared, Try again… offered", g3.get('m') == "That passphrase or recovery key does not open Rudolf OS's partition. Nothing was changed." and g3.get('k') == '' and g3.get('gt') == 'Try again…' and g3.get('gd') is False, g3)
b1 = RES.get('b1') or {}
ok("5. Install beside…: \"Encrypt Rudolf OS's partition\" off by default, its fields hidden, RUDOLFBOOT stays unencrypted", b1.get('row') and b1.get('on') is False and not b1.get('f') and "Encrypt Rudolf OS's partition" in (b1.get('t') or '') and 'RUDOLFBOOT, the start-up partition, stays unencrypted' in (b1.get('t') or ''), b1)
br = [x for x in REQ if x[0].startswith('install/beside?')]
ok('6. sent as install/beside?disk=nvme0n1&confirm=nvme0n1&encrypt=1 with {"n","p","k"}', len(br) == 1 and br[0][0] == 'install/beside?disk=nvme0n1&confirm=nvme0n1&encrypt=1' and '"k":"a stag in the snow"' in br[0][1] and 'stag' not in br[0][0], br)
ok('7. the recovery key shown when the job ends', RES.get('key') == KEY and M['keys'] == 1, [RES.get('key'), M['keys']])
tr = [x for x in REQ if x[0].startswith('install/recovery-test')]
ok('8. typed back through install/recovery-test?disk=nvme0n1&part=7 with {"k"}, then the last page', len(tr) == 1 and tr[0][0] == 'install/recovery-test?disk=nvme0n1&part=7' and KEY in tr[0][1] and "The recovery key opens Rudolf OS's partition." in (RES.get('last') or '') and 'Restart now' in (RES.get('last') or ''), [tr, RES.get('last')])
bb = RES.get('bbox') or {}; W_ = bb.get('w') or [0, 0, 0, 0]; F = bb.get('f') or [0, 0, 0, 0]; G_ = bb.get('g') or [0, 0, 0, 0]; T = bb.get('t') or [0, 0, 0, 0]
ok("9. ticked: the RUDOLFBOOT line, the passphrase fields and the window's buttons all inside the window, none over another", W_[2] and T[1] + T[3] <= F[1] and F[1] + F[3] < G_[1] and G_[1] + G_[3] <= W_[1] + W_[3], bb)
c = px(shots.get('shotbeside', ''), int(G_[0] + G_[2] / 2), int(G_[1] + 3)) if G_[2] else None
ok('10. ...and Install beside… drawn on the screen (its blue)', bool(c) and c[2] > 200 and c[0] < 80, c)
ok('11. no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
