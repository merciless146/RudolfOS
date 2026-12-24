# Rudolf OS 1.6.4 in QEMU (docs/plan-1.6.4.md Part 21, item 16; the owner, 2026-12-23: "Set up a task to do the Oracle test in
# QEMU if it can be done that way"): does Oracle still open Google's sign-in, "Sign in with Google" windows and searches with
# Chromium's own questions to Google stopped (--gaia-url=https://127.0.0.1:1, AutofillServerCommunication off)? The newest beta (or
# REL-DIR) starts from slot a as in l160_t.py, with QEMU's user network on the guest's own card (the internet, through this
# computer), an account signs in, and Oracle (its real tabs, in Rudolf OS's shell) does each item twice: with the switch, as
# released, and with the switch taken away in the running test system only. What fails with it and works without it is its doing.
#   1. https://accounts.google.com/ draws its sign-in form (the e-mail box). Nothing is typed into it.
#   2. "Sign in with Google", the mechanism: a stand-in shop and a stand-in sign-in provider on two host names of this test's own
#      (https, a certificate authority made for the run): a window of a size, a new tab (postMessage to the opener, which closes) and
#      a redirect; then the first of a few public pages whose own Google button opens Google's window with its form. Stops there.
#   3. A search from Oracle's address bar, Google's and DuckDuckGo's result pages.
#   4. "teh recieve" typed in a text box: red under both words on the screen, none under "the receive".
#   5. A form with a name, an address and an e-mail on the stand-in shop; and what Chromium asked for by itself: its own net log
#      and the capture of the guest's network card (names looked up, TLS server names).
# No account is made, nothing is typed into a real site, no CAPTCHA is answered and the browser is not disguised: a page that asks
# whether a person is there is "not judged". A real sign-in is the owner's: Google may still refuse a browser after the e-mail
# address, which this test never gives.
#   python3 orasign164_q.py REL-DIR   (root; QEMU, QEMU_ACCEL as for t160; openssl, tshark, python3-pil; ORA_ENGINES=standard,native)
# Ends 1 when an item of the test's own pages fails, or a public page fails only with the switch. orasign164.txt: the result.
import os, sys, time, re, subprocess, shutil, struct, json, base64, secrets, ssl, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs, quote
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); ENGINES = os.environ.get('ORA_ENGINES', 'standard,native').split(',')
LOG = open('orasign164.txt', 'w'); T0 = time.time(); RES = {}; HARD = []
def out(*a):
    s = f'[{int(time.time() - T0):5d}s] ' + ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def rec(phase, item, state, why=''):
    """state: passed | failed | not judged"""
    RES.setdefault(item, {})[phase] = (state, str(why)[:300]); out({'passed': 'PASS', 'failed': 'FAIL', 'not judged': 'NOT JUDGED'}[state], f'({phase})', item, '-' if why else '', str(why)[:900])
def must(n, c, d=''):
    out('PASS' if c else 'FAIL', n, '' if c else '- ' + str(d)[:900])
    if not c: HARD.append(n)
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('orasign.img'); MEM = int(os.environ.get('MEM', '4096')); W = os.path.abspath('worasign'); PCAP = os.path.abspath('guest.pcap')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
PORT = 8643; SHOP = 'shop.reindeer.test'; IDP = 'login.northpole-id.test'; SU = f'https://{SHOP}:{PORT}'; IU = f'https://{IDP}:{PORT}'
out('release', mv('serial'), mv('version'), 'chromium', mv('chromium'))

