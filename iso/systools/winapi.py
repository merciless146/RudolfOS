#!/usr/bin/env python3
# 1.6.1 (docs/plan-1.6.1.md Part 20): what each window may ask rudolfd's API for, read from the code that asks.
#   - the page (desktop/*.js, desktop/*.html): Standard's whole desktop, Lite's, and the native desktop's app windows,
#     which are the same page one app at a time (index.html#app=NAME): every literal path given to rd, rdPost, fidoReq,
#     prJSON, lxApi, blzdApi or written as '/api/...'; a path that goes on with a variable (rd('pkg/'+op), `home/${op}`)
#     is a prefix ("pkg/*"); calls whose path is a variable only are listed by hand below (PAGE_DYNAMIC), each with
#     where it is;
#   - the native shell (iso/sys/rudolf-native.c, the program itself, not its pages): every "/api/..." in its source, a
#     printf-style %s or %d where it goes on making it a prefix;
#   - (1.6.2, docs/plan-1.6.2.md Part 39) the native apps (iso/sys/apps/NAME.c, /usr/bin/rudolf-NAME, each with librudolf-ui,
#     iso/sys/ui): every "/api/..." in their sources and the library's, read the same way; (1.6.3) and every request made through
#     a helper of the app's own that puts "/api/" in front of its path (app_helper_paths: get("sc/status"), "camera?on=%d"),
#     which the list had missed (the native Settings' Security, Privacy, Storage, System health, Apps and User Settings pages);
#     the programs' names listed too (WINAPI_APPS_EXE), so rudolfd knows one by its program as it knows the native shell;
#   - (1.6.4, docs/plan-1.6.4.md Track NF; the owner, 2026-12-24) rudolf-files, the native File Explorer, a list of its own (WINAPI_FILES:
#     iso/sys/apps/files.c with librudolf-ui), so what it needs of the account's files and the drives is asked by no other native app, and
#     it asks for nothing of theirs. What it may ever ask is written below by hand (FILES_MAY): a request in its source that is not there
#     stops this program, --update included, until a person has added it.
# rudolfd (rudolfd-confine.inc) finds out which it is from the process that holds the connection (the peer check of
# 1.5.9 already finds it: rudolfd-peer.inc), never from anything the request says, and refuses (or, in "log" mode,
# only notes) a request that its window never makes.
# Writes iso/sys/rudolfd-winapi.h with --update; without it, says what differs (confine161_t.sh runs it).
# GPL-2.0-or-later.
import os, re, sys, glob
TOP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(TOP, 'iso', 'sys', 'rudolfd-winapi.h')
WRAP = {'rd': '', 'rdPost': '', 'fidoReq': '', 'fidoTouchReq': '', 'prJSON': '', 'lxApi': '', 'blzdApi': 'ai/dev/',
        'btfReq': '', 'phReq': '', 'trdReq': '', 'clReq': ''}   # (1.6.4 Part 20: Bluetooth files, phones, the trash's requests, clouds)
# the page's calls whose path is held in a variable: (where, what it can be)
PAGE_DYNAMIC = {
    'events': 'desktop/core25.js (rd(wait?...))', 'events/wait': 'desktop/core25.js (rd(wait?...))',
    # (1.6.3 Part 16: the Format dialog's request is built in a template, so the reader cannot see its path)
    'drives/format': 'desktop/format163.js (fmtApi(u, POST), u = `drives/format?...`)',
    'apps/desktop': 'desktop/linux26.js (lxApi(cur&&cur.shown?...))', 'apps/show': 'desktop/linux26.js (lxApi(cur&&cur.shown?...))',
    'web/hide': 'desktop/web25.js (rdPost(WEB_SHOWN?...))', 'web/show': 'desktop/web25.js (rdPost(WEB_SHOWN?...))',
}
# and, so that a call through a helper of its own is not missed (sysReport's get('system'), fidoTouchReq(path, ...)):
# every other string in the page's code that is one of api()'s own names (confinepure.py reads them), or starts with
# one of its prefixes, counts as asked for. (More is only a wider list; a missed one would refuse the page.)

