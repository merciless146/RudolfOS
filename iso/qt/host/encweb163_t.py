# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 5, "the QEMU test for the release checks") in QEMU: an account whose websites are
# kept encrypted (steps 1 to 3) opens an https page through Oracle, and the page loads with its certificate accepted; a page
# whose certificate is not one to trust is refused. UEFI, Secure Boot off, the release's own kernel with its system in slot a
# (as t160), rudolf.debug=1 (cdp-eval), and a network: QEMU's user-mode network for the guest (10.0.2.0/24, the host at
# 10.0.2.2), so the internet is there for the page with a real certificate and this test's own https server is reachable for
# the bad one.
#   1. the release starts, an administrator signs in, and Settings' "Keep my websites encrypted with my account" is turned on;
#      this desktop runs on its own in QEMU (no shell with real tabs: rtOn() is false, so the page asks nothing and Oracle
#      stays in the page as before), so this test asks rudolfd for the mount itself (POST oracle/inpage, as webmount163_t.sh
#      does); everything below is then checked with the websites in the account's encrypted folder (Part 5, step 3's page half);
#   2. https://example.com/ -- a real public certificate -- is opened through Oracle (browser()), and the frame's own document
#      is read through Chromium's DevTools protocol (CDP_TARGET, that frame's target): the page's own title and text, no
#      certificate error, the frame painted;
#   3. https://10.0.2.2:8613/bad -- this test's own server, with a certificate no store can vouch for (self-signed) -- is opened
#      the same way: Chromium refuses it, so the server sees the handshake started and no request made, and the frame's
#      document is Chromium's error page (inside a frame Chromium shows its short error page, not the full interstitial with
#      its ERR_CERT_... text), never the page's marker.
# The account's folders, the mount and the page are the product's: if a failure's cause is rudolfd's, the drives helper's or the
# certificate store's, this test says what it found and hands it to Claude; it changes no code of theirs.
#   python3 encweb163_t.py REL-DIR   (SB_PARTS, QEMU and QEMU_ACCEL as for t160; openssl on the host)
# REL-DIR: a release's files (manifest.txt/.sig and the five: vmlinuz, base.sfs, chromium.sfs, desktop.sfs, modules.sfs; what
# .github/workflows/oracle-encrypted-check.yml downloads). A release before 1.6.3 (no oracle/inpage: 404) is SKIPPED.
import os, sys, time, re, json, subprocess, shutil, struct, socket, ssl, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE); ISO = os.path.dirname(QT)
sys.path.insert(0, os.path.join(QT, 'sb')); sys.path.insert(0, QT); sys.path.insert(0, ISO)
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); MEM = int(os.environ.get('MEM', '3072'))
GOOD = os.environ.get('GOOD', 'https://example.com/'); BADPORT = int(os.environ.get('BADPORT', '8613'))
LOG = open('encweb163.txt', 'w'); R = []; T0 = time.time()
def out(*a):
    s = ' '.join(str(x) for x in a); s = f'[{int(time.time() - T0):4d}s] ' + s; print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1200] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('int163ew.img'); W = os.path.abspath('w163ew')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)

# ---- this test's own https server: a certificate nothing can vouch for (self-signed, for 10.0.2.2), and a plain one, to show
# the way to the host works before a certificate is asked for
SEEN = {'bad_tls': 0, 'bad_req': 0, 'plain': 0}
PAGE = ('<!doctype html><title>BAD-CERT-PAGE</title><body style="margin:0;background:#c81e1e;color:#fff;font:28px Arial">'
        '<div style="padding:120px 40px">BAD-CERT-PAGE: this page must never be drawn</div></body>')
