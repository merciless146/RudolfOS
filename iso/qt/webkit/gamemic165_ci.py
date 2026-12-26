# 1.6.5 (desktop/gamemic165.js; the Library's docs/plan-flashpoint-stage-d.md, Part D11, item 6): the microphone for a Library game that was
# allowed it, on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual screen, the game opened as it is (pkgOpen)
# with the Library's own game kit and voice.js (../shell2/gamemic165_game.js), a person's click by xdotool, and a PulseAudio of its own whose
# microphone is a 440 Hz tone (tonemic165.sh). The steps are those of ../shell2/gamemic165_t.js (Chromium, the baseline) that turn on the engine: the frame
# can open none itself, the question, the sound whole and only while talking, closed by the lock, a hidden window, silence and Settings.
#   DISPLAY=:98 python3 gamemic165_ci.py ./rudolf-webkit   (needs rudolfos-library beside this repository or at RUDOLFOS_LIBRARY, node,
#   pulseaudio, gstreamer1.0-pulseaudio and -plugins-good, xdotool; port 8874)      GPL-2.0-or-later
import json, os, signal, subprocess, sys, tempfile, time, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, Checks, shot
G = json.loads(subprocess.run(['node', os.path.join(HERE, '../shell2/gamemic165_game.js')], capture_output=True, text=True).stdout)
if not G['has']: print('SKIP: no rudolfos-library checkout with the game kit 1.10.0 (RG.mic)'); sys.exit(0)
DONE = set()
class Api:
    def full(self, m, a, q, b):
        if a == 'pkg/status': return 200, G['status']
        if a == 'test/done': return 200, {'ok': True, 'done': urllib.parse.parse_qs(q).get('k', [''])[0] in DONE}
        return None
    def serve(self, u):   # (wkpage sends no headers of its own: the frame's sandbox attribute is what holds here, as pkgOpen gives it)
        if u == '/pkg/rudolf-rifthelm/www/index.html': return (200, G['page'], 'text/html; charset=utf-8')
        if u.startswith('/pkg/rudolf-rifthelm/www/') and u.rsplit('/', 1)[1] in ('gamekit.js', 'voice.js'):
            return (200, open(G['kit'] if u.endswith('gamekit.js') else G['voice'], 'rb').read(), 'text/javascript')
        return None
TEST = '<script>' + JS_HEAD + G['js'] + r'''
addEventListener('load',async()=>{const H='rudolf-rifthelm',upto=async(f,t)=>{const t0=Date.now();let r;while(Date.now()-t0<(t||6000)){r=await f();if(r)return r;await wait(60)}return r},S=()=>g(H,'state');
 const need=async k=>{await post('need',k);await upto(async()=>(await(await fetch('/api/test/done?k='+k)).json()).done,15000)};
 try{await until(()=>window.__gamemic165&&typeof pkgOpen=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS.length=0;ACCTS.push({n:'Ann',h:'x',r:'admin',id:'uAnnA1b2'});USER=ACCTS[0];wins.slice().forEach(w=>w.close());
  const W=await pkgOpen(H);W.el.style.left='20px';W.el.style.top='20px';await upto(async()=>(await S()).can,10000);
  await post('hello',{s:await S(),own:await g(H,'own'),n:TR.length});
  await post('early',{r:await upto(()=>g(H,'res','early'),16000),box:!!document.querySelector('.rmodal'),n:TR.length});
  const b=gfr(H).getBoundingClientRect();await post('box',[Math.round(b.x+80),Math.round(b.y+80)]);
  await g(H,'arm','a');await need('click');await upto(()=>document.querySelector('.rmodal'));const o=document.querySelector('.rmodal');
  await post('ask',{t:o&&o.innerText,f:document.activeElement.className,n:TR.length});await post('shot','ask');await wait(600);if(o)o.querySelector('.y').click();
  await post('on',{r:await upto(()=>g(H,'res','a'),12000),live:LIVE(),title:W.el.querySelector('.t').textContent,s:await S(),lab:TR.map(t=>t.label)});await wait(600);await post('quiet',await S());
  await g(H,'press');await g(H,'talk',true);await wait(3000);await g(H,'talk',false);await g(H,'release');await wait(200);const a=await S();await wait(500);await post('talk',{a,b:await S()});
  GMIC.IDLE=1000;await upto(()=>!LIVE());await wait(150);await post('idle',{live:LIVE(),s:await S(),title:W.el.querySelector('.t').textContent});
  await g(H,'zero');await g(H,'talk',true);await upto(async()=>(await S()).n>10);await post('again',{live:LIVE(),s:await S()});
  W.el.style.display='none';await upto(()=>!LIVE(),1500);await wait(150);await post('hidden',{live:LIVE(),s:await S()});W.focus();
  await g(H,'talk',true);await upto(()=>LIVE());const l0=LIVE();lockScreen();const l1=LIVE();await wait(150);await g(H,'zero');await g(H,'talk',true);await wait(700);await post('lock',{l0,l1,l2:LIVE(),s:await S()});
  {const o=document.getElementById('lockov');o&&o.remove();LOCKED=false}
  await g(H,'talk',true);await upto(async()=>(await S()).n>5);const n0=LIVE(),k=PERMK();svj(k,{'pkg:rudolf-rifthelm|microphone':'deny'});await upto(()=>!LIVE(),1500);await wait(200);const n1=(await S()).n;await g(H,'talk',true);await wait(500);await post('revoked',{n0,live:LIVE(),n1,s:await S()});
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}});
</script>'''
T = tempfile.mkdtemp(prefix='gamemic-'); os.chmod(T, 0o700)
pa = subprocess.Popen(['sh', os.path.join(HERE, 'tonemic165.sh'), T], start_new_session=True)
end = time.time() + 20
while time.time() < end and not os.path.exists(T + '/ready'): time.sleep(0.2)
os.environ.update(XDG_RUNTIME_DIR=T, PULSE_SERVER='unix:%s/pulse.sock' % T)
P = Page(TEST, 8874, Api()); R = P.res; p = P.run(sys.argv[1]); end = time.time() + 150
while time.time() < end and 'done' not in R and 'error' not in R and p.poll() is None:
    k = R.get('need')
    if k and k not in DONE and 'box' in R:
        subprocess.run(['xdotool', 'mousemove', str(R['box'][0]), str(R['box'][1])]); time.sleep(0.2); subprocess.run(['xdotool', 'click', '1']); DONE.add(k)
    if R.get('shot') and os.environ.get('SHOT'): R['shot'] = None; shot(os.environ['SHOT'])
    time.sleep(0.1)
