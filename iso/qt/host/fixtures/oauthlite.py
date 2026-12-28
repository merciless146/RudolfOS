# 1.6.5 (oauth165_t.sh, OA_WEB=1): Lite's real tabs: the real rudolf-webkit, its desktop a stand-in page that opens a tab for each address written to
# DIR/open, as oauthshell.js does for the Chromium shell; what it tells of passwords (tabev pwfocus, pwsave) goes into DIR/ev. Until DIR/stop is there.
#   python3 oauthlite.py RUDOLF-WEBKIT DIR   (DISPLAY set; in the test's own network namespace)
import http.server, os, subprocess, sys, threading, time
BIN, T = sys.argv[1:3]; PORT = 8633
DESK = '''<!doctype html><meta charset="utf-8"><title>desk</title><body style="background:#345">desk<script>
let up=0,n=0;const say=o=>window.webkit.messageHandlers.rudolfShell.postMessage(o);
window.__rwkIn=m=>{if(typeof m=='string')m=JSON.parse(m);if(m.rudolfShell=='hello'&&!up){up=1;say({rudolfShell:'ready'});fetch('/up')}if(m.rudolfShell=='tabev'&&/^pw/.test(m.ev))fetch('/ev',{method:'POST',body:JSON.stringify(m)})};
setInterval(async()=>{if(!up)return;const u=await fetch('/cmd').then(r=>r.text()).catch(()=>'');if(!u)return;const tid='t'+(++n);
 say({rudolfShell:'tab',op:'open',tid,url:u,part:'a1'});say({rudolfShell:'tab',op:'place',tid,r:[10,10,1050,730],vis:null,z:n})},200)</script>'''
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, b): self.send_response(200); self.send_header('Content-Type', 'text/html'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        p = os.path.join(T, 'open')
        if self.path == '/up': open(os.path.join(T, 'up'), 'w').close(); return self.out(b'')
        if self.path == '/cmd':
            try: u = open(p, 'rb').read().strip(); os.unlink(p)
            except OSError: u = b''
            return self.out(u)
        self.out(DESK.encode())
    def do_POST(self):
        b = self.rfile.read(int(self.headers.get('Content-Length') or 0)); open(os.path.join(T, 'ev'), 'ab').write(b + b'\n'); self.out(b'')
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever, daemon=True).start()
p = subprocess.Popen(['dbus-run-session', '--', BIN, '--size=1280x800', '--draw=soft', 'http://127.0.0.1:%d/' % PORT], stdout=open(os.path.join(T, 'wk.log'), 'w'), stderr=subprocess.STDOUT,
                     env=dict(os.environ, HOME=T, WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS='1', LIBGL_ALWAYS_SOFTWARE='1', RUDOLF_WEBDIR_ROOT=T + '/'))
while not os.path.exists(os.path.join(T, 'stop')) and p.poll() is None: time.sleep(0.2)
p.terminate()