# ---- the stand-in shop and the stand-in sign-in provider
CODES, SEEN = {}, []
SHOPP = '''<!doctype html><meta charset=utf-8><title>Reindeer shop</title><body style="font:20px Arial;margin:0;padding:24px;background:#fff">
<h2 style="margin:0 0 16px">Reindeer shop (a test page)</h2><p id=who style="font-size:26px;color:#b91c1c">not signed in</p>
<button id=win style="font-size:20px;padding:12px">Sign in (window)</button> <button id=tab style="font-size:20px;padding:12px">Sign in (new tab)</button>
<button id=red style="font-size:20px;padding:12px">Sign in (redirect)</button> <p id=tp style="font-size:14px;color:#555"></p><script>
const IU=%s,st=Math.random().toString(36).slice(2);const who=document.getElementById('who');window.log=[];
const u=m=>IU+'/auth?mode='+m+'&state='+st+'&origin='+encodeURIComponent(location.origin);
const show=n=>{who.textContent='signed in as '+n;who.style.color='#15803d';document.title='Signed in'};
document.getElementById('win').onclick=()=>{window.pw=window.open(u('post'),'signin','popup,width=480,height=560');log.push('opened '+!!window.pw)};
document.getElementById('tab').onclick=()=>{window.pw=window.open(u('post'),'_blank');log.push('opened '+!!window.pw)};
document.getElementById('red').onclick=()=>{location.href=u('redirect')};
addEventListener('message',async e=>{log.push('message '+e.origin);if(e.origin!==IU||!e.data||e.data.state!==st)return;
 const r=await fetch('/session?code='+encodeURIComponent(e.data.code),{method:'POST'});const j=await r.json();if(j.name){j.how&&log.push(j.how);show(j.name)}});
fetch('/me').then(r=>r.json()).then(j=>j.name&&show(j.name));
fetch(IU+'/whoami',{credentials:'include'}).then(r=>r.json()).then(j=>{document.getElementById('tp').textContent='the provider\\'s cookie, asked from this site: '+(j.cookie?'sent':'not sent');window.tp=j.cookie}).catch(e=>{window.tp='failed '+e});
</script>'''
IDPP = '''<!doctype html><meta charset=utf-8><title>North Pole ID</title><body style="font:20px Arial;margin:0;padding:24px;background:#eef6ff">
<h2>North Pole ID (a test page)</h2><p>The shop asks who you are.</p><form method=post action="/grant?%s"><button id=ok style="font-size:22px;padding:14px">Continue as Test Reindeer</button></form>'''
GRANT = '''<!doctype html><title>North Pole ID</title><p id=p>Finishing…</p><script>const d=%s;
if(window.opener){window.opener.postMessage({code:d.code,state:d.state},d.origin);window.close()}else document.getElementById('p').textContent='no opener: the sign-in cannot be given back'</script>'''
FORMP = '''<!doctype html><meta charset=utf-8><title>Form</title><body style="font:18px Arial;margin:0;padding:20px;background:#fff"><h2>Where shall it go? (a test page)</h2>
<form method=post action=/form autocomplete=on><p>Name <input id=n name=name autocomplete=name style="font-size:18px;width:360px"></p><p>Address <input id=a name=street-address autocomplete=street-address style="font-size:18px;width:360px"></p>
<p>E-mail <input id=e type=email name=email autocomplete=email style="font-size:18px;width:360px"></p><button id=go style="font-size:18px;padding:10px">Send</button></form>'''
SPELLP = '''<!doctype html><meta charset=utf-8><html lang=en-US><title>Spelling</title><body style="margin:0;padding:20px;background:#fff;color:#000"><style>textarea{display:block;font:32px/60px "DejaVu Sans Mono",monospace;width:560px;height:64px;border:1px solid #888;padding:0;margin:0 0 24px;resize:none;overflow:hidden}</style>
<textarea id=bad spellcheck=true lang=en-US></textarea><textarea id=good spellcheck=true lang=en-US></textarea><p id=off style="font:16px Arial">Click here to leave the box</p>'''
class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(s, *a): pass
    def say(s, body, ty='text/html; charset=utf-8', code=200, hd=()):
        b = body.encode(); s.send_response(code); s.send_header('Content-Type', ty); s.send_header('Content-Length', str(len(b))); s.send_header('Cache-Control', 'no-store')
        for k, v in hd: s.send_header(k, v)
        s.end_headers(); s.wfile.write(b)
    def do(s, post):
        n = int(s.headers.get('Content-Length') or 0); body = s.rfile.read(n).decode('utf-8', 'replace') if n else ''
        u = urlsplit(s.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}; ck = s.headers.get('Cookie') or ''; idp = (s.headers.get('Host') or '').startswith(IDP)
        SEEN.append((IDP if idp else SHOP, 'POST' if post else 'GET', u.path))
        if idp:
            if u.path == '/auth': return s.say(IDPP % quote(u.query, safe='=&%'), hd=[('Set-Cookie', 'npid=1; Path=/; Secure; HttpOnly; SameSite=None')])
            if u.path == '/whoami': return s.say(json.dumps({'cookie': 'npid=1' in ck}), 'application/json', hd=[('Access-Control-Allow-Origin', SU), ('Access-Control-Allow-Credentials', 'true')])
            if u.path == '/grant' and post and q.get('origin') == SU:
                c = secrets.token_hex(12); CODES[c] = q.get('mode')
                if q.get('mode') == 'redirect': return s.say('', code=302, hd=[('Location', f'{SU}/callback?code={c}')])
                return s.say(GRANT % json.dumps({'code': c, 'state': q.get('state'), 'origin': SU}))
        else:
            me = ('Set-Cookie', 'shop=reindeer; Path=/; Secure; HttpOnly; SameSite=Lax')
            if u.path == '/': return s.say(SHOPP % json.dumps(IU), hd=[('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')])
            if u.path == '/me': return s.say(json.dumps({'name': 'Test Reindeer'} if 'shop=reindeer' in ck else {}), 'application/json')
            if u.path == '/session' and post: m = CODES.pop(q.get('code'), None); return s.say(json.dumps({'name': 'Test Reindeer', 'how': m} if m else {}), 'application/json', hd=[me] if m else [])
            if u.path == '/callback': m = CODES.pop(q.get('code'), None); return s.say('', code=302, hd=[('Location', '/')] + ([me] if m else []))
            if u.path == '/out': return s.say('<title>out</title>signed out', hd=[('Set-Cookie', 'shop=; Path=/; Max-Age=0; Secure')])
            if u.path == '/form': return s.say('<title>Received</title><body style="font:20px Arial"><p id=got>' + json.dumps(parse_qs(body)).replace('<', '') + '</p>' if post else FORMP)
            if u.path == '/spell': return s.say(SPELLP)
        s.say('<title>404</title>not here', code=404)
    def do_GET(s): s.do(False)
    def do_POST(s): s.do(True)
