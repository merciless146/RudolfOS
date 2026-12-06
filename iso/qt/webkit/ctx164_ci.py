# 1.6.4 (docs/plan-1.6.4.md Part 25): Oracle's right-click menu on a link, in Lite (rudolf-webkit), on a virtual screen
# (the Lite engine check, webkit-check.yml). Two stages.
#   1. The message. A stand-in desktop page (port 8640) talks the tab protocol as tabs26.js does; a test site (port 8641)
#      has a normal link, a javascript: one, mailto, tel, ftp, a link over 2,048 characters, an image, plain text and a
#      paragraph that stays selected. The right-clicks are real (xdotool) at points the page measured. Checks: one tabev
#      ctx for one right-click (not two), the link's address resolved and its text, javascript: and an address over 2,048
#      characters left out, mailto/tel/ftp kept, an image's address, plain text with nothing, a selection said to be one,
#      and the selected words back from op seltext.
#   2. Oracle's menu itself. The built desktop page (iso/www) in rudolf-webkit, as the session runs it, with a stand-in
#      rudolfd's answers; the test signs the page in as its other tests do, opens Oracle, and Oracle's real tab holds a
#      page with a link (port 8642). A real right-click on the link must leave Oracle's own menu (.ctx.cmenu, from
#      viewsource63.js and linkmenu64.js) with Chrome's items in Chrome's order, titled with the site -- not the page's
#      plain menu; and the keyboard, with a real tab focused, reaches it: an arrow key highlights a row, Escape closes it,
#      and the tab gets the keyboard back (tabs26.js's rtKBTake/rtKBBack, around cmenu).
#   The regression both stages are here for: the page script's own contextmenu listener calls preventDefault(), which
#   stops WebKit's context-menu signal; with one, on_tab_ctx never ran, Lite sent {x, y} only, and a link's right-click
#   got the plain page menu. rudolf-webkit must not carry that listener.
#   python3 ctx164_ci.py ./rudolf-webkit     (DISPLAY set; xdotool)
import base64, http.server, json, os, shutil, subprocess, sys, threading, time, urllib.parse
BIN = sys.argv[1]
if not shutil.which('xdotool'):
    print('SKIP: needs xdotool'); sys.exit(0)
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.normpath(os.path.join(HERE, '../../www'))
CT = {'.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
      '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm'}

def serve(port, routes, res, www=False):
    """routes: url -> (body, content-type). POSTs land in res (the page's results); /api/ answers ok unless a route says
    otherwise; www: the desktop page's own files, from iso/www."""
    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def send(self, code, body, ctype='text/html'):
            b = body.encode() if isinstance(body, str) else body
            self.send_response(code); self.send_header('content-type', ctype); self.send_header('content-length', str(len(b)))
            self.end_headers(); self.wfile.write(b)
        def do_GET(self):
            u = urllib.parse.unquote(self.path.partition('?')[0])
            if u in routes: return self.send(200, routes[u][0], routes[u][1])
            if u.startswith('/api/'): return self.send(200, '{"ok":true,"events":""}')
            if www:
                f = os.path.normpath(os.path.join(WWW, u.lstrip('/')))
                if f.startswith(WWW) and os.path.isfile(f): return self.send(200, open(f, 'rb').read(), CT.get(os.path.splitext(f)[1], 'text/html'))
            self.send(404, 'no', 'text/plain')
        def do_POST(self):
            n = int(self.headers.get('content-length') or 0); d = json.loads(self.rfile.read(n) or b'{}')
            res[d.get('k')] = d.get('v'); self.send(200, 'ok', 'text/plain')
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), H); threading.Thread(target=s.serve_forever, daemon=True).start()
    return s