def norm(p, more):
    """a path as the API sees it: up to the query; a prefix (ending in *) when the code goes on with a variable"""
    q = p.split('?')[0]; var = False
    for cut in ('${', '%s', '%d', '%u', '%ld'):
        if cut in q: q = q[:q.index(cut)]; var = True
    q = q.strip()
    if not q: return None
    # (1.6.4 Part 11, item 3: a variable in the path itself makes a prefix even when a query follows -- `bt/${what}?mac=` was
    #  read as the exact path "bt/", and the Vivobook's log in log mode showed the page's bt/connect refused by "on")
    return q + '*' if var or (more and '?' not in p) else q

def page_paths():
    found = {}
    files = sorted(glob.glob(os.path.join(TOP, 'desktop', '*.js')) + glob.glob(os.path.join(TOP, 'desktop', '*.html')))
    lit = r"""(['"`])((?:\\.|(?!\1).)*)\1(\s*\+)?"""
    for f in files:
        s = open(f, errors='replace').read(); rel = os.path.relpath(f, TOP)
        for name, pre in WRAP.items():
            for m in re.finditer(r'(?<![\w.$])' + name + r'\(\s*' + lit, s):
                p = norm(pre + m.group(2), bool(m.group(3)))
                if p: found.setdefault(p, rel)
        for m in re.finditer(r"""(['"`])/api/((?:\\.|(?!\1).)*)\1(\s*\+)?""", s):
            p = norm(m.group(2), bool(m.group(3)))
            if p: found.setdefault(p, rel)
    for p, where in PAGE_DYNAMIC.items(): found.setdefault(p, where)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import confinepure
    reqs = confinepure.classify()[0]; names = {n for n, _ in reqs}
    exact = {n for n in names if not n.endswith('*')}; pre = [n[:-1] for n in names if n.endswith('*')]
    for f in files:
        s = open(f, errors='replace').read(); rel = os.path.relpath(f, TOP)
        for m in re.finditer(r"""(['"`])([a-z][a-z0-9_/.-]{1,60})(\?[^'"`]*)?\1""", s):
            v = m.group(2)
            if v in exact: found.setdefault(v, rel + ' (a string)')
            elif any(v.startswith(x) and len(v) > len(x) for x in pre): found.setdefault(v, rel + ' (a string)')
    # (1.6.4 Part 11) only rudolfd's own requests: the page has functions of its own named rd (the .xlsx and .pptx readers' rd
    # reads a file in the zip: rd('xl/workbook.xml')), which are no request and would only widen the list
    ex, px, _ = requests_all()
    return {p: w for p, w in found.items() if is_request(p, ex, px)}

def shell_paths():
    s = open(os.path.join(TOP, 'iso', 'sys', 'rudolf-native.c')).read(); found = {}
    for m in re.finditer(r'"/api/([^"]*)"', s):
        p = norm(m.group(1), False)
        if p: found.setdefault(p, 'iso/sys/rudolf-native.c')
    return found

def api_names():
    """rudolfd's own request names (confinepure.py reads them from api()): exact ones, and the prefixes' stems"""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import confinepure
    names = {n for n, _ in confinepure.classify()[0]}
    return {n for n in names if not n.endswith('*')}, [n[:-1] for n in names if n.endswith('*')]

