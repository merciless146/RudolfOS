#!/usr/bin/env python3
# 1.6.3 Part 23 follow-up (the owner's ThinkPad, 2026-12-05: only wine-gecko-...-x86.msi was in /usr/share/wine/gecko): WineHQ's
# Gecko files served from a folder over https, for winwhite163_t.sh, which points the fetch at it with RUDOLF_GECKO_URL. It
# writes each request to its output as "GET /path", so the test can see which files the fetch asked for and how many times (the
# server's own answers go to its error output). The test's certificate is its own (CURL_CA_BUNDLE); the fetch's https-only rule
# is the same as at WineHQ.  python3 geckosrv.py DIR CERT KEY PORT
import functools
import http.server
import ssl
import sys

root, cert, key, port = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        sys.stdout.write("GET %s\n" % self.path)
        sys.stdout.flush()
        super().do_GET()

    def log_message(self, fmt, *args):
        sys.stderr.write((fmt % args) + "\n")
        sys.stderr.flush()


httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=root))
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain(cert, key)
httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
print("ready", flush=True)
httpd.serve_forever()