def run(bin, url, res, until, secs):
    """rudolf-webkit on that page; waits for the page's results until `until`, or its seconds out."""
    log = open('ctx164.txt', 'a')
    p = subprocess.Popen([bin, '--size=1280x800', '--draw=soft', url], stdout=log, stderr=subprocess.STDOUT)
    end = time.time() + secs
    while time.time() < end and until not in res and p.poll() is None: time.sleep(0.2)
    return p, log

def click(x, y):   # (a right-click)
    subprocess.run(['xdotool', 'mousemove', str(int(x)), str(int(y)), 'click', '3'])

# ---- 1. the message: the stand-in desktop page, and a test site's links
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

# ---- 2. Oracle's menu: the built desktop page in rudolf-webkit, a real tab, and a real right-click
# (the sign-in is the tests' own way in: every shell2 test does it this way; RUDOLFD's engine "webkit" is what the page
#  reads to know it is Lite, as the session's own page is given)
DESK_REAL = r'''<script>
window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};
const post=(k,v)=>{try{fetch('/result',{method:'POST',body:JSON.stringify({k,v})})}catch(e){}};
addEventListener('error',e=>post('err',String(e.message)+' at line '+e.lineno));
const W=()=>{try{return wins.filter(w=>w.app=='browser'&&w.el.isConnected).sort((a,b)=>(+a.el.style.zIndex||0)-(+b.el.style.zIndex||0)).pop()}catch(e){return null}};
let boot=0;const wait=setInterval(()=>{ boot++
  if(typeof rtOn=='function'&&rtOn()&&typeof browser=='function'){clearInterval(wait);go()}
  else if(boot>80){clearInterval(wait);post('err','the page never had a shell with tabs: '+(typeof rtOn))}},250);
function go(){
 try{svj('bd95setup',1)}catch(e){}
 try{['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()})}catch(e){}
 try{wins.slice().forEach(w=>w.close())}catch(e){}
 try{USER=USER||ACCTS[0];USER.r='admin'}catch(e){post('err','sign-in '+e)}
 try{if(!(typeof OA=='object'&&OA&&OA.main))browser('http://127.0.0.1:8642/site.html')}catch(e){post('err','Oracle '+e)}
 let n=0;const iv=setInterval(()=>{ n++
  const w=W(),fh=w&&w.body.querySelector('.fh'),ts=w?w.body.querySelectorAll('.otab').length:-1
  if(n%10===0)post('wait',[n,!!w,ts])
  if(w&&fh&&ts>0){ clearInterval(iv); const r=fh.getBoundingClientRect()
   post('tab',{title:(w.body.querySelector('.otab .t')||{}).textContent||'',fh:[r.left,r.top,r.width,r.height]})
   /* (it watches for as long as the page runs, and posts the menu again whenever what it holds changes -- a highlighted
      row too, so the check's arrow key is seen; a menu closed after one was open is said once) */
   let nm=0,last='',had=0;const iv2=setInterval(()=>{ const el=document.querySelector('.ctx.cmenu')
    if(!el){ if(had){had=0;post('closed',1)} last=''; return } had=1
    const ch=[...el.children].filter(e=>!e.classList.contains('cmh'))
    const o={title:(el.querySelector('.cmh')||{}).textContent||'',hi:ch.findIndex(e=>e.classList.contains('hi')),
      rows:ch.map(e=>e.tagName=='HR'?'-':(e.querySelector('span')||{}).textContent)}
    const k=JSON.stringify(o); if(k!==last){ last=k; post('menu'+(nm++),o) } },200) }
  if(n>60)clearInterval(iv)},250) }
</script>'''
SITE_REAL = ('<!doctype html><meta charset=utf-8><title>LM site</title>'
             '<body style="margin:0;background:#fff;font:16px sans-serif"><p style="margin:0">'
             '<a id=a href="/two.html">The second page</a></p><p>some text under it</p><script>'
             'const post=(k,v)=>fetch("/result",{method:"POST",body:JSON.stringify({k,v})});'
             'addEventListener("keydown",e=>post("key",e.key));'
             'setTimeout(()=>{const r=document.getElementById("a").getBoundingClientRect();'
             'post("site",{title:document.title,x:r.left+r.width/2,y:r.top+r.height/2,lk:document.getElementById("a").href})},300)'
             '</script>')

