# 1.6.4 (docs/plan-1.6.4.md Part 18, items 4 and 7): the Media Player's Disc view in WebKitGTK, as disc164pg_t.js checks it in
# Chromium: Lite (the whole desktop page in rudolf-webkit) and Native (the Media Player as its own page, one-app mode #app=media, in
# the same WebKit). The discs are made here from nothing (iso/qt/host/discmedia164.sh) and the real confined reader (rudolf-discread,
# built from the tree, in its test mode: a file stands in for the drive) makes the streams; a stand-in rudolfd answers discs,
# discs/info, discs/link and /dsc/ID as rudolfd-discs.inc does (the stream written into the connection, no length, Connection:
# close). In each engine: the DVD's titles listed, its main title played as WebM through GStreamer (vpx, opus, matroska: the image's
# own plug-ins, addwebkit.sh), the picture moving and the size the disc's; the chapter bar; the audio CD's tracks by their CD-Text
# names, track 1 played as WAV and track 2 after it with no click (WebKitGTK's autoplay policy, set as Chromium's desktop has it);
# no page errors; (step 4) a DVD with menus played from its menu ("Disc menu": the reader's play-menu stream through GStreamer),
# the bar's ▼ and the keyboard's Enter reaching the reader as discs/key, each seen in the picture; (item 6) a protected disc (the
# reader's own account of css.iso): "Get it" telling what DVD playback fetches and from where, Install sending the administrator's
# name and password (the prompt stubbed) with POST discs/playback, the job followed to "ready", and the disc then played.
#   python3 disc164_ci.py ./rudolf-webkit     (DISPLAY set; needs gcc, the libdvdread and FFmpeg headers, ffmpeg, dvdauthor, genisoimage)
import http.server, json, os, subprocess, sys, tempfile, threading, time, urllib.parse
BIN = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../../..'))
WWW = os.path.join(ROOT, 'iso/www'); PORT = 8777
T = tempfile.mkdtemp(prefix='disc164-'); M = os.path.join(T, 'm'); RDR = os.path.join(T, 'discread')
subprocess.run(['sh', os.path.join(ROOT, 'iso/qt/host/discmedia164.sh'), M], check=True, capture_output=True)
LIBS = subprocess.run('pkg-config --cflags --libs dvdnav dvdread libavformat libavcodec libavutil libswresample libavfilter', shell=True, capture_output=True, text=True, check=True).stdout.split()
subprocess.run(['gcc', '-O2', '-o', RDR, os.path.join(ROOT, 'iso/sys/rudolf-discread.c')] + LIBS, check=True)
CDENV = {'RUDOLF_DISCREAD_TOC': open(os.path.join(M, 'cd.toc')).read().strip(), 'RUDOLF_DISCREAD_CDTEXT': open(os.path.join(M, 'cd.cdtext')).read().strip()}
IMG = {'dvd': 'dvd.iso', 'audio': 'cd.bin', 'menu': 'menu.iso', 'css': 'css.iso'}
ST = {'kind': 'dvd'}; RES = {}; SESSION = {}; ASKED = []; LINKS = {}
# (item 6) DVD playback's stand-in, as rudolfd-discs.inc answers: once its job ends, the protected disc reads as an unlocked one
def PB(built): return {'ok': True, 'package': {'offered': True, 'installed': built, 'version': '1.4.3-1', 'update': '', 'libdvdcss': '1.4.3' if built else ''}, 'built': {'ok': True, 'installed': built, 'version': '1.4.3' if built else '', 'package': '1.4.3-1' if built else '', 'built': 1765497600 if built else 0, 'sha256': '7' * 64 if built else '', 'last': ''}, 'from': 'download.videolan.org', 'job': False}
DVD = {'built': False, 'posts': [], 'job': {'ok': True, 'name': '', 'running': False, 'status': -1, 'log': ''}}
def reader(args, kind, out=subprocess.PIPE, keys=None):
    env = dict(os.environ, RUDOLF_DISCREAD_TEST='1', DISC_IMG=os.path.join(M, IMG[kind]), **(CDENV if kind == 'audio' else {}))   # (the drive on descriptor 3)
    return subprocess.Popen(['sh', '-c', 'exec "$0" "$@" 3<"$DISC_IMG"', RDR] + args, stdin=open(keys, 'rb') if keys else subprocess.DEVNULL, stdout=out, stderr=subprocess.DEVNULL, env=env)