def app_helper_paths(s, exact, pre):
    """(1.6.3, the native Settings' buttons on the Dell) the requests a native app makes through a helper of its own that puts
    "/api/" in front of its path (settings_sec.c's get("sc/status"), post_body("vault/move"), settings_apps.c's api(...)): the
    helper's literal first argument, and a path it is given that was made with snprintf or g_strdup_printf ("camera?on=%d"),
    when the made path is one of rudolfd's own requests. Each up to its query, never a prefix: only what the app asks."""
    out = []
    helpers = set()
    for m in re.finditer(r'"/api/%s"', s):
        h = [x for x in re.finditer(r'\b(\w+)\s*\(\s*const char \*path\b', s[:m.start()])]
        if h: helpers.add(h[-1].group(1))
    if not helpers: return out
    lit = r'"((?:\\.|[^"\\])*)"'
    for name in helpers:
        for m in re.finditer(r'(?<![\w.>])' + name + r'\s*\(', s):
            # the first argument, up to its comma or the call's end (a ternary's two literals both counted)
            i, depth = m.end(), 0
            while i < len(s):
                c = s[i]
                if c == '"':
                    j = i + 1
                    while j < len(s) and s[j] != '"': j += 2 if s[j] == '\\' else 1
                    i = j + 1; continue
                if c == '(': depth += 1
                elif c == ')':
                    if depth == 0: break
                    depth -= 1
                elif c == ',' and depth == 0: break
                i += 1
            for a in re.finditer(lit, s[m.end():i]):
                p = re.split(r'[?%]', a.group(1))[0].strip()
                if p and not p.startswith('/') and re.fullmatch(r'[a-z][a-z0-9_/.-]*', p): out.append(p)
    for m in re.finditer(r'(?:snprintf\(\s*\w+\s*,\s*sizeof\s*\(?\w+\)?\s*,|g_strdup_printf\()\s*' + lit, s):
        p = re.split(r'[?%]', m.group(1))[0].strip()
        if p and (p in exact or any(p.startswith(x) for x in pre)): out.append(p)
    return out

# what rudolf-files may ask of rudolfd besides what librudolf-ui asks for every native app (a name ending in * is a prefix). The owner,
# 2026-12-24, asked for steps 2 and 3 of Track NF: "Yes". Being here gives it nothing: its list has what its source asks, no more.
FILES_MAY = ['home/tree', 'home/list', 'home/stat', 'home/link', 'home/write', 'home/mkdir', 'home/rename', 'home/copy', 'home/recovered', 'home/restore',   # the account's folder
    'dl/space',   # the disk's free space in its status line (the owner, 2026-12-30: "Yes, it can ask how much space is free on the disk.")
    'idbm/get', 'lsync', 'desktop/settings', 'desktop/accounts',   # the page's dates, orders and favourites; the account
    'disks', 'discs', 'mount', 'umount', 'eject', 'fs/*', 'phones', 'phones/*', 'shares/*', 'cloud', 'cloud/*']   # the drives and places
def is_files(f): return os.path.basename(f) == 'files.c' or os.path.basename(f).startswith('files_')
def files_beyond(paths, lib):
    """what rudolf-files' own source asks that is not in FILES_MAY"""
    ok = lambda p: p in lib or any(p == m or (m.endswith('*') and p.startswith(m[:-1])) for m in FILES_MAY)
    return sorted(p for p in paths if not ok(p))

def apps_paths(which='shared'):
    """which: 'shared' every native app but rudolf-files, 'files' rudolf-files, 'lib' librudolf-ui alone"""
    found = {}; files = sorted(glob.glob(os.path.join(TOP, 'iso', 'sys', 'ui', '*.c')) + glob.glob(os.path.join(TOP, 'iso', 'sys', 'apps', '*.c')) + glob.glob(os.path.join(TOP, 'iso', 'sys', 'apps', '*.inc')))   # (1.6.5: and the parts they include)
    exact, pre = api_names()
    for f in files:
        if f.endswith('ui-sample.c'): continue   # (the test's sample window: not shipped)
        if os.sep + 'apps' + os.sep in f and (which == 'lib' or is_files(f) != (which == 'files')): continue
        s = open(f).read()
        for m in re.finditer(r'"/api/([^"]*)"', s):
            p = norm(m.group(1), False)
            if p: found.setdefault(p, os.path.relpath(f, TOP))
        for p in app_helper_paths(s, exact, pre): found.setdefault(p, os.path.relpath(f, TOP) + ' (through its helper)')
    return found

def apps_exe():
    return sorted('rudolf-' + os.path.basename(f)[:-2] for f in glob.glob(os.path.join(TOP, 'iso', 'sys', 'apps', '*.c')) if '_' not in os.path.basename(f))   # (NAME_PART.c: a part of NAME)

