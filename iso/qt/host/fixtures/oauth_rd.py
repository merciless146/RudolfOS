# 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, step 3): a stand-in for rudolfd's oauth and oauth/own, for the page's tests (ownid165_t.js in
# Chromium, on Lite and on Native): answered as rudolfd-oauth.inc and its keeper do, with their words (ownid165_t.js checks that each is still
# in the .inc). The real requests have their own host test, oauth165_t.sh. The test sets what there is (POST test/oauth, JSON): "who", "own"
# {service: ID, "" (one that does not open), null}, "used" (the number answered), "fail" (why the next oauth/own fails), "reset". GET test/oauth: it, with
# "calls": [method, request, query, body].
import json, re, threading
from urllib.parse import parse_qs
LOCK = threading.RLock()
FORM = {'google': r'[a-z0-9-]{7,}\.apps\.googleusercontent\.com', 'microsoft': r'[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}', 'dropbox': r'[a-z0-9]{8,40}'}
WHY = {'nobody': (403, 'Sign in to an account of this computer first.'), 'badid': (400, 'That is not an ID of this service.'),
       'badsecret': (400, 'The client secret that belongs to this ID is missing, or is not one.'), 'nosecret': (400, 'This service wants no secret from an app on a computer: leave it out.'),
       'keyring': (500, "The sign-in could not be kept in this account's keyring."), 'locked': (423, 'The screen is locked.')}
class OAuth:
    def __init__(s): s.reset()
    def reset(s): s.S = {'who': 'account', 'own': {}, 'used': 0, 'fail': None}; s.calls = []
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
            if w == 'oauth' and m == 'GET':
                return 200, {'ok': True, 'who': s.S['who'], 'services': [{'id': i, 'mail': i != 'dropbox', 'ready': bool(s.S['own'].get(i)), 'own': s.S['own'].get(i)} for i in FORM] if on else [], 'signins': []}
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