REPORT = r'''<script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};
window.__rudolfLsFlush=()=>fetch('/api/lsync',{method:'POST',headers:{'X-Rudolf-Token':'t'},body:'{}'});
window.__E=[];addEventListener('error',e=>__E.push(String(e.message)));addEventListener('unhandledrejection',e=>__E.push(String(e.reason)));
(function(){const post=(k,v)=>fetch('/result',{method:'POST',body:JSON.stringify({k,v})}),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=(f,t)=>new Promise((res,rej)=>{const t0=Date.now(),iv=setInterval(()=>{let r;try{r=f()}catch(e){}if(r){clearInterval(iv);res(r)}else if(Date.now()-t0>t){clearInterval(iv);rej(new Error('timed out'))}},150)});
 const MP=()=>[...document.querySelectorAll('.win')].find(w=>w.querySelector('.mp'));
 const q=s=>{const w=MP();return w&&w.querySelector(s)};
 const vs=()=>{const v=q('video,audio');if(!v)return null;let pix=null;if(v.tagName=='VIDEO'&&v.videoWidth){try{const c=document.createElement('canvas');c.width=64;c.height=36;const g=c.getContext('2d');g.drawImage(v,0,0,64,36);const d=g.getImageData(0,0,64,36).data;const s=new Set();for(let i=0;i<d.length;i+=4)s.add((d[i]>>5)+','+(d[i+1]>>5)+','+(d[i+2]>>5));pix=s.size}catch(e){pix=String(e)}}
  return {tag:v.tagName,t:v.currentTime,w:v.videoWidth||0,h:v.videoHeight||0,err:v.error&&v.error.code,pix,note:(q('.mp-note')||{}).textContent}};
 const view=async()=>{q('.odisc').click();await until(()=>{const t=(q('.mp-dlist')||{}).innerText||'';return t&&!/Looking at the drives|Reading the disc/.test(t)},20000);return q('.mp-dlist').innerText};
 /* 1.6.4 (Part 18, item 2): the drive in File Explorer's places, with the disc's name and kind and ⏏ Eject (the same page as Chromium's) */
 async function places(){
  wins.slice().forEach(w=>{try{w.close()}catch(e){}});explorer();
  await until(()=>{const W=wins.find(w=>w.app=='explorer');return W&&[...W.body.querySelectorAll('.xside .xsi')].some(d=>/sr0/.test(d.querySelector('span').textContent))},20000);
  const W=wins.find(w=>w.app=='explorer');const d=W&&[...W.body.querySelectorAll('.xside .xsi')].find(x=>/sr0/.test(x.querySelector('span').textContent));
  const row=d?{t:d.querySelector('span').textContent,ej:!!d.querySelector('.xej'),title:d.title}:null;
  if(d&&d.querySelector('.xej'))d.querySelector('.xej').click();
  await wait(800);
  const stat=W&&W.body.querySelector('.stat')?W.body.querySelector('.stat').textContent:'';
  wins.slice().forEach(w=>{try{w.close()}catch(e){}});
  return {row,stat};
 }
 async function discs(tag){
  const t1=await view();
  q('.mp-dmain').click();let v=null;
  try{await until(()=>{v=vs();return v&&v.t>1},25000)}catch(e){}v=vs();
  const bar=q('.mp-discbar'),chs=bar?[...bar.querySelectorAll('.mp-dch option')].map(o=>o.value).join():'',aus=bar?[...bar.querySelectorAll('.mp-dau option')].map(o=>o.textContent).join('|'):'',sbs=bar?[...bar.querySelectorAll('.mp-dsub option')].map(o=>o.textContent).join('|'):'';
  q('.mstop').click();await wait(300);
  await fetch('/setdisc?k=audio');const t2=await view();q('.mp-dmain').click();let a=null;
  try{await until(()=>{a=vs();return a&&a.tag=='AUDIO'&&a.t>.5},20000)}catch(e){}a=vs();
  const list=(q('.mp-list')||{}).innerText||'';let a2=null;
  try{await until(()=>{a2=vs();const on=q('.mp-it.on');return on&&/Five Hundred/.test(on.textContent)&&a2&&a2.t>.3},15000)}catch(e){}a2=vs();a2&&(a2.on=(q('.mp-it.on')||{}).textContent);
  q('.mstop').click();
  /* (step 4) menu.iso from its menu: blue, button 1 (200,140 of 720x480) yellow; ▼: button 2 (200,300); Enter: title 2, green */
  const at=(x,y)=>{const v=q('video');if(!v||!v.videoWidth)return '';try{const c=document.createElement('canvas');c.width=720;c.height=480;const g=c.getContext('2d');g.drawImage(v,0,0,720,480);const [r,gg,b]=g.getImageData(x,y,1,1).data;
   return r>180&&gg>180&&b<100?'yellow':r>180&&gg<80&&b<80?'red':gg>100&&r<80&&b<80?'green':b>120&&r<80?'blue':'other'}catch(e){return 'error '+e.message}};
  await fetch('/setdisc?k=menu');await view();const hasMenu=!!q('.mp-dmenu');let m1='',m2='',m3='';
  if(hasMenu){q('.mp-dmenu').click();
   try{await until(()=>at(200,140)=='yellow'&&at(200,300)=='blue',25000);m1='menu'}catch(e){m1=at(200,140)+'/'+at(200,300)}
   const dn=[...(q('.mp-discbar')||document).querySelectorAll('.mp-dkey')].find(b=>b.dataset.key=='down');if(dn)dn.click();
   try{await until(()=>at(200,140)=='blue'&&at(200,300)=='yellow',10000);m2='down'}catch(e){m2=at(200,140)+'/'+at(200,300)}
   const w=MP();w.focus();w.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
   try{await until(()=>at(360,240)=='green',10000);m3='title 2'}catch(e){m3=at(360,240)}
   q('.mstop').click()}
  /* (item 6) a protected disc: Get it, Install (the administrator's prompt stubbed: core25.js's own is checked elsewhere) */
  await fetch('/setdisc?k=css&reset=1');const p1=await view();let p2='',p3='',p4='';
  window.elevate=async(r,o)=>(window.__EL=[r,o],{n:'Ann',p:'pw-one'});
  const dq=s=>document.querySelector('.dprot164 '+s),dt=()=>(document.querySelector('.dprot164')||{}).innerText||'';
  if(q('.mp-dget')){q('.mp-dget').click();try{await until(()=>dq('.dpt-s')&&!/Asking/.test(dq('.dpt-s').textContent),8000)}catch(e){}p2=dt();
   if(dq('.dpt-i')&&!dq('.dpt-i').hidden)dq('.dpt-i').click();try{await until(()=>/DVD playback is ready: libdvdcss/.test(dt()),15000)}catch(e){}p3=dt();
   dq('.dpt-c').click();try{await until(()=>/Play “MOVIE”/.test((q('.mp-dlist')||{}).innerText||''),15000)}catch(e){}p4=(q('.mp-dlist')||{}).innerText||''}
  await fetch('/setdisc?k=dvd');
  await post(tag,{t1,v,chs,aus,sbs,t2,a,a2,list,hasMenu,m1,m2,m3,p1,p2,p3,p4,el:window.__EL||null,errs:__E.slice(0,5)})}
 addEventListener('load',async()=>{try{await until(()=>typeof discView=='function'&&typeof acctNew=='function',30000);
  if(!ONEAPP){svj('bd95setup',1);const o=document.getElementById('oobe');o&&o.remove();
   const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');fsSave();fsFlush();await wait(1200);
   const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');
   media();await until(()=>q('.odisc'),10000);await discs('lite');
   return post('setup',{id:a.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW),fe:await places()})}
  await until(()=>document.querySelector('.win.oamain .mp .odisc'),25000);await discs('native')}catch(e){post('error',String(e&&e.message||e))}})})();</script>'''
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, ctype='application/json'):
        b = body.encode() if isinstance(body, str) else body
        self.send_response(code); self.send_header('content-type', ctype); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def route(self, post=False):
        u, _, qs = self.path.partition('?'); u = urllib.parse.unquote(u); Q = urllib.parse.parse_qs(qs); g = lambda k: (Q.get(k) or [''])[0]
        if u in ('/', '/index.html'):
            return self.send(200, open(os.path.join(WWW, 'index.html'), encoding='utf-8').read().replace('<head>', '<head>' + REPORT, 1), 'text/html; charset=utf-8')
        if u == '/setdisc':
            ST['kind'] = g('k')
            if g('reset'): DVD.update(built=False, posts=[])
            return self.send(200, '{"ok":true}')
        if u == '/api/discs/playback' and not post: return self.send(200, json.dumps(PB(DVD['built'])))
        if u == '/api/discs/playback' and post:
            DVD['posts'].append([g('op'), self.body.decode()]); DVD['job'] = {'ok': True, 'name': 'dvdcss', 'running': True, 'status': -1, 'log': 'fetching libdvdcss 1.4.3 from download.videolan.org\n'}
            def done():
                time.sleep(1.5); DVD['built'] = g('op') == 'install'; DVD['job'] = {'ok': True, 'name': 'dvdcss', 'running': False, 'status': 0, 'log': DVD['job']['log'] + 'DVD playback is ready.\n'}
                if DVD['built']: ST['kind'] = 'cssok'
            threading.Thread(target=done, daemon=True).start(); return self.send(200, '{"ok":true,"message":"started"}')
        if u == '/api/job': return self.send(200, json.dumps(DVD['job']))
        if u == '/api/events/wait': time.sleep(5); return self.send(200, '{"ok":true,"events":[]}')
        if u == '/api/desktop/session': return self.send(200, json.dumps(SESSION)) if SESSION else self.send(404, '{"ok":false}')
        if u == '/api/discs':
            k = ST['kind']; return self.send(200, json.dumps({'ok': True, 'drives': [{'dev': 'sr0', 'model': 'hp DVD-RAM GH60L', 'usb': False, 'media': 'disc', 'kind': 'audio' if k == 'audio' else 'dvd-video', 'label': {'dvd': 'HOMEMOVIE', 'menu': 'MENUDISC', 'css': 'MOVIE', 'cssok': 'MOVIE'}.get(k, '')}], 'ports': [], 'why': ''}))
        if u == '/api/discs/info':
            ASKED.append('info'); o = reader(['info'], 'dvd' if ST['kind'] == 'cssok' else ST['kind']).communicate()[0]
            return self.send(200, o) if o.startswith(b'{"ok":true') else self.send(409, '{"ok":false,"error":"the disc could not be read"}')
        if u == '/api/discs/link' and post:
            i = '%032x' % (len(LINKS) + 1)
            if g('menu') == '1':
                LINKS[i] = (['play-menu'], 'video/webm', ST['kind']); ASKED.append('link menu=1'); return self.send(200, json.dumps({'ok': True, 'url': '/dsc/' + i, 'type': 'video/webm'}))
            LINKS[i] = (['play-cd', g('track')], 'audio/wav', ST['kind']) if g('track') else (['play-dvd', g('title'), g('chapter'), g('audio')] + ([g('subs')] if (g('subs') or '0') != '0' else []), 'video/webm', ST['kind'])
            ASKED.append('link ' + ' '.join(LINKS[i][0])); return self.send(200, json.dumps({'ok': True, 'url': '/dsc/' + i, 'type': LINKS[i][1]}))
        if u.startswith('/dsc/') and u[5:] in LINKS:
            args, ct, kind = LINKS[u[5:]]; rg = self.headers.get('range') or ''
            if rg and not rg.startswith('bytes=0-'):
                self.wfile.write(b'HTTP/1.1 416 Range Not Satisfiable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'); self.close_connection = True; return
            self.wfile.write(('HTTP/1.1 200 OK\r\nContent-Type: %s\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n' % ct).encode())
            self.close_connection = True; kf = None
            if args == ['play-menu']: kf = os.path.join(T, u[5:] + '.k'); open(kf, 'wb').close()   # (as rudolfd: the key file, the reader's standard input)
            p = reader(args, kind, keys=kf)
            try:
                while True:
                    b = p.stdout.read(65536)
                    if not b: break
                    self.wfile.write(b)
            except Exception: pass
            finally:
                p.kill(); p.wait()
            return
        if u == '/api/discs/key' and post:
            kf = os.path.join(T, g('link') + '.k'); k = g('key')
            if len(g('link')) != 32 or not os.path.exists(kf): return self.send(409, '{"ok":false,"error":"that disc is not playing from its menu"}')
            if k not in ('up', 'down', 'left', 'right', 'enter', 'menu', 'title', 'back', 'next', 'prev', 'click', 'hover'): return self.send(400, '{"ok":false,"error":"bad key"}')
            line = k + (' %d %d' % (int(g('x') or 0), int(g('y') or 0)) if k in ('click', 'hover') else '')
            ASKED.append('key ' + line); open(kf, 'a').write(line + '\n'); return self.send(200, '{"ok":true}')
        if u.startswith('/api/'): return self.send(200, '{"ok":true}')
        f = os.path.normpath(os.path.join(WWW, u.lstrip('/')))
        if f.startswith(os.path.normpath(WWW)) and os.path.isfile(f):
            ct = {'.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm'}.get(os.path.splitext(f)[1], 'application/octet-stream')
            return self.send(200, open(f, 'rb').read(), ct)
        self.send(404, 'not found', 'text/plain')
    def do_GET(self): self.route()
    def do_HEAD(self): self.route()
    def do_POST(self):
        n = int(self.headers.get('content-length') or 0); body = self.rfile.read(n); self.body = body
        if self.path == '/result':
            m = json.loads(body); RES[m['k']] = m['v']; return self.send(200, '{"ok":true}')
        self.route(True)
