# 1.6.4 (docs/plan-1.6.4.md Part 23, item 8): a stand-in for rudolfd's share/* requests for the pages' tests
# (iso/qt/shell2/sharepages164_t.js in Chromium, on Lite and on Native). It answers as iso/sys/rudolfd-smb.inc and
# iso/sys/rudolf-smb.c do, in its words, with the network ask, public mark, fresh grants (enforced by same_rd.py), password,
# computer name and only-these-computers list. The test sets state with POST test/sharepages (JSON laid over the state) and
# reads it back with the calls: each call has its method, request, query and body, with a password masked (never kept).
import hashlib, json, re, threading
from urllib.parse import parse_qs as _pq, unquote
LOCK = threading.Lock()
BAD_LOGINS = ['root', 'nobody', 'guest', 'admin', 'administrator', 'rudolf', 'rudolf-smb', 'daemon', 'bin', 'sys']
BAD_SHARES = ['global', 'homes', 'printers', 'print$', 'ipc$']
ASK = 'Is this a private network (your home or work), where the other computers are ones you trust? Sharing is never on a public network.'
PUBLIC = 'This network is marked public: folders are never shared on it. Mark it private in Settings if it is your home or work network.'
NOPW = 'set a share password first: the other computer signs in with it'
NONET = 'this computer is not on a network it can tell: the list is a network\'s own'
def words():
    return [ASK, PUBLIC, NOPW, NONET, 'a share password is 8 to 127 characters, on one line',
            'that password cannot be used (8 to 127 characters, no control characters)',
            'a share name is 1 to 40 letters, digits, spaces, _ or -, not starting or ending with a space',
            'a share is NAME, FOLDER, RW, GUEST', 'a name and 1 to 16 folders are needed',
            'a computer\'s hardware address (aa:bb:cc:dd:ee:ff) and a name of 40 characters at most',
            'at most 32 computers on one network\'s list', 'a computer\'s hardware address',
            'private, public or forget', 'This computer is not connected to a network.',
            'This computer is not connected to a network.']
def name_ok(n):
    return bool(re.fullmatch(r'[a-z0-9._-]{1,32}', n or '')) and n not in BAD_LOGINS and n[0] not in '.-'
def sharename_ok(n):
    return bool(n) and 1 <= len(n) <= 40 and n[0] != ' ' and n[-1] != ' ' and re.fullmatch(r'[A-Za-z0-9 _-]+', n or '') and n.lower() not in BAD_SHARES
def rel_ok(r):
    if not r or len(r) > 400 or r[0] == '/' or r[-1] == '/' or '//' in r or '.' in r: return False
    return all(c >= ' ' and c not in '\\%"	' for c in r)
def pw_ok(p):
    return 8 <= len(p) <= 127 and not any(ord(c) < 0x20 or ord(c) == 0x7f for c in p)
def host_ok(h):
    return bool(re.fullmatch(r'[A-Za-z0-9](?:[A-Za-z0-9-]{0,13}[A-Za-z0-9])?', h or ''))
