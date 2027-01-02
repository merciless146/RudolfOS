#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 28, items 1b-1c; track C2): game controllers in the real desktop page (iso/www), on Chromium mode's
# engine (Playwright's Chromium, as Oracle's) and on Lite (the real rudolf-webkit, WebKitGTK's Gamepad API through libmanette), with
# made-up pads through uhid (uhidpad164.py): an Xbox-style, a PlayStation-style, a Switch-style and an unknown HID pad. The page's
# side is desktop/pad164.js's padList and padRead, read every 0.3 s:
#   1. two pads plugged in before the page: listed, with their kinds and names (Chromium's "(STANDARD GAMEPAD Vendor: …)" gone);
#   2. two more plugged in while it runs (hot-plug): four listed, players 1 to 4, each kind right;
#   3. each pad's bottom button read as the standard layout's bottom button (an unknown pad's too, through padRead's guess);
#   4. the PlayStation-style pad pulled out: gone, the others keep their players (a gap);
#   5. plugged back: its player again.
#   6. (1.6.5, docs/plan-1.6.5.md Part 16, item 5) a controller with motors (uinputrum165.py), alone: whether the page can make it rumble
#      (desktop/rumble165.js rumAct), and on Chromium that its motors get the strength the page asks for and are stopped. On Lite this is what
#      was measured: no actuator, so nothing is offered; a WebKitGTK that gains one makes this check say so.
# chromium-nojoydev: the first step only, with joydev unloaded: whether Chromium sees a pad without /dev/input/js* (why kconfig.sh
# turns INPUT_JOYDEV on); it reports what it measured and never fails on it.
# Needs root through sudo (uhid, and joydev for chromium-nojoydev), Xvfb on DISPLAY; udev making the test pads readable (the
# workflow's own rule for "(test)" devices on GitHub's runner). Ports 8610 (chromium) and 8611 (lite).
#   python3 pads164_engines.py chromium|chromium-nojoydev|lite [RUDOLF-WEBKIT]
import json, os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, '../webkit')]
from wkpage import Page, JS_HEAD, Checks
ENG = sys.argv[1]; BIN = sys.argv[2] if len(sys.argv) > 2 else None
PADS = {'X': ('045e', '028e', 'Xbox-style pad (test)', 'xbox'), 'P': ('054c', '0ce6', 'PlayStation-style pad (test)', 'playstation'),
        'S': ('057e', '20ff', 'Switch-style pad (test)', 'switch'), 'G': ('1209', '0c2a', 'HID gamepad (test)', 'other')}
# (Switch-style: Nintendo's maker number with a product number Chromium's own Switch driver does not claim; a real Switch-style pad
#  is driven by Chromium through its hidraw node, which is the owner's checklist's)
HEAD = JS_HEAD.replace('engine:"webkit"', 'engine:"chromium"') if ENG.startswith('chromium') else JS_HEAD
TEST = '<script>' + HEAD + r'''
(function(){const b0={};setInterval(()=>{if(typeof padList!='function'||typeof padRead!='function')return;
 const l=padList().map(e=>{const r=padRead(e);if(r.b[0])b0[e.name]=1;return{n:e.name,k:e.kind,p:e.player,s:e.standard,id:e.id,nb:r.b.length,va:String(e.pad.vibrationActuator),fx:e.pad.vibrationActuator&&[...(e.pad.vibrationActuator.effects||[])],rum:typeof rumAct=='function'&&!!rumAct(e)}});
 if(!window.__ro&&typeof rumAct=='function'&&l.length==1&&/^Rumble/.test(l[0].n)&&l[0].rum){window.__ro=1;const R={a:rumAct(padList()[0])};rumStart(R,40000/65535,1,5000);R.a.playEffect('dual-rumble',{duration:1000,strongMagnitude:40000/65535,weakMagnitude:1}).then(v=>post('rumans',v),e=>post('rumans',String(e)));setTimeout(()=>rumStop(R),900)}
 post('pads',{t:Date.now(),l,b0:Object.keys(b0)})},300)})();</script>'''
procs = {}
def plug(k):
    # (Chromium knows a PlayStation-style pad on the plain HID driver, as this one is, by its maker's own order: square, cross, circle,
    #  triangle, so its bottom button is the second; libmanette reads the kernel's codes, where the first is the bottom one. A real one
    #  has hid-playstation, which gives both the bottom button: the owner's checklist)
    v, p, n, _ = PADS[k]; b = '2' if k == 'P' and ENG.startswith('chromium') else '1'
    procs[k] = subprocess.Popen(['sudo', 'python3', os.path.join(HERE, 'uhidpad164.py'), v, p, n, b], stdout=subprocess.DEVNULL); time.sleep(1.2)
def unplug(k):
    p = procs.pop(k); subprocess.run(['sudo', 'kill', '-TERM', str(p.pid)]); p.wait(10)   # (sudo's own process, which this test started, passes it on)
