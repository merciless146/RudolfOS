#!/usr/bin/env python3
# 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b): a stand-in for Google's, Microsoft's and Dropbox's sign-in, for oauth165_t.sh. It behaves as
# each of the three says it does (the plan's table), under their own names (the test's /etc/hosts sends them here, in a network of its own):
#   Google     any path and port on 127.0.0.1 or [::1]; a secret wanted when the ID has one; iss in the answer; permissions may be left out
#   Microsoft  the exact return address, a secret refused (AADSTS700025), a code lasts 60 s, a new renewal token at every renewal, no giving back
#   Both       an http return address on localhost alone (Microsoft's form refuses 127.0.0.1 with http, Dropbox's rule names no other)
#   Dropbox    the exact return address, the token only with token_access_type=offline, revoke and who-is-it with no body and no Content-Type
# Every request that is not as the service wants it is refused, so a mistake of rudolf-oauth's shows here.
#   oauthserver.py PORT CERT KEY CTLPORT DIR      CTL (plain http, 127.0.0.1): /mode?S=MODE, /log, /issued, /live, /kill, /calls
# DIR/log: what was asked (never a token). Nothing of it is real: no account, ID or token of any service.
import base64, hashlib, http.server, json, os, secrets, signal, socketserver, ssl, sys, threading, time, urllib.parse as U
PORT, CERT, KEY, CTL, DIR = int(sys.argv[1]), sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5]
CLIENTS = {'google': ('test-google-id.apps.example', 'test-google-notsecret'), 'microsoft': ('00000000-1111-2222-3333-444444444444', None), 'dropbox': ('testdropboxkey', None)}
# and an app a person registered themselves with each ("Use my own ID"): another ID, another secret
OWN = {'google': ('123456789012-own0own0own0.apps.googleusercontent.com', 'own-google-notsecret'), 'microsoft': ('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', None), 'dropbox': ('ownkey0dropbox1', None)}
EXACT = {'microsoft': 'http://localhost:905/signin/microsoft', 'dropbox': 'http://localhost:905/signin/dropbox'}
SCOPE = {'google': {'openid', 'email', 'https://www.googleapis.com/auth/drive', 'https://mail.google.com/'},
         'microsoft': {'openid', 'email', 'profile', 'offline_access', 'https://graph.microsoft.com/Files.ReadWrite', 'https://outlook.office.com/IMAP.AccessAsUser.All', 'https://outlook.office.com/SMTP.Send'},
         'dropbox': {'account_info.read', 'files.metadata.read', 'files.metadata.write', 'files.content.read', 'files.content.write'}}
TID = '9188040d-6c67-4c5b-b112-36a304b66dad'
MODE, CODES, REFRESH, ACCESS, ISSUED, LOG, LOCK = {}, {}, {}, {}, [], [], threading.RLock()
WHO = {'name': 'ann@example.org', 'sub': '987654321012'}

def tok(kind):
    t = kind + '-' + secrets.token_urlsafe(700 if kind == 'msrt' else 40); ISSUED.append(t); return t
def b64(b): return base64.urlsafe_b64encode(b).rstrip(b'=').decode()
def mode(s): return MODE.get(s, '')
def log(s):
    with LOCK: LOG.append(s); open(DIR + '/log', 'a').write(s + '\n')

def id_token(s, nonce, cid):
    m = mode(s); now = int(time.time())
    c = {'iss': 'https://accounts.google.com' if s == 'google' else f'https://login.microsoftonline.com/{TID}/v2.0', 'aud': cid, 'exp': now + 3600, 'nonce': nonce, 'sub': WHO['sub'], 'email': WHO['name']}
    if s == 'microsoft': c['tid'] = TID; c['preferred_username'] = WHO['name']
    if m == 'badnonce': c['nonce'] = 'x' * 64
    if m == 'badaud': c['aud'] = 'somebody-else'
    if m == 'badiss': c['iss'] = 'https://accounts.example.org'
    if m == 'badtid': c['tid'] = '00000000-6c67-4c5b-b112-36a304b66dad'
    if m == 'oldid': c['exp'] = now - 4000
    if m == 'badname': c['email'] = 'ann\u202e@example.org'
    if m == 'twice': return b64(b'{}') + '.' + b64((json.dumps(c)[:-1] + ',"sub":"another"}').encode()) + '.c2ln'
    return b64(b'{"alg":"none"}') + '.' + b64(json.dumps(c).encode()) + '.c2ln'

