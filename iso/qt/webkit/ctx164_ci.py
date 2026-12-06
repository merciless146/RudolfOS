# 1.6.4 (docs/plan-1.6.4.md Part 25): Oracle's right-click menu on a link, in Lite's tabs (rudolf-webkit), on a virtual
# screen (the Lite engine check, webkit-check.yml). A stand-in desktop page (port 8640) talks the tab protocol as tabs26.js
# does; a test site (port 8641) has a normal link, a javascript: one, mailto, tel, ftp, a link over 2,048 characters, an
# image, plain text and a paragraph that stays selected. The right-clicks are real (xdotool) at points the page measured.
# Checks: one tabev ctx for one right-click (not two), the link's address resolved and its text, javascript: and an address
# over 2,048 characters left out, mailto/tel/ftp kept, an image's address, plain text with nothing, a selection said to be
# one, the selected words back from op seltext, and rudolf-webkit still running.
#   The regression it is here for: the page script's own contextmenu listener calls preventDefault(), which stops WebKit's
#   context-menu signal; with one, on_tab_ctx never ran and Lite sent {x, y} only -- a link's menu had none of Part 25's
#   items. rudolf-webkit must not carry that listener.
#   python3 ctx164_ci.py ./rudolf-webkit     (DISPLAY set; xdotool)
import base64, http.server, json, shutil, subprocess, sys, threading, time
BIN = sys.argv[1]; RES = {}
DESK = r'''<!doctype html><meta charset=utf-8><title>desk</title><body style="background:#123">desk<script>
const post=(k,v)=>fetch('/result',{method:'POST',body:JSON.stringify({k,v})});
const send=m=>window.webkit.messageHandlers.rudolfShell.postMessage(m);
const ev=[];let hello=false,nc=0;
window.__rwkIn=m=>{ev.push(m);if(m.ev=='ctx'){post('ctx'+(nc++),m)}
 if(m.rudolfShell=='hello'&&!hello){hello=true;send({rudolfShell:'ready'});run()}};
const wait=(f,t=15000)=>new Promise((res,rej)=>{const t0=Date.now();const iv=setInterval(()=>{const r=ev.find(f);if(r){clearInterval(iv);res(r)}else if(Date.now()-t0>t){clearInterval(iv);rej(new Error('timeout'))}},50)});
async function step(k,f){try{await post(k,await f())}catch(e){await post(k,'FAIL '+e.message)}}
async function run(){await post('hello',true);
 send({rudolfShell:'tab',op:'open',tid:'t1',url:'http://127.0.0.1:8641/site.html',part:'utest'});
 send({rudolfShell:'tab',op:'place',tid:'t1',r:[0,0,1280,800],vis:null,z:1});
 await step('title',async()=>(await wait(m=>m.ev=='title'&&m.tid=='t1'&&m.title=='LM page')).title);
 await new Promise(r=>setTimeout(r,1200));
 /* a selection's words, asked of the tab as viewsource63.js's lmSelAsk does */
 await step('seltext',async()=>{send({rudolfShell:'tab',op:'seltext',tid:'t1',id:7});return (await wait(m=>m.ev=='sel'&&m.id==7)).text});
 await new Promise(r=>setTimeout(r,300));
 await step('done',true)}
</script>'''
SITE = ('<!doctype html><meta charset=utf-8><title>LM page</title>'
        '<body style="margin:0;background:#fff;font:16px sans-serif">'
        '<p><a id=a href="/two.html">The second page</a></p>'
        '<p><a id=js href="javascript:alert(1)">js link</a></p>'
        '<p><a id=ml href="mailto:ann@example.com">Mail Ann</a></p>'
        '<p><a id=tl href="tel:+15550100">Call Ann</a></p>'
        '<p><a id=ft href="ftp://example.com/f">FTP file</a></p>'
        '<p><a id=lg href="/' + 'x' * 2100 + '">Long link</a></p>'
        '<p><img id=im src="/pic.png" width=120 height=60 alt="pic"></p>'
        '<p id=plain style="margin-top:30px">Plain words, no link under them.</p>'
        '<p id=sel style="margin-top:30px">Select these words please</p>'
        '<script>'
        'const post=(k,v)=>fetch("/result",{method:"POST",body:JSON.stringify({k,v})});'
        'setTimeout(()=>{const r={};for(const e of document.querySelectorAll("[id]")){const k=e.getBoundingClientRect();'
        'r[e.id]=[Math.round(k.left+k.width/2),Math.round(k.top+k.height/2)]}'
        'post("rects",r);'
        # (a click collapses a selection, so the page keeps it selected: the hit test then says one is under the pointer)
        'const sl=()=>{const g=getSelection(),rg=document.createRange();rg.selectNodeContents(document.getElementById("sel"));'
        'if(g.rangeCount&&g.getRangeAt(0).toString()==="Select these words please")return;'
        'g.removeAllRanges();g.addRange(rg)};sl();setInterval(sl,250)},600)'
        '</script>')
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, ctype='text/html'):
        b = body.encode() if isinstance(body, str) else body
        self.send_response(code); self.send_header('content-type', ctype); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.server.server_port == 8640: return self.send(200, DESK)
        if self.path.startswith('/site.html'): return self.send(200, SITE)
        if self.path.startswith('/pic.png'): return self.send(200, PNG, 'image/png')
        if self.path.startswith('/two.html'): return self.send(200, '<!doctype html><title>two</title>two')
        self.send(404, 'no', 'text/plain')
    def do_POST(self):
        n = int(self.headers.get('content-length', 0)); d = json.loads(self.rfile.read(n) or b'{}'); RES[d.get('k')] = d.get('v'); self.send(200, 'ok', 'text/plain')