def certs():
    r = lambda *a: subprocess.run(['openssl', *a], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    r('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '3', '-subj', '/CN=orasign164 test only', '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign', '-keyout', f'{W}/ca.k', '-out', f'{W}/ca.crt')
    r('req', '-new', '-newkey', 'rsa:2048', '-nodes', '-subj', f'/CN={SHOP}', '-keyout', f'{W}/s.k', '-out', f'{W}/s.csr')
    open(f'{W}/x', 'w').write(f'subjectAltName=DNS:{SHOP},DNS:{IDP}\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n')
    r('x509', '-req', '-in', f'{W}/s.csr', '-CA', f'{W}/ca.crt', '-CAkey', f'{W}/ca.k', '-CAcreateserial', '-days', '3', '-extfile', f'{W}/x', '-out', f'{W}/s.crt')
    return base64.b64encode(ssl.PEM_cert_to_DER_cert(open(f'{W}/ca.crt').read())).decode()
def serve():
    class S(ThreadingHTTPServer):
        daemon_threads = True
        def finish_request(s, req, addr):   # (each handshake in its connection's own thread)
            try: req = ctx.wrap_socket(req, server_side=True)
            except (ssl.SSLError, OSError): return
            H(req, addr, s)
        def handle_error(s, *a): pass
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(f'{W}/s.crt', f'{W}/s.k')
    s = S(('127.0.0.1', PORT), H); threading.Thread(target=s.serve_forever, daemon=True).start(); return s

# ---- the drive, the start and the page (l160_t.py's)
def make_drive(path):
    start = 2048
    with open(path, 'wb') as f: f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xaa')
    T = path + '.tree'; shutil.rmtree(T, ignore_errors=True); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc')
    open(f'{T}/home/rudolf/.rudolf-ls.json', 'w').write('{"gen":1,"data":{"bd95setup":"1"}}\n')   # (set up, as a used computer: the move into the shell waits for it)
    d = f'{T}/os/system/a'; os.makedirs(d)
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs', 'manifest.txt', 'manifest.sig'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes test\n"); open(f'{d}/complete', 'w').write('1\n')
    open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    D = path + '.data'; subprocess.run(['truncate', '-s', f'{DMB}M', D], check=True)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, D], check=True); shutil.rmtree(T)
    with open(path, 'r+b') as f:
        f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, DMB * 2048)); f.seek(start * 512)
        with open(D, 'rb') as d: shutil.copyfileobj(d, f)
    os.remove(D)