def render(page, shell, apps=None, exe=None):
    apps = apps if apps is not None else apps_paths(); exe = exe if exe is not None else apps_exe()
    lib, own = apps_paths('lib'), apps_paths('files'); over = files_beyond(own, lib)
    if over: sys.stderr.write('winapi: rudolf-files asks for what it may not (FILES_MAY, iso/systools/winapi.py): ' + ', '.join(over) + '\n'); sys.exit(1)
    q = lambda d: '\n'.join(f'\t"{p}",' for p in sorted(d))
    return f'''/* (generated by iso/systools/winapi.py --update: never by hand) 1.6.1 (docs/plan-1.6.1.md Part 20): the API paths
 * each window asks for, read from its code. A name ending in * is a prefix. */
static const char *const WINAPI_PAGE[] = {{   /* the desktop's page: Standard, Lite, the native desktop's app windows */
{q(page)}
	NULL
}};
static const char *const WINAPI_SHELL[] = {{   /* the native shell, rudolf-native itself */
{q(shell)}
	NULL
}};
static const char *const WINAPI_APPS[] = {{   /* (1.6.2 Part 39) the native apps (iso/sys/apps) with librudolf-ui (iso/sys/ui), but rudolf-files */
{q(apps)}
	NULL
}};
static const char *const WINAPI_FILES[] = {{   /* (1.6.4, Track NF) rudolf-files, the native File Explorer, with librudolf-ui: a list of its own */
{q(own)}
	NULL
}};
static const char *const WINAPI_APPS_EXE[] = {{   /* their programs (/usr/bin/rudolf-NAME) */
{q({e: 1 for e in exe})}
	NULL
}};
'''

# ---- 1.6.4 Part 11, item 1 (was Part 20): the lists made complete, and kept so (--audit; confine164_t.sh runs it)
# rudolfd's requests down to the sub-requests of its prefixes (api()'s `strncmp(p, "vault/", 6)` hands on to api_vault(r,
# p + 6, ...), which compares its own `what` with "list", "unlock" ...): each prefix's handler, or its block in api(), read
# for what it compares the rest of the path with. A prefix whose handler reads the rest in another way is read as a whole.
def subrequests():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import confinepure as C
    raw = C.load(); src = C.strip(raw); fns = C.functions(src, raw)
    sig = {}
    for m in re.finditer(r'^(?:static\s+|inline\s+)*[A-Za-z_][\w \t\*]*?\b([A-Za-z_]\w*)\s*\(([^;{}]*)\)\s*\{', src, re.M):
        sig[m.group(1)] = [a.strip() for a in raw[m.start(2):m.end(2)].split(',')]
    api = fns['api']; sapi = C.strip(api); lines = api.split('\n'); slines = sapi.split('\n')
    lit = lambda var, body: set(re.findall(r'str(?:n?)cmp\(\s*' + re.escape(var) + r'\s*,\s*"([a-z0-9_/.-]*)"', body))
    subs = {}; i = 0
    while i < len(lines):
        pm = re.findall(r'!strncmp\(p, "([^"]*)"', lines[i])
        if not pm: i += 1; continue
        blk = lines[i]; d = slines[i].count('{') - slines[i].count('}'); j = i
        while d > 0 and j + 1 < len(lines):
            j += 1; blk += '\n' + lines[j]; d += slines[j].count('{') - slines[j].count('}')
        got = set()   # (what is compared, where in the path it starts: the N of p + N, or 0 for the whole path)
        # handlers given the rest of the path (p + N, or p[K] ? p + N : "") or the whole of it (p)
        for f, arg in re.findall(r'\b(\w+)\(r, (p(?:\[\d+\] \? p \+ \d+ : "")?(?: \+ \d+)?)[,)]', blk):
            if f not in sig or len(sig[f]) < 2 or f not in fns: continue
            par = re.findall(r'(\w+)\s*$', sig[f][1])[0]; n = re.findall(r'p \+ (\d+)', arg); n = int(n[-1]) if n else 0
            if n and re.search(r'\b' + par + r'\+\+', fns[f]): n += 1   # (api_keys: "/" checked, then w++)
            got |= {(x, n) for x in lit(par, fns[f])}
        # a block of its own: a variable set from p + N, and p + N compared directly
        for v, n in re.findall(r'\b(\w+) = p \+ (\d+);', blk): got |= {(x, int(n)) for x in lit(v, blk)}
        got |= {(x, int(n)) for n, x in re.findall(r'str(?:n?)cmp\(p \+ (\d+), "([a-z0-9_/.-]*)"', blk)}
        got |= {(x, 0) for x in lit('p', blk)}
        for pre in pm:
            s = subs.setdefault(pre, set())
            for x, n in got:
                if not n:
                    if x.startswith(pre) and x != pre: s.add(x)
                elif x and n <= len(pre) + 1: s.add((pre + '/')[:n] + x)
        i = j + 1
    return subs

