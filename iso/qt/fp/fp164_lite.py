# 1.6.4 Part 17, item 1 (docs/plan-1.6.4.md): what Oracle's Lite tabs (the real rudolf-webkit) give the fingerprint test page. A stand-in
# desktop page (fp164_srv.py --desk PORT OUT/desk.html, written here) opens real tabs as tabs26.js does (op open, then place): an
# account's ("utest", its data kept in HOME, the same in both sessions) and a private window's ("priv-fpN", in memory, a new one in
# each session), each on two sites (127.0.0.1 and 127.0.0.2). Two sessions: two starts of rudolf-webkit with the same HOME. Lite has
# no Tor window of its own (a Tor window is Rudolf's Chromium on every engine: the session's tor_chrome). Answers: lite-MODE-sN-SITE.json.
# (1.6.4 Part 17, item 3: and in session 1 the account's first site again, lite-normal-s1-a2: the same answers within a session)
# (item 5: then the account's setting, op fp {m: strict, off: [site b]}: lite-set-sN-a (Strict), lite-set-sN-b and lite-setp-sN-b (Off))
#   python3 fp164_lite.py RUDOLF-WEBKIT PORT DESKPORT OUT   (DISPLAY set; fp164_srv.py PORT OUT --desk DESKPORT OUT/desk.html running)
import os, subprocess, sys, tempfile, time
BIN, PORT, DPORT, OUT = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
DESK = r'''<!doctype html><meta charset=utf-8><title>desk</title><body style="background:#123;color:#fff">desk<script>
const send=m=>window.webkit.messageHandlers.rudolfShell.postMessage(m);const sleep=t=>new Promise(r=>setTimeout(r,t));
const log=s=>fetch('/fp/log',{method:'POST',body:String(s)});let hello=false;
window.__rwkIn=m=>{if(m.rudolfShell=='hello'&&!hello){hello=true;send({rudolfShell:'ready'});run()}};
let N=0;async function tab(part,ip,run,x){const tid='t'+(++N);
 send({rudolfShell:'tab',op:'open',tid,url:'http://'+ip+':PORT/?post='+run+(x||''),part});send({rudolfShell:'tab',op:'place',tid,r:[0,0,1280,712],vis:null,z:1});
 const t0=Date.now();while(Date.now()-t0<30000&&!(await done(run)))await sleep(300);
 send({rudolfShell:'tab',op:'close',tid});await sleep(300)}
const done=async run=>(await fetch('/fp/have?run='+run).then(r=>r.text()).catch(()=>''))=='yes';
async function run(){for(const [part,mode] of [['utest','normal'],['priv-fpSESSION','private']])for(const [k,ip] of [['a','127.0.0.1'],['b','127.0.0.2']])await tab(part,ip,'lite-'+mode+'-sSESSION-'+k);
 if(SESSION==1)await tab('utest','127.0.0.1','lite-normal-s1-a2');
 send({rudolfShell:'tab',op:'fp',cfg:{m:'strict',off:['127.0.0.2','secret-off.example']}});const fd='&find='+'secret-off.example'.split('').reverse().join('');
 await tab('utest','127.0.0.1','lite-set-sSESSION-a',fd);await tab('utest','127.0.0.2','lite-set-sSESSION-b',fd);await tab('priv-setSESSION','127.0.0.2','lite-setp-sSESSION-b',fd);
 send({rudolfShell:'tab',op:'fp',cfg:{m:'std',off:[]}});log('done SESSION')}
</script>'''
home = os.path.join(OUT, 'home-lite'); os.makedirs(home, exist_ok=True)
for s in (1, 2):
    open(os.path.join(OUT, 'desk.html'), 'w').write(DESK.replace('PORT', str(PORT)).replace('SESSION', str(s)))
    want = ['lite-%s-s%d-%s' % (m, s, k) for m in ('normal', 'private') for k in 'ab'] + (['lite-normal-s1-a2'] if s == 1 else [])   # (1.6.4 Part 17: the same site again in the session)
    want += ['lite-set-s%d-a' % s, 'lite-set-s%d-b' % s, 'lite-setp-s%d-b' % s]   # (item 5: the account's setting, op fp: Strict, site b Off)
    for w in want:
        try: os.unlink(os.path.join(OUT, w + '.json'))
        except FileNotFoundError: pass
    env = dict(os.environ, HOME=home, LIBGL_ALWAYS_SOFTWARE='1')
    p = subprocess.Popen([BIN, '--rudolf-kiosk', '--size=1280x800', '--draw=soft', 'http://127.0.0.1:%d/' % DPORT], env=env,
                         stdout=open(os.path.join(OUT, 'lite-s%d.log' % s), 'w'), stderr=subprocess.STDOUT)
    t0 = time.time()
    while time.time() - t0 < 210 and not all(os.path.exists(os.path.join(OUT, w + '.json')) for w in want) and p.poll() is None: time.sleep(0.5)
    for w in want: print(('got ' if os.path.exists(os.path.join(OUT, w + '.json')) else 'MISSING ') + w, flush=True)
    p.terminate()
    try: p.wait(5)
    except Exception: p.kill()
