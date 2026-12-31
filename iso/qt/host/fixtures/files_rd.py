# 1.6.4 (docs/plan-1.6.4.md, track A2 item 17 and "Track NF"; docs/plan-1.6.3.md Part 27): a stand-in for what File Explorer asks of
# rudolfd about an account's own folder on the disk, for files164_t.js (the native File Explorer, rudolf-files, against the page's in
# Chromium). Answered as rudolfd answers (rudolfd-home.inc's api_home and home_walk_json2, rudolfd.c's api_idbm):
#   GET home/tree?acct=&path=&part=first|rest&nodot=1: every entry below a folder, {"p","d","s","m","v"}, the desktop's own folders first;
#     part=first those folders and the files at the top, part=rest every other folder; at most 200,000 entries ("more": true past that);
#     a folder that is not there 404 "no such folder"; a folder named *.locked cannot be opened: its own entry only (home_walk_one);
#   GET home/list?acct=&path=&nodot=1: the same entries of that one folder, nothing below them; GET home/stat?acct=&path=: {"item": one entry},
#     404 "not found" (rudolf-files reads folders by these, never a whole home);
#   home (the list), home/unlock, home/read, home/write, home/mkdir, home/delete, home/rename, home/copy as same_rd.py's disk_home;
#   idbm/meta, list, get, put, del, ready: the page's databases mirrored (the "Modified" dates are there, core25.js META, "meta").
# The home is DIR/dh/ACCOUNT on the disk, with "virtual" folders over it (DIR/filesrd, JSON: {"virtual": {"Project": {"files": 238334,
# "per": 500}}}: a folder of that many files, "per" to a sub-folder, or all in it with per 0, never written to the disk), so a very large
# home costs the test nothing. DIR/filesrd {"locked": true}: 423, the account's folder is locked;
# {"cut": true}: the answer ends in the middle; {"slow": {"Documents": 1.5}}: home/list and home/stat of that path answer that many seconds later;
# {"lsfail": true}: a record of the page's storage (lsync?key=) cannot be read. GPL-2.0-or-later.
import json, os, re, time
from urllib.parse import parse_qs as _pq
def parse_qs(q, **k): return _pq(q, errors='surrogateescape', **k)
FIRST = ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Games', 'Drive C', 'Programs']
LIM = 200000
# (the words of rudolfd's answers this stand-in gives; files164_t.js checks each is still in the file it names)
WORDS = {'rudolfd-home.inc': ['"no such folder"', "the account's folder is locked", "another account's folder", 'home_walk_json2', '"part is first or rest, of the whole folder\'s tree"', '"no file"', '"not found"', '!strcmp(what, "tree") || !strcmp(what, "list")', '{\\"ok\\":true,\\"item\\":', '"%lld.%09ld-%lld"', '"Games", "Drive C", "Programs"'], 'rudolfd.c': ['"no such record"', '"bad record"']}
def q1(q, k, d=''):
    v = parse_qs(q, keep_blank_values=True).get(k); return v[0] if v else d