def requests_all():
    """(exact names, prefix names) of every request rudolfd has: api()'s own, and its prefixes' sub-requests"""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import confinepure as C
    names = {n for n, _ in C.classify()[0]}; subs = subrequests()
    exact = {n for n in names if not n.endswith('*')}
    for s in subs.values(): exact |= s
    return exact, sorted(n[:-1] for n in names if n.endswith('*')), subs

def is_request(p, exact=None, pre=None):
    """is a window's path (a prefix when it ends in *) one of rudolfd's requests?"""
    if exact is None: exact, pre = api_names()
    q = p[:-1] if p.endswith('*') else p
    if q in exact or any(q.startswith(x) for x in pre): return True
    return p.endswith('*') and any(n.startswith(q) for n in exact)

# the requests no window of the desktop asks for, each with who does (the audit fails on one that is in neither, so a request
# a window asks for in a way the readers above cannot see is found here, before "on" refuses it)
ASKED_BY_NONE = {
    'mail/add': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'mail/trust': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'mail/password': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'mail/remove': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'mail/folders': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'mail/list': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'mail/search': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'mail/flag': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'mail/move': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'mail/*': '1.6.5 Part 12: Dasher, refused until MAIL_OFFER is 1; its window (item 7) asks for it next',
    'fs/open': "1.6.4 Part 20, item 2: another account's folder opened for one window (home/admit's one-time answer turned into that window's permission); File Explorer's page (Freebuff's) asks for it next",
    'fs/release': "1.6.4 Part 20, item 2: that window's permission ended when it closes (grant=); File Explorer's page (Freebuff's) asks for it next",
    'csp/report': "the browser itself (the page's Content-Security-Policy report-uri; its GET, the counts, by the host tests)",
    'download/*': 'kept for 1.4-era links into Downloads (/api/download/NAME); no window of 1.6 asks for it',
    'fw/list': "1.6.3 Part 32's firmware list, read-only; Settings › Devices' firmware page asks fw/guard, not the list",
    'discs/toc': '1.6.4 Part 18: the disc\'s table of contents; no window asks for it on its own yet (the viewer reads discs/* through discs/info)',
    'ai/load': 'the QEMU update test (iso/qt/upd_t.py) and root; no window',
    'ai/settings': 'the QEMU update test (iso/qt/upd_t.py) and root; no window',
    'debian/settings': 'rudolf-debian (root, iso/sys/rudolf-debian.c)',
    'debian/tools': 'rudolf-debian tools (root, iso/sys/rudolf-debian.c)',
    'dl/quarantine': "the quarantine's listing; the page reads it through dl/file's from=quarantine",
    'duel/status': "the host test duel162_t.sh; the page's Duel asks host, find and stop",
    'orawin/state': "the QEMU test of Oracle's encrypted windows; the page asks orawin/session and orawin/open",
    'shares/kept': 'the QEMU test shares62_q.py; the page asks shares/list, open, close, found and forget',
    'gpu/driver/use-open': "the host test gpudrv163_t.sh (1.6.3 Part 19: NVIDIA's driver); Settings asks gpu/driver/set",
    'pads/led': "1.6.4 Part 28 item 1d: a controller's player lights set by a window; the host test padsplug164_t.sh asks for it. No window does yet: the lights are set by /usr/lib/rudolf/pads as a controller comes, and Emu's players follow those numbers (item 4a); a window asks only once a chosen player order is shown on the lights (item 2's Settings page)",
    'home/rekey/': "the reader's name for rudolfd-rekey.inc's own prefix (rekey/: its commit and cancel, which the page asks by name, rekey64.js)",
}
# the places in the page whose path is a variable (or made in a way the reader above cannot follow), each reviewed: where the
# path comes from, and that every value it can take is in WINAPI_PAGE (the audit fails on a new one, and on one that is gone)
PAGE_VAR_SITES = {
    ('sprof45.js', 'rd(f.name'): "the .xlsx reader's own local rd (a part of the opened ZIP file, spFromXlsx), not the page's rd: no request (1.6.5 Part 17; reviewed 2026-12-28)",
    ('sprof45.js', 'rd(spXPath(p'): "the .xlsx reader's own local rd (a part of the opened ZIP file, spFromXlsx), not the page's rd: no request (1.6.5 Part 17; reviewed 2026-12-28)",
    ('spxl65.js', 'rd(f.name'): "the .xlsx reader's own local rd (a part of the opened ZIP file, spFromXlsx), not the page's rd: no request (1.6.5 Part 17; reviewed 2026-12-28)",
    ('spxl65.js', 'rd(p.replace(/([^/]+'): "the .xlsx reader's own local rd (a part of the opened ZIP file, spFromXlsx), not the page's rd: no request (1.6.5 Part 17; reviewed 2026-12-28)",
    ('share164.js', "fetch('/api/'+path"): "share164.js's shReq164: share/* only (served, serve, unserve, password, stopon, network, computer, allow...; 1.6.4 Part 23, item 8)",
    ('home56.js', "rd(base+(split?'&part=first':''"): "home/tree (the account's own folder, its first part: 1.6.4, the owner's Vivobook, 6 s a window)",
    ('home56.js', "rd((x.t?'home/tree?':'home/list?'"): "hdRfRead: home/tree or home/list, of the signed-in account's own home (the folders read before, read again: 1.6.5 Part 16 item 2, #1545)",
    ('home56.js', "rd(whole?'home/tree'+aq:'home/list'+aq"): "home/tree (a folder read whole) or home/list (one level), of the signed-in account's own home (a large home's folders, read as they are opened: 1.6.4, #1506; reviewed 2026-12-25)",
    ('wpdocx64.js', "rd(wprKid(mp"): "the .ODT reader's own local rd (the master page's header and footer text, 1.6.4 Part 24), not the page's rd: no request",
    ('btfiles64.js', "fetch('/api/'+p"): 'btfReq itself (WRAP: its callers\' bt/files/... strings are read)',
    ('phone64.js', "fetch('/api/'+p"): 'phReq itself (WRAP: its callers\' phone/... strings are read)',
    ('cloud64.js', "fetch('/api/'+p"): 'clReq itself (WRAP: its callers\' cloud/... strings are read)',
    ('trash64.js', "fetch('/api/'+p"): 'trdReq itself (WRAP: its callers\' trash/... strings are read)',
    ('fde64.js', 'rd(test'): "fdeKeySteps' recovery-key check: its callers pass install/recovery-test?... (Install here, fde64.js; Install beside, beside63.js), in WINAPI_PAGE",
    ('bring62.js', 'rdPost(url'): "brBring: bring/import (brImport; oobe65.js's oo65Bring, from a USB copy) or bring/take (oo65Bring, from Windows), its three callers' strings (reviewed 2026-12-30)",
    ('core25.js', 'rd(p'): "rdPost's own body: rdPost(p, body) is read as rd's (WRAP)",
    ('core25.js', "rd(wait?'events/wait':'events'"): 'events, events/wait (PAGE_DYNAMIC)',
    ('core25.js', "fetch('/api/'+path"): "rd itself (WRAP: every rd('...') is read)",
    ('fido61.js', 'fidoReq(path'): 'fidoTouchReq passes its own path on: its callers are read (WRAP)',
    ('fido61.js', "fetch('/api/'+path"): 'fidoReq itself (WRAP)',
    ('format163.js', "fetch('/api/'+p"): "fmtApi: drives/format (PAGE_DYNAMIC) and its literal callers ('drives/...' strings)",
    ('linux26.js', "lxApi(cur&&cur.shown?'apps/desktop':'apps/show?w"): 'apps/desktop, apps/show (PAGE_DYNAMIC)',
    ('linux26.js', "fetch('/api/'+path"): 'lxApi itself (WRAP)',
    ('print25.js', "fetch('/api/'+path"): 'prJSON itself (WRAP)',
    ('shares62.js', "fetch('/api/'+p"): "shApi: its callers' 'shares/...' strings (read as strings: shares/* is a prefix of rudolfd's)",
    ('blzdev60.js', "blzdApi(path+(path.includes('?'"): "blzdApi's retry of its own path: ai/dev/* (WRAP's prefix)",
    ('boot30.js', "rdPost(w.kind=='windows'?'bootmenu/windows?n='+w"): 'bootmenu/windows, bootmenu/next (strings)',
    ('oneapp59.js', "rdPost((wn?'bootmenu/windows?n=':'bootmenu/next?"): 'bootmenu/windows, bootmenu/next (strings)',
    ('pkg25.js', 'rdPost(path'): "pkgJob: pkg/install, remove, refresh, update (strings; lib52.js's `pkg/${what}`: install or remove)",
    ('picker26.js', 'rd(q'): "rfFileHandle: fs/write (q = 'fs/write?path=...': a string; 1.6.4 Part 20, item 10)",
    ('picker26.js', "rd(q + '&part=' + i + (i + RF_DIR_PIECE >= u.len"): 'fs/write in pieces (as above)',
    ('scan62.js', 'rd(path'): 'scanBlob: scan/page, scan/save (strings)',
    ('tm26.js', 'rd(p'): "Task Manager's get(): clientlog, info, processes, stats, system, wifi/status (strings)",
    ('vpn62.js', 'rdPost(path'): 'vpn/on, vpn/off (the ternary above it: strings)',
    ('vpn62.js', "rdPost(what=='remove'?'vpn/remove':'vpn/set'"): 'vpn/remove, vpn/set (strings)',
    ('vpn62.js', "rdPost(v.on?'vpn/off':'vpn/on?id='+encodeURIComp"): 'vpn/off, vpn/on (strings)',
    ('web25.js', "rdPost(WEB_SHOWN?'web/hide':'web/show'"): 'web/hide, web/show (PAGE_DYNAMIC)',
    ('ws163.js', 'rdPost(p'): 'wsApi: apps/hold, apps/release (strings; apps/* is a prefix of the page)',
    ('rekey64.js', "fetch('/api/'+path"): "rkReq: home/rekey, home/rekey/commit, home/rekey/cancel (strings; 1.6.4 Part 8)",
    ('xfer61.js', 'rd(q'): "fs/write (q = 'fs/write?path=...': a string)",
    ('xfer61.js', "rd(q+'&part='+off+(fin?'&final=1':''"): 'fs/write in pieces (as above)',
    ('xframe62.js', 'lxApi(q'): 'apps/show, apps/desktop (strings)',
    # (functions of the page's own that are named rd and are not rudolfd's: never a request)
    ('base_v24.html', 'rd(s[0]'): "Solitaire's rd (a red card), not rudolfd's", ('base_v24.html', 'rd(t.c'): "Solitaire's rd",
    ('base_v24.html', 'rd(a'): "a class's own rd method, not rudolfd's",
    ('office45.js', 'rd(o'): "the chart dialog's own rd (reads its fields)", ('ppro45.js', 'rd(d'): "the dialogs' own rd (their fields)",
    ('spro45.js', 'rd(d'): "the chart dialog's own rd", ('pprof45.js', 'rd(path'): "the .pptx reader's rd (a file in the zip)",
    ('pprof45.js', "rd(dir+'_rels/'+name+'.rels'"): "the .pptx reader's rd", ('pprof45.js', 'rd(nr.t'): "the .pptx reader's rd",
    ('sprof45.js', 'rd(p'): "the .xlsx reader's rd (a file in the zip)",
}
PAGE_WRAPPERS = ('rd', 'rdPost', 'fidoReq', 'fidoTouchReq', 'prJSON', 'lxApi', 'blzdApi')