for port in (8640, 8641):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), H); threading.Thread(target=s.serve_forever, daemon=True).start()
log = open('ctx164.txt', 'w')
p = subprocess.Popen([BIN, '--rudolf-kiosk', '--size=1280x800', '--draw=soft', 'http://127.0.0.1:8640/'], stdout=log, stderr=subprocess.STDOUT)
end = time.time() + 120
while time.time() < end and 'rects' not in RES and p.poll() is None: time.sleep(0.3)
time.sleep(0.4)
def ctxkeys(): return sorted((k for k in RES if k.startswith('ctx')), key=lambda s: int(s[3:]))
def click(ident):
    before = len(ctxkeys())
    x, y = RES['rects'][ident]
    subprocess.run(['xdotool', 'mousemove', str(x), str(y), 'click', '3'])
    t0 = time.time()
    while time.time() - t0 < 6 and len(ctxkeys()) == before: time.sleep(0.05)
    time.sleep(0.8)   # (a second message, if any, has arrived by now)
    return [RES[k] for k in ctxkeys()[before:]]
got = {}; per = {}
for i in ('a', 'js', 'ml', 'tl', 'ft', 'lg', 'im', 'plain', 'sel'):
    if i in (RES.get('rects') or {}):
        e = click(i); per[i] = e; got[i] = e[0] if e else {}
    time.sleep(0.4)
p.terminate(); log.close()
A = 'http://127.0.0.1:8641/two.html'
if not shutil.which('xdotool'): print('SKIP: needs xdotool'); sys.exit(0)
checks = [
    ('one ctx for one right-click, not two', bool(per) and all(len(v) == 1 for v in per.values()), per),
    ('a link: its address, resolved, and its text', (got.get('a') or {}).get('lk') == A and (got.get('a') or {}).get('lt') == 'The second page', got.get('a')),
    ('a link: no image, no selection', (got.get('a') or {}).get('im') == '' and (got.get('a') or {}).get('sel') is False, got.get('a')),
    ('a link: where the click was (x, y not 0)', all((got.get('a') or {}).get(k, 0) > 0 for k in ('x', 'y')), got.get('a')),
    ('javascript: link: no address', (got.get('js') or {}).get('lk') == '', got.get('js')),
    ('mailto: link: its address', (got.get('ml') or {}).get('lk') == 'mailto:ann@example.com', got.get('ml')),
    ('tel: link: its address', (got.get('tl') or {}).get('lk') == 'tel:+15550100', got.get('tl')),
    ('ftp: link: its address', (got.get('ft') or {}).get('lk') == 'ftp://example.com/f', got.get('ft')),
    ('a link over 2,048 characters: no address', (got.get('lg') or {}).get('lk') == '', got.get('lg')),
    ('an image: its address, no link', (got.get('im') or {}).get('im') == 'http://127.0.0.1:8641/pic.png' and (got.get('im') or {}).get('lk') == '', got.get('im')),
    ('plain text: nothing', (got.get('plain') or {}).get('lk') == '' and (got.get('plain') or {}).get('im') == '', got.get('plain')),
    ('a selection: said to be one', (got.get('sel') or {}).get('sel') is True, got.get('sel')),
    ('the selection is not a link', (got.get('sel') or {}).get('lk') == '', got.get('sel')),
    ('seltext: the selected words, at most 200', RES.get('seltext') == 'Select these words please', RES.get('seltext')),
    ('rudolf-webkit still runs', p.poll() is None, p.poll()),
]
ok = 0
for n, c, d in checks:
    ok += bool(c); print(('PASS ' if c else 'FAIL ') + n + ('' if c else ' - ' + str(d)[:400]))
print('results', json.dumps({k: RES.get(k) for k in ('title', 'seltext')}))
print('%d/%d passed' % (ok, len(checks)))
sys.exit(0 if ok == len(checks) else 1)
