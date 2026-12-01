#!/usr/bin/env python3
# 1.6.3: the test screen's keyboard gets a key of its own for each character the tests type that the virtual screen's
# keymap (Xvfb's US one) has none for: today the "ü" in the test accounts' password (deskls.js: "pw-ann ü").
# Without one, xdotool type binds the character to a spare key just for that keypress and takes it away again at once;
# when the computer is busy (GitHub's runners), GTK reads the keypress after the key was taken away and the character is
# lost: a wrong password, and the sign-in never reaches the desktop (CI, 2026-11-30/12-01: gamemode161_native_t,
# trans163_t). A real keyboard that has "ü" keeps it; this makes the test screen's the same. Nothing in Rudolf OS changes.
# The X server puts its keymap back whenever its last program leaves (between two programs of a test, say), so --hold
# keeps a connection open in the background until the screen ends; it then leaves quietly.
# libX11 through ctypes (no package needed: Xvfb and xdotool bring it).   python3 xkeys.py [--hold] [DISPLAY]
import ctypes, ctypes.util, os, sys, time

KEYS = [('udiaeresis', 'Udiaeresis')]   # (lower, upper): the characters the tests type outside the US keymap

def main():
    a = sys.argv[1:]; hold = '--hold' in a; a = [v for v in a if v != '--hold']
    dsp = (a[0] if a else os.environ.get('DISPLAY', '')).encode()
    x = ctypes.CDLL(ctypes.util.find_library('X11') or 'libX11.so.6')
    x.XOpenDisplay.restype = ctypes.c_void_p; x.XOpenDisplay.argtypes = [ctypes.c_char_p]
    x.XStringToKeysym.restype = ctypes.c_ulong; x.XStringToKeysym.argtypes = [ctypes.c_char_p]
    x.XDisplayKeycodes.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int)]
    x.XGetKeyboardMapping.restype = ctypes.POINTER(ctypes.c_ulong)
    x.XGetKeyboardMapping.argtypes = [ctypes.c_void_p, ctypes.c_ubyte, ctypes.c_int, ctypes.POINTER(ctypes.c_int)]
    x.XChangeKeyboardMapping.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.POINTER(ctypes.c_ulong), ctypes.c_int]
    x.XFree.argtypes = [ctypes.c_void_p]; x.XSync.argtypes = [ctypes.c_void_p, ctypes.c_int]; x.XCloseDisplay.argtypes = [ctypes.c_void_p]
    d = None
    for i in range(150):   # (the screen just started: up to 15 s for it)
        d = x.XOpenDisplay(dsp)
        if d: break
        time.sleep(.1)
    if not d: print('xkeys: cannot open the display %s' % dsp.decode()); return 1
    lo, hi = ctypes.c_int(), ctypes.c_int(); x.XDisplayKeycodes(d, ctypes.byref(lo), ctypes.byref(hi))
    n = hi.value - lo.value + 1; per = ctypes.c_int()
    m = x.XGetKeyboardMapping(d, lo.value, n, ctypes.byref(per)); w = per.value
    have = set(m[i] for i in range(n * w) if m[i])
    free = [lo.value + k for k in range(n) if not any(m[k * w + j] for j in range(w))]
    x.XFree(m)
    for low, up in KEYS:
        a, b = x.XStringToKeysym(low.encode()), x.XStringToKeysym(up.encode())
        if a in have: continue
        if not free: print('xkeys: no free key for %s' % low); x.XCloseDisplay(d); return 1
        kc = free.pop()   # (a key with nothing on it; xdotool then finds the character and binds nothing itself)
        syms = (ctypes.c_ulong * 2)(a, b); x.XChangeKeyboardMapping(d, kc, 2, syms, 1)
    x.XSync(d, 0)
    if not hold: x.XCloseDisplay(d); return 0
    sys.stdout.flush()
    if os.fork(): return 0   # (the test goes on; the child keeps the keymap until the screen ends)
    os.setsid(); nul = os.open(os.devnull, os.O_RDWR)
    for f in (0, 1, 2): os.dup2(nul, f)
    gone = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_void_p)(lambda dd: os._exit(0))
    x.XSetIOErrorHandler.argtypes = [ctypes.c_void_p]; x.XSetIOErrorHandler(ctypes.cast(gone, ctypes.c_void_p))
    x.XNextEvent.argtypes = [ctypes.c_void_p, ctypes.c_void_p]; ev = ctypes.create_string_buffer(192)
    while True: x.XNextEvent(d, ev)

sys.exit(main())