def page_var_sites():
    out = {}
    for f in sorted(glob.glob(os.path.join(TOP, 'desktop', '*.js')) + glob.glob(os.path.join(TOP, 'desktop', '*.html'))):
        s = open(f, errors='replace').read(); b = os.path.basename(f)
        for m in re.finditer(r'(?<![\w.$])(' + '|'.join(PAGE_WRAPPERS) + r')\(\s*(?![\'"`)])([^,)]{0,60})', s):
            if re.search(r'function\s*$', s[max(0, m.start() - 20):m.start()]): continue   # (a definition)
            out.setdefault((b, (m.group(1) + '(' + m.group(2).strip())[:48]), s.count('\n', 0, m.start()) + 1)
        for m in re.finditer(r"""fetch\(\s*['"`]/api/['"`]\s*\+\s*(\w+)""", s):
            out.setdefault((b, "fetch('/api/'+" + m.group(1)), s.count('\n', 0, m.start()) + 1)
    return out

def audit():
    exact, pre, subs = requests_all()
    h = open(OUT).read()
    lst = lambda n: re.findall(r'"([^"]+)"', h.split(n + '[]')[1].split('NULL')[0])
    W = {'page': lst('WINAPI_PAGE'), 'shell': lst('WINAPI_SHELL'), 'apps': lst('WINAPI_APPS'), 'files': lst('WINAPI_FILES')}
    allw = sum(W.values(), [])
    def asked(n):
        q = n[:-1] if n.endswith('*') else n
        return any(w == q or (w.endswith('*') and q.startswith(w[:-1])) or (n.endswith('*') and w.startswith(q)) for w in allw)
    bad = []
    names = sorted(exact | {x + '*' for x in pre})
    for n in names:
        if not asked(n) and n not in ASKED_BY_NONE: bad.append(f'  asked for by no window, and not named in ASKED_BY_NONE: {n}')
    for n in sorted(ASKED_BY_NONE):
        if n not in names: bad.append(f'  ASKED_BY_NONE names {n}, which rudolfd no longer has')
        elif asked(n): bad.append(f'  ASKED_BY_NONE names {n}, which a window now asks for (take it out)')
    for w, L in W.items():
        for p in L:
            if not is_request(p, exact, pre): bad.append(f'  the {w} list has {p}, which is none of rudolfd\'s requests')
    sites = page_var_sites()
    for k, line in sorted(sites.items()):
        if k not in PAGE_VAR_SITES: bad.append(f'  desktop/{k[0]}:{line}: {k[1]}... has a path the reader cannot follow: review it (PAGE_VAR_SITES)')
    for k in sorted(set(PAGE_VAR_SITES) - set(sites)): bad.append(f'  PAGE_VAR_SITES has {k}, which is no longer in the page')
    nsub = sum(len(v) for v in subs.values())
    return bad, f'{len(names)} requests ({nsub} of them sub-requests of {len(subs)} prefixes), {len(names) - len(ASKED_BY_NONE)} asked for by a window, {len(ASKED_BY_NONE)} by root or no one; {len(sites)} page calls with a variable path, reviewed'

if __name__ == '__main__':
    if '--audit' in sys.argv:
        bad, what = audit()
        if bad: print('\n'.join(bad)); print(f'winapi audit: {len(bad)} to see to ({what})'); sys.exit(1)
        print(f'winapi audit: complete: {what}'); sys.exit(0)
    page, shell = page_paths(), shell_paths()
    if '--list' in sys.argv:
        for p, w in sorted(page.items()): print('page ', p, w)
        for p, w in sorted(shell.items()): print('shell', p, w)
        sys.exit(0)
    new = render(page, shell); old = open(OUT).read() if os.path.exists(OUT) else ''
    if '--update' in sys.argv:
        open(OUT, 'w').write(new); print(f'winapi: {len(page)} for the page, {len(shell)} for the native shell'); sys.exit(0)
    if old != new:
        print('winapi: iso/sys/rudolfd-winapi.h is not current (run iso/systools/winapi.py --update)'); sys.exit(1)
    print(f'winapi: current ({len(page)} for the page, {len(shell)} for the native shell)')
