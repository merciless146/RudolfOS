#!/bin/sh
# 1.6.3 (the owner at the Dell, 2026-11-30: "a lot of settings buttons for Native aren't working"): what the native Settings'
# buttons ask, read from their code, checked against what answers them. Nothing is started: the sources are read.
#   1. rudolfd: every request a native app makes (iso/sys/apps/*.c, librudolf-ui), "/api/..." written out or through a helper of the
#      app's own that puts "/api/" in front of its path (get("sc/status"), post_body("vault/move"), "camera?on=%d"), is in
#      rudolfd's list for the native apps (rudolfd-winapi.h WINAPI_APPS), which rudolfd's confinement holds them to: a request
#      missing there is refused with "this window does not use that part of the API". The reading here is its own, not
#      winapi.py's (whose reading had missed the helpers: 40 requests of six pages).
#   2. the native shell: every "stor OP ARG" and "storgo W ARG" the apps ask (rui_shell: the page's own dialogs and windows, in a page
#      of one action) is read by rudolf-native's native_ask (it read only "open ...", so every such button did nothing), and each
#      OP and W is in native_open_page's lists (User Settings' seven were in none).
#   3. the page: every W of those lists has a handler in the page of one action (oneapp59.js A.storgo).
#   sh nativeasks163_t.sh        (python3)
HERE=$(cd "$(dirname "$0")" && pwd); R=$(cd "$HERE/../../.." && pwd)
python3 - "$R" <<'PY'
import os, re, sys, glob
R = sys.argv[1]; sys.path.insert(0, os.path.join(R, 'iso', 'systools')); import confinepure
F = []; N = [0]
def ok(name, c, d=''):
    N[0] += 1
    print(('PASS ' if c else 'FAIL ') + name + ('' if c else ' - ' + str(d)[:1500]))
    if not c: F.append(name)
rd = lambda p: open(os.path.join(R, p), errors='replace').read()
names = {n for n, _ in confinepure.classify()[0]}; exact = {n for n in names if not n.endswith('*')}; pre = [n[:-1] for n in names if n.endswith('*')]
known = lambda p: p in exact or any(p.startswith(x) for x in pre)   # ("devlink*": devlink itself too)

# ---- 1. the requests
hdr = rd('iso/sys/rudolfd-winapi.h'); m = re.search(r'WINAPI_APPS\[\] = \{(.*?)NULL', hdr, re.S)
allowed = re.findall(r'"([^"]+)"', m.group(1)) if m else []
mf = re.search(r'WINAPI_FILES\[\] = \{(.*?)NULL', hdr, re.S); own = re.findall(r'"([^"]+)"', mf.group(1)) if mf else []   # (1.6.4, Track NF: rudolf-files' own list)
def allowed_p(p, w=''): return any(p == a or (a.endswith('*') and p.startswith(a[:-1])) for a in (own if w.startswith('iso/sys/apps/files') else allowed))
asked = {}
files = sorted(glob.glob(os.path.join(R, 'iso/sys/apps/*.c')) + glob.glob(os.path.join(R, 'iso/sys/apps/*.inc')) + [os.path.join(R, 'iso/sys/ui/rudolf-ui.c')])
for f in files:
    s = open(f).read(); rel = os.path.relpath(f, R)
    for x in re.finditer(r'"/api/([a-z][^"?%]*)', s): asked.setdefault(x.group(1), rel)
    # the app's helpers: a function taking (const char *path ...) whose body makes "/api/%s" of it
    hs = set()
    for x in re.finditer(r'\b(\w+)\s*\(\s*const char \*path\b[^)]*\)\s*\{', s):
        body = s[x.end():s.find('\n}', x.end()) if s.find('\n}', x.end()) > 0 else x.end() + 600]
        line_end = s.find('\n', x.end()); one = s[x.end():line_end]
        if '"/api/%s"' in one or '"/api/%s"' in body[:400]: hs.add(x.group(1))
    for h in hs:
        for c in re.finditer(r'(?<![\w.>])' + h + r'\s*\(\s*([^,;]*)', s):
            for lit in re.findall(r'"([^"]*)"', c.group(1)):
                p = re.split(r'[?%]', lit)[0]
                if p and not p.startswith('/'): asked.setdefault(p, rel + ' (' + h + ')')
    if hs:
        for c in re.finditer(r'(?:snprintf\(\s*\w+\s*,\s*sizeof\s*\w+\s*,|g_strdup_printf\()\s*"([a-z][^"]*)"', s):
            p = re.split(r'[?%]', c.group(1))[0]
            if known(p): asked.setdefault(p, rel + ' (made, then through a helper)')
