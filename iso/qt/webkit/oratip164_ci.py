# 1.6.4 (docs/plan-1.6.4.md Part 6, item 3): each of Oracle's tabs says its memory in its tooltip, in Lite too. The real
# desktop page (iso/www) in rudolf-webkit on a virtual screen (wkpage.py), a stand-in rudolfd whose /api/processes reply is
# read from /proc as rudolfd reads it (each process's name and rss), and a real tab of a local site: the mouse rests on the
# tab and the tooltip's line is read from the page. Lite's way: WebKit does not say which of its page processes shows
# which tab, so the line says so and gives Lite's page processes together — checked against those processes' own count and
# their rss. And the tooltip hides when the mouse leaves; no page errors.
#   python3 oratip164_ci.py ./rudolf-webkit   (DISPLAY set; xdotool)
import http.server, json, os, re, subprocess, sys, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, Checks
BIN = sys.argv[1]
PORT, SITE = 8620, 8621
PAGE = os.sysconf('SC_PAGE_SIZE')
def procs():
    """rudolfd's processes reply, as the daemon reads it: each process's name (/proc/PID/comm) and rss in bytes"""
    out = []
    for d in os.listdir('/proc'):
        if not d.isdigit(): continue
        try:
            name = open('/proc/%s/comm' % d, encoding='utf-8', errors='replace').read().strip()
            st = open('/proc/%s/statm' % d).read().split()
        except OSError: continue
        out.append({'pid': int(d), 'ppid': 0, 'name': name, 'rss': int(st[1]) * PAGE})
    return out
def webkitpages():
    return [x for x in procs() if re.match(r'^WebKitWebProc', x['name'])]
LAST = {}   # the processes reply the page was last given: the tooltip's line is that reply's, so it is compared with it
def api(a, q):
    if a == 'processes':
        LAST['items'] = procs()
        return {'ok': True, 'threads': os.cpu_count() or 1, 'items': LAST['items'],
                'pages': {'time': int(time.time()), 'pages': []}, 'oframes': []}
    if a == 'info': return {'ok': True, 'live': 0, 'boot': 'uefi', 'engine': 'webkit', 'media': 'disk', 'token': 't'}
    return None
# a local site: two pages with titles, for a real tab of Oracle's
SITES = {'/one': '<!doctype html><title>one</title><p id=p>the first page</p>',
         '/two': '<!doctype html><title>two</title><p id=p>the second page</p>'}
class SH(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        b = (SITES.get(self.path.split('?')[0]) or '').encode()
        self.send_response(200 if b else 404); self.send_header('content-type', 'text/html; charset=utf-8')
        self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', SITE), SH); threading.Thread(target=srv.serve_forever, daemon=True).start()
TEST = '<script>' + JS_HEAD + '''
(function(){
 const tipText=()=>{const e=document.getElementById('otip63');return !e||e.hidden?'':[...e.children].map(x=>x.hidden?'':x.textContent).join(' | ')};
 addEventListener('load',async()=>{try{await until(()=>typeof browser=='function'&&typeof USER!='undefined'&&FSLOADED,60000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
  if(!ACCTS.length)ACCTS.push({n:'Ann',r:'admin',h:'x',id:'a1'});USER=USER||ACCTS[0];
  await post('up',{webkit:document.documentElement.classList.contains('webkit'),engine:typeof RD!='undefined'&&RD&&RD.engine,caps:typeof SHELL_CAPS!='undefined'?SHELL_CAPS:null});
  await until(()=>typeof rtOn=='function'&&rtOn(),30000).catch(()=>0);
  await post('tabs',{on:typeof rtOn=='function'&&rtOn()});
  browser('http://127.0.0.1:SITE/one');
  await until(()=>document.querySelectorAll('.otab').length>0,40000);await wait(3000);
  {const t=[...document.querySelectorAll('.otab')].pop();const r=t.getBoundingClientRect();
   await post('tab',{n:wins.filter(w=>w.app=='browser').length,tabs:document.querySelectorAll('.otab').length,text:t.textContent.slice(0,40),
     x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),w:Math.round(r.width),h:Math.round(r.height)});}
  await post('rect',true);
  let last='';const t0=Date.now();
  while(Date.now()-t0<120000){const s=tipText();if(s!==last){last=s;await post(s?'tip':'tipnone',s)}await wait(150)}
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})()</script>'''.replace('SITE', str(SITE))
P = Page(TEST, PORT, api); RES = P.res; p = P.run(BIN, 'soft')
# the page's own tab: the mouse rests on it, once the page has said where it is
end = time.time() + 120
while time.time() < end and 'rect' not in RES and 'error' not in RES and p.poll() is None: time.sleep(0.2)
tb = RES.get('tab') or {}
time.sleep(1.0)
subprocess.run(['xdotool', 'mousemove', str(tb.get('x', 0)), str(tb.get('y', 0))])
end = time.time() + 90   # (the tooltip says "measuring…" first: the line comes once the page has its reply)
while time.time() < end and 'Lite' not in (RES.get('tip') or '') and 'error' not in RES and p.poll() is None: time.sleep(0.2)
tip = RES.get('tip') or ''
theirs = webkitpages()
ok = Checks()
up = RES.get('up') or {}
ok('1. the desktop is up in Lite (WebKit, the engine saying so)', up.get('webkit') is True and up.get('engine') == 'webkit', up)
ok('2. Lite runs the shell\'s own tabs (rudolf-webkit says it has them)', up.get('caps') and 'tabs' in up['caps'] and (RES.get('tabs') or {}).get('on'), [up, RES.get('tabs')])
ok('3. Oracle is open with a real tab of the local site', tb.get('n') == 1 and tb.get('tabs', 0) >= 1 and 'one' in (tb.get('text') or '').lower(), tb)
ok('4. Lite runs its page in WebKit page processes of its own', len(theirs) >= 1, [(x['name'], x['rss']) for x in theirs])
ok('5. the mouse rested on the tab: the tooltip names it (its title and the site\'s address)', 'one' in tip.split('|')[0].lower() and '/one' in tip, [tip, tb])
m = re.search(r"Memory: Lite's WebKit does not say which page process shows which tab; its (\d+) page process(?:es)? \(the desktop's own among them\) use ([\d.]+) (MB|GB) together", tip)
ok('6. ...and its memory is said Lite\'s way: WebKit does not say which page process shows which tab, so Lite\'s page processes are given together', bool(m), tip)
n, unit, cnt = (float(m.group(2)), m.group(3), int(m.group(1))) if m else (-1, '', -1)
given = [x for x in (LAST.get('items') or []) if re.match(r'^WebKitWebProc', x['name'])]
mb = sum(x['rss'] for x in given) / 1048576.0
ok('7. ...the number of page processes in the line is the real one (every WebKit page process there was when it asked)',
   cnt == len(given) and cnt >= 1, [cnt, len(given), [(x['pid'], x['rss']) for x in given]])
ok('8. ...and the memory is theirs together, as the reply it was given gives it', unit == 'MB' and abs(n - mb) <= 1,
   [n, round(mb, 1), unit, len(given)])
subprocess.run(['xdotool', 'mousemove', '3', '3'])
end = time.time() + 40
while time.time() < end and 'tipnone' not in RES: time.sleep(0.2)
ok('9. the mouse leaves: the tooltip hides', 'tipnone' in RES, RES.get('tip') or 'none')
ok('10. no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); srv.shutdown(); sys.exit(ok.end())
