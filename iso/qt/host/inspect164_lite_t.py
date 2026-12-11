# 1.6.4 (docs/plan-1.6.4.md Part 6, item 2): Inspect in Oracle, Lite's half: the real rudolf-webkit. A stand-in desktop page opens
# real tabs as tabs26.js does (op open, then place) and asks for their developer tools (op inspect), as desktop/inspect64.js does:
# WebKit's Web Inspector opens for that one tab (two tabs of one address told apart by their windows' names), in a window of its own,
# never for Guest's tabs, a network's sign-in window or a tab with no web page; it goes when its tab closes. F12 and Ctrl+Shift+I
# typed in a tab go to the desktop (tabev keys "insp"), a page's own made-up keys never do. The desktop's own page never gets
# developer extras (the source). Nothing of the owner's is touched: its own X server, HOME and port; it stops only what it started.
#   python3 inspect164_lite_t.py [RUDOLF-WEBKIT]   (built from iso/sys/rudolf-webkit.c when not given; needs WebKitGTK 4.1, Xvfb, xdotool)
import http.server, json, os, re, shutil, subprocess, sys, tempfile, threading, time
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../../..'))
SRC = os.path.join(ROOT, 'iso/sys/rudolf-webkit.c')
PORT = int(os.environ.get('INSP_PORT', '8646')); DSP = os.environ.get('INSP_DSP', ':176')
R = []
def ok(n, c, d=None):
    R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + ('' if c or d is None else ' - ' + str(d)[:400]), flush=True)
T = tempfile.mkdtemp(prefix='insp164lite.')
BIN = sys.argv[1] if len(sys.argv) > 1 else os.path.join(T, 'rudolf-webkit')
if len(sys.argv) <= 1:
    cf = subprocess.run('pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0', shell=True, capture_output=True, text=True)
    if cf.returncode: print('FAIL WebKitGTK 4.1 is not installed'); sys.exit(1)
    b = subprocess.run(['gcc', '-O2', '-Wall', '-Wno-deprecated-declarations', '-Wno-misleading-indentation', '-o', BIN, SRC] + cf.stdout.split(), capture_output=True, text=True)
    if b.returncode: print(b.stderr[-2000:]); print('FAIL rudolf-webkit does not build'); sys.exit(1)
# a window manager's Close (WM_DELETE_WINDOW), which xdotool does not send
WMDEL = os.path.join(T, 'wmdelete')
open(WMDEL + '.c', 'w').write(r'''#include <X11/Xlib.h>
#include <stdlib.h>
int main(int c, char **a) { Display *d = XOpenDisplay(NULL); if (!d || c < 2) return 1; Window w = strtoul(a[1], NULL, 0); XEvent e = {0};
 e.xclient.type = ClientMessage; e.xclient.window = w; e.xclient.message_type = XInternAtom(d, "WM_PROTOCOLS", False); e.xclient.format = 32;
 e.xclient.data.l[0] = XInternAtom(d, "WM_DELETE_WINDOW", False); e.xclient.data.l[1] = CurrentTime; XSendEvent(d, w, False, NoEventMask, &e); XSync(d, False); return 0; }''')
if subprocess.run(['gcc', '-o', WMDEL, WMDEL + '.c', '-lX11']).returncode: print('FAIL the test\'s WM_DELETE_WINDOW sender does not build (libx11-dev)'); sys.exit(1)

# ---- the desktop page's side: it sends what /cmd gives it, and posts every message it gets to /log
DESK = '''<!doctype html><meta charset=utf-8><title>desk</title><body style="background:#123;color:#fff">desk<script>
const send=m=>window.webkit.messageHandlers.rudolfShell.postMessage(m);
window.__rwkIn=m=>{if(m.rudolfShell=='hello')send({rudolfShell:'ready'});fetch('/log',{method:'POST',body:JSON.stringify(m)})};
(async()=>{for(;;){try{const c=await fetch('/cmd').then(r=>r.json());for(const m of c)send(m)}catch(e){}await new Promise(r=>setTimeout(r,100))}})();
</script>'''
# a website: its title names it; it makes up its own F12 and Ctrl+Shift+I (never Oracle's: not typed by a person)
SITE = '''<!doctype html><meta charset=utf-8><title>site NAME</title><body style="background:#fff"><input id=i autofocus><p>NAME</p><script>
addEventListener('load',()=>{for(const o of [{key:'F12',code:'F12'},{key:'I',code:'KeyI',ctrlKey:true,shiftKey:true}])document.dispatchEvent(new KeyboardEvent('keydown',Object.assign({bubbles:true},o)))});
</script>'''
CMD, LOG, LK = [], [], threading.Lock()
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, code, body, ct='text/html; charset=utf-8'):
        b = body.encode(); self.send_response(code); self.send_header('content-type', ct); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path == '/': return self.out(200, DESK)
        if self.path == '/cmd':
            with LK: c = CMD[:]; CMD.clear()
            return self.out(200, json.dumps(c), 'application/json')
        m = re.match(r'^/site\?([a-z0-9]+)$', self.path)
        if m: return self.out(200, SITE.replace('NAME', m.group(1)))
        self.out(404, 'no')
    def do_POST(self):
        n = int(self.headers.get('content-length') or 0); b = self.rfile.read(n)
        if self.path == '/log':
            try:
                with LK: LOG.append(json.loads(b))
            except Exception: pass
        self.out(200, 'ok')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H); threading.Thread(target=srv.serve_forever, daemon=True).start()