# (a password typed at the service, for the engines' test: Oracle's own password manager must not see it there: W.; /pwpage: the same form with no sign-in, where it does)
PWFORM = '<form onsubmit="return false"><input type=email value="ann@example.org"><input type=password value="typed-at-the-service"><button>Sign in</button></form>'
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def out(self, st, body, ct='application/json', head=()):
        b = body if isinstance(body, bytes) else (body if isinstance(body, str) else json.dumps(body)).encode()
        self.send_response(st); self.send_header('Content-Type', ct); self.send_header('Content-Length', str(len(b)))
        for k, v in head: self.send_header(k, v)
        self.end_headers(); self.wfile.write(b)
    def bad(self, e, d='', st=400): log(f'  refused: {e} {d}'); self.out(st, {'error': e, 'error_description': d})
    def do_GET(self):
        h = self.headers.get('Host', ''); u = U.urlsplit(self.path); q = U.parse_qs(u.query, keep_blank_values=True)
        s = {('accounts.google.com', '/o/oauth2/v2/auth'): 'google', ('login.microsoftonline.com', '/common/oauth2/v2.0/authorize'): 'microsoft', ('www.dropbox.com', '/oauth2/authorize'): 'dropbox'}.get((h, u.path))
        if u.path == '/pwpage': return self.out(200, '<!DOCTYPE html><title>Stand-in</title>' + PWFORM + '<script>setTimeout(()=>document.forms[0].requestSubmit(),900)</script>', 'text/html')
        if not s: log(f'GET {h}{u.path} ?'); return self.out(404, {'error': 'notfound'})
        g = lambda k: q.get(k, [''])[0]; m = mode(s); log(f'GET {h}{u.path} client={"own" if g("client_id") == OWN[s][0] else "ours"} scope={g("scope")} prompt={g("prompt")} ref={self.headers.get("Referer", "")}')
        ru = g('redirect_uri'); p = U.urlsplit(ru); why = None
        if any(len(v) > 1 for v in q.values()): why = 'a parameter twice'
        elif g('client_id') not in (CLIENTS[s][0], OWN[s][0]): why = 'client_id'
        elif g('response_type') != 'code': why = 'response_type'
        elif ru != EXACT[s] if s in EXACT else p.scheme != 'http' or p.hostname not in ('127.0.0.1', '::1'): why = 'redirect_uri'
        elif g('code_challenge_method') != 'S256' or len(g('code_challenge')) != 43: why = 'code_challenge'
        elif len(g('state')) < 32: why = 'state'
        elif not set(g('scope').split()) or not set(g('scope').split()) <= SCOPE[s]: why = 'scope'
        elif s != 'dropbox' and len(g('nonce')) < 32: why = 'nonce'
        if why: log('  refused: ' + why); return self.out(400, 'refused: ' + why, 'text/plain')
        code = 'co/de+' + secrets.token_urlsafe(24 if s != 'microsoft' else 900)
        with LOCK: CODES[code] = dict(s=s, cid=g('client_id'), ru=ru, ch=g('code_challenge'), scope=g('scope'), nonce=g('nonce'), t=time.time(), offline=g('token_access_type') == 'offline' or s != 'dropbox', used=False); ISSUED.append(code)
        a = {'code': code, 'state': g('state')}
        if s == 'google': a.update(iss='https://accounts.google.com', scope=g('scope'), authuser='0', prompt='consent')
        if s == 'microsoft': a['session_state'] = secrets.token_hex(16)
        if m == 'no': a = {'error': 'access_denied', 'state': g('state')}
        if m == 'serr': a = {'error': 'server_error', 'error_description': '<script>x</script>', 'state': g('state')}
        yes = ru + '?' + U.urlencode(a)
        if m == 'page':   # (a page with a button, as a person sees it; it presses it itself, for the engines' test)
            return self.out(200, '<!DOCTYPE html><title>Stand-in</title>' + PWFORM + '<a id=yes href="' + yes.replace('&', '&amp;') + '">Allow</a><script>setTimeout(()=>document.forms[0].requestSubmit(),900);setTimeout(()=>document.getElementById("yes").click(),1300)</script>', 'text/html')
        self.out(302, '', 'text/html', [('Location', yes)])
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0); body = self.rfile.read(n).decode('latin1'); h = self.headers.get('Host', ''); u = U.urlsplit(self.path); ct = self.headers.get('Content-Type')
        f = {k: v[0] for k, v in U.parse_qs(body, keep_blank_values=True).items()}; bear = (self.headers.get('Authorization') or '').replace('Bearer ', '')
        w = {('oauth2.googleapis.com', '/token'): ('google', 'token'), ('oauth2.googleapis.com', '/revoke'): ('google', 'revoke'), ('login.microsoftonline.com', '/common/oauth2/v2.0/token'): ('microsoft', 'token'),
             ('api.dropboxapi.com', '/oauth2/token'): ('dropbox', 'token'), ('api.dropboxapi.com', '/2/auth/token/revoke'): ('dropbox', 'revoke'), ('api.dropboxapi.com', '/2/users/get_current_account'): ('dropbox', 'who')}.get((h, u.path))
        if not w or u.query: log(f'POST {h}{u.path} ?'); return self.out(404, {'error': 'notfound'})
        s, what = w; m = mode(s); log(f'POST {s} {what} {f.get("grant_type", "")} {",".join(sorted(f))}')
        if what == 'token': return self.token(s, m, f, ct)
        if s == 'dropbox' and (ct or body): return self.bad('content', f'{ct} {len(body)}')
        if m == 'down': return self.out(503, 'no')
        if what == 'who':
            if bear not in ACCESS: return self.bad('expired_access_token', st=401)
            return self.out(200, {'account_id': 'dbid:' + WHO['sub'], 'name': {'display_name': 'Ann', 'email': 'not-this@example.org'}, 'email': WHO['name'], 'team': {'account_id': 'no'}})
        with LOCK:
            if s == 'dropbox':
                r = ACCESS.pop(bear, None)
                if r is None: return self.bad('expired_access_token', st=401)
                REFRESH.pop(r, None); return self.out(200, 'null')
            r = f.get('token', ''); r = ACCESS.get(r, r)
            if r not in REFRESH: return self.bad('invalid_token')
            who = REFRESH[r]['s'], REFRESH[r]['cid'], REFRESH[r]['sub']
            for k in [k for k, v in REFRESH.items() if (v['s'], v['cid'], v['sub']) == who]: REFRESH.pop(k)   # (Google: all of this app's for that person)
        self.out(200, '{}')
    def token(self, s, m, f, ct):
        if (ct or '').split(';')[0] != 'application/x-www-form-urlencoded': return self.bad('invalid_request', 'content type')
        if m == 'drop': self.close_connection = True; self.connection.close(); return
        if m == 'down': return self.out(503, '<html>no', 'text/html')
        if m == 'garbage': return self.out(200, '{"access_token":"x", oops')
        if m == 'huge': return self.out(200, '{"a":"' + 'x' * 300000 + '"}')
        if m == 'deep': return self.out(200, '{"a":' + '[' * 5000 + ']' * 5000 + '}')
        if m == 'redirect': return self.out(307, '', head=[('Location', 'https://evil.example/take')])
        if m == 'slow': time.sleep(4)
        cid, sec = OWN[s] if f.get('client_id') == OWN[s][0] else CLIENTS[s]
        if s == 'google' and cid == OWN[s][0] and MODE.get('ownsecret'): sec = MODE['ownsecret']   # (made anew at Google: the old one is no good any more)
        if f.get('client_id') != cid: return self.bad('invalid_client', st=401)
        if s == 'microsoft' and 'client_secret' in f: return self.bad('invalid_client', "AADSTS700025: Client is public so neither 'client_assertion' nor 'client_secret' should be presented.", 401)
        if s == 'google' and f.get('client_secret') != sec: return self.bad('invalid_client', st=401)
        g = f.get('grant_type')
        if g == 'authorization_code':
            with LOCK:
                c = CODES.get(f.get('code', ''))
                if not c or c['used'] or c['s'] != s or c['cid'] != cid or time.time() - c['t'] > 60: return self.bad('invalid_grant', 'code')
                c['used'] = True
            v = f.get('code_verifier', '')
            if f.get('redirect_uri') != c['ru'] or not 43 <= len(v) <= 128 or b64(hashlib.sha256(v.encode()).digest()) != c['ch']: return self.bad('invalid_grant', 'verifier')
            scope = c['scope'].split()
            if m == 'partial': scope = [x for x in scope if 'drive' not in x and 'mail.google' not in x]
            if s == 'microsoft': scope = [x.split('/')[-1] if 'graph' in x else x for x in scope if x != 'offline_access']
            rt = tok({'google': 'gort', 'microsoft': 'msrt', 'dropbox': 'dbrt'}[s]); at = tok('at')
            with LOCK: REFRESH[rt] = {'s': s, 'cid': cid, 'scope': scope, 'sub': WHO['sub']}; ACCESS[at] = rt
            o = {'access_token': at, 'token_type': 'Bearer' if s != 'dropbox' else 'bearer', 'expires_in': 14400 if s == 'dropbox' else 3599, 'scope': ' '.join(scope)}
            if c['offline'] and m != 'norenew': o['refresh_token'] = rt
            if s != 'dropbox': o['id_token'] = id_token(s, c['nonce'], cid)
            else: o.update(uid='1', account_id='dbid:' + WHO['sub'])
            return self.out(200, o)
        if g == 'refresh_token':
            with LOCK:
                r = REFRESH.get(f.get('refresh_token', ''))
                if not r or r['s'] != s or r['cid'] != cid: return self.bad('invalid_grant')
                at = tok('at'); o = {'access_token': at, 'token_type': 'Bearer', 'expires_in': int(MODE.get('life') or 3599), 'scope': ' '.join(r['scope'])}; k = f['refresh_token']
                if s == 'microsoft': k = tok('msrt'); REFRESH[k] = r; o['refresh_token'] = k   # (the old one goes on working, as Microsoft's does)
                ACCESS[at] = k
            return self.out(200, o)
        self.bad('unsupported_grant_type')

