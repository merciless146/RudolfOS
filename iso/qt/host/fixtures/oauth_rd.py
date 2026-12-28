# 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, step 3): a stand-in for rudolfd's oauth and oauth/own, for the page's tests (ownid165_t.js in
# Chromium, on Lite and on Native): answered as rudolfd-oauth.inc and its keeper do, with their words (ownid165_t.js checks that each is still
# in the .inc). (Step 4) and for the sign-in itself (signin165_t.js): oauth/start, wait, keep, cancel, remove, oauth?offer=1.
# The real requests have their own host test, oauth165_t.sh. The test sets what there is (POST test/oauth, JSON): "who", "own"
# {service: ID, "" (one that does not open), null}, "used" (the number answered), "fail" (why the next oauth/own, start or keep fails), "offer"
# ["files", "mail"], "ready" [the services Rudolf OS has an ID with], "signins" [as GET oauth lists them], "now" {what the sign-in under way says: state, name, why},
# "back" (what oauth/remove answers), "reset". GET test/oauth: it, with
# "calls": [method, request, query, body].
import json, re, threading
from urllib.parse import parse_qs
LOCK = threading.RLock()
FORM = {'google': r'[a-z0-9-]{7,}\.apps\.googleusercontent\.com', 'microsoft': r'[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}', 'dropbox': r'[a-z0-9]{8,40}'}
WHY = {'nobody': (403, 'Sign in to an account of this computer first.'), 'badid': (400, 'That is not an ID of this service.'),
       'badsecret': (400, 'The client secret that belongs to this ID is missing, or is not one.'), 'nosecret': (400, 'This service wants no secret from an app on a computer: leave it out.'),
       'keyring': (500, "The sign-in could not be kept in this account's keyring."), 'locked': (423, 'The screen is locked.'),
       'noid': (409, 'Rudolf OS is not registered with this service yet.'), 'unused': (409, 'Nothing in this version of Rudolf OS uses this sign-in yet.'),
       'busy': (409, 'Another sign-in is waiting for its answer: finish or cancel it first.'), 'port': (409, "Another program holds the port the sign-in's answer comes to (905)."),
       'full': (409, 'This account has as many sign-ins as it may: disconnect one first.'), 'expired': (410, 'This sign-in is over: start it again.'), 'notfound': (404, 'This account has no such sign-in.')}
class OAuth:
    def __init__(s): s.reset()
    def reset(s): s.S = {'who': 'account', 'own': {}, 'used': 0, 'fail': None, 'offer': ['files', 'mail'], 'ready': [], 'signins': [], 'now': None, 'back': 'given'}; s.calls = []
    def test(s, m, b):
        with LOCK:
            if m == 'POST':
                o = json.loads(b or b'{}')
                if o.pop('reset', None): s.reset()
                s.S.update(o)
            return 200, dict(s.S, ok=True, calls=s.calls)
    def err(s, w): c, t = WHY[w]; return c, {'ok': False, 'error': t, 'why': w}
    def handle(s, m, w, q, b):
        with LOCK:
            s.calls.append([m, w, q, (b or b'').decode('utf-8', 'replace')]); on = s.S['who'] == 'account'
            if w == 'oauth' and m == 'GET' and 'offer' in parse_qs(q): return 200, {'ok': True, 'offer': s.S['offer']}
            if w == 'oauth' and m == 'GET':
                return 200, {'ok': True, 'who': s.S['who'], 'services': [{'id': i, 'mail': i != 'dropbox', 'ready': bool(s.S['own'].get(i)) or (s.S['own'].get(i) is None and i in s.S['ready']), 'own': s.S['own'].get(i)} for i in FORM] if on else [], 'signins': s.S['signins'] if on else [], 'offer': s.S['offer']}
            if w in ('oauth/start', 'oauth/wait', 'oauth/keep', 'oauth/cancel', 'oauth/remove'): return s.signin(m, w[6:], parse_qs(q), on)
            if w != 'oauth/own' or m != 'POST': return 404, {'ok': False, 'error': 'unknown sign-in request'}
            v = (parse_qs(q).get('service') or [''])[0]
            if v not in FORM: return 400, {'ok': False, 'error': 'service=google|microsoft|dropbox'}
            if not on: return s.err('nobody')
            if s.S['fail']: f, s.S['fail'] = s.S['fail'], None; return s.err(f)
            i, x = ((b or b'').decode().split('\n') + ['', ''])[:2]; i, x = i.strip(), x.strip()
            if i or x:
                if not re.fullmatch(FORM[v], i): return s.err('badid')
                if v == 'google' and len(x) < 8: return s.err('badsecret')
                if v != 'google' and x: return s.err('nosecret')
            s.S['own'][v] = i or None; return 200, {'ok': True, 'own': bool(i), 'used': s.S['used']}
    N, W = '0123456789abcdef' * 2, 'fedcba9876543210' * 2
    def signin(s, m, w, q, on):
        if (m == 'GET') != (w == 'wait'): return 405, {'ok': False, 'error': 'use ' + ('GET' if w == 'wait' else 'POST')}
        if not on: return s.err('nobody')
        g = lambda k: (q.get(k) or [''])[0]
        if s.S['fail'] and w in ('start', 'keep'): f, s.S['fail'] = s.S['fail'], None; return s.err(f)
        if w == 'start':
            v, u = g('service'), g('use')
            if v not in FORM or u not in ('files', 'mail') or (v == 'dropbox' and u == 'mail'): return 400, {'ok': False, 'error': 'service=google|microsoft|dropbox&use=files|mail (Dropbox: files)'}
            if u not in s.S['offer']: return s.err('unused')
            if s.S['now'] and s.S['now']['state'] in ('waiting', 'ask'): return s.err('busy')
            if not s.S['own'].get(v) and v not in s.S['ready']: return s.err('noid')
            s.S['now'] = {'service': v, 'use': u, 'state': 'waiting'}
            return 200, {'ok': True, 'open': s.S.get('open') or 'http://%s:905/begin/%s' % ('127.0.0.1' if v == 'google' else 'localhost', s.N), 'wait': s.W}
        if w == 'remove':
            if g('id') not in [i['id'] for i in s.S['signins']]: return s.err('notfound')
            s.S['signins'] = [i for i in s.S['signins'] if i['id'] != g('id')]; return 200, {'ok': True, 'back': s.S['back']}
        n = s.S['now']
        if g('wait') != s.W or not n: return s.err('expired')
        if w == 'wait': return 200, dict({k: v for k, v in n.items() if k != 'name' or n['state'] == 'ask'}, ok=True)
        if w == 'cancel': n['state'] = 'cancelled'; return 200, {'ok': True}
        n['state'] = 'kept'; i = {'id': '%016x' % (len(s.S['signins']) + 1), 'service': n['service'], 'use': n['use'], 'name': n.get('name', ''), 'own': bool(s.S['own'].get(n['service'])), 'state': 'ok'}
        s.S['signins'] = s.S['signins'] + [i]; return 200, {'ok': True}
