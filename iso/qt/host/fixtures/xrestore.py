#!/usr/bin/env python3
# 1.6.5 (comppics165_t.js): a maximized window is asked back to its own size, as a taskbar asks the window manager (_NET_WM_STATE, remove): with a menu or a
# pop-up open no key reaches the window manager, and Ubuntu 24.04's xdotool has no windowstate. libX11 through ctypes.   python3 xrestore.py WINDOW   GPL-2.0-or-later.
import ctypes, ctypes.util, sys
L, V, I = ctypes.c_long, ctypes.c_void_p, ctypes.c_int
class Msg(ctypes.Structure): _fields_ = [('type', I), ('serial', L), ('send', I), ('display', V), ('window', L), ('mtype', L), ('format', I), ('l', L * 5), ('pad', L * 24)]
x = ctypes.CDLL(ctypes.util.find_library('X11') or 'libX11.so.6'); x.XOpenDisplay.restype = V; x.XDefaultRootWindow.argtypes = [V]; x.XDefaultRootWindow.restype = L
x.XInternAtom.argtypes = [V, ctypes.c_char_p, I]; x.XInternAtom.restype = L; x.XSendEvent.argtypes = [V, L, I, L, V]; x.XCloseDisplay.argtypes = [V]
d = x.XOpenDisplay(None); m = Msg(); m.type = 33; m.window = int(sys.argv[1], 0); m.format = 32; m.mtype = x.XInternAtom(d, b'_NET_WM_STATE', 0)
m.l[0] = 0; m.l[1] = x.XInternAtom(d, b'_NET_WM_STATE_MAXIMIZED_VERT', 0); m.l[2] = x.XInternAtom(d, b'_NET_WM_STATE_MAXIMIZED_HORZ', 0)
x.XSendEvent(d, x.XDefaultRootWindow(d), 0, 0x180000, ctypes.byref(m)); x.XCloseDisplay(d)