def make_cert():
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=10.0.2.2',
                    '-addext', 'subjectAltName=IP:10.0.2.2', '-keyout', f'{W}/bad.key', '-out', f'{W}/bad.crt'],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def serve():
    class Bad(BaseHTTPRequestHandler):
        def do_GET(s):
            SEEN['bad_req'] += 1; b = PAGE.encode(); s.send_response(200)
            s.send_header('Content-Type', 'text/html'); s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b)
        def log_message(s, *a): pass
    class Plain(BaseHTTPRequestHandler):
        def do_GET(s):
            SEEN['plain'] += 1; b = b'ok\n'; s.send_response(200); s.send_header('Content-Length', str(len(b)))
            s.end_headers(); s.wfile.write(b)
        def log_message(s, *a): pass
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(f'{W}/bad.crt', f'{W}/bad.key')
    class Tls(ThreadingHTTPServer):
        """every connection counted when it is accepted, its TLS handshake made here: a client that will not have the
        certificate stops in it, so no request of it ever reaches do_GET"""
        def get_request(s):
            conn, addr = s.socket.accept(); SEEN['bad_tls'] += 1
            try: return ctx.wrap_socket(conn, server_side=True), addr
            except (ssl.SSLError, OSError):
                try: conn.close()
                except OSError: pass
                raise
        def handle_error(s, request, client_address): pass
    srv = Tls(('127.0.0.1', BADPORT), Bad)
    threading.Thread(target=lambda: srv.serve_forever(0.2), daemon=True).start()
    plain = ThreadingHTTPServer(('127.0.0.1', BADPORT + 1), Plain)
    threading.Thread(target=lambda: plain.serve_forever(0.2), daemon=True).start()
    return srv, plain
def tls_attempts():
    """how many TLS connections the bad-certificate server has answered, and how many became requests"""
    return SEEN['bad_tls'], SEEN['bad_req']

# ---- the drive: a RUDOLFDATA (ext4 with the encrypt feature) holding the release in slot a, as Install here makes it
def make_drive(path):
    start = 2048
    with open(path, 'wb') as f: f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xaa')
    T = os.path.abspath('drive163ew.tree'); shutil.rmtree(T, ignore_errors=True); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc')
    d = f'{T}/os/system/a'; os.makedirs(d)
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs', 'manifest.txt', 'manifest.sig'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes test\n")
    open(f'{d}/complete', 'w').write('1\n'); open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    D = path + '.data'; subprocess.run(['truncate', '-s', f'{DMB}M', D], check=True)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, D], check=True); shutil.rmtree(T)
    with open(path, 'r+b') as f:
        f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, DMB * 2048)); f.seek(start * 512)
        with open(D, 'rb') as x: shutil.copyfileobj(x, f)
    os.remove(D)

def boot(tag):
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf163ew',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
             '-device', 'e1000,netdev=n1', '-netdev', 'user,id=n1']   # (the user-mode network: the internet, and 10.0.2.2 is this host)
    os.makedirs('e163ew' + tag, exist_ok=True); open(f'e163ew{tag}/vars.fd', 'ab').close()   # (sbvm copies Secure Boot's variables otherwise; not used without it)
    vm = sbvm.VM('e163ew' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up

def run(g, c, t=120):
    f = os.path.join(W, 'c163ew.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c163ew.sh', '644')
    return g.sh('sh /tmp/c163ew.sh 2>&1', t)

INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){}};return 1})()"
def jsf(g):
    def js(e, t=90):
        if len(e) > 900: raise ValueError('a page expression too long for the serial shell: ' + e[:80])
        for _ in range(4):
            r = g.js(e, t)
            if not (isinstance(r, tuple) and (r[0] == 'ERR' or (r[0] == 'EXC' and 'ReferenceError' in str(r[1])))): return r
            time.sleep(15)
        return r
    return js
def signin(js, n, pw, secs=900):
    r = js(f"(()=>{{if(window.__si=='wait')return 'already';const a=ACCTS.find(x=>x.n=={json.dumps(n)});if(!a)return 'no account';window.__si='wait';"
           f"(async()=>{{try{{if(!(await pwCheck(a,{json.dumps(pw)}))){{__si='bad';return}}if(USER)userLogout();const L=document.getElementById('login');USER=a;"
           f"await userLogin(a,{json.dumps(pw)});lastInput=Date.now();if(L)L.style.display='none';__si='in '+USER.n}}catch(e){{__si='error '+e.message}}}})();return 'started'}})()", 60)
    if r not in ('started', 'already'): return r
    end = time.time() + secs
    while time.time() < end:
        s = js("window.__si", 30)
        if isinstance(s, str) and s != 'wait': return s
        time.sleep(5)
    return 'still signing in'

