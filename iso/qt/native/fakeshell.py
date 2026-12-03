#!/usr/bin/env python3
# 1.6.3 (docs/plan-1.6.3.md Part 3): a stand-in for rudolf-native's answers to a native app, for settings_t.js (its Xvfb has no window
# manager). It listens on the root as the shell does (SubstructureNotify: the app's XSendEvent reaches it; no window managing), reads each _RUDOLF_ASK ClientMessage's request from the
# asking window's property (deleting it, as native_ask does), answers "wins" with WINS.json's list in the window's _RUDOLF_WINS, and
# writes every request, one per line, to LOG.        python3 fakeshell.py DISPLAY WINS.json LOG
import ctypes, sys
X = ctypes.cdll.LoadLibrary('libX11.so.6'); X.XOpenDisplay.restype = ctypes.c_void_p; X.XInternAtom.restype = ctypes.c_ulong; X.XDefaultRootWindow.restype = ctypes.c_ulong
d = ctypes.c_void_p(X.XOpenDisplay(sys.argv[1].encode())); root = X.XDefaultRootWindow(d)
ASK = X.XInternAtom(d, b'_RUDOLF_ASK', 0); WINS = X.XInternAtom(d, b'_RUDOLF_WINS', 0); UTF8 = X.XInternAtom(d, b'UTF8_STRING', 0)
X.XSelectInput(d, ctypes.c_ulong(root), ctypes.c_long(1 << 19))   # (SubstructureNotify)
log = open(sys.argv[3], 'a', buffering=1); log.write('ready\n')
ev = (ctypes.c_char * 192)()
while True:
    X.XNextEvent(d, ev); t = ctypes.c_int.from_buffer(ev, 0).value
    if t != 33: continue   # ClientMessage
    w = ctypes.c_ulong.from_buffer(ev, 32).value; mt = ctypes.c_ulong.from_buffer(ev, 40).value
    if mt != ASK: continue
    at, fm, n, af, p = ctypes.c_ulong(), ctypes.c_int(), ctypes.c_ulong(), ctypes.c_ulong(), ctypes.c_void_p()
    X.XGetWindowProperty(d, ctypes.c_ulong(w), ctypes.c_ulong(ASK), 0, 50, 1, 0, ctypes.byref(at), ctypes.byref(fm), ctypes.byref(n), ctypes.byref(af), ctypes.byref(p))
    q = ctypes.string_at(p, n.value).decode('utf-8', 'replace') if p.value else ''
    log.write(q + '\n')
    if q == 'wins':
        j = open(sys.argv[2], 'rb').read(); X.XChangeProperty(d, ctypes.c_ulong(w), ctypes.c_ulong(WINS), ctypes.c_ulong(UTF8), 8, 0, j, len(j)); X.XFlush(d)