def boot(tag):
    # QEMU's user network on the guest's hub: the internet through this computer, which is 10.0.2.2 to the guest; what passes is kept (PCAP)
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=orasign164', '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
             '-netdev', 'user,id=u0,ipv6=off', '-netdev', 'hubport,id=h1,hubid=0,netdev=u0', '-object', f'filter-dump,id=fd0,netdev=u0,file={PCAP}.{tag}']
    os.makedirs('ora' + tag, exist_ok=True); open(f'ora{tag}/vars.fd', 'ab').close()
    vm = sbvm.VM('ora' + tag, '/nonexistent', [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 600; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up
class Sys:
    """the guest: shell commands, the desktop's page, Oracle's tabs (Chromium's targets), its pointer and keys"""
    def __init__(s, vm, g): s.vm = vm; s.g = g; s.desk = ''; s.ph = ''; s.off = (0, 0)
    def put(s, data, remote):
        b = base64.b64encode(data.encode()).decode()
        if len(b) < 800: s.g.sh(f'echo {b} | base64 -d > {remote}', 20); return
        f = f'{W}/p.tmp'; open(f, 'w').write(data); s.g.put(f, remote, '644')
    def sh(s, c, t=60, show=False):
        s.put(c + '\n', '/tmp/c.sh'); o = s.g.sh('sh /tmp/c.sh 2>&1', t)
        if show: out('$', c[:140].replace('\n', ' ; ')); out(o.rstrip()[-2500:])
        return o
    def ev(s, tid, e, t=40):
        s.put(e, '/tmp/e.js'); o = s.g.sh(f'CDP_TARGET={tid} cdp-eval "$(cat /tmp/e.js)" 2>&1', t)
        m = re.search(r'\{"id":1.*\}', o)
        if not m: return ('ERR', o[-300:])
        r = json.loads(m.group(0)).get('result', {})
        if 'exceptionDetails' in r: return ('EXC', r['exceptionDetails'].get('exception', {}).get('description', '')[:300])
        return r.get('result', {}).get('value')
    def evj(s, tid, e, t=40):
        r = s.ev(tid, f'JSON.stringify({e})', t)
        try: return json.loads(r)
        except Exception: return {'err': r}
    def targets(s):
        o = s.g.sh('busybox wget -q -O- http://127.0.0.1:9222/json/list 2>&1', 30)
        try: return json.loads(o[o.index('['):o.rindex(']') + 1])
        except Exception: return []
    def pick(s):
        best = (-1, '')
        for t in s.targets():
            if not str(t.get('url', '')).startswith('http://127.0.0.1:8080/'): continue
            r = s.evj(t['id'], "{s:typeof SHELL!='undefined'&&!!SHELL,o:typeof wins!='undefined'&&wins.some(w=>w.body&&w.body.querySelector('.otabs'))}", 20)
            best = max(best, ((2 if r.get('s') else 0) + (1 if r.get('o') else 0), t['id']))
        s.desk = best[1]; return best
    def js(s, e, t=60):
        for _ in range(3):
            r = s.ev(s.desk, e, t) if s.desk else ('ERR', 'no page')
            if not (isinstance(r, tuple) and (r[0] == 'ERR' or 'ReferenceError' in str(r[1]))): return r
            time.sleep(5); s.pick()
        return r
    def wait(s, f, secs, every=2):
        end = time.time() + secs; r = None
        while True:
            r = f()
            if r or time.time() > end: return r
            time.sleep(every)
    def web(s, rx):
        """the newest tab whose address matches"""
        L = [t for t in s.targets() if t.get('type') in ('webview', 'page', 'other') and re.search(rx, str(t.get('url', '')))]; return L[0] if L else None
    def shot(s, tag): return s.vm.shot(f'{s.ph}-{tag}')
    def open(s, url):
        s.js("(()=>{wins.slice().forEach(w=>{if(w.body&&w.body.querySelector('.otabs')&&!(typeof ONEAPP!='undefined'&&ONEAPP))w.close()});const L=document.getElementById('login');if(L&&USER)L.style.display='none';"
             f"if(typeof ONEAPP!='undefined'&&ONEAPP){{wins.filter(w=>w.body&&w.body.querySelector('.otabs')).slice(1).forEach(w=>w.close());const a=wins.find(w=>w.body&&w.body.querySelector('.otabs')).body.querySelector('.ad');a.value={json.dumps(url)};a.dispatchEvent(new KeyboardEvent('keydown',{{key:'Enter',bubbles:true}}))}}"
             f"else{{browser({json.dumps(url)});const W=wins.filter(w=>w.body&&w.body.querySelector('.otabs')).pop();if(!W.max)maxToggle(W)}}return 1}})()", 40)
    def rect(s, rx):
        """where the tab with that address is on the screen"""
        L = s.js("JSON.stringify([...RT.values()].map(v=>{const r=v.el.getBoundingClientRect();return{u:v.url?v.url():'',s:!!v.shown(),z:v.z(),r:[r.x,r.y,r.width,r.height]}}))", 30)
        try: L = [x for x in json.loads(L) if x['s']]
        except Exception: return None
        L.sort(key=lambda x: (bool(re.search(rx, x['u'])), x['z'])); return L[-1]['r'] if L else None
    def point(s, x, y): s.g.q.at(int(x + s.off[0]), int(y + s.off[1]))
    def click(s, tid, rx, el):
        """QEMU's pointer on an element of a tab; el: an expression that gives it"""
        p = s.evj(tid, f"(()=>{{const e={el};if(!e)return null;e.scrollIntoView({{block:'center'}});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);"
                       "return{x,y,w:r.width,h:r.height,t:(e.innerText||e.title||e.tagName).slice(0,40),top:!!h&&(h===e||e.contains(h)||h.contains(e)),over:h?h.tagName+'.'+String(h.className).slice(0,40):''}})()")
        r = s.rect(rx)
        if not p or 'x' not in p or not r: return (False, p, r)
        s.point(r[0] + p['x'], r[1] + p['y']); return (True, p, r)
    def type(s, text):
        M = {' ': 'spc', '.': 'dot', '-': 'minus', '\n': 'ret'}
        for ch in text:
            if ch == '@': s.g.q.key('shift', '2')
            elif ch.isupper(): s.g.q.key('shift', ch.lower())
            else: s.g.q.key(M.get(ch, ch))
            time.sleep(0.08)

SI = ("(async()=>{try{const a=ACCTS.find(x=>x.n=='john');if(USER)userLogout();USER=a;await userLogin(a,'j1');lastInput=Date.now();const L=document.getElementById('login');if(L)L.style.display='none';return 'in '+USER.n}catch(e){return 'ERR '+e.message}})()")
PAGE = "{href:location.href.slice(0,200),title:document.title,text:((document.body&&document.body.innerText)||'').replace(/\\s+/g,' ').slice(0,700)}"
GF = ("(()=>{const e=[...document.querySelectorAll('input[type=email],#identifierId')].find(x=>x.getBoundingClientRect().width>40&&getComputedStyle(x).visibility!='hidden');"
      "return{href:location.href.slice(0,160),title:document.title,email:!!e,opener:!!window.opener,text:((document.body&&document.body.innerText)||'').replace(/\\s+/g,' ').slice(0,400)}})()")
REFUSED = r'may not be secure|not be secure|couldn.t sign you in|browser or app'; ROBOT = r'unusual traffic|/sorry/|captcha|not a robot|verify you are human|are you human|bots use|security check|just a moment|consent\.google|before you continue|access denied|blocked'
def google_form(s, secs=60):
    G = {}
    def f():
        t = s.web(r'^https://accounts\.google\.com/')
        if t: G.clear(); G.update(s.evj(t['id'], GF)); return G.get('email') or re.search(REFUSED, G.get('text', '') or '')
    s.wait(f, secs); return G
def restart(s, tag, plain):
    """the desktop's browser started again, with a net log of its own; plain: rudolf-launch leaves --gaia-url out (a script of this test's bound over it, in the running system only)"""
    s.ph = tag
    if plain: s.sh("X=/run/orax; mkdir -p $X; mountpoint -q $X || mount -t tmpfs -o exec,mode=755 none $X; cp /usr/bin/rudolf-launch $X/rl.real; chmod 755 $X/rl.real\n"
                   "printf '%s\\n' '#!/bin/sh' 'n=$#' 'while [ $n -gt 0 ]; do a=$1; shift; case \"$a\" in --gaia-url=*) ;; *) set -- \"$@\" \"$a\";; esac; n=$((n-1)); done' 'exec /run/orax/rl.real \"$@\"' > $X/rl; chmod 755 $X/rl; mount --bind $X/rl /usr/bin/rudolf-launch", 40)
    s.sh(f'echo "--log-net-log=/tmp/net-{tag}.json" > /run/rudolf/browser-flags; touch /run/rudolf/shell-switch', 20)
    up = s.wait(lambda: f'net-{tag}.json' in cmdline(s), 90, 4)
    s.wait(lambda: s.pick()[0] >= 2, 180, 5)
    s.wait(lambda: s.js("typeof userLogin=='function'&&typeof browser=='function'", 20) is True, 120, 4)
    return up
def cmdline(s):
    """the running Chromium's own command line (its first process: not rudolf-launch's, not a page's), one argument a line"""
    return s.sh("for p in /proc/[0-9]*; do c=$(tr '\\0' ' ' < $p/cmdline 2>/dev/null) || continue; case \"$c\" in *--type=*) continue;; *--rudolf-kiosk*|*--class=RudolfOracle*) ;; *) continue;; esac; "
                "case \"$(readlink $p/exe) $(cat $p/comm)\" in */opt/chromium/*) echo \"$c\" | tr ' ' '\\n'; echo \"exe $(readlink $p/exe)\"; break;; esac; done", 40)
ASKS = r'content-autofill|ListAccounts|clients2\.google\.com/time|/dict/|\.bdic|/chrome/dict'
def netlog(s, tag, show=True):
    """what the running Chromium asked for so far (its net log; addresses without their query)"""
    o = s.sh(f"grep -oE '\"url\":\"(https?|wss?)://[^\"?]*' /tmp/net-{tag}.json | sed 's/\"url\":\"//' | grep -v '127.0.0.1:8080' | sort | uniq -c | sort -rn > /tmp/urls; wc -l < /tmp/urls; grep -E '{ASKS}' /tmp/urls; echo ==; sed 's,\\(//[^/]*\\)/.*,\\1,' /tmp/urls | awk '{{n[$2]+=$1}} END{{for(k in n) print n[k], k}}' | sort -rn | head -60", 60)
    a, _, h = o.partition('=='); a = [x.strip() for x in a.strip().split('\n')[1:] if x.strip()]
    if show: out(f'Chromium\'s net log ({tag}): asked by itself:', a or 'none of the five', '| hosts:', ' '.join(h.split()))
    return a, h
def red(png, x, y, w, h):
    from PIL import Image
    im = Image.open(png).convert('RGB').crop((int(x), int(y), int(x + w), int(y + h))); return sum(1 for p in im.getdata() if p[0] > 170 and p[1] < 120 and p[2] < 120)

REAL = [('Figma', 'https://www.figma.com/login'), ('Dropbox', 'https://www.dropbox.com/login'), ('Medium', 'https://medium.com/m/signin'), ('Pinterest', 'https://www.pinterest.com/login/'), ('Trello', 'https://id.atlassian.com/login'), ('Duolingo', 'https://www.duolingo.com/log-in')]
GB = ("(()=>{const v=e=>{const r=e.getBoundingClientRect();return r.width>20&&r.height>15&&getComputedStyle(e).visibility!='hidden'};"
      "return[...document.querySelectorAll('iframe[src*=\"accounts.google.com/gsi/button\"]')].find(v)||[...document.querySelectorAll('button,a,[role=button],[role=link]')].filter(v).find(e=>/google/i.test((e.innerText||'')+' '+(e.getAttribute('aria-label')||'')+' '+(e.id||''))&&!/play|store|privacy|terms|policy/i.test(e.innerText||''))})()")
def signin_shop(s, how, btn):
    s.open(SU + '/out'); s.wait(lambda: s.web(re.escape(SU + '/out')), 40); s.open(SU + '/')
    t = s.wait(lambda: s.web(re.escape(SU) + '/$'), 40)
    if not t: s.shot('shop-none'); return False, 'the shop did not open: ' + str([x.get('url', '')[:80] for x in s.targets()])
    time.sleep(3); a = s.evj(t['id'], "{who:who.textContent,tp:window.tp}")
    c = s.click(t['id'], re.escape(SU), f"document.getElementById('{btn}')")
    p = s.wait(lambda: s.web(re.escape(IU) + '/auth'), 40); time.sleep(3); s.shot(f'shop-{btn}-provider')
    if not p: return False, f'the provider did not open: {c} {a}'
    o = s.evj(p['id'], '!!window.opener'); c2 = s.click(p['id'], re.escape(IU), "document.getElementById('ok')")
    def done():
        t2 = s.web(re.escape(SU) + '/$'); return t2 and s.evj(t2['id'], "{who:who.textContent,log}").get('who') == 'signed in as Test Reindeer'
    d = s.wait(done, 40); time.sleep(1); left = s.web(re.escape(IU)); s.shot(f'shop-{btn}-after')
    t2 = s.web(re.escape(SU) + '/$'); z = s.evj(t2['id'], "{who:who.textContent,log,tp:window.tp}") if t2 else {}
    return bool(d) and not left, f'before {a}, opener {o}, after {z}, provider\'s window left open: {bool(left)}, presses {c[0]} {c2[0]}'

def local_items(s, tag):
    # ---- 4. spelling
    s.open(SU + '/spell'); t = s.wait(lambda: s.web('/spell$'), 60)
    if t:
        time.sleep(2)
        for i, x in (('bad', 'teh recieve '), ('good', 'the receive ')): s.click(t['id'], '/spell$', f"document.getElementById('{i}')"); time.sleep(0.7); s.type(x); time.sleep(1)
        s.click(t['id'], '/spell$', "document.getElementById('off')"); time.sleep(4); png = s.shot('spelling')
        m = s.evj(t['id'], "['bad','good'].map(i=>{const e=document.getElementById(i),r=e.getBoundingClientRect(),c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(e).font;return{v:e.value,x:r.x+1,y:r.y+1,cw:c.measureText('m').width}})")
        r = s.rect('/spell$'); n = {}
        if isinstance(m, list) and r:
            for o, ws in zip(m, (('teh', 'recieve'), ('the', 'receive'))):
                n[ws[0]] = red(png, s.off[0] + r[0] + o['x'], s.off[1] + r[1] + o['y'] + 36, 3 * o['cw'], 24); n[ws[1]] = red(png, s.off[0] + r[0] + o['x'] + 4 * o['cw'], s.off[1] + r[1] + o['y'] + 36, 7 * o['cw'], 24)
        rec(tag, '4. spelling: teh and recieve marked, the and receive not', 'passed' if n and n['teh'] > 8 and n['recieve'] > 20 and n['the'] == n['receive'] == 0 else 'failed', f'red pixels {n}; typed {[o.get("v") for o in m] if isinstance(m, list) else m}')
    else: rec(tag, '4. spelling: teh and recieve marked, the and receive not', 'failed', 'the page did not open')
    d = s.sh('readlink /home/rudolf/.rudolf-browser/Dictionaries/en-US-10-2.bdic', 20)
    rec(tag, '4b. the profile\'s dictionary is this computer\'s', 'passed' if d.strip() == '/usr/share/rudolf/spell/en-US-10-2.bdic' else 'failed', d.strip()[-200:])
    # ---- 5. a form
    s.open(SU + '/form'); t = s.wait(lambda: s.web('/form$'), 60); g = {}
    if t:
        time.sleep(2)
        for i, x in (('n', 'Test Reindeer'), ('a', '1 Sleigh Lane'), ('e', 'test@reindeer.test')): s.click(t['id'], '/form$', f"document.getElementById('{i}')"); time.sleep(0.7); s.type(x)
        time.sleep(1); s.shot('form'); s.click(t['id'], '/form$', "document.getElementById('go')")
        def got():
            t2 = s.web('/form$'); g.clear(); g.update(s.evj(t2['id'], "{got:(document.getElementById('got')||{}).textContent||''}") if t2 else {}); return g.get('got')
        s.wait(got, 30); s.shot('form-sent')
    rec(tag, '5. a form with a name, an address and an e-mail is filled in and sent', 'passed' if all(x in str(g.get('got')) for x in ('Test Reindeer', '1 Sleigh Lane', 'test@reindeer.test')) else 'failed', g)
def web_items(s, tag):
    # ---- 2. the mechanism
    for n, b in (('a window of a size', 'win'), ('a new tab', 'tab'), ('a redirect', 'red')):
        r, d = signin_shop(s, n, b); rec(tag, f'2. sign in with a provider: {n}', 'passed' if r else 'failed', d)
    # ---- 3. searches
    s.open('about:home'); time.sleep(3)
    p = s.js("JSON.stringify((()=>{const r=wins.filter(w=>w.body&&w.body.querySelector('.otabs')).pop().body.querySelector('.ad').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})())")
    try: p = json.loads(p); s.point(*p); time.sleep(0.7); s.g.q.key('ctrl', 'a'); time.sleep(0.3); s.type('reindeer antlers\n')
    except Exception: pass
    B = {}
    def bar():
        for t in s.targets():
            if t.get('url') == 'about:srcdoc' or t.get('type') == 'iframe':
                r = s.evj(t['id'], "{b:!!document.getElementById('wr'),w:(document.getElementById('wr')||{}).innerText||''}", 20)
                if 'w' in r and r.get('b'): B.clear(); B.update(r); return r['w'] and 'Searching the web' not in r['w']
    s.wait(bar, 30); s.shot('search-bar'); w = B.get('w', ''); ad = s.js("wins.filter(w=>w.body&&w.body.querySelector('.otabs')).pop().body.querySelector('.ad').value")
    m = re.search(r'(\d+) result\(s\) from', w)
    if not m: out('   the search itself, asked of the desktop\'s page:', s.js("netSearch('reindeer antlers').then(r=>JSON.stringify(r).slice(0,300))"))
    rec(tag, '3. a search typed in Oracle\'s address bar', 'passed' if m and int(m.group(1)) else 'not judged' if re.search(ROBOT, w, re.I) else 'failed', f'address {ad!r}, Oracle\'s results page is there: {bool(B)}, its results: {w[:220]!r}')
    for n, u, rx, okrx in (('Google', 'https://www.google.com/search?q=reindeer', r'^https://(www|consent)\.google\.', r'reindeer'), ('DuckDuckGo', 'https://duckduckgo.com/?q=reindeer', r'^https://duckduckgo\.com/', r'reindeer')):
        s.open(u); P = {}
        def f():
            t = s.web(rx)
            if t: P.clear(); P.update(s.evj(t['id'], "Object.assign(" + PAGE + ",{links:[...document.querySelectorAll('a[href^=http]')].filter(a=>!/google\\.|duckduckgo\\./.test(a.hostname)&&a.innerText.trim()).length+document.querySelectorAll('#search h3,#rso h3').length})"))
            return P.get('links', 0) >= 3 or re.search(ROBOT, P.get('text', '') + P.get('href', ''), re.I)
        s.wait(f, 60, 3); time.sleep(2); s.shot('search-' + n.lower()); tx = P.get('text', '') + P.get('href', '')
        rec(tag, f'3. {n}\'s results page', 'passed' if P.get('links', 0) >= 3 and re.search(okrx, tx, re.I) else 'not judged' if re.search(ROBOT, tx, re.I) else 'failed', P)
    # ---- 1. Google's sign-in page
    s.open('https://accounts.google.com/'); G = google_form(s, 90); time.sleep(3); s.shot('google-signin'); tx = str(G.get('text'))
    rec(tag, '1. Google\'s sign-in page draws its form', 'failed' if re.search(REFUSED, tx) else 'passed' if G.get('email') else 'not judged' if re.search(ROBOT, tx + str(G.get('href')), re.I) else 'failed', G)
    # ---- 2. a public page's own button
    why = []; st = 'not judged'
    for n, u in REAL:
        host = '.'.join(urlsplit(u).hostname.split('.')[-2:]); rx = r'^https://([^/]*\.)?' + re.escape(host) + '/'
        s.open(u); t = s.wait(lambda: s.web(rx), 40); B1 = {}
        def has():
            t = s.web(rx)
            if t: B1.clear(); B1.update(s.evj(t['id'], f"{{b:!!{GB},p:{PAGE}}}")); return B1.get('b')
        s.wait(has, 40, 3); time.sleep(4)
        if not B1.get('b'): s.shot('real-' + n.lower() + '-none'); why.append(f'{n}: no Google button ({str(B1.get("p"))[:160]})'); continue
        s.shot('real-' + n.lower()); t = s.web(rx); c = s.click(t['id'], rx, GB); G = google_form(s, 45); time.sleep(3); s.shot('real-' + n.lower() + '-google')
        still = bool(s.web(rx)); why.append(f'{n}: pressed {c[0]} {c[1]}; Google {G}; the page still open: {still}')
        if re.search(REFUSED, str(G.get('text'))): st = 'failed'; break
        if G.get('email'): st = 'passed'; break
        if c[0] and (c[1] or {}).get('top'): st = 'failed'   # (pressed and nothing of Google's came: the next page says whether it is that page's own)
    for x in why: out('   ', x[:700])
    rec(tag, '2. a public page\'s "Sign in with Google" opens Google\'s form', st, why[-1] if why else '')
def nstate(s): return s.g.sh('cat /tmp/nstate 2>/dev/null', 30)
def noracle(s, tag, plain):
    """Oracle opened from Native's Start menu, its own Chromium (rudolf-launch --oracle) with what /run/rudolf/oracle-chrome says, the DevTools port and a net log added"""
    s.ph = tag.replace(' ', '-'); s.sh("for p in /proc/[0-9]*; do case \"$(tr '\\0' ' ' < $p/cmdline 2>/dev/null)\" in *--class=RudolfOracle*) kill ${p#/proc/};; esac; done; sleep 4; "
         f"sed -i -e '/^--log-net-log=/d' -e '/^--remote-debugging-port=/d'{' -e /^--gaia-url=/d' if plain else ''} /run/rudolf/oracle-chrome; printf '%s\\n' --remote-debugging-port=9222 --log-net-log=/tmp/net-{s.ph}.json >> /run/rudolf/oracle-chrome", 40)
    for _ in range(3):
        m = re.search(r'^hit start \S+ (\d+) (\d+) (\d+) (\d+)$', nstate(s), re.M)
        if m: x, y, w, h = map(int, m.groups()); s.g.q.at(x + w // 2, y + h // 2); time.sleep(2); s.g.q.type('oracle'); time.sleep(2); s.g.q.key('ret')
        if s.wait(lambda: re.search(r'^client .* app=browser ', nstate(s), re.M), 60, 4): break
    s.wait(lambda: s.pick()[0] >= 3, 90, 5); time.sleep(5); m = re.search(r'^client .* app=browser .*$', nstate(s), re.M)
    # (where the page starts on the screen: the pointer put in the middle of a page of the test's own, which says where it saw it)
    s.open(SU + '/spell'); t = s.wait(lambda: s.web('/spell$'), 60); s.off = (0, 0); v = {}
    if t:
        time.sleep(2); s.ev(t['id'], "(()=>{addEventListener('mousemove',e=>{window.__m=[e.clientX,e.clientY]});return 1})()"); s.g.q.move(500, 400); time.sleep(0.5); s.g.q.move(480, 420); time.sleep(1)
        v = s.evj(t['id'], '{m:window.__m}').get('m'); q = s.rect('/spell$')
        if v and q: s.off = (480 - v[0] - q[0], 420 - v[1] - q[1])
    out('Oracle\'s window:', m and m.group(0), '; the page saw the pointer at', v, '; it starts at', s.off); return bool(m and v)
def native(s):
    s.sh("X=/run/orax; mkdir -p $X; mountpoint -q $X || mount -t tmpfs -o exec,mode=755 none $X; cp /usr/bin/rudolf-native $X/rn.real; chmod 755 $X/rn.real; printf '#!/bin/sh\\nexport RUDOLF_NATIVE_STATE=/tmp/nstate\\nexec /run/orax/rn.real \"$@\"\\n' > $X/rn; chmod 755 $X/rn; "
         "mount --bind $X/rn /usr/bin/rudolf-native; pkill -f 'rudolf-native --rudolf-kiosk'; for i in $(seq 1 60); do [ -s /tmp/nstate ] && break; sleep 2; done", 200)
    u = lambda: re.search(r'^user john$', nstate(s), re.M)
    s.wait(lambda: re.search(r'^signin 1$', nstate(s), re.M), 90, 4); time.sleep(3); s.g.q.type('j1'); time.sleep(0.5); s.g.q.key('ret'); must('(native) signed in on the native desktop', bool(s.wait(u, 90, 4)), nstate(s)[:500]); time.sleep(15)
def phase(s, tag, plain):
    if tag.startswith('native'):
        must(f'({tag}) Oracle opened on the native desktop, with its real tabs', noracle(s, tag, plain) and s.js("!!SHELL") is True, nstate(s)[-600:]); return check(s, tag, plain)
    must(f'({tag}) the desktop\'s browser started again with its net log, in the shell (Oracle\'s real tabs)', restart(s, tag, plain) and s.js("!!SHELL") is True, s.sh('tail -5 /run/rudolf/session.log'))
    out('sign-in:', s.js(SI, 300)); s.wait(lambda: s.js("!!(USER&&USER.n=='john')") is True, 120)
    check(s, tag, plain)
def check(s, tag, plain):
    c = cmdline(s); sw = [x for x in c.split('\n') if x.startswith(('--gaia-url', '--disable-features'))]; out('Chromium\'s switches:', sw)
    if plain: must(f'({tag}) the running Chromium has no --gaia-url', len(sw) == 1, sw)
    else: must(f'({tag}) the beta\'s Chromium has --gaia-url=https://127.0.0.1:1 and AutofillServerCommunication off', '--gaia-url=https://127.0.0.1:1' in sw and any('AutofillServerCommunication' in x for x in sw), sw)
    local_items(s, tag); items_rest(s, tag, plain)
def items_rest(s, tag, plain):
    tag = tag.replace(' ', '-'); time.sleep(60); a, h = netlog(s, tag); tag = tag.replace('-', ' ')   # (a minute with the shop's pages alone: what is asked for now is Chromium's own)
    RES.setdefault('own', {})[tag] = (a, h); web_items(s, tag); time.sleep(5); f = tag.replace(' ', '-'); a2, _ = netlog(s, f)
    lines = s.sh(f"grep -oE '\"url\":\"[^\"]*({ASKS})[^\"]*' /tmp/net-{f}.json | cut -c1-260 | sort | uniq -c | head -20", 40); out('   in full:', lines.strip())
    bad = [x for x in lines.split('\n') if re.search(r'content-autofill|clients2\.google\.com/time|/dict/|\.bdic|accounts\.google\.com/ListAccounts', x)]
    if plain: out('without the switch Chromium asks for:', bad or 'none of them')
    else: rec(tag, '5b. nothing asked of content-autofill, ListAccounts, the time or a dictionary address (Chromium\'s net log)', 'failed' if bad else 'passed', bad)
def capture(tag):
    """the names the guest looked up and the TLS server names it gave, from the network card's capture"""
    f = f'{PCAP}.{tag}'; r = lambda flt, fld: subprocess.run(['tshark', '-r', f, '-Y', flt, '-T', 'fields', '-e', fld], capture_output=True, text=True).stdout.split('\n')
    n = {}
    for x in r('dns.flags.response==0', 'dns.qry.name') + r('tls.handshake.type==1', 'tls.handshake.extensions_server_name'):
        for y in x.split(','):
            if y.strip(): n[y.strip().lower()] = n.get(y.strip().lower(), 0) + 1
    own = [k for k in n if re.search(r'^content-autofill\.|^clients\d*\.google\.com$|^redirector\.gvt1', k)]; must(f'the network card ({tag}): no content-autofill, Google time or dictionary address looked up', bool(n) and not own, own or 'the capture is empty')
    out(f'the network card ({tag}), names looked up and TLS server names:', ' '.join(f'{k}({v})' for k, v in sorted(n.items()))); return n

CA = certs(); SRV = serve(); make_drive(DRV); vm = None
PREP = lambda: ("echo '10.0.2.2 " + SHOP + ' ' + IDP + "' >> /etc/hosts; mkdir -p /etc/chromium/policies/managed; echo '{\"CACertificates\":[\"" + CA + "\"]}' > /etc/chromium/policies/managed/orasign-test.json; chmod 644 /etc/chromium/policies/managed/orasign-test.json; tail -1 /etc/hosts")
def finish():
    out('=' * 20, 'THE RESULT', '=' * 20); own = RES.pop('own', {}); caused = []
    for it, d in sorted(RES.items()):
        out(it); [out(f'      {p}: {x[0]}' + (f' - {x[1]}' if x[0] != 'passed' else '')) for p, x in d.items()]
        for n in ('', 'native '):
            if d.get(n + 'with', ('',))[0] == 'failed' and d.get(n + 'without', ('',))[0] == 'passed': caused.append(n + it)
        if any(x[0] == 'failed' for p, x in d.items() if not p.endswith('without')) and re.match(r'2\. sign in with|4|5', it): HARD.append(it)
    out('failed both ways, so not its doing:', [n + it for it, d in RES.items() for n in ('', 'native ') if d.get(n + 'with', ('',))[0] == 'failed' and d.get(n + 'without', ('',))[0] == 'failed'] or 'nothing')
    out('caused by --gaia-url (fails with it, works without it):', caused or 'nothing'); out('failed of the test\'s own:', HARD or 'nothing'); return 1 if caused or HARD else 0
rc = 1
try:
    vm, g, up = boot('s'); s = Sys(vm, g); must('the release starts', up)
    if not up: raise SystemExit
    s.sh("for i in $(seq 1 30); do ip -4 addr show | grep -q 'inet 10.0.2' && break; sleep 2; done; ip -4 -o addr show; cat /etc/resolv.conf; busybox nslookup accounts.google.com 2>&1 | tail -4", 90, True)
    s.sh(PREP(), 30, True)
    s.wait(lambda: s.pick()[1], 300, 5); s.wait(lambda: s.js("typeof acctNew=='function'&&typeof userLogin=='function'", 20) is True, 300, 5)
    r = s.wait(lambda: s.pick()[0] >= 2, 420, 8)   # (its one-time move into the shell, by itself)
    out('the desktop in the shell by itself:', bool(r), s.js("(async()=>{try{return JSON.stringify(await rd('shell'))}catch(e){return e.message}})()"))
    out('account', s.js("(async()=>{const o=document.getElementById('oobe');if(o)o.remove();ACCTS.length=0;const a=await acctNew('john','j1','admin');ACCTS.push(a);saveUser();try{fsFlush()}catch(e){}try{await __rudolfLsFlush()}catch(e){}return a.id})()", 120)); time.sleep(4)
    phase(s, 'with', False)
    s.open('https://example.com/'); t = s.wait(lambda: s.web(r'^https://example\.com/'), 40); time.sleep(2); x = s.evj(t['id'], PAGE) if t else {}; s.shot('example')
    must('the guest resolves names and opens a website in Oracle (example.com)', x.get('title') == 'Example Domain' and str(x.get('href')).startswith('https://example.com/'), x)
    phase(s, 'without', True)
    s.sh('tail -n 12 /run/rudolf/page.log; tail -n 12 /run/rudolf/session.log', 30, True)
    if 'native' in ENGINES: s.sh('echo native > /persist/etc/rudolf-desktop-engine; rm -f /persist/etc/rudolf-desktop-engine.failed; sync', 30)
    time.sleep(4); vm.stop(); vm = None; capture('s')
    if 'native' in ENGINES:
        vm, g, up = boot('n'); s = Sys(vm, g); must('(native) the release starts again', up); s.sh(PREP(), 30)
        o = s.wait(lambda: 'native' in s.sh('cat /run/rudolf/desktop-engine 2>/dev/null; pgrep -f /usr/bin/rudolf-native', 20) and 1, 180, 5); must('(native) the native desktop runs', bool(o)); native(s)
        phase(s, 'native with', False); phase(s, 'native without', True); vm.stop(); vm = None; capture('n')
    rc = finish()
finally:
    try: vm and vm.stop()
    except Exception: pass
    SRV.shutdown(); shutil.rmtree(W, ignore_errors=True)
    try: os.remove(DRV)
    except OSError: pass
sys.exit(rc)