P.stop(); os.killpg(pa.pid, signal.SIGTERM)
print('mic:', (R.get('on') or {}).get('lab')); ok = Checks(); g = lambda k: R.get(k) or {}
s = g('hello'); ok('1. Lite: the hello offers the microphone; the frame can open none itself', s.get('s', {}).get('can') is True and s.get('own') not in (None, 'opened') and s.get('n') == 0, R)
s = g('early'); ok('2. Lite: asked with no click or key: refused, no question, nothing opened', (s.get('r') or {}).get('error') == 'no click' and not s.get('box') and s.get('n') == 0, s)
s = g('ask'); ok('3. Lite: a click: the desktop asks, with Don\'t allow under the keyboard; nothing opened yet', 'Rifthelm wants to use the microphone' in (s.get('t') or '') and s.get('f') == 'n' and s.get('n') == 0, s)
s = g('on'); q = g('quiet'); ok('4. Lite: allowed: open, the title says so, and nothing is handed over while nobody talks', (s.get('r') or {}).get('ok') and s.get('live') == 1 and s.get('title', '').endswith('\U0001f399️') and q.get('n') == 0, (s, q))
a = g('talk').get('a') or {}; b = g('talk').get('b') or {}; hz = (a.get('n', 0) - 1) * 960 / a['ms'] if a.get('ms') else 0
ok('5. Lite: while talking: 20 ms pieces, whole, at %.1f thousand samples a second (%s, loudest %.2f); voice.js makes its Opus pieces of them (%s); none after' % (hz, a.get('n'), a.get('top') or 0, a.get('pk')),
   a.get('n', 0) >= 120 and abs(hz - 48) < 3 and a.get('bad') == 0 and a.get('top', 0) > .02 and abs(a.get('pk', 0) - a.get('n', 0) / 3) <= 3 and b.get('n') == a.get('n') and b.get('raw') == 0, g('talk'))
s = g('idle'); ok('6. Lite: nothing said for a while: closed', s.get('live') == 0 and s.get('s', {}).get('active') and not s['s'].get('open') and s.get('title') == 'Rifthelm', s)
s = g('again'); ok('7. Lite: ...and the next word opens it again', s.get('live') == 1 and s.get('s', {}).get('n', 0) > 10, s)
s = g('hidden'); ok('8. Lite: the window minimised: closed', s.get('live') == 0 and ((s.get('s') or {}).get('ev') or [{}])[-1].get('why') == 'away', s)
s = g('lock'); ok('9. Lite: the computer locked: closed at that moment, and nothing opens it', s.get('l0') == 1 and s.get('l1') == 0 and s.get('l2') == 0 and s.get('s', {}).get('n') == 0, s)
s = g('revoked'); ok('10. Lite: the choice taken back while talking: closed and over', s.get('n0') == 1 and s.get('live') == 0 and s.get('s', {}).get('active') is False and s['s'].get('n') == s.get('n1'), s)
ok('11. Lite: every step was done', 'done' in R and not P.errors, (R.get('error'), P.errors, R.get('need'), list(R)))
sys.exit(ok.end())
