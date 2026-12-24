# 1.6.4, track Q: Quake Engine on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual screen, the steps
# iso/qt/shell2/quake164_t.js takes in Chromium, the baseline (the page's side is iso/qt/shell2/quake164_steps.js's): Get free game
# data from the Library's rudolf-quake package (a stand-in rudolfd: rpk's status, the install job, the package's real files at
# /pkg/rudolf-quake/www/), Play and the first level drawn, the keyboard, and the mouse captured by a click on the game's screen, let
# go by Esc and captured again by the next click (xdotool: a person's clicks and keys); the game as large as the maximized window
# allows, then full screen (a click on its button) and out again by Esc; 🗂 Add mod folder (a made-up mod, LibreQuake's start map in a
# PAK0.PAK of its own and loose in MAPS) kept as a game of its own, and played.
#   python3 quake164_ci.py ./rudolf-webkit   (QUAKE164_LIB: the package's files; else ../rudolfos-library/apps/rudolf-quake/www beside
#   this repository)
import json, os, re, sys, time, subprocess, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, Checks
BIN = sys.argv[1]
LIBQ = os.environ.get('QUAKE164_LIB') or os.path.join(HERE, '../../../../rudolfos-library/apps/rudolf-quake/www')
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/quake164_steps.js'), encoding='utf-8').read(), re.S).group(1)
LIB = 'https://merciless146.github.io/rudolfos-library'
ST = {'inst': False, 'calls': []}
PKG = {'name': 'rudolf-quake', 'version': '1.0.0', 'kind': 'addon', 'size': 21090376, 'title': 'Quake', 'summary': 'The classic first-person shooter', 'icon': '\U0001f3af', 'license': 'GPL-2.0-or-later (engine), BSD-3-Clause (LibreQuake data)'}
class Api:
    def full(self, m, a, q, b):
        ST['calls'].append(a + ('?' + q if q else ''))
        if a == 'pkg/status':
            inst = [dict(PKG, signed='library', mounted=True, update=None)] if ST['inst'] else []
            return 200, {'ok': True, 'persistent': True, 'sources': [{'loc': LIB, 'type': 'web', 'ok': True, 'library': True, 'count': 1}], 'installed': inst, 'available': [dict(PKG, source=LIB, library=True, installed='1.0.0' if ST['inst'] else None)]}
        if a == 'pkg/install':
            if m != 'POST': return 400, {'ok': False, 'error': 'use POST'}
            ST['inst'] = True; return 200, {'ok': True}
        if a == 'job': return 200, {'ok': True, 'running': False, 'status': 0, 'log': 'Installed rudolf-quake'}
        if a == 'net': return 200, {'ok': True, 'interfaces': [{'name': 'eth0', 'state': 'up', 'ip': '10.0.2.15', 'default': True}]}
        return None
    def serve(self, u):
        m = re.match(r'^/pkg/rudolf-quake/www/([a-z0-9._-]+)$', u)
        if not m: return None
        f = os.path.join(LIBQ, m.group(1))
        if not ST['inst'] or not os.path.isfile(f): return (404, 'not found', 'text/plain')
        return (200, open(f, 'rb').read(), 'application/json' if f.endswith('.json') else 'text/plain')
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof quakeApp=='function'&&typeof libNeed=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());localStorage.setItem('bd95lib52',JSON.stringify({done:1}));
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());await post('up',true);__q164def();
  const W=quakeApp();W.el.querySelector('.mx').click();await wait(800);
  await post('free',await __q164free());
  await post('play',await __q164play());
  await post('box',__q164box());
  const ask=async k=>{await post('need',k);const t=Date.now();while(Date.now()-t<15000){const r=await (await fetch('/api/test/done?k='+k)).json();if(r.done)break;await wait(200)}await wait(1500)};
  for(const k of ['click1','esc','click2']){await ask(k);await post(k,__q164lock())}
  await post('pix',__q164pix());await ask('keys');await post('pix2',__q164pix());
  await post('fit',__q164fit());await ask('esc2');await post('fsb',__q164fsb());await ask('fs');await post('fitfs',__q164fit());await ask('unfs');await post('fitout',__q164fit());
  const mf=await __q164modfiles();await post('modadd',await __q164modadd());const ms=await __q164modstate();await post('modstate',Object.assign(ms,{pak0was:mf&&mf.pak0}));await post('modplay',await __q164modplay());await post('pack',await __q164pack());
  await post('replace',await __q164replace());
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __q164def(){''' + STEPS + '''}</script>'''
DONE = set()
class Api2(Api):
    def full(self, m, a, q, b):
        if a == 'test/done': return 200, {'ok': True, 'done': urllib.parse.parse_qs(q).get('k', [''])[0] in DONE}
        return Api.full(self, m, a, q, b)
P = Page(TEST, int(os.environ.get('QUAKE164_PORT') or 8642), Api2()); RES = P.res; p = P.run(BIN)
xdo = lambda *a: subprocess.run(['xdotool'] + list(a))
# (what the screen shows, not only the page's canvas: with no graphics card (--draw=soft) WebKitGTK stopped putting the page on the screen
# once the pointer was locked, so the game froze there while its canvas went on)
SCR = []
def scr(b):
    import hashlib; x, y, w, h = b
    r = subprocess.run(['import', '-window', 'root', '-crop', '%dx%d+%d+%d' % (w, h, x, y), '+repage', 'rgb:-'], capture_output=True)
    return hashlib.md5(r.stdout).hexdigest() if r.returncode == 0 and r.stdout else None
end = time.time() + 540
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    k = RES.get('need')
    if k and k not in DONE and 'box' in RES:
        x, y, w, h = RES['box']; cx, cy = x + w // 2, y + h // 2
        if k in ('click1', 'click2'): xdo('mousemove', str(cx), str(cy)); time.sleep(0.2); xdo('click', '1')
        elif k in ('esc', 'esc2', 'unfs'): xdo('key', 'Escape')
        elif k == 'fs':
            fx, fy, fw, fh = RES['fsb']; xdo('mousemove', str(fx + fw // 2), str(fy + fh // 2)); time.sleep(0.2); xdo('click', '1'); time.sleep(1)
        elif k == 'keys':
            xdo('mousemove', str(cx), str(cy)); xdo('click', '1'); time.sleep(0.5); SCR.append(scr(RES['box']))
            xdo('keydown', 'Left'); time.sleep(0.8); xdo('keyup', 'Left'); time.sleep(0.5); SCR.append(scr(RES['box']))
        DONE.add(k)
    time.sleep(0.2)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
f = RES.get('free') or {}
ok('Get free game data asks first, rpk installs the Library package, progress then Installed', 'Rudolf OS Library' in (f.get('asked') or '') and 'pkg/install?name=rudolf-quake' in ST['calls'] and any('Downloading free game data' in s for s in f.get('says') or []) and 'Installed LibreQuake demo data' in ((f.get('says') or [''])[-1]), f)
ok('the manifest\'s files are in C:\\PROGRAMS\\QUAKE\\ID1, Play on', f.get('files') == ['LIBREQUAKE-COPYING.TXT', 'LIBREQUAKE-CREDITS.TXT', 'PAK0.PAK', 'PAK1.PAK', 'PAK2.PAK'] and f.get('play') is True, f)
g = RES.get('play') or {}
ok('Play: the engine starts, the first level loads and is drawn (not blank), at a playable speed', bool(g.get('start')) and bool(g.get('level')) and g['level'].get('health', 0) > 0 and g.get('nz', 0) > g.get('n', 1) / 3 and (g.get('fps') or 0) >= 15, g)
c1, e, c2 = RES.get('click1') or {}, RES.get('esc') or {}, RES.get('click2') or {}
ok('a click on the game\'s screen captures the mouse, and says so', c1.get('lock') is True and 'mouse captured' in c1.get('say', ''), c1)
ok('Esc lets it go, and the status says so (it said "captured" for ever)', e.get('lock') is False and 'click the screen to capture the mouse' in e.get('say', ''), e)
ok('...and the next click captures it again (it could not)', c2.get('lock') is True and 'mouse captured' in c2.get('say', ''), c2)
ok('the keyboard turns the player (the picture changes)', (RES.get('pix') or {}).get('h') not in (None, (RES.get('pix2') or {}).get('h')), [RES.get('pix'), RES.get('pix2')])
ok('...and the screen shows it: the window is still drawn while the mouse is captured', len(SCR) == 2 and None not in SCR and SCR[0] != SCR[1], SCR)
fm, ff, fo = RES.get('fit') or {}, RES.get('fitfs') or {}, RES.get('fitout') or {}
ok('the window maximized: the game grows with it (4:3, as large as the screen allows; it stayed 640x480 in the middle)', fm.get('fills') is True and fm.get('cw', 0) > 700 and fm.get('run') is True, fm)
ok('full screen (a click on its button): the game fills the screen, 4:3, as large as it allows', ff.get('fs') is True and ff.get('fills') is True and ff.get('sw', 0) >= (ff.get('page') or [9999])[0] - 8 and ff.get('cw', 0) > fm.get('cw', 0), ff)
ok('Esc leaves full screen: the game fits the window again, and goes on', fo.get('fs') is False and fo.get('fills') is True and abs(fo.get('cw', 0) - fm.get('cw', 0)) <= 8 and fo.get('run') is True, fo)
ms, mp = RES.get('modstate') or {}, RES.get('modplay') or {}
ok('🗂 Add mod folder: the mod kept as C:\\PROGRAMS\\QUAKE\\LQMOD, its folders in place, chosen in the Game list; LibreQuake\'s PAK0.PAK untouched', ms.get('mod') == ['MAPS', 'PAK0.PAK', 'README.TXT'] and 'Q164B.BSP' in (ms.get('maps') or []) and ms.get('chosen') == 'lqmod' and ms.get('pak0') == ms.get('pak0was') and 'Added 3 file(s) as the mod LQMOD' in (ms.get('say') or ''), [RES.get('modadd'), ms])
ok('Play with the mod: its map in its own PAK0.PAK and its loose map in MAPS\\ both load and draw', mp.get('start') is True and mp.get('game') == 'lqmod' and (mp.get('q164') or {}).get('ok') is True and (mp.get('q164b') or {}).get('ok') is True and (mp.get('q164') or {}).get('nz', 0) > (mp.get('q164') or {}).get('n', 1) / 3, mp)
pk = RES.get('pack') or {}
ok('Import ZIP of a map pack: its maps go into ID1\\MAPS (they went into ID1\'s top), and both load and draw', (pk.get('say') or '').startswith('Imported 3 file(s)') and 'Q164M.BSP' in (pk.get('maps') or []) and 'Q164N.BSP' in (pk.get('maps') or []) and not pk.get('top') and pk.get('pak0') is True and pk.get('start') is True and pk.get('game') == 'id1' and (pk.get('q164m') or {}).get('ok') is True and (pk.get('q164n') or {}).get('ok') is True and (pk.get('q164m') or {}).get('nz', 0) > (pk.get('q164m') or {}).get('n', 1) / 3, pk)
rp = RES.get('replace') or {}
RC = lambda x: bool(x) and 'already in C:\\PROGRAMS\\QUAKE\\ID1, with other contents' in (x.get('asked') or '') and 'Nothing was added' in (x.get('say') or '') and x.get('kept') is True and not x.get('left')
ok('a PAK0.PAK by Import ZIP, Add data or Add mod folder, and Get free game data over a PAK1.PAK of the person\'s own, each asks first; Cancel keeps the file there', RC(rp.get('zip')) and (rp.get('zip') or {}).get('txt') is True and RC(rp.get('add')) and RC(rp.get('free')) and RC(rp.get('mod')), rp)
ok('the same file again asks nothing; a changed one asks, and Replace replaces it', not (rp.get('same') or {}).get('asked', True) and 'Replace MAPS\\Q164R.BSP?' in ((rp.get('map') or {}).get('asked') or '') and (rp.get('map') or {}).get('len') == 8 and rp.get('end') is True, [rp.get('same'), rp.get('map')])
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