missing = sorted(p + ' (' + w + ')' for p, w in asked.items() if not allowed_p(p, w))
ok('1a. every request the native apps make is one of rudolfd\'s own (none to a name rudolfd does not answer)', all(known(p) for p in asked), sorted(p for p in asked if not known(p)))
ok('1b. ...and every one is in rudolfd\'s list for the app (WINAPI_APPS; rudolf-files\' WINAPI_FILES): %d requests' % len(asked), not missing, missing)
for p in ('sc/status', 'vault/move', 'camera', 'power/status', 'debian/status', 'storage/measure', 'desktop/keys', 'devlink/on'):
    ok('1c. ' + p + ' (asked through a page\'s helper) is read as asked', p in asked, sorted(asked))

# ---- 2. the native shell's asks
nat = rd('iso/sys/rudolf-native.c')
a0 = nat.find('static int native_ask(Client *c, XClientMessageEvent *m)\n{'); body = nat[a0:nat.find('\n}', a0)]
pos_open = body.find('!strncmp(q, "open ", 5)')
bare = [mm.start() for mm in re.finditer(r'!strncmp\(q, "storgo ", 7\)', body)]
ok('2a. native_ask reads "storgo W" as the apps ask it (not only after "open ")', any(b < pos_open for b in bare) and re.search(r'!strncmp\(q, "stor ", 5\)', body) is not None, body[:600])
o0 = nat.find('static int native_open_page('); op = nat[o0:nat.find('\n}', o0)]
WS = re.findall(r'"([a-z]+)"', re.search(r'\*const WS\[\] = \{(.*?)NULL', op, re.S).group(1))
OPS = re.findall(r'"([a-z]+)"', re.search(r'OPS\[\] = \{(.*?)NULL', op, re.S).group(1))
sent_go, sent_op = {}, {}
for f in sorted(glob.glob(os.path.join(R, 'iso/sys/apps/settings*.c'))):
    s = open(f).read(); rel = os.path.relpath(f, R)
    for x in re.finditer(r'"storgo ([a-z]+)', s): sent_go.setdefault(x.group(1), rel)
    for x in re.finditer(r'"stor ([a-z]+)', s): sent_op.setdefault(x.group(1), rel)
    # go("W"...) and G_CALLBACK(on_go), "W" in a page whose go() asks "storgo %s"
    if re.search(r'static void go\([^)]*\)\s*\{[^}]*"storgo %s', s):
        for x in re.finditer(r'(?<![\w.>])go\(\s*"([a-z]+)"', s): sent_go.setdefault(x.group(1), rel)
        for x in re.finditer(r'G_CALLBACK\(on_go\),\s*(?:\w+\s*\?\s*)?"([a-z]+)"(?:\s*:\s*"([a-z]+)")?', s):
            for g in x.groups():
                if g: sent_go.setdefault(g, rel)
        for x in re.finditer(r'\*K\[\d+\]\s*=\s*\{([^}]*)\}', s):
            for g in re.findall(r'"([a-z]+)"', x.group(1)): sent_go.setdefault(g, rel)
ok('2b. the apps ask "storgo" for %d actions (read)' % len(sent_go), len(sent_go) >= 30, sorted(sent_go))
ok('2c. every "storgo W" an app asks is in native_open_page\'s list', all(w in WS for w in sent_go), sorted(w + ' (' + f + ')' for w, f in sent_go.items() if w not in WS))
ok('2d. every "stor OP" an app asks is in native_open_page\'s list', all(o in OPS for o in sent_op), sorted(o for o in sent_op if o not in OPS))
ok('2e. Last starts (System health) is among them', sent_go.get('starts', '').endswith('settings_health.c'), sent_go.get('starts'))

# ---- 3. the page of one action
js = rd('desktop/oneapp59.js'); g0 = js.find('A.storgo='); go = js[g0:js.find("\n if(ONEAPP)idleWoke", g0) if js.find("\n if(ONEAPP)idleWoke", g0) > 0 else g0 + 12000]
handled = set(re.findall(r"w=='([a-z]+)'", go)) | set(re.findall(r'(?:[{,]|\n\s*)(?:/\*(?:(?!\*/).)*\*/\s*)?([a-z]+):(?:async\s*)?\(\)=>', go, re.S))
ok('3. every W of the shell\'s list has the page\'s handler (oneapp59.js A.storgo)', all(w in handled for w in WS), sorted(w for w in WS if w not in handled))
print('%d of %d passed' % (N[0] - len(F), N[0])); sys.exit(1 if F else 0)
PY