R = []
def ok(name, good, why=''):
    R.append(bool(good)); print(('PASS ' if good else 'FAIL ') + name + ('' if good else ' - ' + str(why)[:400]))

# ---- stage 1
res = {}
s0 = serve(8640, {'/': (DESK, 'text/html; charset=utf-8')}, res)
s1 = serve(8641, {'/site.html': (SITE, 'text/html; charset=utf-8'), '/pic.png': (PNG, 'image/png'), '/two.html': ('<!doctype html><title>two</title>two', 'text/html')}, res)
p, log = run(BIN, 'http://127.0.0.1:8640/', res, 'rects', 120)
time.sleep(0.4)
def ctxkeys(r): return sorted((k for k in r if isinstance(k, str) and k.startswith('ctx')), key=lambda s: int(s[3:]))
def click_at(r, ident):
    before = len(ctxkeys(r)); x, y = r['rects'][ident]; click(x, y)
    t0 = time.time()
    while time.time() - t0 < 6 and len(ctxkeys(r)) == before: time.sleep(0.05)
    time.sleep(0.8)   # (a second message, if any, has arrived by now)
    return [r[k] for k in ctxkeys(r)[before:]]
got = {}; per = {}
for i in ('a', 'js', 'ml', 'tl', 'ft', 'lg', 'im', 'plain', 'sel'):
    if i in (res.get('rects') or {}):
        e = click_at(res, i); per[i] = e; got[i] = e[0] if e else {}
    time.sleep(0.4)
A1 = 'http://127.0.0.1:8641/two.html'
ok('one ctx for one right-click, not two', bool(per) and all(len(v) == 1 for v in per.values()), per)
ok('a link: its address, resolved, and its text', (got.get('a') or {}).get('lk') == A1 and (got.get('a') or {}).get('lt') == 'The second page', got.get('a'))
ok('a link: no image, no selection', (got.get('a') or {}).get('im') == '' and (got.get('a') or {}).get('sel') is False, got.get('a'))
ok('a link: where the click was (x, y not 0)', all((got.get('a') or {}).get(k, 0) > 0 for k in ('x', 'y')), got.get('a'))
ok('javascript: link: no address', (got.get('js') or {}).get('lk') == '', got.get('js'))
ok('mailto: link: its address', (got.get('ml') or {}).get('lk') == 'mailto:ann@example.com', got.get('ml'))
ok('tel: link: its address', (got.get('tl') or {}).get('lk') == 'tel:+15550100', got.get('tl'))
ok('ftp: link: its address', (got.get('ft') or {}).get('lk') == 'ftp://example.com/f', got.get('ft'))
ok('a link over 2,048 characters: no address', (got.get('lg') or {}).get('lk') == '', got.get('lg'))
ok('an image: its address, no link', (got.get('im') or {}).get('im') == 'http://127.0.0.1:8641/pic.png' and (got.get('im') or {}).get('lk') == '', got.get('im'))
ok('plain text: nothing', (got.get('plain') or {}).get('lk') == '' and (got.get('plain') or {}).get('im') == '', got.get('plain'))
ok('a selection: said to be one', (got.get('sel') or {}).get('sel') is True, got.get('sel'))
ok('the selection is not a link', (got.get('sel') or {}).get('lk') == '', got.get('sel'))
ok('seltext: the selected words, at most 200', res.get('seltext') == 'Select these words please', res.get('seltext'))
ok('rudolf-webkit still runs', p.poll() is None, p.poll())
p.terminate(); log.close(); s0.shutdown(); s1.shutdown()

# ---- stage 2
res2 = {}
page = ''
try:
    page = open(os.path.join(WWW, 'index.html'), encoding='utf-8').read().replace('<head>', '<head>' + DESK_REAL, 1)