# the shown frame of the newest Oracle window: where it is, and what the page thinks its address is
FRAME = ("JSON.stringify((()=>{const W=wins.filter(w=>w.body&&w.body.querySelector('.otabs')).pop();if(!W)return{err:'no Oracle window'};"
         "const fr=[...W.body.querySelectorAll('.fh iframe')].find(f=>f.style.display=='block');if(!fr)return{err:'no frame shown'};const r=fr.getBoundingClientRect();"
         "return{t:W.el.innerText.split('\\n')[0].slice(0,40),rect:[r.x,r.y,r.width,r.height],iw:innerWidth,ih:innerHeight,ad:W.body.querySelector('.ad').value,src:fr.getAttribute('src')}})())")

def targets(g):
    """Chromium's targets in the guest (/json/list): the desktop page and the frames of Oracle's pages"""
    o = run(g, "busybox wget -q -O- http://127.0.0.1:9222/json/list 2>&1", 60)
    try: return json.loads(o[o.index('['):o.rindex(']') + 1])
    except Exception: return []
def frame_target(g, url):
    """the target of the frame Chromium made for `url` (an out-of-process frame of a page of Oracle's), newest first"""
    L = targets(g)
    host = re.sub(r'^https?://', '', url).split('/')[0]
    cand = [t for t in L if host in str(t.get('url', '')) and t.get('type') not in ('page',) and str(t.get('url', '')).startswith(('https://', 'chrome-error://'))]
    return cand[-1] if cand else None
def in_target(g, tid, expr, t=60):
    """evaluate an expression in that frame's own document (CDP_TARGET; cdp-eval from the expression in a file)"""
    f = os.path.join(W, 'e.js'); open(f, 'w').write(expr); g.put(f, '/tmp/e163.js', '644')
    o = run(g, f'CDP_TARGET={tid} cdp-eval "$(cat /tmp/e163.js)" 2>&1', t)
    m = re.search(r'\{"id":1.*\}', o)
    if not m: return ('ERR', o[-300:])
    res = json.loads(m.group(0)).get('result', {})
    if 'exceptionDetails' in res: return ('EXC', res['exceptionDetails'].get('exception', {}).get('description', '')[:200])
    return res.get('result', {}).get('value')
DOC = "JSON.stringify({href:location.href,title:document.title,text:((document.body&&document.body.innerText)||'').slice(0,300)})"
def open_page(js, url, secs=90):
    """Oracle opens url in a window of the page (browser()), and its frame is waited for (a page is not a pass until it loads)"""
    out('browser():', js(f"(()=>{{wins.slice().forEach(w=>{{if(w.body&&w.body.querySelector('.otabs'))w.close()}});UNL();browser({json.dumps(url)});return 1}})()", 40))
    end = time.time() + secs; o = {}
    while time.time() < end:
        try: o = json.loads(js(FRAME, 40))
        except Exception: o = {}
        if 'rect' in o: return o
        time.sleep(3)
    return o
def drawn(png, o):
    """the share of pixels that are not white inside the frame (a few in from its edges): a page that painted"""
    from PIL import Image
    im = Image.open(png).convert('RGB'); sc = im.width / o['iw']
    x, y, w, h = [int(v * sc) for v in o['rect']]
    c = im.crop((max(0, x + 4), max(0, y + 4), min(im.width, x + w - 4), min(im.height, y + h - 4)))
    px = list(c.getdata()); return round(sum(1 for p in px if min(p) < 235) / max(1, len(px)), 4)