class Files:
    def __init__(s, D): s.D = D; s.gen = 0; s.cache = {}; s.hid = None
    def spec(s):
        try: return json.load(open(os.path.join(s.D, 'filesrd')))
        except (OSError, ValueError): return {}
    def ent(s, f, rel):
        st = os.lstat(f); d = os.path.isdir(f)
        return {'p': rel, 'd': 1 if d else 0, 's': 0 if d else st.st_size, 'm': int(st.st_mtime * 1000), 'v': '%d.%09d-%d' % (st.st_mtime_ns // 10**9, st.st_mtime_ns % 10**9, st.st_size)}
    def virt(s, spec, rel):
        """the entries below REL of the virtual folders (REL itself included when it is one and rel is the top), or None when REL is not in one"""
        for name, o in (spec.get('virtual') or {}).items():
            n, per, m = o['files'], o.get('per', 0), o.get('m', 1794646800000)
            if rel and rel != name and not rel.startswith(name + '/'): continue
            sub = rel[len(name) + 1:] if rel != name and rel else ''
            if sub and not (per and re.fullmatch(r'part-\d{4}', sub) and int(sub[5:]) * per < n): yield None; return
            if not rel: yield {'p': name, 'd': 1, 's': 0, 'm': m, 'v': 'd'}
            if per:
                for k in range((n + per - 1) // per):
                    d = 'part-%04d' % k
                    if sub and sub != d: continue
                    if not sub: yield {'p': name + '/' + d, 'd': 1, 's': 0, 'm': m, 'v': 'd'}
                    for i in range(k * per, min(n, k * per + per)): yield {'p': '%s/%s/file%06d.txt' % (name, d, i), 'd': 0, 's': 100 + i % 900, 'm': m, 'v': 'v%d' % i}
            else:
                for i in range(n): yield {'p': '%s/file%06d.txt' % (name, i), 'd': 0, 's': 100 + i % 900, 'm': m, 'v': 'v%d' % i}
            if rel: return
    def walk(s, root, rel, nodot, out):
        top = os.path.join(root, rel) if rel else root
        try: ns = os.listdir(top)
        except OSError: return
        if not rel: ns = [n for n in FIRST if n in ns] + [n for n in ns if n not in FIRST]
        for n in ns:
            if nodot and n.startswith('.'): continue
            f = os.path.join(top, n); r = rel + '/' + n if rel else n
            if os.path.islink(f): continue
            out.append(s.ent(f, r))
            if os.path.isdir(f) and not n.endswith('.locked'): s.walk(root, r, nodot, out)
    def tree(s, acct, rel, part, nodot, spec):
        root = os.path.join(s.D, 'dh', acct); v = list(s.virt(spec, rel))
        if v and v[0] is None: return 404, {'ok': False, 'error': 'no such folder'}
        if not v or not rel:
            if not os.path.isdir(os.path.join(root, rel)) or rel.endswith('.locked'): return 404, {'ok': False, 'error': 'no such folder'}
            o = []; s.walk(root, rel, nodot, o); v = o + v
        if part:
            top = lambda x: x['p'].split('/')[0]
            v = [x for x in v if (top(x) in FIRST or '/' not in x['p'] and not x['d']) == (part == 'first')]
        return 200, {'ok': True, 'items': v[:LIM], 'more': len(v) > LIM}
    def vone(s, spec, rel):
        """one entry of a virtual folder: {'d', 's', 'm'}, or None"""
        for name, o in (spec.get('virtual') or {}).items():
            n, per, m = o['files'], o.get('per', 0), o.get('m', 1794646800000)
            if rel == name: return {'d': 1, 's': 0, 'm': m}
            if not rel.startswith(name + '/'): continue
            x = re.fullmatch(r'(?:part-(\d{4}))?/?(?:file(\d{6})\.txt)?', rel[len(name) + 1:])
            if not x or bool(per) != bool(x[1]) or (x[1] and int(x[1]) * per >= n) or (x[2] and (int(x[2]) >= n or per and int(x[2]) // per != int(x[1]))): return None
            return {'d': 0, 's': 100 + int(x[2]) % 900, 'm': m} if x[2] else {'d': 1, 's': 0, 'm': m}
        return None
    def list1(s, acct, rel, nodot, spec):
        root = os.path.join(s.D, 'dh', acct); top = rel.split('/')[0]; vs = spec.get('virtual') or {}
        if rel and top in vs:
            v = s.vone(spec, rel); o = vs[top]; n, per = o['files'], o.get('per', 0)
            if not v or not v['d']: return 404, {'ok': False, 'error': 'no such folder'}
            if per and rel == top: ns = ['part-%04d' % k for k in range((n + per - 1) // per)]
            else: a = int(rel[-4:]) * per if per else 0; ns = ['file%06d.txt' % i for i in range(a, min(n, a + per) if per else n)]
            it = [dict(s.vone(spec, rel + '/' + x), p=rel + '/' + x, v='v') for x in ns]
        else:
            if not os.path.isdir(os.path.join(root, rel)) or rel.endswith('.locked'): return 404, {'ok': False, 'error': 'no such folder'}
            it = [s.ent(os.path.join(root, rel, x), rel + '/' + x if rel else x) for x in os.listdir(os.path.join(root, rel)) if not (nodot and x.startswith('.')) and not os.path.islink(os.path.join(root, rel, x))]
            if not rel: it += [dict(s.vone(spec, x), p=x, v='d') for x in vs]
        return 200, dict({'ok': True, 'items': it[:LIM], 'more': len(it) > LIM}, **({'total': len(it)} if len(it) > LIM else {}))
    def handle(s, m, w, q, b):
        """(code, answer), (code, bytes), or None when it is not one of these (home/read, write... are then same_rd.py's disk_home)"""
        spec = s.spec()
        if w in ('home/tree', 'home/list', 'home/stat'):
            acct = re.sub(r'[^A-Za-z0-9-]', '', q1(q, 'acct')); rel = q1(q, 'path'); part = q1(q, 'part')
            if not acct: return 400, {'ok': False, 'error': 'bad account'}
            if rel in (spec.get('slow') or {}): time.sleep(spec['slow'][rel])
            if spec.get('locked'): return 423, {'ok': False, 'error': "the account's folder is locked"}
            if rel.startswith('/') or any(x in ('', '.', '..') for x in rel.split('/')) and rel: return 400, {'ok': False, 'error': 'bad path'}
            if part not in ('', 'first', 'rest') or part and rel: return 400, {'ok': False, 'error': "part is first or rest, of the whole folder's tree"}
            if part and w == 'home/list': return 400, {'ok': False, 'error': "part is first or rest, of the whole folder's tree"}
            if w == 'home/stat':
                f = os.path.join(s.D, 'dh', acct, rel); v = s.vone(spec, rel)
                if not rel: return 400, {'ok': False, 'error': 'no file'}
                c, o = (200, {'ok': True, 'item': dict(v, p=rel, v='v')}) if v else (200, {'ok': True, 'item': s.ent(f, rel)}) if os.path.exists(f) and not os.path.islink(f) else (404, {'ok': False, 'error': 'not found'})
            else: c, o = s.tree(acct, rel, part, q1(q, 'nodot') == '1', spec) if w == 'home/tree' else s.list1(acct, rel, q1(q, 'nodot') == '1', spec)
            t = json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode('utf-8', 'surrogateescape'); return c, t[:len(t) * 2 // 3] if spec.get('cut') else t   # (a name's own bytes, whatever they are, as rudolfd's sjson writes them)
        if w == 'lsync' and m == 'GET' and spec.get('lsfail'): return 503, {'ok': False, 'error': 'busy'}   # (a record of the page's storage that cannot be read now)
        if w.startswith('idbm/'):
            d = os.path.join(s.D, 'idbm'); os.makedirs(d, exist_ok=True); f = q1(q, 'f'); what = w[5:]
            if what in ('meta', 'list'):
                it = [x[:16] for x in sorted(os.listdir(d)) if x.endswith('.json')]
                return 200, dict({'ok': True, 'gen': s.gen, 'ready': os.path.exists(os.path.join(d, 'ready')), 'count': len(it)}, **({'items': it} if what == 'list' else {}))
            if what == 'ready': open(os.path.join(d, 'ready'), 'w').close(); return 200, {'ok': True, 'message': 'ready'}
            if not re.fullmatch(r'[0-9a-f]{16}', f): return 400, {'ok': False, 'error': 'bad record'}
            p = os.path.join(d, f + '.json')
            if what == 'get':
                try: return 200, open(p, 'rb').read()
                except OSError: return 404, {'ok': False, 'error': 'no such record'}
            if m != 'POST': return 400, {'ok': False, 'error': 'use POST'}
            if what == 'put': open(p + '.t', 'wb').write(b); os.replace(p + '.t', p)
            elif what == 'del' and os.path.exists(p): os.unlink(p)
            s.gen += 1; return 200, {'ok': True, 'gen': s.gen}
        if spec.get('hid') and w.startswith('fs/') and w not in ('fs/watch', 'fs/perm'):   # (1.6.5 Part 18, item 1: hidden files and hidden folders, answered as hid_rd.py does; "hidfail": why fs/list?all=1 cannot; "hidslow": seconds it takes)
            if s.hid is None: from hid_rd import XHid; s.hid = XHid(s.D)
            s.hid.fail, s.hid.late = spec.get('hidfail'), spec.get('hidslow') or 0; r = s.hid.handle(m, w, q, b)
            if w == 'fs/list' and r and r[0] == 200 and spec.get('hidraw'): r[1]['items'] += spec['hidraw']   # (what no disk holds, said all the same)
            return r
        if w == 'dl/space' and 'space' in spec: return 200, dict({'ok': True}, **spec['space'])
        if w == 'disks' and 'disks' in spec: return 200, {'ok': True, 'disks': spec['disks']}
        if w == 'discs' and 'discs' in spec: return 200, {'ok': True, 'drives': spec['discs']}
        return None
