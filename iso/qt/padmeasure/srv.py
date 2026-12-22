import http.server, sys, os, urllib.parse
D = sys.argv[2]
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        b = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'page.html'), 'rb').read()
        self.send_response(200); self.send_header('Content-Type', 'text/html'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query); n = int(self.headers.get('Content-Length', 0))
        open(os.path.join(D, (q.get('e') or ['x'])[0] + '.json'), 'wb').write(self.rfile.read(n)); self.send_response(204); self.end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