class S(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(self, *a): pass
srv = S(('127.0.0.1', PORT), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
HOME = tempfile.mkdtemp(prefix='disc164-home-')
def run(hash_, want, secs=240):
    RES.clear()
    p = subprocess.Popen([BIN, '--size=1280x800', '--draw=soft', 'http://127.0.0.1:%d/%s' % (PORT, hash_)], env=dict(os.environ, HOME=HOME),
                         stdout=open(os.path.join(HOME, 'wk.log'), 'a'), stderr=subprocess.STDOUT)
    t0 = time.time()
    while time.time() - t0 < secs and not any(k in RES for k in want + ['error']): time.sleep(0.3)
    p.terminate()
    try: p.wait(5)
    except Exception: p.kill()
N = [0, 0]
def ok(name, c, d=''):
    N[0] += 1; N[1] += bool(c); print(('PASS ' if c else 'FAIL ') + name + ('' if c else ' - ' + str(d)[:600])); sys.stdout.flush()
def check(eng, r):
    r = r or {}; v = r.get('v') or {}; a = r.get('a') or {}
    ok(eng + ' 1. the DVD\'s titles listed (lengths, chapters, sound tracks)', 'Title 1 — 0:06' in (r.get('t1') or '') and 'English, AC-3 mono · French, MPEG stereo' in (r.get('t1') or ''), r.get('t1'))
    ok(eng + ' 2. its main title plays: the reader\'s WebM through GStreamer, the picture moving, the disc\'s size', v.get('tag') == 'VIDEO' and v.get('t', 0) > 1 and v.get('w', 0) >= 640 and v.get('h') == 480 and not v.get('err'), v)
    ok(eng + ' 3. the picture is the test pattern (drawn into a canvas: many colours)', isinstance(v.get('pix'), int) and v['pix'] >= 8, v.get('pix'))
    ok(eng + ' 4. the disc bar: chapters 1 to 3, the two sound tracks, the subtitles (Off, German)', r.get('chs') == '1,2,3' and r.get('aus') == 'English, AC-3 mono|French, MPEG stereo' and r.get('sbs') == 'Off|German', [r.get('chs'), r.get('aus'), r.get('sbs')])
    ok(eng + ' 5. the audio CD\'s tracks by their CD-Text names', '1. Kilohertz été' in (r.get('t2') or '') and '2. Five Hundred' in (r.get('t2') or ''), r.get('t2'))
    ok(eng + ' 6. track 1 plays (the reader\'s WAV)', a.get('tag') == 'AUDIO' and a.get('t', 0) > .5 and not a.get('err'), a)
    a2 = r.get('a2') or {}
    ok(eng + ' 7. at its end track 2 follows and plays with no click (WebKitGTK\'s autoplay policy, as Chromium\'s desktop)', 'Five Hundred' in (a2.get('on') or '') and a2.get('t', 0) > .3 and not a2.get('err'), a2)
    ok(eng + ' 9. (step 4) a DVD with menus: "Disc menu", and its menu shown through GStreamer (blue, button 1 highlighted)', r.get('hasMenu') and r.get('m1') == 'menu', [r.get('hasMenu'), r.get('m1')])
    ok(eng + ' 10. the bar\'s ▼ reaches the reader (button 2 highlighted)', r.get('m2') == 'down', r.get('m2'))
    ok(eng + ' 11. Enter on the keyboard reaches the reader (title 2 plays, green)', r.get('m3') == 'title 2', r.get('m3'))
    ok(eng + ' 12. (item 6) a protected disc (the reader\'s account of css.iso): the plain message and "Get it", nothing to play', 'This DVD is protected (CSS)' in (r.get('p1') or '') and 'Play “MOVIE”' not in (r.get('p1') or ''), r.get('p1'))
    p2 = r.get('p2') or ''
    ok(eng + ' 13. ...Get it: what DVD playback is, from VideoLAN (download.videolan.org), checked by its SHA-256, built here confined, the law differs; nothing fetched yet',
       'The Library offers it (version 1.4.3-1)' in p2 and 'download.videolan.org' in p2 and 'SHA-256' in p2 and 'confined' in p2 and 'differs from country to country' in p2 and 'Nothing is downloaded until an administrator allows it' in p2, p2)
    ok(eng + ' 14. ...Install: the administrator asked, their name and password sent with POST discs/playback?op=install, the job followed to "ready"',
       (r.get('el') or [None, {}])[1] == {'cred': True} and DVD['posts'][-1:] == [['install', '{"n":"Ann","p":"pw-one"}']] and 'DVD playback is ready: libdvdcss 1.4.3' in (r.get('p3') or ''), [r.get('el'), DVD['posts'], r.get('p3')])
    ok(eng + ' 15. ...closed: the disc looked at again, now offered to play', 'Play “MOVIE”' in (r.get('p4') or '') and 'is protected' not in (r.get('p4') or ''), r.get('p4'))
    ok(eng + ' 8. no page errors', not r.get('errs'), r.get('errs'))
# (1.6.4 Part 18, item 2: the Lite engine's File Explorer is the same page as Chromium's)
def check_places(eng, fe):
    fe = fe or {}; row = fe.get('row') or {}
    ok(eng + ' 9. File Explorer\'s places show the DVD drive with the disc\'s name and kind, and ⏏ Eject beside it', row.get('t') == 'HOMEMOVIE — DVD-Video (sr0)' and row.get('ej') is True and row.get('title') == 'hp DVD-RAM GH60L', fe)
    ok(eng + ' 10. ...⏏ Eject asks rudolfd for it (POST eject?dev=sr0), and the status line says the disc is coming out', 'The disc is coming out of hp DVD-RAM GH60L.' in (fe.get('stat') or ''), fe.get('stat'))
run('', ['setup'])
check('Lite', RES.get('lite') or {'error': RES.get('error')})
if isinstance(RES.get('setup'), dict): check_places('Lite', RES['setup'].get('fe'))
if isinstance(RES.get('setup'), dict):
    s = RES['setup']; SESSION.update({'ok': True, 'id': s['id'], 'n': 'Ann', 'r': 'admin', 'pk': s['pk'], 'fk': s['fk']})
    run('#app=media', ['native'])
    check('Native', RES.get('native') or {'error': RES.get('error')})
else: ok('Native 0. the account for one-app mode', False, RES)
srv.shutdown(); subprocess.run(['rm', '-rf', T, HOME])
print('%d/%d passed' % (N[1], N[0])); sys.exit(0 if N[0] == N[1] else 1)
