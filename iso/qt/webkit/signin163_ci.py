# 1.6.3 (docs/plan-1.6.3.md Part 24, item 3): the sign-in window of a network that asks you to sign in first, on the Lite engine
# (rudolf-webkit): its tabs ("priv-signin-…") get nothing of this computer (signin_tab). Two tabs, side by side, of the same page
# with three buttons (pressed for real: xdotool): an ordinary tab (the control) and a sign-in window's:
#   1. the location asked for: the ordinary tab's question goes to the desktop (tabev perm); the sign-in tab's is refused at once
#   2. a download: the ordinary tab's lands in the downloads; the sign-in tab's never starts
#   3. a file picker: the ordinary tab's is asked of the desktop (filechooser); the sign-in tab's is cancelled, the desktop not asked
# Ports 8616 (the stand-in desktop) and 8617 (the page).   python3 signin163_ci.py ./rudolf-webkit   (DISPLAY set; as files61_ci.py)
import http.server, json, os, subprocess, sys, threading, time
BIN = sys.argv[1]; RES = {}; INC = '/run/rudolf/dl/.incoming'
DESK = r'''<!doctype html><meta charset=utf-8><title>desk</title><body style="margin:0;background:#123">
<script>
const post=(k,v)=>fetch('/result',{method:'POST',body:JSON.stringify({k,v})});
const send=m=>window.webkit.messageHandlers.rudolfShell.postMessage(m);let hello=false;
window.__rwkIn=m=>{if(m.rudolfShell=='hello'&&!hello){hello=true;send({rudolfShell:'ready'});post('hello',true);
  send({rudolfShell:'tab',op:'open',tid:'c',url:'http://127.0.0.1:8617/p?t=c',part:'ctl163'});send({rudolfShell:'tab',op:'place',tid:'c',r:[0,100,600,400],vis:null,z:1});
  send({rudolfShell:'tab',op:'open',tid:'s',url:'http://127.0.0.1:8617/p?t=s',part:'priv-signin-abc123'});send({rudolfShell:'tab',op:'place',tid:'s',r:[640,100,600,400],vis:null,z:1})}
 if(m.rudolfShell=='tabev'&&m.ev=='perm'){post('perm-'+m.tid,m.perm);send({rudolfShell:'tab',op:'perm',tid:m.tid,pid:m.pid,allow:false})}
 if(m.rudolfShell=='tabev'&&m.ev=='download')post('dlev-'+m.tid,true);
 if(m.rudolfShell=='tabev'&&m.ev=='title')post('title-'+m.tid,m.title);
 if(m.rudolfShell=='filechooser'){post('fc'+(m.desk?'desk':'tab'),(RES_N=(window.RES_N||0)+1));send({rudolfShell:'filechooser',fid:m.fid,paths:[]})}};
</script>'''
PAGE = r'''<!doctype html><meta charset=utf-8><title>T</title><body style="margin:0;background:#fde68a">
<button id=g style="position:absolute;left:10px;top:10px;width:160px;height:50px">location</button>
<button id=d style="position:absolute;left:10px;top:80px;width:160px;height:50px">download</button>
<input type=file id=fi style="position:absolute;left:10px;top:150px;width:260px;height:50px">
<script>const T=new URLSearchParams(location.search).get('t');const post=(k,v)=>fetch('http://127.0.0.1:8616/result',{method:'POST',mode:'no-cors',body:JSON.stringify({k:k+'-'+T,v})});
g.onclick=()=>navigator.geolocation.getCurrentPosition(()=>post('geo','given'),e=>post('geo','refused '+e.code),{timeout:4000});
d.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['x'],{type:'application/octet-stream'}));a.download='signin163-'+T+'.bin';document.body.appendChild(a);a.click()};
fi.oncancel=()=>post('fcancel',true);fi.onchange=()=>post('fpicked',fi.files.length);document.title='page-'+T</script>'''
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        b = (DESK if self.server.server_port == 8616 else PAGE).encode()
        self.send_response(200); self.send_header('content-type', 'text/html'); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        n = int(self.headers.get('content-length', 0)); d = json.loads(self.rfile.read(n) or b'{}'); RES[d.get('k')] = d.get('v')
        self.send_response(200); self.send_header('content-length', '2'); self.end_headers(); self.wfile.write(b'ok')
for port in (8616, 8617):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), H); threading.Thread(target=s.serve_forever, daemon=True).start()
os.makedirs(INC, exist_ok=True)
for f in os.listdir(INC):
    if f.startswith('signin163-'): os.remove(os.path.join(INC, f))
log = open('signin163.txt', 'w')
p = subprocess.Popen([BIN, '--rudolf-kiosk', '--size=1280x800', 'http://127.0.0.1:8616/'], stdout=log, stderr=subprocess.STDOUT)
def until(f, t=20):
    end = time.time() + t
    while time.time() < end:
        if f(): return True
        time.sleep(0.2)
    return False
def click(x, y): subprocess.run(['xdotool', 'mousemove', str(x), str(y), 'click', '1']); time.sleep(0.6)
until(lambda: RES.get('title-c') == 'page-c' and RES.get('title-s') == 'page-s', 40); time.sleep(1.5)
for x in (90, 730):   # the ordinary tab's buttons, then the sign-in tab's
    click(x, 135); until(lambda: ('geo-c' if x < 600 else 'geo-s') in RES, 8)
    click(x, 205); time.sleep(1.5)
    click(x + 40, 275); time.sleep(2)
dl = lambda t: any(f.startswith('signin163-' + t) and not f.endswith('.crdownload') for f in os.listdir(INC))
until(lambda: dl('c'), 8)
checks = [
    ('both tabs loaded (an ordinary one, and a sign-in window\'s: priv-signin-…)', RES.get('title-c') == 'page-c' and RES.get('title-s') == 'page-s'),
    ('1a. the ordinary tab\'s location question goes to the desktop', RES.get('perm-c') == 'geolocation'),
    ('1b. the sign-in tab\'s is refused at once, the desktop not asked', 'perm-s' not in RES and str(RES.get('geo-s', '')).startswith('refused')),
    ('2a. the ordinary tab\'s download lands in the downloads', dl('c')),
    ('2b. the sign-in tab\'s never starts (no file, nothing said)', not dl('s') and 'dlev-s' not in RES),
    ('3. the ordinary tab\'s file picker is asked of the desktop once; the sign-in tab\'s is not (cancelled at once)', RES.get('fctab') == 1 and RES.get('fcancel-s') is True),
    ('rudolf-webkit still runs', p.poll() is None),
]
p.terminate(); log.close()
ok = 0
for n, c in checks:
    ok += bool(c); print(('PASS ' if c else 'FAIL ') + n)
print('results', json.dumps(RES))
print(f'{ok}/{len(checks)} passed'); sys.exit(0 if ok == len(checks) else 1)
