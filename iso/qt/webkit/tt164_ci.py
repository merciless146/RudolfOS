# 1.6.4 (docs/plan-1.6.4.md Part 1, item 3): Trusted Types enforced on the Lite desktop: the real desktop page (iso/www, its own policy) in
# rudolf-webkit on a virtual screen, the steps iso/qt/shell2/tt164sweep_t.js takes in Chromium (iso/qt/shell2/tt164_steps.js): WebKitGTK has
# Trusted Types (2.52 does), so it refuses a plain string at a sink as Chromium does, and nothing the page does may be refused: every
# Settings page, every app, a document, a page in a frame of its own, a PDF, Luau, Lua, a lazy app. (A WebKit without them
# ignores the two directives: then only what the page does is checked, its policies giving strings.)
#   python3 tt164_ci.py ./rudolf-webkit
import os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, Checks
BIN = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))
STEPS = re.search(r'String\.raw`(.*)`;\n', open(os.path.join(HERE, '../shell2/tt164_steps.js'), encoding='utf-8').read(), re.S).group(1).replace("${'`'}", '`')
TEST = '<script>' + JS_HEAD + STEPS + r'''
addEventListener('load',async()=>{try{await until(()=>typeof lazyApp=='function'&&typeof APPS=='object'&&typeof SETPAGES=='object'&&window.IDB&&IDB.db,40000);await wait(1000);
 try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
 await post('up',true);await post('r',await __tt164(__TTPDF));await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}});</script>'''
P = Page(TEST, 8798, None); RES = P.res; p = P.run(BIN); end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None: time.sleep(0.3)
ok = Checks(); o = RES.get('r') or {}; has = o.get('has') == 'object'
ok('0. the desktop is up in WebKit, the steps ran to the end', RES.get('up') is True and 'done' in RES, RES.get('error') or RES)
print('this WebKit ' + ('has Trusted Types: enforced' if has else 'has no Trusted Types'))
ok('1. the page starts, its three policies made (where this WebKit has them), nothing refused', o.get('start') == [] and not o.get('why') and o.get('on') is has, {k: o.get(k) for k in ('has', 'on', 'why', 'start')})
went = [k for k, v in (o.get('sinks') or {'none': 'went in'}).items() if not v.endswith('Error')]
ok('2. a plain string is refused at every sink asked, and a fourth policy; none of it is in the page', (not went and o.get('left') == 0 and o.get('reported', 0) >= 10 or not has) and o.get('ui') == 'made by ttUi', {'went in': went, 'reported': o.get('reported'), 'left': o.get('left'), 'ui': o.get('ui')})
ok('3. every Settings page and every app opened (%d and %d)' % (len(o.get('pages') or []), len(o.get('apps') or [])), len(o.get('pages') or []) > 15 and not any(': ' in x for x in o['pages']) and len(o['apps']) > 30, o.get('pages'))
ok("4. a document shown (its handler and script gone), WordPro, a page in a frame of its own, a PDF, Luau's worker, a lazy app, Lua", 'doc' in (o.get('doc') or '') and not re.search('onclick|script', o.get('doc') or '') and 'Title' in (o.get('wp') or '') and o.get('frame') == 'loaded'
   and 'Reindeer' in (o.get('pdf') or '') and o.get('luau') == 'ok' and o.get('lazy') == 'ok' and o.get('lua') == 'hi 42', {k: o.get(k) for k in ('doc', 'wp', 'frame', 'pdf', 'luau', 'lazy', 'lua')})
ok('5. nothing of it refused by Trusted Types, no page error naming them', o.get('refused') == [] and not any('rusted' in e for e in P.errors), {'refused': (o.get('refused') or [])[:8], 'errors': P.errors[:5]})
P.stop(); sys.exit(ok.end())