class C(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        u = U.urlsplit(self.path); q = dict(U.parse_qsl(u.query)); o = 'ok'
        with LOCK:
            if u.path == '/mode': MODE.clear(); MODE.update({k: v for k, v in q.items() if k not in WHO}); WHO.update({k: v for k, v in q.items() if k in WHO})
            elif u.path == '/log': o = '\n'.join(LOG)
            elif u.path == '/clear': LOG.clear()
            elif u.path == '/issued': o = '\n'.join(ISSUED)
            elif u.path == '/live': o = str(sum(1 for v in REFRESH.values() if v['s'] == q.get('s')))
            elif u.path == '/kill': REFRESH.clear()
            elif u.path == '/works': o = 'yes' if q.get('t') in ACCESS and ACCESS[q['t']] in REFRESH else 'no'
        b = o.encode(); self.send_response(200); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

class S(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True; allow_reuse_address = True
# (stopped and started again, as the network going and coming: what it gave out is still good)
KEPT = DIR + '/kept'
if os.path.exists(KEPT): CODES, REFRESH, ACCESS, ISSUED, LOG = json.load(open(KEPT))
def stop(*a): json.dump([CODES, REFRESH, ACCESS, ISSUED, LOG], open(KEPT, 'w')); os._exit(0)
signal.signal(signal.SIGTERM, stop)
ctl = S(('127.0.0.1', CTL), C); threading.Thread(target=ctl.serve_forever, daemon=True).start()
srv = S(('127.0.0.1', PORT), H); x = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); x.load_cert_chain(CERT, KEY); srv.socket = x.wrap_socket(srv.socket, server_side=True, do_handshake_on_connect=False)
print('ready', flush=True); srv.serve_forever()