except OSError as e:
    print('FAIL the built page is not there: %s' % e)
s2 = serve(8642, {'/': (page, 'text/html; charset=utf-8'), '/site.html': (SITE_REAL, 'text/html; charset=utf-8'),
                  '/two.html': ('<!doctype html><title>two</title>two', 'text/html')}, res2, www=True)
p2, log2 = run(BIN, 'http://127.0.0.1:8642/', res2, 'tab', 90)
time.sleep(0.4)
tab = res2.get('tab') or {}; site = res2.get('site') or {}
ok('the built desktop page in Lite signs in, opens Oracle and has a real tab', bool(tab.get('fh')) and bool(site), {'tab': tab, 'site': site, 'err': res2.get('err'), 'wait': res2.get('wait')})
def menu_now(r):
    ks = sorted((k for k in r if isinstance(k, str) and k.startswith('menu')), key=lambda s: int(s[4:] or 0))
    return r[ks[-1]] if ks else None
LINK_MENU = ['Open link in new tab', 'Open link in new window', 'Open link in new private window', 'Open link in a Tor window',
             '-', 'Copy link address', 'Copy link text', '-', 'View page source']
menu = {}
if tab.get('fh') and site:
    x, y = tab['fh'][0] + site['x'], tab['fh'][1] + site['y']
    # (one retry: on a loaded runner a click can come before the tab is settled, or land beside the link and leave the
    #  plain page menu, and an unexpected menu is retried too so a wrong one is never taken for the answer. Escape closes a
    #  menu -- while it is open Oracle's page has the keyboard (tabs26.js's rtKBTake) -- and the tab comes back out of its
    #  still picture, so the second click lands on the link.)
    for attempt in (1, 2):
        click(x, y)
        end = time.time() + 12
        while time.time() < end and (menu_now(res2) or {}).get('rows') != LINK_MENU and p2.poll() is None: time.sleep(0.2)
        menu = menu_now(res2) or {}
        if menu.get('rows') == LINK_MENU: break
        subprocess.run(['xdotool', 'key', 'Escape']); time.sleep(1.2)
ok("a link in a real tab: Oracle's menu with Chrome's items, in Chrome's order", menu.get('rows') == LINK_MENU, menu.get('rows'))
ok("...titled with the site, and no Inspect", menu.get('title') == '127.0.0.1' and not any('Inspect' in (r or '') for r in (menu.get('rows') or [])), menu.get('title'))
# the keyboard, with that real tab still focused: the arrows and Escape reach the menu, and the tab gets it back
def keydown(k): subprocess.run(['xdotool', 'key', k])
keydown('Down')
t0 = time.time()
while time.time() - t0 < 5 and (menu_now(res2) or {}).get('hi', -1) < 0: time.sleep(0.1)
hi = (menu_now(res2) or {}).get('hi', -1)
ok('...a real tab focused: the arrow keys reach it (Down highlights the first item)', hi == 0, hi)
keydown('Escape')
t0 = time.time()
while time.time() - t0 < 5 and 'closed' not in res2: time.sleep(0.1)
ok('...and Escape closes it', 'closed' in res2, {k: res2.get(k) for k in list(res2)[-3:]})
time.sleep(1.0)
keydown('a')
t0 = time.time()
while time.time() - t0 < 4 and res2.get('key') != 'a': time.sleep(0.1)
ok('...and the tab has the keyboard back (a key pressed reaches its page)', res2.get('key') == 'a', res2.get('key'))
ok('...the tab held a page of its own (the site was loaded in it)', site.get('title') == 'LM site', site)
ok('rudolf-webkit still runs (the desktop page)', p2.poll() is None, p2.poll())
p2.terminate(); log2.close(); s2.shutdown()

print('%d/%d passed' % (sum(R), len(R)))
sys.exit(0 if all(R) else 1)