P = Page(TEST, 8610 if ENG.startswith('chromium') else 8611); RES = P.res; ok = Checks(); ch = None
def pads(): return (RES.get('pads') or {}).get('l') or []
def names(): return sorted(x['n'] for x in pads())
def until(f, s=25):
    t = time.time()
    while time.time() - t < s:
        r = f()
        if r: return r
        time.sleep(0.3)
    return None
def by(n): return next((x for x in pads() if x['n'] == n), None)
try:
    if ENG == 'chromium-nojoydev': subprocess.run(['sudo', 'rmmod', 'joydev'])
    plug('X'); plug('P')
    url = 'http://127.0.0.1:%d/' % P.port
    if ENG.startswith('chromium'):
        ch = subprocess.Popen(['node', os.path.join(HERE, 'pads164_chr.js'), url, '150000'], stdout=open('chr.log', 'w'), stderr=subprocess.STDOUT)
    else:
        P.run(BIN)
    up = until(lambda: RES.get('pads'), 60)
    ok(ENG + ': the page is up and reads the pads (padList, padRead)', up, RES)
    two = until(lambda: names() == sorted([PADS['X'][2], PADS['P'][2]]))
    if ENG == 'chromium-nojoydev':
        print('MEASURED: Chromium without joydev (no /dev/input/js*) lists %d of the 2 pads plugged in: %s' % (len(pads()), json.dumps(pads())), flush=True)
        print('(a measurement: it does not pass or fail)'); sys.exit(0)
    ok(ENG + ': 1. the two pads plugged in before the page are listed by their own names (no engine suffix), with their kinds',
       two and by(PADS['X'][2])['k'] == 'xbox' and by(PADS['P'][2])['k'] == 'playstation', pads())
    plug('S'); plug('G')
    four = until(lambda: len(pads()) == 4)
    ok(ENG + ': 2. two more plugged in while the page runs: four listed, players 1 to 4, each kind right',
       four and sorted(x['p'] for x in pads()) == [1, 2, 3, 4] and all(by(PADS[k][2]) and by(PADS[k][2])['k'] == PADS[k][3] for k in PADS), pads())
    pl = {x['n']: x['p'] for x in pads()}
    b0 = until(lambda: set(PADS[k][2] for k in PADS) <= set((RES.get('pads') or {}).get('b0') or []), 15)
    ok(ENG + ': 3. each pad\'s bottom button read as the standard bottom button, 17 buttons each (the unknown HID pad through the guess too)',
       b0 and all(x['nb'] >= 17 for x in pads()), [RES.get('pads', {}).get('b0'), [(x['n'], x['s'], x['nb']) for x in pads()]])
    print('mappings: ' + json.dumps([(x['n'], 'standard' if x['s'] else 'none', x['id']) for x in pads()]), flush=True)
    unplug('P')
    gone = until(lambda: len(pads()) == 3)
    ok(ENG + ': 4. the PlayStation-style pad pulled out: gone, the others keep their players (a gap)',
       gone and not by(PADS['P'][2]) and all(pl.get(x['n']) == x['p'] for x in pads()), [pl, pads()])
    plug('P')
    back = until(lambda: by(PADS['P'][2]))
    ok(ENG + ': 5. plugged back in: its player again (%s)' % pl.get(PADS['P'][2]), back and back['p'] == pl.get(PADS['P'][2]) and len(pads()) == 4, [pl, pads()])
    for k in list(procs): unplug(k)
    until(lambda: not pads()); LOG = os.path.abspath('rumble-%s.log' % ENG)
    subprocess.run(['sudo', 'modprobe', 'uinput'])
    procs['R'] = subprocess.Popen(['sudo', 'python3', os.path.join(HERE, 'uinputrum165.py'), 'Rumble pad (test)', LOG], stdout=subprocess.DEVNULL)
    r = until(lambda: by('Rumble pad (test)'))
    told = lambda: open(LOG).read().split('\n')[:-1] if os.path.exists(LOG) else []
    if ENG == 'chromium':
        until(lambda: told() and told()[-1] == 'stop', 15); print('the motors were told: %s; the engine answered %s' % (told(), RES.get('rumans')), flush=True)
        st = [tuple(map(int, x.split()[1:])) for x in told() if x.startswith('play')]
        ok(ENG + ': 6. a controller with motors: the page can make it rumble, its motors get the strength asked for (strong 40000, weak 65535 of 65535) and are stopped',
           r and r['rum'] and st and all(abs(a - 40000) < 300 and b > 65200 for a, b in st) and told()[-1] == 'stop', [r, told()])
    else:
        print('MEASURED: %s with a controller that has motors: vibrationActuator is %s, effects %s' % (ENG, r and r.get('va'), r and r.get('fx')), flush=True)
        ok(ENG + ': 6. a controller with motors is listed and read as any other; this engine gives no rumble, and none is offered (rumAct)', r and r['rum'] is False and not told(), [r, told()])
    ok(ENG + ': no page error', not P.errors, P.errors)
finally:
    for k in list(procs): unplug(k)
    if ch: ch.terminate()
    P.stop()
    if ENG == 'chromium-nojoydev': subprocess.run(['sudo', 'modprobe', 'joydev'])
sys.exit(ok.end())