class SharePages:
    def __init__(s):
        s.S = s.defaults(); s.calls = []; s.pw_hash = None
    def defaults(s):
        return {'running': False, 'paused': False, 'password': False, 'stopon': 'signout', 'shares': [],
                'user': '', 'iface': 'wlan0', 'addr': '192.168.1.50', 'network': 'HomeNet', 'profile': '',
                'connected': True, 'computer': 'Rudolf-A1B2', 'computer_chosen': False,
                'allow_mode': 'any', 'computers': [], 'seen': [{'mac': 'aa:bb:cc:dd:ee:01', 'ip': '192.168.1.20'},
                                                                {'mac': 'aa:bb:cc:dd:ee:02', 'ip': '192.168.1.21'}]}
    def served(s):
        return {'ok': True, 'running': s.S['running'], 'paused': s.S['paused'], 'password': s.S['password'],
                'stopon': s.S['stopon'],
                'shares': [dict(x) for x in s.S['shares']],
                'user': s.S['user'], 'iface': s.S['iface'], 'addr': s.S['addr'], 'network': s.S['network'],
                'computer': s.S['computer']}
    def log(s, m, a, q, b):
        e = {'m': m, 'a': a, 'q': q}
        raw = (b or b'').decode('utf-8', 'replace')
        if a == 'share/password':
            e['pw'] = True; e['pwlen'] = len(raw); e['body'] = '<password>'
        elif a == 'share/serve':
            ls = []
            for l in raw.split('\n'):
                if l.startswith('password '):
                    e['pw'] = True; e['pwlen'] = len(l) - 9; ls.append('password <redacted>')
                else: ls.append(l)
            e['lines'] = ls; e['body'] = '\n'.join(ls)
        else:
            e['body'] = raw
        s.calls.append(e)
    def err(s, c, m, **k):
        return c, dict({'ok': False, 'error': m}, **k)
    def allow_out(s):
        return {'ok': True, 'network': s.S['network'], 'mode': s.S['allow_mode'],
                'computers': [dict(x) for x in s.S['computers']], 'seen': [dict(x) for x in s.S['seen']]}
    def test(s, m, b):
        with LOCK:
            if m == 'POST':
                o = json.loads(b or b'{}')
                if o.get('reset'): s.S = s.defaults(); s.calls = []; s.pw_hash = None
                for k, v in o.items():
                    if k in ('reset', 'calls'): continue
                    if k == 'adminpw': continue
                    if k in s.S: s.S[k] = v
                if o.get('password'): s.S['password'] = True
                if o.get('computer'):
                    s.S['computer'] = o['computer']; s.S['computer_chosen'] = True
                if o.get('profile') is not None: s.S['profile'] = o['profile']
            return 200, dict(s.S, ok=True, calls=s.calls, seen=s.S['seen'])
    def handle(s, m, w, q, b):
        with LOCK:
            if w == 'share/served':
                if m != 'GET': return s.err(400, 'use GET')
                return 200, s.served()
            if w == 'share/unserve':
                if m != 'POST': return s.err(400, 'use POST')
                s.log(m, w, q, b)
                s.S.update(running=False, paused=False, shares=[], user='')
                return 200, s.served()
            if w == 'share/stopon':
                if m == 'POST':
                    v = (_pq(q).get('v') or [''])[0]
                    if v not in ('signout', 'lock'): return s.err(400, 'signout or lock')
                    s.log(m, w, q, b); s.S['stopon'] = v
                    return 200, {'ok': True, 'stopon': v}
                return 200, {'ok': True, 'stopon': s.S['stopon']}
            if w == 'share/network':
                if m == 'POST':
                    v = (_pq(q).get('v') or [''])[0]
                    if v not in ('private', 'public', 'forget'): return s.err(400, 'private, public or forget')
                    s.log(m, w, q, b)
                    if not s.S['connected']: return s.err(409, 'this computer cannot tell which network it is on')
                    if v == 'private': s.S['profile'] = 'private'
                    elif v == 'public':
                        s.S['profile'] = 'public'; s.S.update(running=False, paused=False, shares=[], user='')
                    else:
                        s.S['profile'] = ''; s.S.update(running=False, paused=False, shares=[], user='')
                return 200, {'ok': True, 'connected': s.S['connected'], 'iface': s.S['iface'] if s.S['connected'] else '',
                             'name': s.S['network'] if s.S['connected'] else '', 'profile': s.S['profile'] if s.S['connected'] else ''}
            if w == 'share/computer':
                if m == 'POST':
                    s.log(m, w, q, b); v = (b or b'').decode('utf-8', 'replace')
                    if not v:
                        s.S['computer'] = 'Rudolf-A1B2'; s.S['computer_chosen'] = False
                    elif not host_ok(v): return s.err(400, 'a computer name is 1 to 15 letters, digits and inner hyphens')
                    else: s.S['computer'] = v; s.S['computer_chosen'] = True
                    return 200, {'ok': True, 'computer': s.S['computer'], 'chosen': s.S['computer_chosen']}
                return 200, {'ok': True, 'computer': s.S['computer'], 'chosen': s.S['computer_chosen']}
            if w == 'share/allow' or w.startswith('share/allow/'):
                if w.startswith('share/allow/') and m != 'POST': return s.err(400, 'use POST')
                if m == 'POST': s.log(m, w, q, b)
                if w == 'share/allow/only': s.S['allow_mode'] = 'only'
                elif w == 'share/allow/any': s.S['allow_mode'] = 'any'
                elif w == 'share/allow/add':
                    raw = (b or b'').decode('utf-8', 'replace')
                    mac, _, lab = raw.partition('\t')
                    mac = mac.lower()
                    if not re.fullmatch(r'(?:[0-9a-f]{2}:){5}[0-9a-f]{2}', mac) or len(lab) > 40 or any(ord(c) < 0x20 or ord(c) == 0x7f for c in lab):
                        return s.err(400, 'a computer\'s hardware address (aa:bb:cc:dd:ee:ff) and a name of 40 characters at most')
                    if len(s.S['computers']) >= 32: return s.err(409, 'at most 32 computers on one network\'s list')
                    cur = [x for x in s.S['computers'] if x['mac'] != mac]
                    cur.append({'mac': mac, 'label': lab}); s.S['computers'] = cur
                elif w == 'share/allow/remove':
                    mac = (_pq(q).get('mac') or [''])[0].lower()
                    if not re.fullmatch(r'(?:[0-9a-f]{2}:){5}[0-9a-f]{2}', mac): return s.err(400, 'a computer\'s hardware address')
                    s.S['computers'] = [x for x in s.S['computers'] if x['mac'] != mac]
                elif w.startswith('share/allow/'): return s.err(404, 'no such request')
                return 200, s.allow_out()
            if w == 'share/password':
                if m != 'POST': return s.err(400, 'use POST')
                raw = (b or b'').decode('utf-8', 'replace')
                s.log(m, w, q, b)
                if '\n' in raw or not pw_ok(raw): return s.err(400, 'that password cannot be used (8 to 127 characters, no control characters)')
                s.S['password'] = True; s.pw_hash = hashlib.sha256(raw.encode()).hexdigest()
                return 200, s.served()
            if w == 'share/serve':
                if m != 'POST': return s.err(400, 'use POST')
                raw = (b or b'').decode('utf-8', 'replace')
                s.log(m, w, q, b)
                lines = raw.split('\n') if raw else []
                name = ''; pw = ''; shares = []; answer = ''
                for l in lines:
                    if l.startswith('name '): name = l[5:]
                    elif l.startswith('password '): pw = l[9:]
                    elif l.startswith('network '):
                        if l[8:] in ('private', 'public'): answer = l[8:]
                    elif l.startswith('share '):
                        f = l[6:].split('\t')
                        if len(f) != 4 or not rel_ok(f[1]) or len(f[0]) > 40 or f[2] not in ('0', '1') or f[3] not in ('0', '1'):
                            return s.err(400, 'a share is NAME, FOLDER, RW, GUEST')
                        shares.append({'name': f[0], 'path': f[1], 'rw': f[2] == '1' and f[3] == '0', 'guest': f[3] == '1'})
                    elif l: return s.err(400, 'a share is NAME, FOLDER, RW, GUEST')
                if not name or not name_ok(name): return s.err(400, 'that name cannot be used')
                if not shares or len(shares) > 16: return s.err(400, 'a name and 1 to 16 folders are needed')
                for sh in shares:
                    if not sharename_ok(sh['name']): return s.err(400, 'a share name is 1 to 40 letters, digits, spaces, _ or -, not starting or ending with a space')
                if not s.S['connected']: return s.err(409, 'This computer is not connected to a network.')
                prof = s.S['profile']
                if not prof and answer:
                    s.S['profile'] = prof = answer
                if not prof:
                    return 409, {'ok': False, 'ask': 'network', 'network': s.S['network'], 'error': ASK}
                if prof != 'private':
                    return 409, {'ok': False, 'public': True, 'network': s.S['network'], 'error': PUBLIC}
                if pw:
                    if not pw_ok(pw): return s.err(400, 'that share password cannot be used (8 to 127 characters)')
                    s.S['password'] = True; s.pw_hash = hashlib.sha256(pw.encode()).hexdigest()
                guestonly = all(x['guest'] for x in shares)
                if not guestonly and not s.S['password']:
                    return s.err(409, 'set a share password first: the other computer signs in with it')
                s.S.update(running=True, paused=False, shares=shares, user=name)
                return 200, s.served()
            if w.startswith('share/'): return s.err(404, 'no such request')
            return None