def send(*ms):
    with LK: CMD.extend(ms)
def wait(f, s=20):
    t0 = time.time()
    while time.time() - t0 < s:
        with LK: r = f(list(LOG))
        if r: return r
        time.sleep(0.2)
    return None
def evs(tid, ev):
    with LK: return [m for m in LOG if m.get('rudolfShell') == 'tabev' and m.get('tid') == tid and m.get('ev') == ev]
def answer(tid, id_):
    return wait(lambda L: next((m for m in L if m.get('rudolfShell') == 'tabev' and m.get('tid') == tid and m.get('ev') == 'inspect' and m.get('id') == id_), None))
ENV = dict(os.environ, DISPLAY=DSP, HOME=os.path.join(T, 'home'), LIBGL_ALWAYS_SOFTWARE='1', NO_AT_BRIDGE='1')
os.makedirs(ENV['HOME'])
def x(*a):
    r = subprocess.run(list(a), env=ENV, capture_output=True, text=True, timeout=20); return r.stdout.strip()
def inspectors():
    """the Web Inspector windows: {id: name}"""
    ids = x('xdotool', 'search', '--onlyvisible', '--name', 'Web Inspector').split()
    return {i: x('xdotool', 'getwindowname', i) for i in ids}

started = []
try:
    xv = subprocess.Popen(['Xvfb', DSP, '-screen', '0', '1280x800x24', '-nolisten', 'tcp'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); started.append(xv)
    time.sleep(1.5)
    wk = subprocess.Popen([BIN, '--rudolf-kiosk', '--size=1280x800', '--draw=soft', 'http://127.0.0.1:%d/' % PORT], env=ENV,
                          stdout=open(os.path.join(T, 'lite.log'), 'w'), stderr=subprocess.STDOUT); started.append(wk)
    h = wait(lambda L: next((m for m in L if m.get('rudolfShell') == 'hello'), None), 60)
    ok('0. Lite says hello with "inspect" in its caps', h and 'inspect' in (h.get('caps') or []), h)
    site = lambda n: 'http://127.0.0.1:%d/site?%s' % (PORT, n)
    TABS = [('t1', 'utest', 'one'), ('t2', 'utest', 'two'), ('t3', 'priv-g1', 'guest'), ('t4', 'priv-priv-g1', 'guestpriv'),
            ('t5', 'priv-signin-n1', 'signin'), ('t6', 'priv-p1', 'private')]
    for tid, part, n in TABS:
        send({'rudolfShell': 'tab', 'op': 'open', 'tid': tid, 'url': site(n), 'part': part}, {'rudolfShell': 'tab', 'op': 'place', 'tid': tid, 'r': [0, 40, 1280, 700], 'vis': None, 'z': 1})
    send({'rudolfShell': 'tab', 'op': 'open', 'tid': 't7', 'url': 'about:blank', 'part': 'utest'})   # (op open loads only http(s): a tab with no web page)
    loaded = wait(lambda L: all(any(m.get('tid') == tid and m.get('ev') == 'title' and ('site ' + n) in str(m.get('title')) for m in L) for tid, _, n in TABS), 40)
    ok('1. six real tabs loaded (an account\'s two of one address, Guest\'s, Guest\'s private, a sign-in window\'s, a private window\'s)', loaded,
       [(m.get('tid'), m.get('ev'), m.get('title')) for m in LOG if m.get('ev') == 'title'])
    time.sleep(1.5)
    ok('2. no developer tools before they are asked for', not inspectors(), inspectors())
    ok('3. a page\'s own made-up F12 and Ctrl+Shift+I never reach the desktop', not any(m.get('k') == 'insp' for m in LOG if m.get('ev') == 'keys'))
    # F12 and Ctrl+Shift+I typed in a tab: Oracle's (tabev keys "insp"), WebKit opens nothing by itself
    send({'rudolfShell': 'tab', 'op': 'focus', 'tid': 't1'}); time.sleep(0.8)
    desk = x('xdotool', 'search', '--class', 'RudolfDesktop').split(); dw = desk[0] if desk else None
    if dw: x('xdotool', 'windowfocus', '--sync', dw)
    send({'rudolfShell': 'tab', 'op': 'focus', 'tid': 't1'}); time.sleep(0.8)
    x('xdotool', 'key', '--clearmodifiers', 'F12'); time.sleep(0.6); x('xdotool', 'key', '--clearmodifiers', 'ctrl+shift+i')
    k = wait(lambda L: len([m for m in L if m.get('tid') == 't1' and m.get('ev') == 'keys' and m.get('k') == 'insp']) >= 2 or None, 10)
    ok('4. F12 and Ctrl+Shift+I typed in a tab go to the desktop as tabev keys "insp" (Oracle decides)', k, [m for m in LOG if m.get('ev') == 'keys'])
    time.sleep(1)
    ok('...and open nothing by themselves', not inspectors(), inspectors())
    # the second of two tabs at one address
    send({'rudolfShell': 'tab', 'op': 'inspect', 'tid': 't2', 'id': 1}); a = answer('t2', 1)
    ok('5. op inspect for an account\'s tab: answered ok', a and a.get('ok') is True and a.get('why') == '', a)
    w = None; t0 = time.time()
    while time.time() - t0 < 20 and not w:
        w = next(((i, n) for i, n in inspectors().items() if 'site?two' in n), None); time.sleep(0.3)
    ok('6. Web Inspector opens for that tab: its window names the tab\'s page (site?two), not the other tab\'s of the same address', w and 'site?one' not in w[1], inspectors())
    ok('7. in a window of its own (not laid inside the tab, nor the desktop\'s window)', w and w[0] not in desk and x('xdotool', 'getwindowgeometry', w[0]), (w, desk))
    # never Guest's, Guest's private window's, a sign-in window's, a tab with no web page
    for i, (tid, why, what) in enumerate([('t3', 'refused', 'Guest\'s tab'), ('t4', 'refused', 'Guest\'s private window'), ('t5', 'refused', 'a network\'s sign-in window'), ('t7', 'page', 'a tab with no web page')]):
        send({'rudolfShell': 'tab', 'op': 'inspect', 'tid': tid, 'id': 10 + i}); a = answer(tid, 10 + i)
        ok('8.%d %s: refused (%s)' % (i + 1, what, why), a and a.get('ok') is False and a.get('why') == why, a)
    time.sleep(1.5)
    ok('...and no window opened for them', all(not re.search(r'site\?(guest|guestpriv|signin)\b', n) for n in inspectors().values()) and len(inspectors()) == 1, inspectors())
    # a private window that is not Guest's: yes
    send({'rudolfShell': 'tab', 'op': 'inspect', 'tid': 't6', 'id': 20}); a = answer('t6', 20)
    t0 = time.time()
    while time.time() - t0 < 20 and not any('site?private' in n for n in inspectors().values()): time.sleep(0.3)
    ok('9. a private window\'s tab (not Guest\'s): its own tools', a and a.get('ok') is True and any('site?private' in n for n in inspectors().values()), (a, inspectors()))
    # closed by the person (the window's Close): gone, and the tab's tools open again when asked
    wp = next((i for i, n in inspectors().items() if 'site?private' in n), None)
    if wp: subprocess.run([WMDEL, wp], env=ENV)
    t0 = time.time()
    while time.time() - t0 < 15 and any('site?private' in n for n in inspectors().values()): time.sleep(0.3)
    ok('10. its window\'s Close closes the tools; the tab stays', wp and not any('site?private' in n for n in inspectors().values()) and any('site?two' in n for n in inspectors().values()), inspectors())
    send({'rudolfShell': 'tab', 'op': 'inspect', 'tid': 't6', 'id': 21}); a = answer('t6', 21)
    t0 = time.time()
    while time.time() - t0 < 20 and not any('site?private' in n for n in inspectors().values()): time.sleep(0.3)
    ok('...and asked again, they open again', a and a.get('ok') is True and sum('site?private' in n for n in inspectors().values()) == 1, (a, inspectors()))
    # its tab closed: its tools go too
    send({'rudolfShell': 'tab', 'op': 'close', 'tid': 't2'})
    t0 = time.time()
    while time.time() - t0 < 15 and any('site?two' in n for n in inspectors().values()): time.sleep(0.3)
    ok('11. the tab closed: its tools close with it', not any('site?two' in n for n in inspectors().values()) and any('site?private' in n for n in inspectors().values()), inspectors())
    ok('12. rudolf-webkit is still running', wk.poll() is None, open(os.path.join(T, 'lite.log')).read()[-800:])
    # the source: developer extras are on only for one tab's view, only in insp_op; the desktop's own page keeps them off
    src = open(SRC).read()
    on = [m.start() for m in re.finditer(r'"enable-developer-extras",\s*TRUE', src)]
    io = src.find('static int insp_op('); ie = src.find('\n}\n', io)
    ok('13. developer extras: turned on in one place (insp_op, a tab\'s view), off for the desktop\'s page and every new tab',
       len(on) == 1 and io < on[0] < ie and len(re.findall(r'"enable-developer-extras",\s*FALSE', src)) == 3 and src.count('webkit_web_inspector_show(') == 1, (on, io, ie))
finally:
    for p in reversed(started):
        p.terminate()
        try: p.wait(5)
        except Exception: p.kill()
    srv.shutdown()
    try: print('--- rudolf-webkit\'s log (last lines)\n' + ''.join(open(os.path.join(T, 'lite.log')).readlines()[-8:]))
    except Exception: pass
    shutil.rmtree(T, ignore_errors=True)
print('\n%d/%d' % (sum(R), len(R))); sys.exit(0 if R and all(R) else 1)