make_cert(); SRV, PLAIN = serve()
make_drive(DRV)
out('release', mv('serial'), mv('version'), 'chromium', mv('chromium'), '| a real certificate:', GOOD, '| a bad one: 10.0.2.2:%d' % BADPORT)
vm = None
try:
    vm, g, up = boot('a'); js = jsf(g)
    ok('1. the release starts (its own kernel, slot a)', up)
    if not up: raise SystemExit(1)
    # Chromium's DevTools port, which every js() below is made through (cdp-eval): a boot says ready before Chromium has
    # started, and 'connect to the DevTools port: Connection refused' is a page not up yet, not a page that failed -- so
    # it is waited for here once, before the account and the sign-in ask for it (the 600 s below is for the page's own JS)
    end = time.time() + 420; T = []
    while time.time() < end:
        try: T = targets(g)
        except Exception: T = []
        if T: break
        time.sleep(5)
    out("Chromium's DevTools port:", ('%d targets' % len(T)) if T else 'not up 420 s after the boot said ready')
    end = time.time() + (600 if T else 0)
    while time.time() < end and js("typeof acctNew=='function'&&typeof userLogin=='function'&&typeof browser=='function'", 20) is not True: time.sleep(5)
    js(INIT_JS)
    r = js("(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);saveUser();return b.id})()", 180)
    out('account:', r); out('sign-in:', signin(js, 'boss', 'b1'))
    end = time.time() + 600
    while time.time() < end and js("typeof SHELL!='undefined'&&!!SHELL", 20) is not True: time.sleep(10)
    if js("!!USER&&USER.n=='boss'", 20) is not True: out('sign-in again after the move into the shell:', signin(js, 'boss', 'b1'))
    js("(()=>{window.UNL=()=>{const L=document.getElementById('login');if(L&&USER)L.style.display='none'};UNL();return 1})()", 30)
    out('engine/shell:', js("JSON.stringify({engine:RD&&RD.engine,shell:typeof SHELL!='undefined'&&!!SHELL,user:USER&&USER.n})", 30))
    # the way to this host, and the internet, before any certificate is asked for (the guest's second network card)
    o = run(g, "ip -4 -o addr show | sed 's/  */ /g'; for i in eth0 eth1; do ip link show $i >/dev/null 2>&1 && ! ip -4 addr show $i | grep -q inet && udhcpc -n -q -i $i -t 8 2>&1 | tail -2; done; ip -4 -o addr show; cat /etc/resolv.conf", 180)
    out(o)
    NIC = 'eth1' if re.search(r'eth1\s+inet ', o) else 'eth0'
    o = run(g, f"busybox wget -q -O- http://10.0.2.2:{BADPORT + 1}/plain 2>&1; echo rc=$?; busybox nslookup example.com 2>&1 | tail -3", 120)
    out('the host and DNS:', o)
    ok('2. the guest has a network: this host at 10.0.2.2 (the plain probe) and the internet (DNS)', 'ok' in o and 'rc=0' in o, o)
    # Part 5, steps 1 to 3: the setting on, rudolfd's mount, Oracle's tabs in the page
    o = js(f"(async()=>{{try{{const r=await rd('desktop/owenc',{{method:'POST',body:JSON.stringify({{acct:USER.id,on:true}})}});return JSON.stringify(r)}}catch(e){{return 'POST failed: '+e.message}}}})()", 120)
    out('desktop/owenc (on):', o)
    # (the page asks nothing without the shell, so the mount is asked here -- and before any Oracle page below, as rudolfd asks
    # it at sign-in: a clear folder already held is refused)
    o = js("(async()=>{const st=await oweGet();let p=null;try{p=await rd('oracle/inpage?acct='+encodeURIComponent(USER.id),{method:'POST'})}catch(e){p='POST failed: '+e.message}"
           "let m=null;try{m=await rd('oracle/inpage?acct='+encodeURIComponent(USER.id))}catch(e){m='GET failed: '+e.message}"
           "return JSON.stringify({st:st,post:p,m:m})})()", 180)
    out('the setting and the mount:', o)
    ok('3. encrypted websites on, and rudolfd mounted the account\'s folder (oracle/inpage): st.on, st.open, POST made the mount, GET still says mounted',
       isinstance(o, str) and '"on":true' in o and '"open":true' in o and '"mounted":true' in o.replace(' ', '') and 'failed' not in o, o)
    if not (isinstance(o, str) and '"on":true' in o):
        out('STOP: the setting could not be turned on -- rudolfd\'s desktop/owenc; Claude')
    if isinstance(o, str) and '"mounted":false' in o.replace(' ', ''):
        out('STOP: rudolfd could not mount the account\'s folder (oracle/inpage, rudolfd-webmount.inc): rudolfd\'s -- Claude')
    # ---- a page with a real public certificate, opened through Oracle
    o = open_page(js, GOOD)
    out('the frame:', json.dumps(o)[:400])
    png = vm.shot('e163ew-good'); d = drawn(png, o) if 'rect' in o else 0
    out('painted:', d)
    T = frame_target(g, GOOD)
    out('Chromium\'s targets for it:', json.dumps([{k: t.get(k) for k in ('type', 'url', 'title')} for t in targets(g)])[:900])
    doc = in_target(g, T['id'], DOC) if T else ('ERR', 'no target for ' + GOOD)
    out('in the frame:', str(doc)[:600])
    try: D = json.loads(doc) if isinstance(doc, str) else {}
    except Exception: D = {}
    ok('4. https through Oracle with its certificate accepted: the frame is the page itself (its own title and text, no certificate error), and it painted',
       'rect' in o and d >= 0.02 and D.get('href', '').startswith('https://') and not re.search(r'ERR_CERT|not private|Privacy error|secure connection', D.get('text', '') + D.get('title', ''))
       and bool(D.get('text')), [o, doc, d])
    # ---- a page whose certificate nothing can vouch for: refused
    t0 = tls_attempts()
    o = open_page(js, f'https://10.0.2.2:{BADPORT}/bad')
    out('the frame:', json.dumps(o)[:300])
    time.sleep(15)   # (the handshake is counted when Chromium asks for the page; a refusal follows a moment later)
    t1 = tls_attempts()
    T2 = frame_target(g, f'10.0.2.2:{BADPORT}') or frame_target(g, 'chrome-error')
    out('Chromium\'s targets for it:', json.dumps([{k: t.get(k) for k in ('type', 'url', 'title')} for t in targets(g)])[:900])
    doc2 = in_target(g, T2['id'], DOC) if T2 else ('ERR', 'no target for the bad page')
    out('in the frame:', str(doc2)[:600])
    out('the server:', t0, '->', t1)
    png2 = vm.shot('e163ew-bad')
    red = 0
    if 'rect' in o:
        from PIL import Image
        im = Image.open(png2).convert('RGB'); sc = im.width / o['iw']; x, y, w, h = [int(v * sc) for v in o['rect']]
        px = list(im.crop((max(0, x + 4), max(0, y + 4), min(im.width, x + w - 4), min(im.height, y + h - 4))).getdata())
        red = round(sum(1 for p in px if p[0] > 150 and p[1] < 90 and p[2] < 90) / max(1, len(px)), 4)
    out('the marker page drawn:', red)
    err = ''
    if isinstance(doc2, str):
        try: err = json.loads(doc2).get('text', '') + ' ' + json.loads(doc2).get('title', '')
        except Exception: err = doc2
    ok('5. https with a certificate not to trust: Chromium refuses it (the handshake asked for and no request made, Chromium\'s own error page in the frame, never the page)',
       t1[0] > t0[0] and t1[1] == t0[1] and red < 0.05
       and (bool(re.search(r'ERR_CERT|not private|Privacy error|secure connection|not secure', err, re.I)) or 'chrome-error' in str(doc2) or not T2),
       [t0, t1, doc2, red])
    # the encrypted store is still the account's after all of it (the mount stays while signed in)
    o = js("(async()=>{const st=await oweGet();let m=null;try{m=await rd('oracle/inpage?acct='+encodeURIComponent(USER.id))}catch(e){m='GET failed: '+e.message}return JSON.stringify({st:st,m:m})})()", 60)
    out('still mounted, still on:', o)
    ok('6. ...with the account\'s websites still its encrypted folder (mounted), and the setting still on', isinstance(o, str) and '"mounted":true' in o.replace(' ', '') and '"on":true' in o, o)
    out('page log:\n' + run(g, "tail -n 15 /run/rudolf/page.log 2>&1", 30))
finally:
    try: vm and vm.stop()
    except Exception: pass
    for s in (SRV, PLAIN):
        try: s.shutdown()
        except Exception: pass
    for f in (DRV,):
        try: os.remove(f)
        except OSError: pass
out(f'{sum(R)}/{len(R)} passed')
sys.exit(0 if R and all(R) else 1)
