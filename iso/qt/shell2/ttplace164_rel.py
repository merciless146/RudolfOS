#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 1, item 5): releases of the desktop page for ttplace164_t.js and webkit/ttplace164_ci.py: the real page,
# built by build19.py from a copy of desktop/, with places of the test's own at the end of one module (ttplace64.js):
#   one   two functions that hand a sink a plain string in a way htmlsinks.py cannot see (el[name]=...): ttPut and ttOther, and ttAdj
#   moved the same, a few lines further down        converted   ttPut made with ttUi, as the next release would
# Each page also runs ttProbe() and sends what it found to window.name's address when its address ends in #ttp=PORT (Lite has no
# driver).   python3 ttplace164_rel.py OUT   (writes OUT/one, OUT/moved, OUT/converted, each a www folder)
import os, shutil, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); TOP = os.path.abspath(os.path.join(HERE, '../../..')); OUT = os.path.abspath(sys.argv[1])
PUT = {'one': "function ttPut(el,h){const k='inner'+'HTML';\n el[k]=h}", 'converted': "function ttPut(el,h){\n el.innerHTML=ttUi`<b class=ttp>${h}</b>`}"}
REST = r'''
function ttOther(el,h){const k='inner'+'HTML';
 el[k]=h}
function ttAdj(el,h){const k='insertAdjacent'+'HTML';
 el[k]('beforeend',h)}
function ttProbe(){const o={},d=document.createElement('div');document.body.appendChild(d);const t=(n,f)=>{try{f();o[n]='went in'}catch(e){o[n]=e.name}};
 t('put',()=>ttPut(d,'<b class=ttp>put</b>'));o.html=d.innerHTML;t('again',()=>['<i>x</i>'].forEach(h=>ttPut(d,h)));t('other',()=>ttOther(d,'<b>other</b>'));t('adj',()=>ttAdj(d,'<b>adj</b>'));
 t('own line',()=>{const k='inner'+'HTML';d[k]='<b>x</b>'});t('script',()=>{const s=document.createElement('script'),k='text';s[k]='window.__pwn=1';document.head.appendChild(s)});
 t('src',()=>{const k='src';document.createElement('script')[k]='/a/x.js'});t('default',()=>trustedTypes.createPolicy('default',{createHTML:s=>s}));t('evil',()=>trustedTypes.createPolicy('evil',{createHTML:s=>s}));
 d.remove();o.pwn=window.__pwn||0;o.let=TT.let;o.on=TT.on;o.data=!!document.getElementById('rudolfd-tt');o.modal=!!document.querySelector('.rmodal');return o}
addEventListener('load',()=>{const m=/#ttp=(\d+)$/.exec(location.hash);if(m)setTimeout(()=>{const o=ttProbe();setTimeout(()=>fetch('http://127.0.0.1:'+m[1]+'/r',{method:'POST',mode:'no-cors',body:JSON.stringify(o)}),900)},1500)});
'''
for rel in ('one', 'moved', 'converted'):
    d = os.path.join(OUT, rel); w = os.path.join(d, 'tree'); www = os.path.join(d, 'www')
    shutil.rmtree(d, ignore_errors=True); os.makedirs(w)
    shutil.copytree(os.path.join(TOP, 'desktop'), os.path.join(w, 'desktop'))
    for n in os.listdir(TOP):
        if n not in ('desktop', '.git'): os.symlink(os.path.join(TOP, n), os.path.join(w, n))
    shutil.copytree(os.path.join(TOP, 'iso/www'), www)
    f = os.path.join(w, 'desktop/ttplace64.js')
    open(f, 'a', encoding='utf-8').write(('/* a line */\n' * 7 if rel == 'moved' else '') + PUT['converted' if rel == 'converted' else 'one'] + REST)
    r = subprocess.run([sys.executable, 'build19.py', os.path.join(www, 'index.html')], cwd=os.path.join(w, 'desktop'), capture_output=True, text=True)
    if r.returncode: sys.exit('build19 (' + rel + '): ' + r.stderr[-800:])
    shutil.rmtree(w)
